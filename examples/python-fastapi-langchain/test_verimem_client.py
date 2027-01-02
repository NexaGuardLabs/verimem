import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from verimem_client import VeriMemClient


class _MockVeriMemHandler(BaseHTTPRequestHandler):
    requests: list[dict] = []

    def do_POST(self) -> None:
        length = int(self.headers.get("Content-Length", "0"))
        payload = json.loads(self.rfile.read(length).decode("utf-8"))
        _MockVeriMemHandler.requests.append(
            {
                "method": "POST",
                "path": self.path,
                "auth": self.headers.get("Authorization"),
                "payload": payload,
            }
        )
        if self.path == "/v1/memory/add":
            body = {"ok": True, "data": {"id": "mem_1", **payload}}
            self._send(201, body)
        elif self.path == "/v1/memory/context":
            body = {
                "ok": True,
                "data": {"memories": [], "contextBlock": "- likes SQLite", "totalChars": 14},
            }
            self._send(200, body)
        else:
            self._send(404, {"ok": False})

    def do_GET(self) -> None:
        _MockVeriMemHandler.requests.append(
            {"method": "GET", "path": self.path, "auth": self.headers.get("Authorization")}
        )
        self._send(200, {"ok": True, "data": {"userId": "alice", "count": 1, "memories": []}})

    def _send(self, code: int, body: dict) -> None:
        encoded = json.dumps(body).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def log_message(self, format: str, *args: object) -> None:
        return


class VeriMemClientTests(unittest.TestCase):
    def test_add_recall_export_and_bearer_auth(self) -> None:
        _MockVeriMemHandler.requests = []
        server = ThreadingHTTPServer(("127.0.0.1", 0), _MockVeriMemHandler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            port = server.server_address[1]
            client = VeriMemClient(base_url=f"http://127.0.0.1:{port}", api_key="test-token")

            added = client.add_memory("alice", "Alice likes SQLite", tags=["db"], importance=5)
            self.assertTrue(added["ok"])

            recalled = client.recall_context("alice", "SQLite", max_chars=500)
            self.assertEqual(recalled["data"]["contextBlock"], "- likes SQLite")

            exported = client.export_memories("alice")
            self.assertEqual(exported["data"]["userId"], "alice")

            self.assertEqual(len(_MockVeriMemHandler.requests), 3)
            for req in _MockVeriMemHandler.requests:
                self.assertEqual(req["auth"], "Bearer test-token")
        finally:
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    unittest.main()
