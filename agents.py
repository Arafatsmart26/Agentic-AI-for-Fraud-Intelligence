"""Evidence-first analysis. Models never receive raw ledger strings or write access."""

import http.client
import json
import os
from collections import Counter, defaultdict
from datetime import datetime
from math import log1p

from sklearn.ensemble import IsolationForest

MODEL = os.getenv("FRAUD_MODEL", "qwen3.5:9b")
if MODEL not in {"qwen3.5:9b", "qwen3:0.6b"}:
    raise ValueError("FRAUD_MODEL must name one of the two supported local models.")
GUIDANCE = "https://www.fatf-gafi.org/en/publications/Fatfrecommendations/Fatf-recommendations.html"


def money(cents):
    return f"\u0024{cents / 100:,.2f}"


def detect(rows):
    groups = defaultdict(list)
    for row in rows:
        groups[row["account"], row["timestamp"][:10]].append(row)
    features = []
    for group in groups.values():
        incoming = sum(r["cents"] for r in group if r["direction"] == "in")
        total = sum(r["cents"] for r in group)
        features.append(
            [
                log1p(total),
                log1p(len(group)),
                incoming / total,
                len({r["counterparty"] for r in group}),
            ]
        )
    anomalies = [None] * len(groups)
    if len(groups) >= 100:
        model = IsolationForest(n_estimators=100, random_state=11, n_jobs=1).fit(
            features
        )
        anomalies = -model.score_samples(features)

    cases = []
    for (account, day), group, anomaly in zip(
        groups.keys(), groups.values(), anomalies
    ):
        findings = []

        def flag(title, detail, points, evidence, question, findings=findings):
            findings.append(
                {
                    "title": title,
                    "detail": detail,
                    "points": points,
                    "ids": [r["id"] for r in evidence],
                    "question": question,
                }
            )

        # Examine the last hour of credits at each debit, within the UTC day.
        times = [datetime.fromisoformat(r["timestamp"]) for r in group]
        left = credit = burst = 0
        matched = False
        for i, row in enumerate(group):
            while (times[i] - times[left]).total_seconds() > 3600:
                if group[left]["direction"] == "in":
                    credit -= group[left]["cents"]
                left += 1
            if row["direction"] == "in":
                credit += row["cents"]
            elif (
                not matched
                and credit >= 500000
                and 85 * credit <= row["cents"] * 100 <= 110 * credit
            ):
                evidence = [r for r in group[left:i] if r["direction"] == "in"] + [row]
                flag(
                    "Rapid movement of funds",
                    f"{money(credit)} received, then {money(row['cents'])} sent within an hour.",
                    52,
                    evidence,
                    "Check source of funds and the reason for the onward payment.",
                )
                matched = True
            if (
                i >= 4
                and (times[i] - times[i - 4]).total_seconds() <= 1800
                and not burst
            ):
                burst = 1
                flag(
                    "High transaction velocity",
                    "Five transactions occurred within 30 minutes.",
                    20,
                    group[i - 4 : i + 1],
                    "Compare the timing with approved batch activity.",
                )
        amounts = Counter((r["direction"], r["cents"]) for r in group)
        for key, n in amounts.items():
            direction, value = key
            if n >= 3 and value >= 500000:
                flag(
                    "Repeated large payments",
                    f"{n} identical {direction}bound payments of {money(value)}.",
                    35,
                    [r for r in group if (r["direction"], r["cents"]) == key],
                    "Check for separate invoices or an unintended duplicate payment.",
                )
                break
        for direction in ("in", "out"):
            selection = [r for r in group if r["direction"] == direction]
            parties = len({r["counterparty"] for r in selection})
            if parties >= 4 and sum(r["cents"] for r in selection) >= 500000:
                flag(
                    "Multiple counterparties",
                    f"{parties} distinct {direction}bound counterparties in one UTC day.",
                    18,
                    selection,
                    "Verify how the counterparties relate to the account holder.",
                )
        biggest = max(group, key=lambda x: x["cents"])
        if biggest["cents"] >= 2000000:
            flag(
                "Large transfer",
                f"A single payment reached {money(biggest['cents'])}.",
                32,
                [biggest],
                "Verify payment authority and supporting documentation.",
            )
        if anomaly is not None and anomaly >= 0.69:
            flag(
                "Unusual account activity",
                f"Isolation Forest anomaly score {anomaly:.3f} across {len(groups):,} account-days.",
                18,
                group,
                "Compare this activity with the customer's usual transaction profile.",
            )
        if not findings:
            continue
        score = min(100, sum(f["points"] for f in findings))
        risk = (
            "Critical"
            if score >= 95
            else "High"
            if score >= 65
            else "Medium"
            if score >= 40
            else "Low"
        )
        lead = max(findings, key=lambda f: f["points"])
        cid = f"FI-{4101 + len(cases)}"
        for r in group:
            r["case"] = cid
        cases.append(
            {
                "id": cid,
                "account": account,
                "customer": group[0]["customer"],
                "day": day,
                "title": lead["title"],
                "risk": risk,
                "score": score,
                "findings": findings,
                "total": sum(r["cents"] for r in group),
                "count": len(group),
                "status": "New",
                "revision": 0,
                "draft": None,
                "anomaly": None if anomaly is None else round(float(anomaly), 4),
            }
        )
    return sorted(cases, key=lambda c: (c["score"], c["day"]), reverse=True)


