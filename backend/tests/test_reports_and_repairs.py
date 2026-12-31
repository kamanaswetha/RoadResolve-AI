"""Integration tests for report title validation and repair status persistence."""

import json
from pathlib import Path
import socket
import subprocess
import sys
import time
import unittest
import urllib.error
import urllib.request

from sqlalchemy import delete

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.db.session import get_session_factory
from app.models.report import Report


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


class ReportsAndRepairsAPITest(unittest.TestCase):
    """Verify report creation, title trimming, and repair note preservation."""

    server_proc: subprocess.Popen[bytes] | None = None
    base_url: str
    created_report_ids: list[int]

    @classmethod
    def _stop_server(cls) -> None:
        """Terminate and reap the test Uvicorn subprocess at most once."""
        proc = cls.server_proc
        if proc is None:
            return
        cls.server_proc = None
        try:
            if proc.poll() is None:
                proc.terminate()
            proc.wait(timeout=5)
        finally:
            if proc.stdout is not None:
                proc.stdout.close()

    @classmethod
    def setUpClass(cls) -> None:
        port = _find_free_port()
        cls.base_url = f"http://127.0.0.1:{port}"
        cls.created_report_ids = []
        cls.server_proc = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "main:app",
                "--app-dir",
                str(BACKEND_DIR),
                "--host",
                "127.0.0.1",
                "--port",
                str(port),
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
        )

        try:
            for _ in range(30):
                if cls.server_proc.poll() is not None:
                    output = (
                        cls.server_proc.stdout.read().decode("utf-8", errors="replace")
                        if cls.server_proc.stdout
                        else ""
                    )
                    raise RuntimeError(f"Uvicorn exited early:\n{output}")
                try:
                    status_code, _ = cls._request("GET", f"{cls.base_url}/health")
                    if status_code == 200:
                        return
                except Exception:
                    time.sleep(0.25)

            raise RuntimeError("Timed out waiting for Uvicorn test server to start.")
        except Exception:
            cls._stop_server()
            raise

    @classmethod
    def tearDownClass(cls) -> None:
        try:
            if cls.created_report_ids:
                session_factory = get_session_factory()
                with session_factory() as db:
                    db.execute(
                        delete(Report).where(Report.id.in_(cls.created_report_ids))
                    )
                    db.commit()
        finally:
            cls._stop_server()

    @staticmethod
    def _request(
        method: str,
        url: str,
        payload: dict | None = None,
    ) -> tuple[int, dict]:
        headers: dict[str, str] = {}
        data = None
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"

        req = urllib.request.Request(url, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            return err.code, json.loads(err.read().decode("utf-8"))

    def test_whitespace_only_title_returns_422(self) -> None:
        for invalid_title in ("   ", "\t\n  ", "  ab  "):
            with self.subTest(title=invalid_title):
                code, _ = self._request(
                    "POST",
                    f"{self.base_url}/api/v1/reports/",
                    {"title": invalid_title},
                )
                self.assertEqual(code, 422)

    def test_valid_title_with_surrounding_whitespace_is_trimmed(self) -> None:
        code, body = self._request(
            "POST",
            f"{self.base_url}/api/v1/reports/",
            {
                "title": "   Deep pothole on MG Road   ",
                "damage_type": "pothole",
                "severity": "high",
                "latitude": 12.9716,
                "longitude": 77.5946,
            },
        )
        self.assertEqual(code, 201)
        self.assertTrue(body["persisted"])
        report = body["report"]
        self.created_report_ids.append(report["id"])
        self.assertEqual(report["title"], "Deep pothole on MG Road")

        list_code, list_body = self._request("GET", f"{self.base_url}/api/v1/reports/")
        self.assertEqual(list_code, 200)
        matched = next(item for item in list_body["items"] if item["id"] == report["id"])
        self.assertEqual(matched["title"], "Deep pothole on MG Road")

    def test_repair_status_preserves_and_updates_notes(self) -> None:
        code, create_body = self._request(
            "POST",
            f"{self.base_url}/api/v1/reports/",
            {
                "title": "Surface crack near school",
                "damage_type": "crack",
                "severity": "medium",
            },
        )
        self.assertEqual(code, 201)
        report_id = create_body["report"]["id"]
        self.created_report_ids.append(report_id)

        # 1. Add initial repair notes
        code, patch1 = self._request(
            "PATCH",
            f"{self.base_url}/api/v1/repairs/{report_id}/status",
            {"status": "verified", "notes": "Engineer verified crack depth"},
        )
        self.assertEqual(code, 200)
        self.assertTrue(patch1["persisted"])
        self.assertEqual(patch1["requested_status"], "verified")
        self.assertEqual(patch1["notes"], "Engineer verified crack depth")

        # 2. Update status without notes -> existing notes must be preserved
        code, patch2 = self._request(
            "PATCH",
            f"{self.base_url}/api/v1/repairs/{report_id}/status",
            {"status": "in_progress"},
        )
        self.assertEqual(code, 200)
        self.assertTrue(patch2["persisted"])
        self.assertEqual(patch2["requested_status"], "in_progress")
        self.assertEqual(patch2["notes"], "Engineer verified crack depth")

        # 3. Update status with new notes -> notes must be updated
        code, patch3 = self._request(
            "PATCH",
            f"{self.base_url}/api/v1/repairs/{report_id}/status",
            {"status": "resolved", "notes": "Patch completed and cured"},
        )
        self.assertEqual(code, 200)
        self.assertTrue(patch3["persisted"])
        self.assertEqual(patch3["requested_status"], "resolved")
        self.assertEqual(patch3["notes"], "Patch completed and cured")

        # Confirm final state in GET /api/v1/repairs/
        repairs_code, repairs_body = self._request(
            "GET", f"{self.base_url}/api/v1/repairs/"
        )
        self.assertEqual(repairs_code, 200)
        matched = next(
            item for item in repairs_body["items"] if item["id"] == report_id
        )
        self.assertEqual(matched["status"], "resolved")
        self.assertEqual(matched["repair_notes"], "Patch completed and cured")

    def test_missing_report_returns_404(self) -> None:
        code, _ = self._request(
            "PATCH",
            f"{self.base_url}/api/v1/repairs/99999999/status",
            {"status": "in_progress"},
        )
        self.assertEqual(code, 404)


if __name__ == "__main__":
    unittest.main()
