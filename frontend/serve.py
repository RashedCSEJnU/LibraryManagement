"""Dev server for the frontend: serves static files and proxies /api to Flask.

Run from the frontend directory:
    python3 serve.py [port]

It binds to 0.0.0.0 so it works behind a live-preview proxy and Docker.
Because it proxies /api to the backend, the browser never calls
localhost directly, which is what makes the in-browser preview work.

The backend URL comes from the BACKEND_URL environment variable and
defaults to http://localhost:5000. Point it at the LAN address of the
Flask host when the backend runs on a different machine:

    BACKEND_URL=http://10.0.0.5:5000 python3 serve.py

Usage:
    python serve.py            # serves on port 8080
    python serve.py 9000       # serves on port 9000
"""
import errno
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BACKEND = os.environ.get("BACKEND_URL", "http://localhost:5000")

CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
}


class Handler(SimpleHTTPRequestHandler):
    """Serves static files and forwards /api requests to the Flask backend."""

    def do_POST(self):
        self._proxy("POST")

    def do_PUT(self):
        self._proxy("PUT")

    def do_DELETE(self):
        self._proxy("DELETE")

    def do_OPTIONS(self):
        """Answer CORS preflight requests without hitting the backend.

        flask_cors is enabled on the API, but answering the preflight
        here keeps the browser on a single origin and avoids an extra
        round trip to Flask.
        """
        self.send_response(204)
        for key, value in CORS_HEADERS.items():
            self.send_header(key, value)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        if self.path.startswith("/api/"):
            self._proxy("GET")
        elif self.path == "/favicon.ico":
            # Browsers request /favicon.ico on every page load regardless of
            # the <link rel="icon"> tag, so serving the SVG here avoids a
            # 404 that shows up as a console error on every page.
            self._serve_favicon()
        else:
            super().do_GET()

    def _serve_favicon(self):
        """Serve favicon.svg at /favicon.ico."""
        favicon_path = os.path.join(
            os.path.dirname(os.path.abspath(__file__)), "favicon.svg"
        )
        try:
            with open(favicon_path, "rb") as fh:
                data = fh.read()
        except OSError:
            self.send_error(404, "File not found")
            return

        self.send_response(200)
        self.send_header("Content-Type", "image/svg+xml")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "public, max-age=86400")
        self.end_headers()
        self.wfile.write(data)

    def _proxy(self, method):
        length = int(self.headers.get("Content-Length", 0) or 0)
        body = self.rfile.read(length) if length else None

        req = urllib.request.Request(BACKEND + self.path, data=body, method=method)
        for key in ("Content-Type", "Accept"):
            if key in self.headers:
                req.add_header(key, self.headers[key])
        req.add_header("Host", self.headers.get("Host", ""))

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
            payload = ('{"error":"%s"}' % str(e)).encode()
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            for key, value in CORS_HEADERS.items():
                self.send_header(key, value)
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return

        self.send_response(status)
        self.send_header("Content-Type", ctype)
        for key, value in CORS_HEADERS.items():
            self.send_header(key, value)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()

        # A 204 response must not carry a body.
        if method != "DELETE" or status != 204:
            self.wfile.write(data)

    def log_message(self, fmt, *args):
        """Quieter access logs."""
        pass


def _port_owners(port):
    """Return the PIDs listening on ``port``, best effort.

    Used to tell the user which process is holding the port. Returns an
    empty list when the process list cannot be read.
    """
    try:
        out = subprocess.run(
            ["ss", "-lptnH", "sport = :%d" % port],
            capture_output=True, text=True, timeout=5,
        ).stdout
    except (OSError, subprocess.SubprocessError):
        return []

    pids = []
    for match in re.finditer(r"pid=(\d+)", out):
        pid = match.group(1)
        if pid not in pids:
            pids.append(pid)
    return pids


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    os.chdir(os.path.dirname(os.path.abspath(__file__)))

    # allow_reuse_address is on by default in socketserver, but it only
    # covers lingering TIME_WAIT sockets, not a live server that is still
    # bound to the port. Catching the error here gives a useful message
    # instead of a traceback.
    ThreadingHTTPServer.allow_reuse_address = True
    try:
        server = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    except OSError as e:
        if e.errno != errno.EADDRINUSE:
            raise

        owners = _port_owners(port)
        print("Error: port %d is already in use." % port, file=sys.stderr)
        if owners:
            for pid in owners:
                try:
                    cmd = subprocess.run(
                        ["ps", "-p", pid, "-o", "args="],
                        capture_output=True, text=True, timeout=5,
                    ).stdout.strip()
                except (OSError, subprocess.SubprocessError):
                    cmd = ""
                print(
                    "  held by PID %s%s" % (pid, (": " + cmd) if cmd else ""),
                    file=sys.stderr,
                )
        print(
            "\nThe frontend is probably already running at http://localhost:%d/\n"
            "Stop it first, or serve on another port:\n"
            "    python3 serve.py %d" % (port, port + 1),
            file=sys.stderr,
        )
        sys.exit(1)

    print("Serving frontend on 0.0.0.0:%d, proxying /api -> %s" % (port, BACKEND))
    print("Open http://localhost:%d/" % port)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down.")
        server.shutdown()
