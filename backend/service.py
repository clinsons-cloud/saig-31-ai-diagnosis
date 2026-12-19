"""本机销售辅助。仅接收分类编号，不接收访谈正文或附件。"""
import json
import os
import re
import time
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib import request
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://llm.markyin.com/v1"
FILES = {"index.html": "text/html", "style.css": "text/css",
         **{n + ".js": "application/javascript" for n in ("app", "records", "diagnosis", "proposal")}}
ROLES = ("老板", "CIO或CTO", "AI落地负责人", "部门负责人", "采购", "身份待确认")
LINES = ("购物中心", "电商", "灯具门店", "其他")
PROJECTS = ("老板助理", "销冠陪练", "业务交接")
OPTIONS = {
    "fact": "请用一条获准记录核实最近一次卡点，把原话与销售推断分开。",
    "sign": "先把单项范围、费用上限与验收人写清，有权人确认后再按正式订单登记。",
    "demo": "先约一次同业看样，用虚构材料对照真实验收条件。",
    "group": "组织一次老板、业务与技术共同看样，确定唯一接手人和可用权限。",
    "limit": "先用现有表单试一笔，资料与费用条件核清前暂停付费实施。",
    "stop": "尊重客户决定，停止主动联络，不记作签单。",
    "test": "让另一位同事独立复现，记录缺项，按这次反馈迭代。",
}
ALLOW = {"noData": ("demo",), "stop": ("stop",), "budget": ("limit",),
         "authorized": ("fact", "sign", "test", "demo"), "review": ("group", "test", "demo", "fact")}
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
        action = "group" if ctx["condition"] == "review" else "fact"
        source = "本机规则（未配置模型）"
        if key:
            with LOCK:
                if time.monotonic() - LAST < 2:
                    return {"source":"请求过快，沿用规则", "hint": OPTIONS[action]}
                LAST = time.monotonic()
            choices = {k: OPTIONS[k] for k in allowed}
            prompt = {"身份":ROLES[ctx["role"]], "行业":LINES[ctx["industry"]],
                      "首项":PROJECTS[ctx["priority"]], "决策条件":ctx["condition"], "可选":choices}
            data = {"model":model,"temperature":0,"max_tokens":80,"messages":[
                {"role":"system","content":"你是企业软件销售教练。选择现在最合适的一个动作，采购优先看样，技术先争取业务参与。只返回可选的英文键名。不输出其他内容。"},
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
    def log_message(self,*args):
        pass

    def valid_host(self):
        return self.headers.get("Host") in ("127.0.0.1:"+str(self.server.server_port),"localhost:"+str(self.server.server_port))

    def reply(self,status,data,kind="application/json"):
        payload = data if type(data) is bytes else json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type",kind+"; charset=utf-8")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("X-Frame-Options","DENY")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length",str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if not self.valid_host():
            return self.reply(403,{})
        path = urlsplit(self.path).path
        if path == "/api/health":
            return self.reply(200,{"app":"saig31","storage":"IndexedDB"})
        name = "index.html" if path == "/" else path[1:]
        if name not in FILES:
            return self.reply(404,{})
        if name == "index.html":
            print("GET / 200 · 访谈工作台",flush=True)
        self.reply(200,(ROOT/"docs"/name).read_bytes(),FILES[name])

    def do_POST(self):
        if not self.valid_host() or self.headers.get("Origin") != "http://"+self.headers["Host"] or self.path!="/api/coach":
            return self.reply(403,{})
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if not 0<n<=240 or self.headers.get_content_type()!="application/json":
                raise ValueError
            ctx = json.loads(self.rfile.read(n))
            allowed = validate(ctx)
        except (ValueError,TypeError):
            return self.reply(400,{"error":"只接受四个分类字段"})
        result = advise(ctx,allowed)
        print("POST /api/coach 200 · "+result["source"],flush=True)
        self.reply(200,result)

if __name__=="__main__":
    key, model = settings()
    server=ThreadingHTTPServer(("127.0.0.1",int(os.environ.get("PORT","8831"))),Handler)
    print("企业 AI 诊断官 · 专家销售工作台 · http://127.0.0.1:%s/ · IndexedDB · %s"%
          (server.server_port,model if key else "本机规则"),flush=True)
    server.serve_forever()
