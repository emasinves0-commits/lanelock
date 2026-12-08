#!/usr/bin/env python3
"""Push LANELOCK files to GitHub with verify-before-retry.

Each file: compute its git blob SHA locally, GET the remote contents
entry, skip if the SHA already matches (a lost PUT response often still
committed), otherwise PUT with retries. Uses the registered
custom.github-pat surrogate exactly like github_pat.py.
"""
import base64
import hashlib
import json
import os
import sys
import time
import urllib.request
import urllib.error
from urllib.parse import quote

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

CONNECTION = "custom.github-pat"
HOSTS = ["api.github.com"]
BASE = "https://api.github.com"
OWNER = "emasinves0-commits"
REPO = "lanelock"
ROOT = os.path.dirname(os.path.abspath(__file__))

FILES = [
    "main.ts", "LICENSE", "README.md", "vendor/makefun-game.ts",
    "game/index.html", "game/styles.css",
    "game/src/lane-read-model.js", "game/src/lane-call.js", "game/src/squad-fatigue.js",
    "game/src/match-engine.js", "game/src/season-table.js",
    "game/src/pitch-engine.js", "game/src/pitch-renderer.js",
    "game/src/hud-panels.js", "game/src/game.js",
    "screenshots/01-goal-cover.jpg", "screenshots/02-shot-rising.jpg",
    "screenshots/03-pass-press.jpg", "screenshots/04-fulltime.jpg",
    "shots.py", "push.py",
]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused")


def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("X-GitHub-Api-Version", "2022-11-28")
    if data is not None:
        req.add_header("Content-Type", "application/json")
    add_surrogate_to_request(req, CONNECTION, allowed_hosts=HOSTS)
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler(), NoRedirect()).open(req, timeout=45) as r:
            return r.status, read_json_response(r)
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode())
        except Exception:
            return e.code, {"message": f"HTTP {e.code}"}


def blob_sha(content: bytes) -> str:
    return hashlib.sha1(b"blob " + str(len(content)).encode() + b"\0" + content).hexdigest()


def remote_sha(path):
    status, payload = call("GET", f"/repos/{OWNER}/{REPO}/contents/{quote(path)}")
    if status == 200 and isinstance(payload, dict):
        return payload.get("sha")
    return None


def push_file(path):
    with open(os.path.join(ROOT, path), "rb") as f:
        content = f.read()
    want = blob_sha(content)
    for attempt in range(1, 11):
        try:
            have = remote_sha(path)
        except Exception:
            have = None
        if have == want:
            print(f"OK {path} (already landed)")
            return True
        body = {
            "message": f"LANELOCK: {path}",
            "content": base64.b64encode(content).decode(),
        }
        if have:
            body["sha"] = have
        try:
            status, payload = call("PUT", f"/repos/{OWNER}/{REPO}/contents/{quote(path)}", body)
            if status in (200, 201):
                print(f"UP {path} attempt {attempt}")
                return True
            print(f"retry {path} attempt {attempt}: HTTP {status}")
        except Exception as e:
            print(f"retry {path} attempt {attempt}: {type(e).__name__} (verifying next round)")
        time.sleep(6)
    print(f"FAIL {path}")
    return False


STALE = [
    "screenshots/01-match-live.jpg", "screenshots/03-fulltime-table.jpg",
    "screenshots/04-title.jpg",
]

def delete_file(path):
    have = remote_sha(path)
    if not have:
        print(f"OK {path} (already gone)")
        return True
    status, payload = call("DELETE", f"/repos/{OWNER}/{REPO}/contents/{quote(path)}",
                           {"message": f"LANELOCK: remove stale {path}", "sha": have})
    print(f"DEL {path}: HTTP {status}")
    return status == 200

def main():
    failed = [p for p in FILES if not push_file(p)]
    failed += [p for p in STALE if not delete_file(p)]
    status, payload = call("GET", f"/repos/{OWNER}/{REPO}/git/ref/heads/main")
    if status == 200:
        print("HEAD", payload["object"]["sha"])
    print("FAILED:", failed if failed else "none")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
