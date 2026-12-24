"""Strict single-currency ledger ingestion and reproducible, fictional demo."""

import csv
import io
import random
import re
from datetime import UTC, datetime, timedelta
from decimal import Decimal

FIELDS = [
    "id",
    "timestamp",
    "account",
    "customer",
    "direction",
    "amount_usd",
    "counterparty",
]
SAMPLE = (
    ",".join(FIELDS)
    + """
T001,2026-03-10T09:30:00Z,A001,Sample Co,in,24500.00,Buyer A
T002,2026-03-10T09:48:00Z,A001,Sample Co,out,23700.00,Vendor B
T003,2026-03-10T10:00:00Z,A002,Demo Ltd,out,112.50,Vendor C
"""
)


def parse_csv(text):
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff")), strict=True)
    if sorted(reader.fieldnames or []) != sorted(FIELDS):
        raise ValueError("Use the exact seven column names in the sample CSV.")
    rows, seen, owners = [], set(), {}
    for row in reader:

        def fail(reason):
            raise ValueError(f"CSV line {reader.line_num} — {reason}")

        if len(rows) >= 10000:
            fail("maximum 10,000 rows per import.")
        if None in row or not all(v and v.strip() for v in row.values()):
            fail("each row needs exactly seven non-empty fields.")
        row = {k: v.strip() for k, v in row.items()}
        for key in ("account", "id"):
            if not re.fullmatch(r"[a-zA-Z0-9_-]{1,48}", row[key]):
                fail(f"use up to 48 letters, digits, hyphens or underscores for {key}.")
        if row["id"] in seen:
            fail("duplicate transaction ID.")
        seen.add(row["id"])
        for key in ("customer", "counterparty"):
            if len(row[key]) > 80 or not row[key].isprintable():
                fail(f"use up to 80 printable characters for {key}.")
        if owners.setdefault(row["account"], row["customer"]) != row["customer"]:
            fail("conflicting customer names for an account.")
        if row["direction"] not in ("in", "out"):
            fail("direction must be in or out.")
        amount = row.pop("amount_usd")
        if not re.fullmatch(r"\d{1,9}(\.\d{1,2})?", amount) or Decimal(amount) <= 0:
            fail(
                "use positive USD amounts under one billion with at most two decimals."
            )
        row["cents"] = int(Decimal(amount) * 100)
        try:
            stamp = datetime.fromisoformat(row["timestamp"])
            if stamp.tzinfo is None or not 1900 <= stamp.year <= 2100:
                raise ValueError()
            row["timestamp"] = stamp.astimezone(UTC).isoformat().replace("+00:00", "Z")
        except (ValueError, OverflowError):
            fail("use an ISO timestamp with time zone between 1900 and 2100.")
        rows.append(row)
    if not rows:
        raise ValueError("No transactions found.")
    return sorted(rows, key=lambda row: datetime.fromisoformat(row["timestamp"]))


def demo():
    rng = random.Random(731)
    start = datetime.now(UTC).replace(
        hour=0, minute=0, second=0, microsecond=0
    ) - timedelta(days=30)
    data = io.StringIO()
    writer = csv.writer(data)
    writer.writerow(FIELDS)
    seq = 48000

    def add(day, minute, acct, name, direction, usd, who):
        nonlocal seq
        seq += 1
        writer.writerow(
            [
                f"TX-{seq}",
                (start + timedelta(days=day, minutes=minute)).isoformat(),
                f"AC-{acct}",
                name,
                direction,
                f"{usd:.2f}",
                who,
            ]
        )

    names = [
        "Northstar Trading",
        "Elena Brooks",
        "Cobalt Ventures",
        "Marcus Chen",
        "Meridian Imports",
        "Sofia Bennett",
        "Linden Supply",
        "Theo Rivera",
        "Harbor Logistics",
        "Aster Labs",
        "Nadia Foster",
        "Atlas Wholesale",
        "Kingsley Group",
        "Leila Ahmed",
        "Summit Grove",
        "Orion Textiles",
        "Arden Digital",
        "Maya Singh",
        "Brighton Partners",
        "Rafael Ortiz",
        "Blue Oak Design",
        "Ivy Markets",
        "Jules Martin",
        "Delta Foods",
        "Pinecrest Capital",
        "Hugo Bell",
        "Acorn Systems",
        "Rhea Park",
    ]
    for day, count in enumerate(
        [
            84,
            105,
            91,
            126,
            116,
            73,
            82,
            102,
            98,
            137,
            119,
            124,
            86,
            94,
            132,
            153,
            113,
            123,
            108,
            75,
            96,
            114,
            139,
            128,
            161,
            133,
            106,
            122,
            145,
            169,
        ]
    ):
        for acct in rng.sample(range(1000, 1300), count):
            add(
                day,
                rng.randrange(450, 1220),
                acct,
                f"Customer {acct}",
                rng.choice(["in", "out"]),
                rng.randint(1410, 290000) / 100,
                f"Merchant {rng.randrange(1, 150)}",
            )
    for i, name in enumerate(names):
        day = 29 - i
        acct = 7400 + i
        kind = [0, 1, 2, 3, 4, 5, 6, 3, 1, 4, 5, 3, 2, 6][i % 14]
        base = rng.randint(620, 950)

        def post(m, direction, value, party, day=day, base=base, acct=acct, name=name):
            add(day, base + m, acct, name, direction, value, party)

        if kind == 0:
            for j in range(4):
                post(j * 4, "in", 8700 - i * 50 + 100 * j, f"Origin {j + 1}")
            post(23, "out", 34200 - i * 200, "Harbor Exchange")
        elif kind == 1:
            for j in range(5):
                post(j * 4, "out", 5200 + i * 77, f"Wallet {j + 1}")
        elif kind == 2:
            post(0, "in", 21000 + 320 * i, "Sterling Co")
            post(32, "out", 20500 + 320 * i, "Harbor Exchange")
        elif kind == 3:
            post(0, "out", 21340 + i * 900, "Arbor Group")
        elif kind == 4:
            for j in range(3):
                post(j * 72, "in", 6200 + i * 37, "East Partners")
        elif kind == 5:
            for j in range(6):
                post(j * 3, "out", 115 + j * 14, f"Shop {j + 1}")
        else:
            for j in range(4):
                post(j * 60, "in", 1500 + j * 130, f"Client {j + 1}")
    return parse_csv(data.getvalue())
