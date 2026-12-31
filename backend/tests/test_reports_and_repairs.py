"""Integration tests for report title validation and repair status persistence."""

from io import BytesIO
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time
import unittest
import urllib.error
import urllib.request
import uuid

import bcrypt
from PIL import Image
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
        cls._test_admin_user = "test-admin"
        cls._test_admin_pass = "TestAdminPass!2026"
        env = os.environ.copy()
        env["ADMIN_USERNAME"] = cls._test_admin_user
        env["ADMIN_PASSWORD_HASH"] = bcrypt.hashpw(
            cls._test_admin_pass.encode("utf-8"),
            bcrypt.gensalt(),
        ).decode("utf-8")
        env["ADMIN_JWT_SECRET"] = "test-only-jwt-secret-key-at-least-32-bytes-long!"
        env["ADMIN_TOKEN_EXPIRE_MINUTES"] = "60"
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
            env=env,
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
        token: str | None = None,
    ) -> tuple[int, dict]:
        headers: dict[str, str] = {}
        data = None
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"
        if token is not None:
            headers["Authorization"] = f"Bearer {token}"

        req = urllib.request.Request(url, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=5) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            return err.code, json.loads(err.read().decode("utf-8"))

    @classmethod
    def _login_admin(cls) -> str:
        code, body = cls._request(
            "POST",
            f"{cls.base_url}/api/v1/auth/login",
            {"username": cls._test_admin_user, "password": cls._test_admin_pass},
        )
        if code != 200:
            raise RuntimeError(f"Test admin login failed: {code} {body}")
        return str(body["access_token"])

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

        token = self._login_admin()

        # 1. Add initial repair notes
        code, patch1 = self._request(
            "PATCH",
            f"{self.base_url}/api/v1/repairs/{report_id}/status",
            {"status": "verified", "notes": "Engineer verified crack depth"},
            token=token,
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
            token=token,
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
            token=token,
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
        token = self._login_admin()
        code, _ = self._request(
            "PATCH",
            f"{self.base_url}/api/v1/repairs/99999999/status",
            {"status": "in_progress"},
            token=token,
        )
        self.assertEqual(code, 404)

    def test_uploaded_image_retrieval_and_report_image_url(self) -> None:
        buf = BytesIO()
        Image.new("RGB", (16, 16), color=(20, 120, 200)).save(buf, format="PNG")
        png_bytes = buf.getvalue()

        boundary = f"----RoadResolveImgTest{uuid.uuid4().hex}"
        body = (
            f"--{boundary}\r\n"
            'Content-Disposition: form-data; name="file"; filename="test-road.png"\r\n'
            "Content-Type: image/png\r\n\r\n"
        ).encode("utf-8") + png_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")

        upload_req = urllib.request.Request(
            f"{self.base_url}/api/v1/reports/upload-image",
            data=body,
            method="POST",
            headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        )
        with urllib.request.urlopen(upload_req, timeout=5) as resp:
            self.assertEqual(resp.status, 201)
            upload_data = json.loads(resp.read().decode("utf-8"))

        image_id = upload_data["image_id"]
        stored_path = BACKEND_DIR / upload_data["storage_path"]
        try:
            # Report creation returns image_url referencing the retrieval endpoint
            code, create_body = self._request(
                "POST",
                f"{self.base_url}/api/v1/reports/",
                {
                    "title": "Image retrieval test report",
                    "damage_type": "pothole",
                    "severity": "medium",
                    "image_id": image_id,
                },
            )
            self.assertEqual(code, 201)
            report = create_body["report"]
            self.created_report_ids.append(report["id"])
            expected_url = f"/api/v1/reports/images/{image_id}"
            self.assertEqual(report["image_url"], expected_url)

            # Report listing also exposes image_url
            list_code, list_body = self._request("GET", f"{self.base_url}/api/v1/reports/")
            self.assertEqual(list_code, 200)
            matched = next(item for item in list_body["items"] if item["id"] == report["id"])
            self.assertEqual(matched["image_url"], expected_url)

            # Direct image retrieval returns exact image bytes and MIME type
            with urllib.request.urlopen(f"{self.base_url}{expected_url}", timeout=5) as img_resp:
                self.assertEqual(img_resp.status, 200)
                self.assertEqual(img_resp.headers.get_content_type(), "image/png")
                self.assertEqual(img_resp.read(), png_bytes)

            # Missing UUID returns 404
            missing_id = str(uuid.uuid4())
            missing_code, _ = self._request(
                "GET", f"{self.base_url}/api/v1/reports/images/{missing_id}"
            )
            self.assertEqual(missing_code, 404)

            # Invalid UUID returns 422
            bad_code, _ = self._request(
                "GET", f"{self.base_url}/api/v1/reports/images/not-a-valid-uuid"
            )
            self.assertEqual(bad_code, 422)
        finally:
            if stored_path.exists():
                stored_path.unlink()

    def test_duplicate_detection_distance_category_null_coords_and_resolved(self) -> None:
        base_lat, base_lng = 16.578700, 82.006100

        # 1. Active same-category report ~15 m away (should match first)
        c1, b1 = self._request(
            "POST",
            f"{self.base_url}/api/v1/reports/",
            {
                "title": "Active nearby pothole",
                "damage_type": "pothole",
                "severity": "high",
                "latitude": base_lat + 0.00013,
                "longitude": base_lng,
                "address": "Clocktower Junction",
            },
        )
        self.assertEqual(c1, 201)
        active_id = b1["report"]["id"]
        self.created_report_ids.append(active_id)

        # 2. Resolved same-category report ~5 m away (closer, but sorted after active and flagged)
        c2, b2 = self._request(
            "POST",
            f"{self.base_url}/api/v1/reports/",
            {
                "title": "Resolved nearby pothole",
                "damage_type": "pothole",
                "severity": "medium",
                "latitude": base_lat + 0.00004,
                "longitude": base_lng,
            },
        )
        self.assertEqual(c2, 201)
        resolved_id = b2["report"]["id"]
        self.created_report_ids.append(resolved_id)
        patch_code, _ = self._request(
            "PATCH",
            f"{self.base_url}/api/v1/repairs/{resolved_id}/status",
            {"status": "resolved", "notes": "Fixed last week"},
            token=self._login_admin(),
        )
        self.assertEqual(patch_code, 200)

        # 3. Different-category report at exact same coords (should NOT match)
        c3, b3 = self._request(
            "POST",
            f"{self.base_url}/api/v1/reports/",
            {
                "title": "Nearby crack not pothole",
                "damage_type": "crack",
                "severity": "low",
                "latitude": base_lat,
                "longitude": base_lng,
            },
        )
        self.assertEqual(c3, 201)
        self.created_report_ids.append(b3["report"]["id"])

        # 4. Far same-category report (~150 m away, outside 50 m default)
        c4, b4 = self._request(
            "POST",
            f"{self.base_url}/api/v1/reports/",
            {
                "title": "Far away pothole",
                "damage_type": "pothole",
                "severity": "medium",
                "latitude": base_lat + 0.0014,
                "longitude": base_lng,
            },
        )
        self.assertEqual(c4, 201)
        self.created_report_ids.append(b4["report"]["id"])

        # 5. Same-category report WITHOUT coordinates (must NOT match)
        c5, b5 = self._request(
            "POST",
            f"{self.base_url}/api/v1/reports/",
            {
                "title": "Manual address only pothole",
                "damage_type": "pothole",
                "severity": "medium",
                "address": "Clocktower Junction",
            },
        )
        self.assertEqual(c5, 201)
        self.created_report_ids.append(b5["report"]["id"])

        # Check duplicates at (base_lat, base_lng) for pothole
        dup_code, dup_body = self._request(
            "POST",
            f"{self.base_url}/api/v1/reports/check-duplicates",
            {
                "latitude": base_lat,
                "longitude": base_lng,
                "damage_type": "pothole",
            },
        )
        self.assertEqual(dup_code, 200)
        self.assertTrue(dup_body["checked"])
        self.assertTrue(dup_body["has_possible_duplicates"])
        self.assertEqual(dup_body["threshold_metres"], 50.0)

        returned_ids = [item["report"]["id"] for item in dup_body["candidates"]]
        self.assertEqual(returned_ids, [active_id, resolved_id])
        self.assertFalse(dup_body["candidates"][0]["is_resolved"])
        self.assertTrue(dup_body["candidates"][1]["is_resolved"])
        self.assertLessEqual(dup_body["candidates"][0]["distance_metres"], 50.0)
        self.assertLessEqual(dup_body["candidates"][1]["distance_metres"], 50.0)


if __name__ == "__main__":
    unittest.main()
