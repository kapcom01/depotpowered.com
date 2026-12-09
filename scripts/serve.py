#!/usr/bin/env python3
"""Local development server that disables browser caching.

python3 -m http.server lets browsers cache files, so after an edit the
browser can mix old and new scripts. This server tells it not to cache.

Usage:  python3 scripts/serve.py [port] [host]
        port defaults to 8000, host to 127.0.0.1 (this computer only).
        To reach it from other devices on your network, pass this
        computer's LAN address, e.g.  python3 scripts/serve.py 8000 192.168.1.103
"""
import functools
import http.server
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
host = sys.argv[2] if len(sys.argv) > 2 else "127.0.0.1"
handler = functools.partial(NoCacheHandler, directory=str(ROOT))
with http.server.ThreadingHTTPServer((host, port), handler) as httpd:
    print(f"Serving {ROOT} at http://{host}:{port}/ (no caching)", flush=True)
    httpd.serve_forever()
