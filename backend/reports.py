"""本机客户报告。只存 PDF，文件名保留到期时间和随机访问码的摘要。"""
import hashlib
import os
import re
import secrets
import threading
import time
from pathlib import Path

LIFETIME = 7 * 24 * 60 * 60
MAX_PDF = 8 * 1024 * 1024
CODE = re.compile(r"C[A-F0-9]{8}")
PATH = re.compile(r"/r/(C[A-F0-9]{8})/([a-zA-Z0-9_-]{32})(/download)?")
MANAGED = re.compile(r"([0-9]{10})\.(C[A-F0-9]{8})\.([a-f0-9]{64})\.([a-f0-9]{64})\.pdf")
MANAGER = re.compile(r"[a-zA-Z0-9_-]{32}")


def digest(value):
    return hashlib.sha256(value.encode("ascii")).hexdigest()


class Reports:
    def __init__(self, folder=None):
        default = Path.home() / "Library/Application Support/SAIG-31/CustomerReports"
        self.folder = Path(folder or os.environ.get("SAIG_REPORT_DIR", default)).expanduser()
        self.lock = threading.Lock()

    def _prune(self):
        now = time.time()
        for pdf in self.folder.glob("*.pdf"):
            parts = MANAGED.fullmatch(pdf.name)
            if parts and int(parts[1]) <= now and not pdf.is_symlink() and pdf.is_file():
                pdf.unlink(missing_ok=True)

    def issue(self, code, pdf, public_origin):
        if not CODE.fullmatch(code) or len(pdf) > MAX_PDF or not pdf.startswith(b"%PDF-") or not pdf.rstrip().endswith(b"%%EOF"):
            raise ValueError
        token, manage = secrets.token_urlsafe(24), secrets.token_urlsafe(24)
        end = int(time.time()) + LIFETIME
        name = f"{end}.{code}.{digest(token)}.{digest(manage)}.pdf"
        with self.lock:
            self.folder.mkdir(mode=0o700, parents=True, exist_ok=True)
            if self.folder.is_symlink() or self.folder.stat().st_mode & 0o077:
                raise PermissionError("报告目录需由本用户独占")
            self._prune()
            path = self.folder / name
            handle = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            try:
                with os.fdopen(handle, "wb") as stream:
                    stream.write(pdf)
            except OSError:
                path.unlink(missing_ok=True)
                raise
        return {"url": f"{public_origin}/r/{code}/{token}", "expires": end * 1000, "manage": manage}

    def _lookup(self, code, token):
        if not self.folder.is_dir() or self.folder.is_symlink():
            return None
        self._prune()
        for pdf in self.folder.glob(f"*.{code}.{digest(token)}.*.pdf"):
            parts = MANAGED.fullmatch(pdf.name)
            if parts and int(parts[1]) > time.time() and pdf.is_file() and not pdf.is_symlink():
                return pdf, parts
        return None

    def read(self, route):
        parts = PATH.fullmatch(route)
        if not parts:
            return None
        with self.lock:
            found = self._lookup(parts[1], parts[2])
            if not found:
                return None
            pdf, fields = found
            return parts[1], int(fields[1]), pdf.read_bytes() if parts[3] else None

    def revoke(self, route, manage):
        parts = PATH.fullmatch(route)
        if not parts or parts[3] or not MANAGER.fullmatch(manage):
            raise ValueError
        with self.lock:
            found = self._lookup(parts[1], parts[2])
            if not found:
                return
            pdf, fields = found
            if not secrets.compare_digest(fields[4], digest(manage)):
                raise ValueError
            pdf.unlink()