def chat(role, facts, fields, model=MODEL):
    schema = {
        "type": "object",
        "properties": fields,
        "required": list(fields),
        "additionalProperties": False,
    }
    prompt = (
        role
        + " Use only provided observations. Keep each answer to one short sentence. "
        "Do not invent facts, identifiers, legal obligations or intent. Never decide guilt or filing. "
        "Return JSON matching " + json.dumps(schema)
    )
    payload = {
        "model": model,
        "think": False,
        "stream": False,
        "format": schema,
        "messages": [
            {"role": "system", "content": prompt},
            {"role": "user", "content": json.dumps(facts)},
        ],
        "options": {"temperature": 0, "num_predict": 350, "num_ctx": 4096},
    }
    if model == "qwen3:0.6b":
        payload["options"].update(num_gpu=0, num_ctx=2048)
    conn = http.client.HTTPConnection("127.0.0.1", 11434, timeout=120)
    try:
        conn.request(
            "POST",
            "/api/chat",
            json.dumps(payload),
            {"Content-Type": "application/json"},
        )
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError("Model unavailable")
        result = json.loads(json.loads(response.read(64000))["message"]["content"])
    finally:
        conn.close()
    if not isinstance(result, dict) or set(result) != set(fields):
        raise ValueError("Invalid response")
    for key, spec in fields.items():
        value = result[key]
        if (
            not isinstance(value, str)
            or not 1 <= len(value.strip()) <= 750
            or ("enum" not in spec and len(value.split()) < 4)
            or ("enum" in spec and value not in spec["enum"])
        ):
            raise ValueError("Unverified field")
    return result


def full_review(case):
    # Only software-generated facts pass to Ollama. Evidence keys are resolved server-side.
    facts = {f"E{i + 1}": f["detail"] for i, f in enumerate(case["findings"])}
    text = {"type": "string"}
    ref = {"type": "string", "enum": list(facts)}
    investigator = chat(
        "As a fraud investigator prioritize concrete fund flows over statistical scores and select "
        "the strongest evidence key. Explain the observed pattern "
        "and give a plausible legitimate alternative explicitly as a hypothesis.",
        facts,
        {"evidence": ref, "observation": text, "alternative": text},
    )
    assessor = chat(
        "As an independent AML reviewer, critically examine the investigation. Choose an evidence key. "
        "Identify a missing fact and propose a specific internal check under customer due diligence "
        "(FATF 10) or suspicious transaction review (FATF 20). Treat the hypothesis as unverified.",
        {"observations": facts, "investigator": investigator},
        {
            "evidence": ref,
            "review": {"type": "string", "enum": ["FATF 10", "FATF 20"]},
            "gap": text,
            "next_check": text,
        },
    )
    return {"investigator": investigator, "assessor": assessor, "model": MODEL}


ALTERNATIVES = {
    "Rapid movement of funds": "The account may handle scheduled settlements for other parties.",
    "High transaction velocity": "A scheduled payment batch could explain the timing.",
    "Repeated large payments": "The payments could reflect separate equal-value invoices.",
    "Multiple counterparties": "The account could be processing routine business collections or payouts.",
    "Large transfer": "A one-time purchase or invoice may explain the transfer.",
    "Unusual account activity": "The customer could have a different business profile from the wider sample.",
}


def compact_review(case):
    """Constrain a small CPU model to selecting evidence and approved prompts."""
    model = "qwen3:0.6b"
    findings = {f"E{i + 1}": f for i, f in enumerate(case["findings"])}
    facts = {k: f["detail"] for k, f in findings.items()}
    ref = {"type": "string", "enum": list(facts)}
    choice = chat(
        "Select the strongest direct evidence of a transaction pattern to investigate.",
        facts,
        {"evidence": ref},
        model,
    )
    focus = findings[choice["evidence"]]
    choice.update(observation=focus["detail"], alternative=ALTERNATIVES[focus["title"]])
    review = chat(
        "Select the most useful evidence to test the investigator's hypothesis. "
        "Choose customer due diligence (FATF 10) or suspicion review (FATF 20).",
        {"observations": facts, "investigator": choice},
        {"evidence": ref, "review": {"type": "string", "enum": ["FATF 10", "FATF 20"]}},
        model,
    )
    gap = (
        "The ledger alone cannot confirm the customer's expected activity."
        if review["review"] == "FATF 10"
        else "The purpose of the activity and any grounds for suspicion need independent review."
    )
    review.update(gap=gap, next_check=findings[review["evidence"]]["question"])
    return {
        "investigator": choice,
        "assessor": review,
        "model": model + " · guided selection",
    }


def investigate(case):
    if MODEL != "qwen3:0.6b":
        try:
            return full_review(case)
        except (OSError, ValueError, KeyError, TypeError, http.client.HTTPException):
            pass
    return compact_review(case)
