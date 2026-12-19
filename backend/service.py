"""咨询坐席与独立客户报告页。可选教练只接收四项分类。"""
from datetime import datetime, timedelta, timezone
import json
import os
import re
import time
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib import request
from urllib.parse import urlsplit

if __package__:
    from .reports import MAX_PDF, Reports
else:
    from reports import MAX_PDF, Reports

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://llm.markyin.com/v1"
FILES = {"index.html": "text/html", "style.css": "text/css",
         **{n + ".js": "application/javascript" for n in ("app", "ui", "records", "diagnosis", "proposal")}}
ROLES = ("老板", "CIO或CTO", "AI落地负责人", "部门负责人", "采购", "身份待确认")
LINES = ("购物中心", "电商", "灯具门店", "其他")
PROJECTS = ("老板助理", "销冠陪练", "业务交接")
OPTIONS = {
    "listen": "只讲清客户最关心的一步。没有明确的接收方式，不发送报告，也不主动回访。",
    "report": "按客户认可的方式提供诊断报告，先核对收件人。没有回访许可就等对方联系。",
    "stop": "尊重客户意愿，停止主动联系，不再追问其他方式。",
    "example": "先交付承诺的样张，按约定再问哪些地方和现场不同。让对方选择是否继续。",
    "follow": "回访时从上次提到的那件事聊起，请对方指出报告里最值得保留的一条建议。",
}
ALLOW = {"listen": ("listen",), "stop": ("stop",), "report": ("report",),
         "follow": ("example", "follow")}
LOCK = threading.Lock()
LAST = -10.0

def settings():
    src = Path(os.environ.get("SAIG_ENV_FILE", ROOT / ".env"))
    cfg = {}
    if src.is_file():
        for row in src.read_text(encoding="utf-8-sig").splitlines():
            name, _, val = row.partition("=")
            if name in ("SAIG_API_KEY", "SAIG_MODEL", "SAIG_BASE_URL"):
                cfg[name] = val.strip().strip("\"'")
    model = os.getenv("SAIG_MODEL") or cfg.get("SAIG_MODEL") or "qwen3.8-flash"
    if not re.fullmatch(r"[a-zA-Z0-9._-]{1,64}", model):
        raise ValueError("请检查模型标识")
    if (cfg.get("SAIG_BASE_URL") or BASE).rstrip("/") != BASE:
        raise ValueError("只支持赛事服务")
    return os.getenv("SAIG_API_KEY") or cfg.get("SAIG_API_KEY"), model

