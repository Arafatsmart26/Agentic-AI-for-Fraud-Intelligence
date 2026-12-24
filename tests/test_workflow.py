import json
from unittest.mock import patch

import pytest

import agents
import guard
import ledger
from app import create_app

LOCAL = {"X-Workspace": "local"}


@pytest.fixture
def client(tmp_path):
    with patch.object(ledger, "demo", lambda: ledger.parse_csv(ledger.SAMPLE)):
        app = create_app(tmp_path / "test.sqlite")
    app.testing = True
    return app.test_client()


@pytest.mark.parametrize(
    "old,new",
    [
        ("T002", "T001"),
        ("24500.00", "0"),
        ("24500.00", "-5"),
        ("24500.00", "2.999"),
        ("T001", "a,b"),
        ("09:30:00Z", "09:30:00"),
        ("A001,Sample Co,out", "A001,Other,out"),
        ("direction", "type"),
        ("out", "debit"),
    ],
)
def test_bad_csv(old, new):
    with pytest.raises(ValueError):
        ledger.parse_csv(ledger.SAMPLE.replace(old, new))


def test_evidence_and_cents():
    rows = ledger.parse_csv(ledger.SAMPLE.replace("09:30:00Z", "10:30:00+01:00"))
    [case] = agents.detect(rows)
    assert case["findings"][0]["ids"] == ["T001", "T002"]
    assert case["total"] == 4820000 and case["score"] == 84
    assert "case" not in rows[-1]
    assert case["anomaly"] is None


def test_window_and_utc_boundaries():
    for time in ("10:30:01Z", "23:00:00Z"):
        [c] = agents.detect(ledger.parse_csv(ledger.SAMPLE.replace("09:48:00Z", time)))
        assert c["score"] == 32
    assert (
        len(
            agents.detect(
                ledger.parse_csv(ledger.SAMPLE.replace("10T09:48", "11T09:48"))
            )
        )
        == 2
    )


def test_demo_model_and_valid_ids():
    rows = ledger.demo()
    cases = agents.detect(rows)
    lookup = {r["id"]: r for r in rows}
    assert {c["risk"] for c in cases} == {"Critical", "High", "Medium", "Low"}
    assert cases[0]["anomaly"] is not None
    for c in cases:
        for f in c["findings"]:
            assert f["title"] in agents.ALTERNATIVES
            for key in f["ids"]:
                assert lookup[key]["account"] == c["account"]
                assert lookup[key]["case"] == c["id"]


def test_import_isolation_and_atomic_validation(client):
    assert client.post("/api/import", data="bad", headers=LOCAL).status_code == 400
    assert (
        client.post("/api/import", data=ledger.SAMPLE, headers=LOCAL).json["batch"] == 2
    )
    assert len(client.get("/api/2").json["cases"]) == 1
    assert client.get("/api/1").json["cases"][0]["status"] == "New"


def test_reviewer_state_and_stale_write(client):
    url = "/api/1/FI-4101/review"
    action = {
        "revision": 0,
        "note": "Reviewed settlement documents",
        "status": "Closed",
    }
    assert (
        client.post(url, json=dict(action, note=" "), headers=LOCAL).status_code == 400
    )
    assert (
        client.post(url, json=dict(action, status="Filed"), headers=LOCAL).status_code
        == 400
    )
    assert client.post(url, json=action, headers=LOCAL).status_code == 200
    assert client.post(url, json=action, headers=LOCAL).status_code == 409
    doc = client.get("/api/1").json
    assert doc["events"][0]["note"] == action["note"]
    assert doc["cases"][0]["status"] == "Closed"


def test_browser_boundaries(client):
    assert client.get("/static/.env").status_code == 404
    assert client.get("/static/ui.js").status_code == 200
    assert client.get("/api/1", headers={"Host": "invalid.test"}).status_code == 400
    assert (
        client.get("/api/1", headers={"Sec-Fetch-Site": "cross-site"}).status_code
        == 403
    )
    assert client.post("/api/import", data=ledger.SAMPLE).status_code == 403
    assert (
        client.post(
            "/api/import", headers={**LOCAL, "Origin": "https://invalid.test"}
        ).status_code
        == 403
    )
    assert (
        "frame-ancestors 'none'" in client.get("/").headers["Content-Security-Policy"]
    )


def test_guided_handoff_and_minimization(client):
    answers = [
        ValueError(),
        {"evidence": "E1"},
        {"evidence": "E2", "review": "FATF 10"},
    ]
    with (
        patch.object(agents, "MODEL", "qwen3.5:9b"),
        patch.object(agents, "chat", side_effect=answers) as chat,
    ):
        result = client.post(
            "/api/1/FI-4101/investigate", headers=LOCAL, json={"revision": 0}
        )
    c = result.json["case"]
    assert c["status"] == "New" and c["revision"] == 1
    assert c["draft"]["investigator"]["observation"] == c["findings"][0]["detail"]
    assert c["draft"]["assessor"]["next_check"] == c["findings"][1]["question"]
    assert "investigator" in chat.call_args.args[1]
    for private in ("Sample Co", "A001", "T001", "Buyer A"):
        assert private not in str(chat.call_args_list)


@pytest.mark.parametrize("value", ["E99", ""])
def test_invalid_model_reference(value):
    with patch("agents.http.client.HTTPConnection") as conn:
        response = conn.return_value.getresponse.return_value
        response.status = 200
        response.read.return_value = json.dumps(
            {"message": {"content": json.dumps({"evidence": value})}}
        )
        with pytest.raises(ValueError):
            agents.chat("review", {}, {"evidence": {"type": "string", "enum": ["E1"]}})


def test_model_outage_preserves_case(client):
    with patch.object(agents, "chat", side_effect=ConnectionRefusedError):
        result = client.post(
            "/api/1/FI-4101/investigate", headers=LOCAL, json={"revision": 0}
        )
    assert result.status_code == 503
    assert client.get("/api/1").json["cases"][0]["revision"] == 0


def test_secret_patterns():
    assert guard.PATH.search("src/.env.local")
    assert guard.PATH.search("exports/accounts.csv")
    assert guard.TOKEN.search(b"ghp_" + b"A" * 36)
    assert guard.TOKEN.search(b"api_key=" + b"Z" * 20)
    assert not guard.TOKEN.search(b"regular documentation")


def test_launcher_starts_local_server():
    import launch

    with (
        patch.object(launch.http.client, "HTTPConnection") as probe,
        patch.object(launch, "create_app"),
        patch.object(launch, "create_server") as server,
        patch.object(launch.webbrowser, "open") as browser,
    ):
        probe.return_value.request.side_effect = ConnectionRefusedError
        launch.start()
        assert server.call_args.kwargs["host"] == "127.0.0.1"
        browser.assert_called_once_with("http://127.0.0.1:8766/")
        server.return_value.run.assert_called_once()
