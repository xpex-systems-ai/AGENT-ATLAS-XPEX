#!/usr/bin/env python3
"""Read-only Apify Store discovery. No accounts, runs, storage or payment endpoints."""
from __future__ import annotations
import argparse
import datetime
import hashlib
import json
from pathlib import Path
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

ENDPOINT = "https://api.apify.com/v2/store"
PLATFORM = "agent-atlas"
MAX_ITEMS = 10
MAX_BYTES = 256_000
SLUG = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$")
ACTOR_ID = re.compile(r"^[A-Za-z0-9]{1,80}$")
FIXTURE = Path(__file__).with_name("fixtures") / "store.synthetic.json"

class CatalogError(Exception):
    def __init__(self, kind, status=None):
        super().__init__(kind)
        self.kind = kind
        self.status = status

class DenyRedirect(urllib.request.HTTPRedirectHandler):
    """A discovery request is never redirected to another URL."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise CatalogError("redirect_blocked", code)

def build_url(limit=3, search=None, username="apify"):
    if type(limit) is not int or not 1 <= limit <= MAX_ITEMS:
        raise ValueError("limit must be an integer between 1 and 10")
    if username is not None and (not isinstance(username,str) or not SLUG.fullmatch(username)):
        raise ValueError("invalid public actor username")
    if search is not None:
        if not isinstance(search, str) or not 1 <= len(search) <= 80 or any(ord(c) < 32 or ord(c) == 127 for c in search):
            raise ValueError("search must be public text containing 1-80 printable characters")
    query = {"limit": limit, "responseFormat": "agent"}
    if username:
        query["username"] = username
    if search:
        query["search"] = search
    return ENDPOINT + "?" + urllib.parse.urlencode(query)

def request_store(url, opener=None, timeout=8):
    p = urllib.parse.urlsplit(url)
    if (p.scheme != "https" or p.netloc != "api.apify.com" or p.path != "/v2/store" or p.fragment):
        raise CatalogError("endpoint_not_allowed")
    try:
        query = urllib.parse.parse_qs(p.query, strict_parsing=True, keep_blank_values=True)
        if not set(query) <= {"limit", "username", "search", "responseFormat"} or any(len(v) != 1 for v in query.values()) or query.get("responseFormat") != ["agent"]:
            raise ValueError
        limit_raw = query.get("limit", [""])[0]
        if not limit_raw.isdecimal():
            raise ValueError
        build_url(int(limit_raw), query.get("search", [None])[0], query.get("username", [None])[0])
    except ValueError:
        raise CatalogError("query_not_allowed") from None
    request = urllib.request.Request(url, method="GET", headers={
        "Accept": "application/json",
        "User-Agent": "XPeX-Agent-Atlas-Discovery/0.1",
        "x-apify-integration-platform": PLATFORM,
    })
    assert request.get_method() == "GET" and not request.has_header("Authorization")
    opener = opener or urllib.request.build_opener(DenyRedirect())
    try:
        with opener.open(request, timeout=timeout) as response:
            if response.status != 200:
                raise CatalogError("http_error", response.status)
            if response.geturl() != url:
                raise CatalogError("redirect_blocked")
            if response.headers.get_content_type() != "application/json":
                raise CatalogError("unexpected_content_type")
            data = response.read(MAX_BYTES + 1)
            if len(data) > MAX_BYTES:
                raise CatalogError("response_too_large")
            return data
    except urllib.error.HTTPError as exc:
        raise CatalogError({401:"authentication_required",403:"access_denied",429:"rate_limited"}.get(exc.code,"http_error"), exc.code) from None
    except (urllib.error.URLError, TimeoutError, OSError):
        raise CatalogError("network_unavailable") from None

def clean_text(value, maximum):
    if not isinstance(value, str):
        return ""
    return "".join(c for c in value if ord(c) >= 32 and ord(c) != 127)[:maximum].strip()

def parse_store(raw, *, limit=3):
    if type(limit) is not int or not 1 <= limit <= MAX_ITEMS:
        raise ValueError("invalid limit")
    if len(raw) > MAX_BYTES:
        raise CatalogError("response_too_large")
    try:
        payload = json.loads(raw)
        if not isinstance(payload, dict) or not isinstance(payload.get("data"), dict):
            raise TypeError
        data = payload["data"]
        items = data.get("items")
        if not isinstance(items, list) or len(items) > limit:
            raise TypeError
        total = data.get("total")
        count = data.get("count")
        if type(total) is not int or total < 0 or type(count) is not int or count != len(items) or total < count:
            raise TypeError
        result = []
        seen = set()
        for actor in items:
            if not isinstance(actor, dict):
                raise TypeError
            aid, name, owner = actor.get("id"), actor.get("name"), actor.get("username")
            if not all(isinstance(x,str) for x in (aid,name,owner)) or not ACTOR_ID.fullmatch(aid) or not SLUG.fullmatch(name) or not SLUG.fullmatch(owner) or aid in seen:
                raise TypeError
            seen.add(aid)
            result.append({"id":aid,"name":name,"username":owner,"title":clean_text(actor.get("title"),160),
                           "store_url":"https://apify.com/"+owner+"/"+name})
        return {"total":total,"count":count,"items":result}
    except (ValueError, TypeError, KeyError, UnicodeDecodeError):
        raise CatalogError("invalid_response") from None

def discover(*, limit=3, search=None, username="apify", live=False, opener=None):
    url = build_url(limit,search,username)
    if live:
        raw = request_store(url,opener)
    else:
        if limit != 3 or search is not None or username != "apify":
            raise ValueError("synthetic fixture supports only default parameters")
        raw = FIXTURE.read_bytes()
    output = parse_store(raw,limit=limit)
    if not live:
        for item in output["items"]:
            item["store_url"] = None  # Synthetic actors are not real store listings.
    return {"source_mode":"live_read_only" if live else "synthetic_fixture",
            "observed_at":datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "source":ENDPOINT if live else "fixtures/store.synthetic.json",
            "response_sha256":hashlib.sha256(raw).hexdigest(),
            "actor_execution":"DISABLED","billing_action":"NONE",**output}

def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live",action="store_true",help="explicitly request public metadata; no actor execution")
    parser.add_argument("--limit",type=int,default=3)
    parser.add_argument("--search",help="public search term only; no private text")
    parser.add_argument("--username",default="apify")
    args=parser.parse_args(argv)
    try:
        result=discover(limit=args.limit, search=args.search, username=args.username, live=args.live)
        print(json.dumps(result,indent=2,ensure_ascii=False));return 0
    except (CatalogError,ValueError) as exc:
        kind=exc.kind if isinstance(exc,CatalogError) else "invalid_input"
        print(json.dumps({"status":"blocked","source_mode":"live_read_only" if args.live else "synthetic_fixture","reason":kind,"http_status":getattr(exc,"status",None),"actor_execution":"DISABLED","billing_action":"NONE"}),file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
