"""Loopback-only HTTP gateway for the auth and REST test services."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from http.client import HTTPConnection

class Proxy(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Never log credentials, token queries, or bodies.
    def forward(self):
        targets = {'/auth/v1/':19000, '/rest/v1/':19001}
        prefix = next((p for p in targets if self.path.startswith(p)), None)
        if prefix is None:
            self.send_error(404)
            return
        size = int(self.headers.get('Content-Length','0'))
        body = self.rfile.read(size) if size else None
        excluded = {'host','connection','transfer-encoding','content-length','accept-encoding'}
        headers = {k:v for k,v in self.headers.items() if k.lower() not in excluded}
        conn = HTTPConnection('127.0.0.1', targets[prefix], timeout=30)
        try:
            conn.request(self.command, '/' + self.path[len(prefix):], body, headers)
            response = conn.getresponse()
            payload = response.read()
            self.send_response(response.status)
            for k,v in response.getheaders():
                if k.lower() not in excluded | {'server','date'}:
                    self.send_header(k,v)
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            if self.command != 'HEAD':
                self.wfile.write(payload)
        except (OSError, TimeoutError):
            self.send_error(502)
        finally:
            conn.close()
    do_GET = do_POST = do_PATCH = do_DELETE = do_PUT = do_HEAD = do_OPTIONS = forward

ThreadingHTTPServer(('127.0.0.1', 19002), Proxy).serve_forever()
