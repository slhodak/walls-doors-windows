import io
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import studio_server


class MockConnection:
    def __init__(self, request):
        self.request = io.BytesIO(request)
        self.response = io.BytesIO()

    def makefile(self, *_):
        return self.request

    def sendall(self, data):
        self.response.write(data)

    def settimeout(self, _):
        pass


class MockServer:
    def __init__(self, _address, handler):
        self.server_port = 8765
        self.handler = handler


class StudioHTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with patch.object(studio_server, "ThreadingHTTPServer", MockServer):
            cls.server, cls.origin = studio_server.make_server(0, lambda _: {"text": "Paint feedback"})

    def request(self, path, payload=None, origin=None):
        method = "GET" if payload is None else "POST"
        body = b"" if payload is None else json.dumps(payload).encode()
        headers = (
            f"{method} {path} HTTP/1.0\r\nHost: 127.0.0.1:8765\r\n"
            f"Origin: {origin or self.origin}\r\nContent-Type: application/json\r\n"
            f"Content-Length: {len(body)}\r\n\r\n"
        )
        connection = MockConnection(headers.encode() + body)
        self.server.handler(connection, None, self.server)
        return connection.response.getvalue().split(b"\r\n\r\n", 1)

    def test_study_pages_and_frontend_assets(self):
        status, page = self.request("/")
        self.assertIn(b"200 OK", status)
        self.assertIn(b'id="studio-modes"', page)
        self.assertIn(b"sandbox=\"allow-scripts\"", page)
        status, page = self.request("/entrance")
        self.assertIn(b"200 OK", status)
        self.assertNotIn(b"data:image", page)
        for route in ("/entrance.css", "/entrance-controls.js", "/entrance-renderer.js"):
            with self.subTest(route=route):
                self.assertIn(route.encode(), page)
                self.assertIn(b"200 OK", self.request(route)[0])

    def test_canvas_images_are_allowlisted(self):
        names = ["original", "brick", "clapboard", *(f"stucco/{p}" for p in studio_server.STUCCO_PROFILES)]
        for name in names:
            with self.subTest(image=name):
                status, body = self.request(f"/assets/entrance/{name}.jpg", origin="null")
                self.assertIn(b"Content-Type: image/jpeg", status)
                self.assertIn(b"Access-Control-Allow-Origin: *", status)
                self.assertTrue(body.startswith(b"\xff\xd8"))
        self.assertIn(b"404 Not Found", self.request("/assets/entrance/unlisted.jpg")[0])
        self.assertNotIn(b"Access-Control-Allow-Origin", self.request("/entrance")[0])

    def test_chat_checks_origin_and_context(self):
        payload = {
            "message": "What do you think?",
            "image": "data:image/jpeg;base64,AAAA",
            "state": {},
            "history": [],
        }
        response, body = self.request("/api/chat", payload)
        self.assertIn(b"200 OK", response)
        self.assertEqual(json.loads(body), {"text": "Paint feedback"})
        self.assertIn(b"403 Forbidden", self.request("/api/chat", payload, origin="null")[0])
        self.assertIn(b"400 Bad Request", self.request("/api/chat", {})[0])


class EntranceSmokeTest(unittest.TestCase):
    def test_texture_loading_and_finish_retention(self):
        engine = shutil.which("node") or shutil.which("jsc")
        mac_engine = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc")
        if not engine and mac_engine.is_file():
            engine = str(mac_engine)
        if not engine:
            self.skipTest("Install Node.js or JavaScriptCore to run the Entrance checks")

        root = studio_server.ROOT
        paths = [root / "tests/entrance_smoke.js", root / "entrance-renderer.js", root / "entrance-controls.js"]
        with TemporaryDirectory() as directory:
            script = Path(directory) / "smoke.js"
            script.write_text("\n".join(path.read_text() for path in paths) + "\nrunEntranceSmoke();\n")
            result = subprocess.run([engine, str(script)], capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
