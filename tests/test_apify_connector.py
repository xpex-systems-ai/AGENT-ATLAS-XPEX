import importlib.util
import json
from pathlib import Path
import unittest
import urllib.error
import urllib.parse

path=Path(__file__).resolve().parents[1]/"integrations/apify/catalog.py"
spec=importlib.util.spec_from_file_location("atlas_apify",path)
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)

class Headers:
    def get_content_type(self): return "application/json"

class Response:
    status=200
    headers=Headers()
    def __init__(self,url,body):self.url=url;self.body=body
    def geturl(self):return self.url
    def read(self,n):return self.body[:n]
    def __enter__(self):return self
    def __exit__(self,*args):pass

class Opener:
    def __init__(self,body=None,error=None,url=None):
        self.body=body;self.error=error;self.url=url;self.last=None
    def open(self,request,timeout):
        self.last=request
        if self.error:raise self.error
        return Response(self.url or request.full_url,self.body)

class Tests(unittest.TestCase):
    def test_safe_default_url(self):
        p=urllib.parse.urlsplit(mod.build_url())
        self.assertEqual((p.scheme,p.netloc,p.path),("https","api.apify.com","/v2/store"))
        self.assertEqual(urllib.parse.parse_qs(p.query),{"limit":["3"],"username":["apify"],"responseFormat":["agent"]})
    def test_limit_validation(self):
        for x in (0,11,-1,True,1.0,"3"):
            with self.assertRaises(ValueError):mod.build_url(x)
    def test_encoded_public_search(self):
        q=urllib.parse.parse_qs(urllib.parse.urlsplit(mod.build_url(search="MCP & validation")).query)
        self.assertEqual(q["search"],["MCP & validation"])
    def test_invalid_username(self):
        with self.assertRaises(ValueError):mod.build_url(username="https://elsewhere.example")
    def test_bad_search(self):
        for x in ("","a"*81,"a\nb"):
            with self.assertRaises(ValueError):mod.build_url(search=x)
    def test_no_network_fixture(self):
        x=mod.discover()
        self.assertEqual(x["source_mode"],"synthetic_fixture")
        self.assertEqual(x["actor_execution"],"DISABLED")
        self.assertEqual(x["count"],2)
        self.assertTrue(all(y["username"]=="synthetic-fixture" for y in x["items"]))
    def test_request_is_get_without_auth(self):
        o=Opener(mod.FIXTURE.read_bytes());u=mod.build_url()
        self.assertEqual(mod.request_store(u,o),o.body)
        self.assertEqual(o.last.method,"GET");self.assertFalse(o.last.has_header("Authorization"))
        self.assertEqual(o.last.get_header("X-apify-integration-platform"),"agent-atlas")
    def test_block_arbitrary_host_and_methods(self):
        for u in ("https://example.org/v2/store","https://api.apify.com/v2/acts/xyz/runs","https://api.apify.com/v2/store?token=secret","http://api.apify.com/v2/store"):
            with self.assertRaises(mod.CatalogError):mod.request_store(u,Opener(b"{}"))
    def test_reject_unbounded_and_duplicate_query(self):
        for q in ("limit=1000&responseFormat=agent","limit=2&limit=3&responseFormat=agent","limit=1&responseFormat=full"):
            with self.assertRaises(mod.CatalogError):mod.request_store(mod.ENDPOINT+"?"+q,Opener(b"{}"))
    def test_synthetic_has_no_fake_public_url(self):
        self.assertTrue(all(a["store_url"] is None for a in mod.discover()["items"]))
    def test_redirect_blocked(self):
        with self.assertRaises(mod.CatalogError) as e:mod.request_store(mod.build_url(),Opener(b"{}",url="https://elsewhere.example"))
        self.assertEqual(e.exception.kind,"redirect_blocked")
    def test_auth_and_rate_limits(self):
        for code,kind in ((401,"authentication_required"),(403,"access_denied"),(429,"rate_limited")):
            err=urllib.error.HTTPError(mod.ENDPOINT,code,"",{},None)
            with self.assertRaises(mod.CatalogError) as e:mod.request_store(mod.build_url(),Opener(error=err))
            self.assertEqual(e.exception.kind,kind)
    def test_network_failure_is_not_success(self):
        with self.assertRaises(mod.CatalogError) as e:mod.request_store(mod.build_url(),Opener(error=TimeoutError()))
        self.assertEqual(e.exception.kind,"network_unavailable")
    def test_bounded_response(self):
        with self.assertRaises(mod.CatalogError):mod.request_store(mod.build_url(),Opener(b"x"*(mod.MAX_BYTES+1)))
    def test_reject_response_shape(self):
        for v in (b"not json",b"{}",b'{"data":{"total":0,"count":1,"items":[]}}'):
            with self.assertRaises(mod.CatalogError):mod.parse_store(v)
    def test_malicious_actor_identity(self):
        p=json.loads(mod.FIXTURE.read_bytes());p["data"]["items"][0]["username"]="../../evil"
        with self.assertRaises(mod.CatalogError):mod.parse_store(json.dumps(p).encode())
    def test_duplicate_ids(self):
        p=json.loads(mod.FIXTURE.read_bytes());p["data"]["items"][1]["id"]=p["data"]["items"][0]["id"]
        with self.assertRaises(mod.CatalogError):mod.parse_store(json.dumps(p).encode())
    def test_identity_links_not_external_payload(self):
        p=json.loads(mod.FIXTURE.read_bytes());p["data"]["items"][0]["url"]="https://bad.example"
        data=mod.parse_store(json.dumps(p).encode());self.assertEqual(data["items"][0]["store_url"],"https://apify.com/synthetic-fixture/demo-json-validation")
        self.assertNotIn("url",data["items"][0])
    def test_fixture_does_not_claim_real_results(self):
        with self.assertRaises(ValueError):mod.discover(search="real",live=False)
    def test_no_paid_operation_switch(self):
        self.assertNotIn("run",mod.build_url())
        x=mod.discover();self.assertEqual(x["billing_action"],"NONE")

if __name__=="__main__":unittest.main(verbosity=2)
