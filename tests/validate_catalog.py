#!/usr/bin/env python3
"""Offline Atlas release preflight. No platform, network, credential or payment actions."""
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit
import hashlib, json, re, shutil, subprocess, sys, tempfile, unittest

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "public-catalog"

def load_registry():
    return json.loads((SITE / "registry.json").read_text(encoding="utf-8"))

def load_brands():
    raw = (SITE / "brand.js").read_text(encoding="utf-8")
    brand, partners = raw.split(";window.ATLAS_PARTNERS=", 1)
    return json.loads(brand.split("=", 1)[1]), json.loads(partners.rstrip(";"))

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def relative_asset(url):
    assert url.startswith("/assets/"), url
    p = (SITE / url.lstrip("/")).resolve()
    assert p.is_relative_to(SITE.resolve()), url
    return p

class AtlasRelease(unittest.TestCase):
    def setUp(self):
        self.registry = load_registry()
        self.rows = self.registry["entries"]
        self.brands, self.partners = load_brands()

    def test_registry_integrity(self):
        self.assertEqual(len(self.rows), 168)
        self.assertEqual(len({x["name"] for x in self.rows}), 168)
        self.assertEqual(len({x["url"] for x in self.rows}), 168)
        self.assertEqual(len({x["category"] for x in self.rows}), 12)
        for row in self.rows:
            self.assertTrue({"name", "category", "description", "url", "status", "integration", "funding"} <= row.keys())
            self.assertIn(urlsplit(row["url"]).scheme, ("http", "https"))
            self.assertEqual(row["integration"], "NOT_VERIFIED")
            self.assertEqual(row["funding"], "NOT_VERIFIED")

    def test_public_data_consistency(self):
        self.assertEqual(set(self.brands), {r["name"] for r in self.rows})
        self.assertNotIn("asset", self.brands["OpenAI"])
        self.assertEqual(self.brands["OpenAI"]["status"], "PERMISSION_REQUIRED")
        self.assertEqual(self.partners["Apify"]["program"], "https://apify.com/partners/join")
        index = (SITE / "index.html").read_text(encoding="utf-8")
        marker = "const rows="
        self.assertIn(marker, index)
        embedded, _ = json.JSONDecoder().raw_decode(index.split(marker, 1)[1])
        self.assertEqual(embedded, self.rows)

    def test_all_covers(self):
        covers = [relative_asset(x["cover"]) for x in self.brands.values()]
        self.assertEqual(len(covers), 168)
        self.assertEqual(len(set(covers)), 168)
        self.assertEqual(len({sha(p) for p in covers}), 168)
        for p in covers:
            self.assertTrue(p.is_file())
            self.assertIn('viewBox="0 0 640 360"', p.read_text(encoding="utf-8"))

    def test_brand_states_and_assets(self):
        counts = Counter(v["status"] for v in self.brands.values())
        manifest = json.loads((ROOT / "docs" / "release-manifest.json").read_text())
        self.assertEqual(counts, manifest["brand_counts"])
        self.assertEqual(sum(bool(v.get("asset")) for v in self.brands.values()), manifest["visual_assets"])
        for name, brand in self.brands.items():
            if brand.get("asset"):
                self.assertTrue(relative_asset(brand["asset"]).is_file(), name)
                self.assertTrue(brand.get("source"), name)
            else:
                self.assertIn(brand["status"], {"PENDING", "PERMISSION_REQUIRED"})

    def test_partner_hub_contract(self):
        hub = (SITE / "partners.html").read_text(encoding="utf-8")
        for token in ("data-lang=\"pt\"", "data-lang=\"en\"", 'data-type="technical"', 'data-type="sponsored"', 'data-type="strategic"', 'data-type="editorial"', "https://xpex-smartbio.onrender.com/", "https://xpex-systems-ai.vercel.app/"):
            self.assertIn(token, hub)
        self.assertIn("mailto:xpex.contato@proton.me", hub)
        self.assertIn("/partners.html?platform=", (SITE / "platform.html").read_text())
        self.assertIn('href="/partners.html"', (SITE / "index.html").read_text())

    def test_no_server_credentials_or_secrets(self):
        for path in SITE.rglob("*"):
            if path.is_file():
                self.assertFalse(path.name.startswith(".env"))
                self.assertNotIn(path.suffix, {".pem", ".key", ".p12"})
                if path.suffix in {".html", ".js", ".json"}:
                    raw = path.read_text(encoding="utf-8")
                    self.assertNotRegex(raw, r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|sk-[A-Za-z0-9_-]{35,}|gh[pousr]_[A-Za-z0-9]{30,}")

    def test_exact_release_manifest(self):
        manifest = json.loads((ROOT / "docs" / "release-manifest.json").read_text())
        actual = {str(p.relative_to(SITE)): sha(p) for p in SITE.rglob("*") if p.is_file()}
        self.assertEqual(actual, manifest["files"])
        self.assertEqual(len(actual), manifest["file_count"])

    @unittest.skipUnless(shutil.which("node"), "Node.js not installed")
    def test_javascript_syntax(self):
        subprocess.run(["node", "--check", str(SITE / "brand.js")], check=True, capture_output=True)
        with tempfile.TemporaryDirectory() as tmp:
            for name in ("index", "platform", "partners"):
                raw = (SITE / f"{name}.html").read_text(encoding="utf-8")
                js = "\n".join(re.findall(r"<script(?:\s[^>]*)?>(.*?)</script>", raw, re.S))
                p = Path(tmp) / f"{name}.js"; p.write_text(js)
                subprocess.run(["node", "--check", str(p)], check=True, capture_output=True)

if __name__ == "__main__":
    unittest.main(verbosity=2)
