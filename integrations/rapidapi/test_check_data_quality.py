import unittest
import json
from check_data_quality import build_request, check_response, NoRedirect

class TestIntegration(unittest.TestCase):
    def test_json_request(self):
        r=build_request("verified-host.p.rapidapi.com","synthetic-key","json")
        self.assertEqual(r.full_url,"https://verified-host.p.rapidapi.com/v1/json/validate")
        self.assertEqual(json.loads(r.data)["payloadJson"],'{"id":1}')
        self.assertEqual(r.get_method(),"POST")
    def test_csv_request(self):
        r=build_request("verified-host.p.rapidapi.com","synthetic-key","csv")
        self.assertTrue(r.full_url.endswith("/v1/csv/audit"))
        self.assertIn("Brasilia",json.loads(r.data)["csv"])
    def test_disallow_arbitrary_host(self):
        for host in ["example.com","verified-host.p.rapidapi.com.evil.test","https://verified-host.p.rapidapi.com","verified-host.p.rapidapi.com/other","verified-host.p.rapidapi.com:443"]:
            with self.assertRaises(ValueError):
                build_request(host,"synthetic-key","json")
    def test_missing_key(self):
        for key in ["","bad\nkey"]:
            with self.assertRaises(ValueError):
                build_request("verified-host.p.rapidapi.com",key,"json")
    def test_response(self):
        self.assertTrue(check_response("json",200,b'{"valid":true}'))
        self.assertTrue(check_response("csv",200,b'{"qualityPass":true}'))
        self.assertFalse(check_response("json",503,b'{"valid":true}'))
        self.assertFalse(check_response("csv",200,b'{"qualityPass":false}'))
        self.assertFalse(check_response("json",200,b'not json'))
    def test_redirect_blocked(self):
        self.assertIsNone(NoRedirect().redirect_request(None,None,302,"",{},"https://example.com"))

if __name__=="__main__":
    unittest.main()
