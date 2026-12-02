"""Dev server for the frontend: serves static files and proxies /api to Flask.

Run from the frontend directory:
    python3 serve.py [port]

It binds to 0.0.0.0 so it works behind a live-preview proxy and Docker.
Because it proxies /api to the backend, the browser never calls
localhost directly, which is what makes the in-browser preview work.

Usage:
    python serve.py            # serves on port 8080
    python serve.py 9000       # serves on port 9000
"""
import os
import sys
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BACKEND = os.environ.get("BACKEND_URL", "http://localhost:5000")


class Handler(SimpleHTTPRequestHandler):
    """Serves static files and forwards /api requests to the Flask backend."""

    def do_POST(self):
        self._proxy("POST")

    def do_PUT(self):
        self._proxy("PUT")

    def do_DELETE(self):
        self._proxy("DELETE")

    def do_GET(self):
        if self.path.startswith("/api/"):
            self._proxy("GET")
        else:
            super().do_GET()

    def _proxy(self, method):
        length = int(self.headers.get("Content-Length", 0) or 0)
        body = self.rfile.read(length) if length else None

        req = urllib.request.Request(BACKEND + self.path, data=body, method=method)
        for key in ("Content-Type", "Accept"):
            if key in self.headers:
                req.add_header(key, self.headers[key])

        try:
            resp = urllib.request.urlopen(req, timeout=30)
            status = resp.status
            data = resp.read()
            ctype = resp.headers.get("Content-Type", "application/json")
        except urllib.error.HTTPError as e:
            status = e.code
            data = e.read()
            ctype = e.headers.get("Content-Type", "application/json")
        except Exception as e:  # noqa: BLE001
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(('{"error":"%s"}' % str(e)).encode())
            return

        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()

        # A 204 response must not carry a body.
        if method != "DELETE" or status != 204:
            self.wfile.write(data)

    def log_message(self, fmt, *args):
        """Quieter access logs."""
        pass


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print("Serving frontend on 0.0.0.0:%d, proxying /api -> %s" % (port, BACKEND))
    server.serve_forever()
