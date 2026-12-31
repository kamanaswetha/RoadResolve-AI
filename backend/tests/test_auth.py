"""Tests for admin authentication, JWT verification, throttling, and persistent logout."""

from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import time
import unittest
from unittest.mock import patch
import urllib.error
import urllib.request

import bcrypt
import jwt
from sqlalchemy import delete

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings
from app.db.session import get_session_factory
from app.models.auth import RevokedAdminToken
from app.models.report import Report
from app.services import auth_service


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _http_json(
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


def _start_uvicorn(extra_env: dict[str, str]) -> tuple[subprocess.Popen[bytes], str]:
    port = _find_free_port()
    base_url = f"http://127.0.0.1:{port}"
    env = os.environ.copy()
    env.update(extra_env)

    proc = subprocess.Popen(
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
            if proc.poll() is not None:
                output = (
                    proc.stdout.read().decode("utf-8", errors="replace")
                    if proc.stdout
                    else ""
                )
                raise RuntimeError(f"Uvicorn exited early:\n{output}")
            try:
                code, _ = _http_json("GET", f"{base_url}/health")
                if code == 200:
                    return proc, base_url
            except Exception:
                time.sleep(0.25)
        raise RuntimeError("Timed out waiting for Uvicorn test server to start.")
    except Exception:
        _stop_uvicorn(proc)
        raise


def _stop_uvicorn(proc: subprocess.Popen[bytes] | None) -> None:
    if proc is None:
        return
    try:
        if proc.poll() is None:
            proc.terminate()
        proc.wait(timeout=5)
    finally:
        if proc.stdout is not None:
            proc.stdout.close()


class AdminAuthUnitTest(unittest.TestCase):
    """Unit tests for fail-closed config, per-source throttling, and token validation."""

    def tearDown(self) -> None:
        auth_service.reset_login_throttle()

    def test_per_source_throttling_does_not_lock_out_other_sources(self) -> None:
        password = "StrongTestPassword!99"
        pw_hash = bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
        secret = secrets.token_urlsafe(40)

        with (
            patch.object(settings, "ADMIN_USERNAME", "roadadmin"),
            patch.object(settings, "ADMIN_PASSWORD_HASH", pw_hash),
            patch.object(settings, "ADMIN_JWT_SECRET", secret),
            patch.object(settings, "ADMIN_TOKEN_EXPIRE_MINUTES", 60),
        ):
            for _ in range(5):
                with self.assertRaises(Exception) as ctx:
                    auth_service.authenticate_admin("roadadmin", "wrong-pass", "10.0.0.1")
                self.assertEqual(getattr(ctx.exception, "status_code", None), 401)

            # 6th attempt from same source is throttled with 429
            with self.assertRaises(Exception) as ctx:
                auth_service.authenticate_admin("roadadmin", password, "10.0.0.1")
            self.assertEqual(getattr(ctx.exception, "status_code", None), 429)

            # A different source IP can still authenticate cleanly
            tok = auth_service.authenticate_admin("roadadmin", password, "10.0.0.2")
            self.assertEqual(tok.expires_in, 3600)
            self.assertEqual(tok.username, "roadadmin")

    def test_expired_and_tampered_tokens_are_rejected(self) -> None:
        secret = secrets.token_urlsafe(40)
        now = datetime.now(timezone.utc)
        expired_token = jwt.encode(
            {
                "sub": "roadadmin",
                "role": "admin",
                "jti": "expired-jti-test",
                "iat": int((now - timedelta(minutes=120)).timestamp()),
                "exp": int((now - timedelta(minutes=5)).timestamp()),
            },
            secret,
            algorithm="HS256",
        )
        unsigned_token = jwt.encode(
            {
                "sub": "roadadmin",
                "role": "admin",
                "jti": "none-jti-test",
                "iat": int(now.timestamp()),
                "exp": int((now + timedelta(minutes=30)).timestamp()),
            },
            None,
            algorithm="none",
        )
        pw_hash = bcrypt.hashpw(b"StrongTestPassword!99", bcrypt.gensalt()).decode("utf-8")

        with (
            patch.object(settings, "ADMIN_USERNAME", "roadadmin"),
            patch.object(settings, "ADMIN_PASSWORD_HASH", pw_hash),
            patch.object(settings, "ADMIN_JWT_SECRET", secret),
        ):
            with self.assertRaises(Exception) as exp_ctx:
                auth_service._decode_admin_jwt(expired_token)
            self.assertEqual(getattr(exp_ctx.exception, "status_code", None), 401)

            with self.assertRaises(Exception) as none_ctx:
                auth_service._decode_admin_jwt(unsigned_token)
            self.assertEqual(getattr(none_ctx.exception, "status_code", None), 401)


class AdminAuthMissingConfigAPITest(unittest.TestCase):
    """Fail closed on admin routes when secrets are absent while preserving public routes."""

    proc: subprocess.Popen[bytes] | None = None
    base_url: str

    @classmethod
    def setUpClass(cls) -> None:
        cls.proc, cls.base_url = _start_uvicorn(
            {
                "ADMIN_USERNAME": "",
                "ADMIN_PASSWORD_HASH": "",
                "ADMIN_JWT_SECRET": "",
            }
        )

    @classmethod
    def tearDownClass(cls) -> None:
        _stop_uvicorn(cls.proc)
        cls.proc = None

    def test_missing_admin_config_fails_closed_but_keeps_public_endpoints_up(self) -> None:
        login_code, _ = _http_json(
            "POST",
            f"{self.base_url}/api/v1/auth/login",
            {"username": "admin", "password": "any"},
        )
        self.assertEqual(login_code, 503)

        patch_code, _ = _http_json(
            "PATCH",
            f"{self.base_url}/api/v1/repairs/1/status",
            {"status": "verified"},
        )
        self.assertEqual(patch_code, 503)

        reports_code, _ = _http_json("GET", f"{self.base_url}/api/v1/reports/")
        self.assertEqual(reports_code, 200)


class AdminAuthIntegrationTest(unittest.TestCase):
    """End-to-end auth integration tests including persistent PostgreSQL revocation."""

    proc: subprocess.Popen[bytes] | None = None
    base_url: str
    created_report_ids: list[int]
    revoked_jtis: list[str]
    admin_user: str = "e2e-admin"
    admin_pass: str = "E2eAdminPass!2026"
    jwt_secret: str

    @classmethod
    def setUpClass(cls) -> None:
        cls.created_report_ids = []
        cls.revoked_jtis = []
        cls.jwt_secret = secrets.token_urlsafe(40)
        cls.proc, cls.base_url = _start_uvicorn(
            {
                "ADMIN_USERNAME": cls.admin_user,
                "ADMIN_PASSWORD_HASH": bcrypt.hashpw(
                    cls.admin_pass.encode("utf-8"),
                    bcrypt.gensalt(),
                ).decode("utf-8"),
                "ADMIN_JWT_SECRET": cls.jwt_secret,
                "ADMIN_TOKEN_EXPIRE_MINUTES": "60",
            }
        )

    @classmethod
    def tearDownClass(cls) -> None:
        try:
            session_factory = get_session_factory()
            with session_factory() as db:
                if cls.created_report_ids:
                    db.execute(delete(Report).where(Report.id.in_(cls.created_report_ids)))
                if cls.revoked_jtis:
                    db.execute(
                        delete(RevokedAdminToken).where(
                            RevokedAdminToken.jti.in_(cls.revoked_jtis)
                        )
                    )
                db.commit()
        finally:
            _stop_uvicorn(cls.proc)
            cls.proc = None

    def test_full_auth_lifecycle_and_persistent_logout(self) -> None:
        # 1. Public citizen report creation works without authentication
        c_code, c_body = _http_json(
            "POST",
            f"{self.base_url}/api/v1/reports/",
            {
                "title": "Auth test public report",
                "damage_type": "pothole",
                "severity": "medium",
            },
        )
        self.assertEqual(c_code, 201)
        report_id = c_body["report"]["id"]
        self.created_report_ids.append(report_id)

        # 2. Unauthenticated repair update is rejected with 401
        unauth_code, _ = _http_json(
            "PATCH",
            f"{self.base_url}/api/v1/repairs/{report_id}/status",
            {"status": "verified"},
        )
        self.assertEqual(unauth_code, 401)

        # 3. Wrong password returns 401
        bad_code, _ = _http_json(
            "POST",
            f"{self.base_url}/api/v1/auth/login",
            {"username": self.admin_user, "password": "wrong-password"},
        )
        self.assertEqual(bad_code, 401)

        # 4. Valid login returns HS256 JWT with 60m expiry
        ok_code, ok_body = _http_json(
            "POST",
            f"{self.base_url}/api/v1/auth/login",
            {"username": self.admin_user, "password": self.admin_pass},
        )
        self.assertEqual(ok_code, 200)
        token = ok_body["access_token"]
        self.assertEqual(ok_body["expires_in"], 3600)
        decoded = jwt.decode(token, self.jwt_secret, algorithms=["HS256"])
        self.revoked_jtis.append(decoded["jti"])

        # 5. /auth/me confirms session and authenticated PATCH succeeds
        me_code, me_body = _http_json("GET", f"{self.base_url}/api/v1/auth/me", token=token)
        self.assertEqual(me_code, 200)
        self.assertEqual(me_body["username"], self.admin_user)

        patch_code, patch_body = _http_json(
            "PATCH",
            f"{self.base_url}/api/v1/repairs/{report_id}/status",
            {"status": "verified", "notes": "Verified by authenticated admin"},
            token=token,
        )
        self.assertEqual(patch_code, 200)
        self.assertTrue(patch_body["persisted"])

        # 6. Logout persistently revokes token in PostgreSQL
        out_code, _ = _http_json(
            "POST", f"{self.base_url}/api/v1/auth/logout", token=token
        )
        self.assertEqual(out_code, 200)

        reused_me_code, _ = _http_json(
            "GET", f"{self.base_url}/api/v1/auth/me", token=token
        )
        self.assertEqual(reused_me_code, 401)

        reused_patch_code, _ = _http_json(
            "PATCH",
            f"{self.base_url}/api/v1/repairs/{report_id}/status",
            {"status": "resolved"},
            token=token,
        )
        self.assertEqual(reused_patch_code, 401)


if __name__ == "__main__":
    unittest.main()
