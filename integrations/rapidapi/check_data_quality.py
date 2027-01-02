"""Opt-in synthetic checks for the private RapidAPI Data Quality integration."""
import argparse
import json
import os
import re
import urllib.request

ROUTES = {
    "json": ("/v1/json/validate", {"payloadJson": '{"id":1}', "schema": {"type": "object", "required": ["id"]}}, "valid"),
    "csv": ("/v1/csv/audit", {"csv": "id,city\n1,Brasilia\n2,Goiania"}, "qualityPass"),
}
HOST_PATTERN = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,62})\.p\.rapidapi\.com")

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def build_request(host, key, kind):
    if not isinstance(host, str) or not HOST_PATTERN.fullmatch(host):
        raise ValueError("Use only the verified RapidAPI marketplace host")
    if not isinstance(key, str) or not key or any(c in key for c in "\r\n"):
        raise ValueError("A local RapidAPI API key is required")
    if kind not in ROUTES:
        raise ValueError("Unsupported route")
    path, body, _ = ROUTES[kind]
    return urllib.request.Request(
        "https://" + host + path, data=json.dumps(body).encode("utf-8"), method="POST",
        headers={"Content-Type": "application/json", "X-RapidAPI-Key": key, "X-RapidAPI-Host": host}
    )

def check_response(kind, status, body):
    if status != 200 or len(body) > 65536:
        return False
    try:
        value = json.loads(body)
    except (ValueError, UnicodeError):
        return False
    return isinstance(value, dict) and value.get(ROUTES[kind][2]) is True

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="Explicitly allow two synthetic API requests")
    args = parser.parse_args()
    if not args.live:
        print("Dry run: no network calls. Use --live only with an approved free, hard-limited plan.")
        return 0
    host = os.environ.get("XPEX_RAPIDAPI_HOST", "")
    key = os.environ.get("X_RAPIDAPI_KEY", "")
    try:
        opener = urllib.request.build_opener(NoRedirect())
        for kind in ROUTES:
            req = build_request(host, key, kind)
            with opener.open(req, timeout=15) as resp:
                if not check_response(kind, resp.status, resp.read(65537)):
                    print(kind + ": failed")
                    return 1
            print(kind + ": passed")
    except (OSError, ValueError):
        print("Live check failed; inspect status in RapidAPI Studio. No credentials or response contents logged.")
        return 1
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
