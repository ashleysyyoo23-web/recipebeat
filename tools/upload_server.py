import http.server, base64, json, os, sys
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'sprites')
class H(http.server.BaseHTTPRequestHandler):
    def _c(self):
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Headers', '*'); self.send_header('Access-Control-Allow-Methods', 'POST,OPTIONS')
    def do_OPTIONS(self): self.send_response(204); self._c(); self.end_headers()
    def do_POST(self):
        d = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        name = os.path.basename(d['name']);
        if not name.startswith('char_'): self.send_response(400); self.end_headers(); return
        open(os.path.join(OUT, name), 'wb').write(base64.b64decode(d['data'].split(',')[1]))
        self.send_response(200); self._c(); self.end_headers(); self.wfile.write(b'ok')
http.server.HTTPServer(('127.0.0.1', 8767), H).serve_forever()