def validate(ctx):
    fields = {"role": len(ROLES), "industry": len(LINES), "priority": len(PROJECTS)}
    if type(ctx) is not dict or set(ctx) != set(fields) | {"condition"}:
        raise ValueError
    if any(type(ctx[k]) is not int or not 0 <= ctx[k] < n for k, n in fields.items()):
        raise ValueError
    if type(ctx["condition"]) is not str or ctx["condition"] not in ALLOW:
        raise ValueError
    return ALLOW[ctx["condition"]]

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def advise(ctx, allowed):
    global LAST
    key, model = settings()
    action = allowed[0]
    source = "固定边界"
    if len(allowed) > 1:
        source = "本机规则（未配置模型）"
        if key:
            with LOCK:
                if time.monotonic() - LAST < 2:
                    return {"source":"请求过快，沿用规则", "hint": OPTIONS[action]}
                LAST = time.monotonic()
            choices = {k: OPTIONS[k] for k in allowed}
            prompt = {"身份":ROLES[ctx["role"]], "行业":LINES[ctx["industry"]],
                      "参考方向":PROJECTS[ctx["priority"]], "联系许可":ctx["condition"], "可选":choices}
            data = {"model":model,"temperature":0,"max_tokens":80,"messages":[
                {"role":"system","content":"你是企业 AI 首次咨询的坐席教练。客户已经同意回访，请选一项有帮助的建议。只返回可选的英文键名。不输出其他内容。"},
                {"role":"user","content":json.dumps(prompt,ensure_ascii=False)}]}
            if model.startswith("qwen"):
                data["enable_thinking"] = False
            if model == "qwen3.8-flash":
                data["reasoning_effort"] = "none"
            req = request.Request(BASE+"/chat/completions",data=json.dumps(data).encode(),
                                  headers={"Content-Type":"application/json","Authorization":"Bearer "+key})
            try:
                with request.build_opener(NoRedirect()).open(req,timeout=9) as response:
                    raw = json.loads(response.read(65536))["choices"][0]["message"]["content"]
                pick = raw.strip().strip('"` .')
                if pick not in choices:
                    raise ValueError
                action, source = pick, "模型建议 " + model
            except (OSError, KeyError, ValueError, TypeError, IndexError, AttributeError):
                source = "模型未返回可用选择，使用本机规则"
    return {"source":source, "hint":OPTIONS[action]}

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def valid_host(self):
        return self.headers.get("Host") in ("127.0.0.1:"+str(self.server.server_port), "localhost:"+str(self.server.server_port))

    def reply(self, status, data, kind="application/json", filename=None):
        payload = data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind if filename else kind+"; charset=utf-8")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Permissions-Policy", "microphone=(), camera=(), geolocation=()")
        self.send_header("Content-Security-Policy", "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        self.send_header("Cache-Control", "private, no-store")
        if filename:
            self.send_header("Content-Disposition", 'attachment; filename="'+filename+'"')
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if not self.valid_host():
            return self.reply(403, {})
        path = urlsplit(self.path).path
        if path == "/api/health":
            return self.reply(200, {"app":"saig31", "storage":"IndexedDB"})
        name = "index.html" if path == "/" else path[1:]
        if name not in FILES:
            return self.reply(404, {})
        self.reply(200, (ROOT/"docs"/name).read_bytes(), FILES[name])

    def read_body(self, limit, kind):
        n = int(self.headers.get("Content-Length", "0"))
        if not 0 < n <= limit or self.headers.get_content_type() != kind:
            raise ValueError
        body = self.rfile.read(n)
        if len(body) != n:
            raise ValueError
        return body

    def do_POST(self):
        origin = self.server.origin or "http://" + self.headers.get("Host", "")
        if not self.valid_host() or self.headers.get("Origin") != origin:
            return self.reply(403, {})
        try:
            if self.path == "/api/reports":
                data = self.read_body(MAX_PDF, "application/pdf")
                code = self.headers.get("X-Client-Code", "")
                return self.reply(201, self.server.reports.issue(code, data, self.server.customer))
            if self.path == "/api/reports/revoke":
                spec = json.loads(self.read_body(512, "application/json"))
                if not isinstance(spec, dict) or set(spec) != {"url","manage"} or not all(isinstance(v, str) for v in spec.values()):
                    raise ValueError
                if not spec["url"].startswith(self.server.customer+"/r/"):
                    raise ValueError
                self.server.reports.revoke(spec["url"][len(self.server.customer):], spec["manage"])
                return self.reply(200, {"revoked": True})
            if self.path != "/api/coach":
                return self.reply(404, {})
            ctx = json.loads(self.read_body(240, "application/json"))
            allowed = validate(ctx)
        except (ValueError, TypeError):
            return self.reply(400, {"error":"请求格式有误"})
        except OSError:
            return self.reply(503, {"error":"报告存储暂不可用"})
        self.reply(200, advise(ctx, allowed))


class Customer(Handler):
    def do_POST(self):
        self.reply(404, {})

    def do_GET(self):
        if not self.valid_host():
            return self.reply(403, {})
        if self.path in ("/style.css", "/ui.js"):
            return super().do_GET()
        try:
            report = self.server.reports.read(self.path)
        except OSError:
            return self.reply(503, {})
        if not report:
            return self.reply(404, "链接无效、已撤销或已过期。请联系为您提供报告的顾问。".encode(), "text/plain")
        code, end, pdf = report
        if pdf is not None:
            return self.reply(200, pdf, "application/pdf", "AI-report-"+code+".pdf")
        expires = datetime.fromtimestamp(end, timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M")
        page = (ROOT/"docs/customer.html").read_text(encoding="utf-8")
        body = page.replace("{{EXPIRY}}", expires).replace("{{CODE}}", code)
        body = body.replace("{{BASE}}", self.server.prefix).replace("{{PATH}}", self.server.prefix + self.path)
        self.reply(200, body.encode(), "text/html")


def servers(port, customer_port, reports, public_url=""):
    # The proxy strips the order prefix. Only server configuration supplies public URLs.
    public_url = public_url.rstrip("/")
    if public_url and not re.fullmatch(r"https://[a-zA-Z0-9.-]+(?::[0-9]+)?(?:/[A-Za-z0-9_-]+)*", public_url):
        raise ValueError("公网入口须为 HTTPS 网址，可含部署路径")
    site = urlsplit(public_url)
    private = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    try:
        public = ThreadingHTTPServer(("127.0.0.1", customer_port), Customer)
    except OSError:
        private.server_close()
        raise
    private.reports = public.reports = reports
    private.origin = f"https://{site.netloc}" if public_url else ""
    private.customer = public_url or f"http://127.0.0.1:{public.server_port}"
    public.prefix = site.path
    return private, public


if __name__ == "__main__":
    key, model = settings()
    port = int(os.environ.get("PORT", "8831"))
    server, customer = servers(port, port+100, Reports(), os.getenv("SAIG_PUBLIC_URL", ""))
    print("企业 AI 诊断官 · 首次来电坐席 · http://127.0.0.1:%s/ · IndexedDB · %s" %
          (server.server_port, model if key else "本机规则"), flush=True)
    threading.Thread(target=customer.serve_forever, daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        customer.shutdown()
        server.server_close()
        customer.server_close()
