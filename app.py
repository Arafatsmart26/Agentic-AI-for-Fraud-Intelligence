"""Single-user, local-only fraud investigation workbench."""

import csv
import http.client
import json
import sqlite3
import threading
from datetime import UTC, datetime
from pathlib import Path

from flask import Flask, Response, abort, g, jsonify, request
from werkzeug.exceptions import HTTPException

import agents
import ledger

DB = Path.home() / ".local" / "share" / "fraud-intelligence" / "cases.sqlite3"
BUSY = threading.Lock()
STATES = ("New", "In review", "Escalated", "Closed")


def now():
    return datetime.now(UTC).isoformat(timespec="seconds")


def db():
    if "db" not in g:
        from flask import current_app

        g.db = sqlite3.connect(current_app.config["DATABASE"], timeout=8)
        g.db.row_factory = sqlite3.Row
    return g.db


def event(batch, cid, action, note):
    db().execute(
        "INSERT INTO events VALUES(?,?,?,?,?)", (batch, cid, now(), action, note)
    )


def save_batch(rows, name):
    cases = agents.detect(rows)
    with db():
        batch = (
            db()
            .execute(
                "INSERT INTO batches(name,ledger) VALUES (?,?)",
                (name, json.dumps(rows)),
            )
            .lastrowid
        )
        for c in cases:
            db().execute(
                "INSERT INTO cases VALUES(?,?,?,0)", (batch, c["id"], json.dumps(c))
            )
        event(
            batch,
            None,
            "Analysis completed",
            f"{len(rows):,} transactions screened. {len(cases)} cases opened.",
        )
    return batch


def create_app(path=DB):
    app = Flask(__name__)
    app.config.update(
        DATABASE=path,
        MAX_CONTENT_LENGTH=3_000_000,
        TRUSTED_HOSTS=["127.0.0.1", "localhost"],
    )
    Path(path).parent.mkdir(parents=True, exist_ok=True)

    @app.teardown_appcontext
    def close_db(error):
        if "db" in g:
            g.db.close()

    with app.app_context():
        db().executescript("""
        CREATE TABLE IF NOT EXISTS batches(id INTEGER PRIMARY KEY, name TEXT, ledger TEXT);
        CREATE TABLE IF NOT EXISTS cases(batch INTEGER, id TEXT, body TEXT, revision INTEGER,
                                          PRIMARY KEY(batch,id));
        CREATE TABLE IF NOT EXISTS events(batch INTEGER, cid TEXT, stamp TEXT, action TEXT, note TEXT);
        """)
        if not db().execute("SELECT id FROM batches LIMIT 1").fetchone():
            save_batch(ledger.demo(), "Demo data")

    @app.before_request
    def local_only():
        if request.endpoint == "static" and request.path not in {
            "/static/style.css",
            "/static/ui.js",
            "/static/mark.svg",
        }:
            abort(404)
        if (
            request.path.startswith("/api/")
            and request.headers.get("Sec-Fetch-Site") == "cross-site"
        ):
            abort(403)
        if request.method == "POST":
            origin = request.headers.get("Origin")
            if request.headers.get("X-Workspace") != "local" or (
                origin and origin != request.host_url.rstrip("/")
            ):
                abort(403)

    @app.after_request
    def headers(response):
        response.headers.update(
            {
                "Cache-Control": "no-store",
                "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; "
                "object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
                "Referrer-Policy": "no-referrer",
                "X-Content-Type-Options": "nosniff",
            }
        )
        return response

    @app.errorhandler(HTTPException)
    def error(e):
        return jsonify(error="File exceeds 3 MB." if e.code == 413 else e.name), e.code

    @app.get("/")
    def home():
        return app.send_static_file("index.html")

    @app.get("/sample.csv")
    def sample():
        return Response(
            ledger.SAMPLE,
            mimetype="text/csv",
            headers={"Content-Disposition": "attachment; filename=sample.csv"},
        )

    @app.get("/api/<int:batch>")
    def workspace(batch):
        row = db().execute("SELECT ledger FROM batches WHERE id=?", (batch,)).fetchone()
        if not row:
            abort(404)
        cases = [
            json.loads(r[0])
            for r in db().execute(
                "SELECT body FROM cases WHERE batch=? ORDER BY rowid", (batch,)
            )
        ]
        events = [
            dict(r)
            for r in db().execute(
                "SELECT * FROM events WHERE batch=? ORDER BY rowid DESC", (batch,)
            )
        ]
        batches = [dict(r) for r in db().execute("SELECT id,name FROM batches")]
        return jsonify(
            rows=json.loads(row[0]),
            cases=cases,
            events=events,
            batches=batches,
            batch=batch,
            states=STATES,
            guidance=agents.GUIDANCE,
            model=agents.MODEL,
        )

    @app.post("/api/import")
    def ingest():
        try:
            rows = ledger.parse_csv(request.get_data().decode("utf-8-sig"))
        except (csv.Error, UnicodeError):
            return jsonify(error="Use a well-formed UTF-8 CSV."), 400
        except ValueError as exc:
            return jsonify(error=str(exc)), 400
        return jsonify(batch=save_batch(rows, "Import " + now()[:16].replace("T", " ")))

    @app.post("/api/<int:batch>/<cid>/<action>")
    def update(batch, cid, action):
        row = (
            db()
            .execute("SELECT body FROM cases WHERE batch=? AND id=?", (batch, cid))
            .fetchone()
        )
        if not row or action not in ("review", "investigate"):
            abort(404)
        case = json.loads(row[0])
        body = request.get_json()
        if not isinstance(body, dict):
            abort(400)
        revision = case["revision"]
        if body.get("revision") != revision:
            abort(409)
        if action == "review":
            note = body.get("note")
            status = body.get("status")
            if (
                status not in STATES
                or not isinstance(note, str)
                or not 3 <= len(note.strip()) <= 2000
            ):
                return jsonify(
                    error="Choose a status and give a reason of 3 to 2,000 characters."
                ), 400
            label = (
                "Note added"
                if status == case["status"]
                else f"{case['status']} → {status}"
            )
            case["status"] = status
        else:
            if not BUSY.acquire(blocking=False):
                return jsonify(error="A local investigation is already running."), 429
            try:
                case["draft"] = agents.investigate(case)
            except (
                OSError,
                ValueError,
                KeyError,
                TypeError,
                http.client.HTTPException,
            ):
                return jsonify(
                    error="No valid draft returned. Check local Ollama and the installed Qwen models, then retry."
                ), 503
            finally:
                BUSY.release()
            label, note = (
                "AI review drafted",
                json.dumps(case["draft"], ensure_ascii=False),
            )
        case["revision"] += 1
        with db():
            changed = db().execute(
                "UPDATE cases SET body=?, revision=revision+1 "
                "WHERE batch=? AND id=? AND revision=?",
                (json.dumps(case), batch, cid, revision),
            )
            if not changed.rowcount:
                abort(409)
            event(batch, cid, label, note.strip())
        return jsonify(case=case)

    return app


if __name__ == "__main__":
    from waitress import serve

    serve(create_app(), host="127.0.0.1", port=8766, threads=6)
