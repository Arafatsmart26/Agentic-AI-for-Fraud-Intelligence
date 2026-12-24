"""Fail closed on sensitive filenames, binary blobs and common credential patterns."""

import re
import subprocess
import sys

PATH = re.compile(
    r"(?i)(^|/)(\.env[^/]*|\.aws|\.ssh|secrets?|credentials?|private|data|instance|outputs|work|"
    r"id_(rsa|ed25519)|\.npmrc|\.pypirc)([./]|$)|\.(pem|key|pfx|p12|crt|csv|tsv|xlsx?|"
    r"jsonl?|parquet|sql|db|sqlite3?|log|zip|pdf)([-.].*)?$"
)
TOKEN = re.compile(
    rb"(?i)-----BEGIN [\w ]*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|sk-(?:proj-)?|"
    rb"xox[baprs]-|AKIA|ASIA|AIza|glpat-|sk_live_|rk_live_)[a-z0-9_-]{16,}|"
    rb"(?:api[_-]?key|access[_-]?token|password|secret|authorization|client_secret)"
    rb"""['"]?\s*[:=]\s*['"]?(?:bearer\s+)?[a-z0-9+_./=-]{8,}|"""
    rb"(?:https?|postgres(?:ql)?|mysql)://[^/\s:]+:[^/\s]+@|"
    rb"eyJ[a-z0-9_-]{12,}\.[a-z0-9_-]{12,}\.[a-z0-9_-]{8,}"
)


def git(*args):
    return subprocess.check_output(["git", *args])


def check(history=False):
    items = git("ls-files", "-s", "-z").split(b"\0")
    if history:
        for commit in git("rev-list", "--all").splitlines():
            if TOKEN.search(git("show", "-s", "--format=%B", commit.decode())):
                raise SystemExit("Credential pattern in commit message.")
            items.extend(git("ls-tree", "-r", "-z", commit.decode()).split(b"\0"))
    blobs = set()
    for entry in set(items) - {b""}:
        meta, name = entry.split(b"\t", 1)
        fields = meta.split()
        blob = fields[1 if fields[2].isdigit() and len(fields[2]) == 1 else 2].decode()
        # Permit only these two root npm manifests. Both still undergo the full content scan.
        manifest = name in {b"package.json", b"package-lock.json"}
        if (not manifest and PATH.search(name.decode(errors="replace"))) or not fields[
            0
        ].startswith(b"100"):
            raise SystemExit("Blocked a sensitive file path or non-regular file.")
        if blob in blobs:
            continue
        blobs.add(blob)
        if int(git("cat-file", "-s", blob)) > 2_000_000:
            raise SystemExit("Blocked a large file.")
        data = git("cat-file", "blob", blob)
        if b"\0" in data or TOKEN.search(data):
            raise SystemExit(
                "Blocked binary data or potential secret. Inspect locally."
            )
    print(f"Checked {len(blobs)} unique Git blobs.")


if __name__ == "__main__":
    check("--history" in sys.argv)
