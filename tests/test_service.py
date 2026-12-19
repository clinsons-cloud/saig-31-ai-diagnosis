import json
import tempfile
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit

from backend.reports import LIFETIME, Reports
from backend.service import advise, servers, validate


class SalesAdvice(unittest.TestCase):
    def setUp(self):
        self.ctx = dict(role=1, industry=2, priority=0, condition="report")

    def test_no_free_text(self):
        for delta in ({"notes": "test"}, {"role": True}, {"industry": -1},
                      {"condition": "unknown"}, {"priority": 3}, {"role": "0"}):
            with self.assertRaises(ValueError):
                validate(dict(self.ctx, **delta))

    def test_consent(self):
        for cond, word in (("listen", "不发送"), ("stop", "停止"), ("report", "等对方联系")):
            ctx = dict(self.ctx, condition=cond)
            with patch("backend.service.settings", return_value=(None, "test")):
                out = advise(ctx, validate(ctx))
            self.assertIn(word, out["hint"])
            self.assertEqual(out["source"], "固定边界")


class CustomerReports(unittest.TestCase):
    pdf = b"%PDF-1.4\n% generated for a local test\n%%EOF\n"
    code = "C1234ABCD"

    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.folder = Path(root.name) / "reports"
        self.private, self.customer = servers(0, 0, Reports(self.folder))
        for s in [self.private, self.customer]:
            thread = threading.Thread(target=s.serve_forever, args=(0.03,), daemon=True)
            thread.start()
            self.addCleanup(s.server_close)
            self.addCleanup(s.shutdown)
        self.origin = f"http://127.0.0.1:{self.private.server_port}"

    def request(self, server, path, body=None, kind="application/json", **headers):
        conn = HTTPConnection("127.0.0.1", server.server_port, timeout=3)
        try:
            base = {"Origin": self.origin, "Content-Type": kind}
            conn.request("GET" if body is None else "POST", path, body, {**base, **headers})
            resp = conn.getresponse()
            return resp.status, resp.read(), resp.headers
        finally:
            conn.close()

    def issue(self, **kw):
        code, payload, _ = self.request(self.private, "/api/reports", self.pdf, "application/pdf",
                                        **{"X-Client-Code": self.code, **kw})
        self.assertEqual(201, code)
        return json.loads(payload)

    def test_link_separation_and_revocation(self):
        share = self.issue()
        path = urlsplit(share["url"]).path
        self.assertEqual(set(share), {"url", "manage", "expires"})
        self.assertNotIn(share["manage"], share["url"])
        self.assertTrue(share["url"].startswith(self.private.customer+"/r/"+self.code+"/"))
        self.assertEqual(len(list(self.folder.iterdir())), 1)
        stored = next(self.folder.iterdir())
        self.assertEqual(self.folder.stat().st_mode & 0o777, 0o700)
        self.assertEqual(stored.stat().st_mode & 0o777, 0o600)
        self.assertEqual(stored.read_bytes(), self.pdf)
        self.assertNotIn(share["manage"], stored.name)
        self.assertNotIn(path.split("/")[-1], stored.name)
        self.customer.reports = Reports(self.folder)
        ok, html, headers = self.request(self.customer, path)
        self.assertEqual(ok, 200)
        self.assertNotIn(share["manage"].encode(), html)
        self.assertNotIn(b"app.js", html)
        self.assertIn(b"/download", html)
        self.assertIn("no-store", headers["Cache-Control"])
        self.assertEqual(headers["Referrer-Policy"], "no-referrer")
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        status, pdf, headers = self.request(self.customer, path+"/download")
        self.assertEqual((status, pdf), (200, self.pdf))
        self.assertIn("attachment", headers["Content-Disposition"])
        self.assertEqual(self.request(self.private, path)[0], 404)
        for url in ("/", "/api/health", "/index.html", "/records.js", "/.env", "/app.js", path+"/other",
                    path.replace(self.code,"C1234AAAA")):
            self.assertEqual(self.request(self.customer, url)[0], 404)
        api = "/api/reports/revoke"
        spec = dict(url=share["url"], manage=share["manage"])
        self.assertEqual(self.request(self.customer, api, json.dumps(spec))[0], 404)
        other = dict(spec, manage="A"*32)
        self.assertEqual(self.request(self.private, api, json.dumps(other))[0], 400)
        self.assertEqual(self.request(self.customer, path)[0], 200)
        self.assertEqual(self.request(self.private, api, json.dumps(spec))[0], 200)
        self.assertEqual(self.request(self.customer, path)[0], 404)
        self.assertEqual(self.request(self.customer, path+"/download")[0], 404)
        self.assertFalse(stored.exists())

    def test_https_deployment(self):
        base = "https://saig.lantian.online/31"
        staff, client = servers(0, 0, Reports(self.folder), public_url=base)
        for server in (staff, client):
            threading.Thread(target=server.serve_forever, args=(0.03,), daemon=True).start()
            self.addCleanup(server.server_close)
            self.addCleanup(server.shutdown)
        headers = {"Origin": "https://saig.lantian.online", "X-Client-Code": self.code}
        code, data, _ = self.request(staff, "/api/reports", self.pdf, "application/pdf", **headers)
        self.assertEqual(code, 201)
        share = json.loads(data)
        self.assertTrue(share["url"].startswith(base + "/r/" + self.code + "/"))
        relative = share["url"][len(base):]
        status, html, _ = self.request(client, relative)
        self.assertEqual(status, 200)
        self.assertIn(b'href="/31/style.css"', html)
        self.assertIn(b'src="/31/ui.js"', html)
        self.assertIn(('/31' + relative + '/download').encode(), html)
        self.assertEqual(self.request(client, relative + "/download")[1], self.pdf)
        payload = json.dumps({"url": share["url"], "manage": share["manage"]})
        self.assertEqual(self.request(staff, "/api/reports/revoke", payload)[0], 403)
        status, _, _ = self.request(staff, "/api/reports/revoke", payload, **headers)
        self.assertEqual(status, 200)
        self.assertEqual(self.request(client, relative)[0], 404)

    def test_expiry(self):
        now = 1800000000
        with patch("backend.reports.time.time", return_value=now):
            share = self.issue()
        self.assertEqual(share["expires"], (now+LIFETIME)*1000)
        path = urlsplit(share["url"]).path
        with patch("backend.reports.time.time", return_value=now+7*86400-1):
            self.assertEqual(self.request(self.customer, path)[0], 200)
        with patch("backend.reports.time.time", return_value=now+7*86400):
            self.assertEqual(self.request(self.customer, path+"/download")[0], 404)
            self.assertEqual(self.request(self.customer, path)[0], 404)
            self.assertFalse(list(self.folder.iterdir()))

    def test_bad_input(self):
        url = "/api/reports"
        self.assertEqual(self.request(self.private, url, self.pdf, "application/pdf", Origin=self.private.customer)[0], 403)
        self.assertEqual(self.request(self.private, url, self.pdf, Host="unknown")[0], 403)
        self.assertEqual(self.request(self.private, url, self.pdf, "application/pdf")[0], 400)
        self.assertEqual(self.request(self.private, url, b"{}", "application/json")[0], 400)
        self.assertEqual(self.request(self.private, url, b"x", "application/pdf", **{"X-Client-Code": self.code})[0], 400)
        self.assertFalse(self.folder.exists())


if __name__ == "__main__":
    unittest.main()
