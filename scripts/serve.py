"""Serveur de secours pour l'entraînement à l'examen civique.

En temps normal le site est servi par nginx sur http://france.local
(voir nginx-ledger-conf). Ce script reproduit le même fonctionnement sans Docker :
fichiers statiques de public/ et GET/PUT de data/results.json.
Lancement : python scripts/serve.py  puis ouvrir http://127.0.0.1:8830
"""
import json
import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent  # racine du projet
DATA_FILE = ROOT / "data" / "results.json"
DATA_URL = "/data/results.json"
PORT = int(os.environ.get("PORT", "8830"))
LOCK = threading.Lock()


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "public"), **kwargs)

    def _send(self, status, body=b"", content_type="application/json; charset=utf-8"):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?")[0] == DATA_URL:
            with LOCK:
                if not DATA_FILE.exists():
                    return self._send(404)
                return self._send(200, DATA_FILE.read_bytes())
        return super().do_GET()

    def do_PUT(self):
        if self.path != DATA_URL:
            return self._send(405)
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        try:
            json.loads(body)
        except json.JSONDecodeError:
            return self._send(400)
        with LOCK:
            DATA_FILE.parent.mkdir(exist_ok=True)
            tmp = DATA_FILE.with_suffix(".tmp")
            tmp.write_bytes(body)
            os.replace(tmp, DATA_FILE)
        return self._send(204)


if __name__ == "__main__":
    print(f"Examen civique : http://127.0.0.1:{PORT}")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
