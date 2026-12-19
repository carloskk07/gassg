"""Disposable loopback gzip model; never used in a deployment."""
import gzip
import io
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path("dist/live-portals").resolve()
TEXT = {".js", ".mjs", ".css", ".html", ".json", ".svg", ".webmanifest", ".txt"}

class LocalGzipHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_head(self):
        target = Path(self.translate_path(self.path)).resolve()
        if not target.is_relative_to(ROOT):
            self.send_error(403)
            return None
        if target.is_dir() and self.path.split("?", 1)[0].endswith("/"):
            target = target / "index.html"
        encodings = [item.strip().lower() for item in self.headers.get("Accept-Encoding", "").split(",")]
        accepts_gzip = any(item.split(";", 1)[0].strip() == "gzip" and
                           not any(part.strip() in {"q=0", "q=0.0", "q=0.00", "q=0.000"}
                                   for part in item.split(";")[1:]) for item in encodings)
        if not accepts_gzip or not target.is_file() or target.suffix.lower() not in TEXT:
            return super().send_head()
        body = gzip.compress(target.read_bytes(), compresslevel=6, mtime=0)
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(str(target)))
        self.send_header("Content-Encoding", "gzip")
        self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        return io.BytesIO(body)

if __name__ == "__main__":
    if not ROOT.is_dir():
        raise SystemExit("Build disposable portals first")
    ThreadingHTTPServer(("127.0.0.1", 4187), LocalGzipHandler).serve_forever()
