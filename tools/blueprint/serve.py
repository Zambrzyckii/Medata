"""Serves the blueprint page and stores the Markdown files its exporter posts back."""
import http.server
import os
import re
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.dirname(ROOT)), 'docs', 'blueprint')
NAME = re.compile(r'^[A-Za-z0-9-]+(/[A-Za-z0-9-]+)?\.md$')


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_POST(self):
        url = urllib.parse.urlparse(self.path)
        name = urllib.parse.parse_qs(url.query).get('name', [''])[0]
        if url.path != '/save' or not NAME.match(name):
            self.send_error(400)
            return
        body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        path = os.path.join(OUT, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f:
            f.write(body)
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
