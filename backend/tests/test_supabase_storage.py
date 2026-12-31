"""Isolated tests for local and mocked Supabase private object storage."""

from io import BytesIO
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
import urllib.error
import uuid

from fastapi import HTTPException, UploadFile
from PIL import Image
from starlette.datastructures import Headers

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import _parse_storage_backend, settings
from app.services import image_service


def _make_png_bytes() -> bytes:
    buf = BytesIO()
    Image.new("RGB", (24, 24), color=(30, 140, 200)).save(buf, format="PNG")
    return buf.getvalue()


class _FakeHttpResponse:
    def __init__(self, status_code: int, body: bytes = b"") -> None:
        self.status = status_code
        self._body = body

    def read(self) -> bytes:
        return self._body

    def __enter__(self) -> "_FakeHttpResponse":
        return self

    def __exit__(self, *_args: object) -> None:
        return None


class SupabaseStorageUnitTest(unittest.IsolatedAsyncioTestCase):
    """Verify Supabase Storage integration using mocked HTTP transport."""

    def test_storage_backend_config_validation(self) -> None:
        self.assertEqual(_parse_storage_backend(""), "local")
        self.assertEqual(_parse_storage_backend("  SUPABASE "), "supabase")
        with self.assertRaises(ValueError):
            _parse_storage_backend("s3")

    async def test_supabase_upload_and_private_retrieval(self) -> None:
        png_bytes = _make_png_bytes()
        stored_objects: dict[str, bytes] = {}
        seen_headers: list[dict[str, str]] = []

        def fake_urlopen(req, timeout=15.0):
            url = req.full_url
            seen_headers.append(dict(req.header_items()))
            method = req.get_method()
            if method == "POST" and "/storage/v1/object/road-damage-images/" in url:
                obj_name = url.rsplit("/", 1)[-1]
                stored_objects[obj_name] = req.data
                return _FakeHttpResponse(200, b'{"Key":"ok"}')
            if method == "HEAD" and "/storage/v1/object/authenticated/road-damage-images/" in url:
                obj_name = url.rsplit("/", 1)[-1]
                if obj_name in stored_objects:
                    return _FakeHttpResponse(200)
                raise urllib.error.HTTPError(
                    url, 404, "Not Found", hdrs=None, fp=BytesIO(b'{"error":"not_found"}')
                )
            if method == "GET" and "/storage/v1/object/authenticated/road-damage-images/" in url:
                obj_name = url.rsplit("/", 1)[-1]
                if obj_name in stored_objects:
                    return _FakeHttpResponse(200, stored_objects[obj_name])
                raise urllib.error.HTTPError(
                    url,
                    400,
                    "Bad Request",
                    hdrs=None,
                    fp=BytesIO(json.dumps({"statusCode": "404", "error": "not_found"}).encode()),
                )
            raise AssertionError(f"Unexpected request: {method} {url}")

        upload = UploadFile(
            file=BytesIO(png_bytes),
            filename="pothole.png",
            headers=Headers({"content-type": "image/png"}),
        )

        with (
            patch.object(settings, "STORAGE_BACKEND", "supabase"),
            patch.object(settings, "SUPABASE_URL", "https://example.supabase.co"),
            patch.object(settings, "SUPABASE_SECRET_KEY", "sb_secret_test_only_key"),
            patch.object(settings, "SUPABASE_BUCKET", "road-damage-images"),
            patch("app.services.image_service.urllib.request.urlopen", side_effect=fake_urlopen),
        ):
            try:
                res = await image_service.save_uploaded_image(upload)
            finally:
                await upload.close()

            self.assertTrue(res.success)
            self.assertEqual(res.content_type, "image/png")
            self.assertEqual(res.storage_path, f"road-damage-images/{res.stored_filename}")

            image_service.ensure_uploaded_image_exists(res.image_id)
            fetched_bytes, media_type = image_service.get_uploaded_image_bytes(res.image_id)
            self.assertEqual(fetched_bytes, png_bytes)
            self.assertEqual(media_type, "image/png")

            # Missing image raises 404
            missing_id = str(uuid.uuid4())
            with self.assertRaises(HTTPException) as missing_ctx:
                image_service.get_uploaded_image_bytes(missing_id)
            self.assertEqual(missing_ctx.exception.status_code, 404)

        self.assertTrue(len(seen_headers) >= 3)
        for h in seen_headers:
            self.assertEqual(h.get("Apikey"), "sb_secret_test_only_key")
            self.assertNotIn("Authorization", h)

    async def test_supabase_missing_object_and_auth_failures(self) -> None:
        png_bytes = _make_png_bytes()
        missing_id = str(uuid.uuid4())

        # Missing object on HEAD (ensure_uploaded_image_exists) -> 404
        def fake_not_found(req, timeout=15.0):
            raise urllib.error.HTTPError(
                req.full_url,
                404,
                "Not Found",
                hdrs=None,
                fp=BytesIO(b'{"statusCode":"404","error":"not_found"}'),
            )

        with (
            patch.object(settings, "STORAGE_BACKEND", "supabase"),
            patch.object(settings, "SUPABASE_URL", "https://example.supabase.co"),
            patch.object(settings, "SUPABASE_SECRET_KEY", "sb_secret_test_only_key"),
            patch.object(settings, "SUPABASE_BUCKET", "road-damage-images"),
            patch("app.services.image_service.urllib.request.urlopen", side_effect=fake_not_found),
        ):
            with self.assertRaises(HTTPException) as exists_ctx:
                image_service.ensure_uploaded_image_exists(missing_id)
            self.assertEqual(exists_ctx.exception.status_code, 404)

        # Auth failure (401/403) on upload, HEAD, and GET -> fails closed with 503 and no secret leak
        for status_code in (401, 403):
            upload = UploadFile(
                file=BytesIO(png_bytes),
                filename="auth_fail.png",
                headers=Headers({"content-type": "image/png"}),
            )

            def fake_auth_error(req, timeout=15.0, code=status_code):
                raise urllib.error.HTTPError(
                    req.full_url,
                    code,
                    "Unauthorized" if code == 401 else "Forbidden",
                    hdrs=None,
                    fp=BytesIO(b'{"error":"invalid api key"}'),
                )

            with (
                patch.object(settings, "STORAGE_BACKEND", "supabase"),
                patch.object(settings, "SUPABASE_URL", "https://example.supabase.co"),
                patch.object(settings, "SUPABASE_SECRET_KEY", "sb_secret_test_only_key"),
                patch.object(settings, "SUPABASE_BUCKET", "road-damage-images"),
                patch("app.services.image_service.urllib.request.urlopen", side_effect=fake_auth_error),
            ):
                try:
                    with self.assertRaises(HTTPException) as up_ctx:
                        await image_service.save_uploaded_image(upload)
                    self.assertEqual(up_ctx.exception.status_code, 503)
                    self.assertNotIn("sb_secret", str(up_ctx.exception.detail))

                    with self.assertRaises(HTTPException) as head_ctx:
                        image_service.ensure_uploaded_image_exists(missing_id)
                    self.assertEqual(head_ctx.exception.status_code, 503)
                    self.assertNotIn("sb_secret", str(head_ctx.exception.detail))

                    with self.assertRaises(HTTPException) as get_ctx:
                        image_service.get_uploaded_image_bytes(missing_id)
                    self.assertEqual(get_ctx.exception.status_code, 503)
                    self.assertNotIn("sb_secret", str(get_ctx.exception.detail))
                finally:
                    await upload.close()

    async def test_supabase_rejects_invalid_file_before_network(self) -> None:
        upload = UploadFile(
            file=BytesIO(b"not-a-valid-image"),
            filename="fake.png",
            headers=Headers({"content-type": "image/png"}),
        )
        with (
            patch.object(settings, "STORAGE_BACKEND", "supabase"),
            patch.object(settings, "SUPABASE_URL", "https://example.supabase.co"),
            patch.object(settings, "SUPABASE_SECRET_KEY", "sb_secret_test_only_key"),
            patch(
                "app.services.image_service.urllib.request.urlopen",
                side_effect=AssertionError("Network must not be called for invalid images"),
            ),
        ):
            try:
                with self.assertRaises(HTTPException) as ctx:
                    await image_service.save_uploaded_image(upload)
                self.assertEqual(ctx.exception.status_code, 400)
            finally:
                await upload.close()

    async def test_supabase_missing_credentials_and_network_failure_fail_closed(self) -> None:
        png_bytes = _make_png_bytes()
        upload = UploadFile(
            file=BytesIO(png_bytes),
            filename="road.png",
            headers=Headers({"content-type": "image/png"}),
        )
        with (
            patch.object(settings, "STORAGE_BACKEND", "supabase"),
            patch.object(settings, "SUPABASE_URL", ""),
            patch.object(settings, "SUPABASE_SECRET_KEY", ""),
        ):
            try:
                with self.assertRaises(HTTPException) as ctx:
                    await image_service.save_uploaded_image(upload)
                self.assertEqual(ctx.exception.status_code, 503)
                self.assertNotIn("sb_secret", str(ctx.exception.detail))
            finally:
                await upload.close()

        # Network timeout raises 503 without falling back to local disk
        upload2 = UploadFile(
            file=BytesIO(png_bytes),
            filename="road.png",
            headers=Headers({"content-type": "image/png"}),
        )
        with (
            patch.object(settings, "STORAGE_BACKEND", "supabase"),
            patch.object(settings, "SUPABASE_URL", "https://example.supabase.co"),
            patch.object(settings, "SUPABASE_SECRET_KEY", "sb_secret_test_only_key"),
            patch(
                "app.services.image_service.urllib.request.urlopen",
                side_effect=urllib.error.URLError("timed out"),
            ),
        ):
            try:
                with self.assertRaises(HTTPException) as net_ctx:
                    await image_service.save_uploaded_image(upload2)
                self.assertEqual(net_ctx.exception.status_code, 503)
            finally:
                await upload2.close()

    async def test_local_storage_compatibility(self) -> None:
        png_bytes = _make_png_bytes()
        upload = UploadFile(
            file=BytesIO(png_bytes),
            filename="local.png",
            headers=Headers({"content-type": "image/png"}),
        )
        saved_path: Path | None = None
        with patch.object(settings, "STORAGE_BACKEND", "local"):
            try:
                res = await image_service.save_uploaded_image(upload)
                saved_path = settings.UPLOAD_DIR / res.stored_filename
                self.assertTrue(saved_path.is_file())
                image_service.ensure_uploaded_image_exists(res.image_id)
                data, mime = image_service.get_uploaded_image_bytes(res.image_id)
                self.assertEqual(data, png_bytes)
                self.assertEqual(mime, "image/png")
            finally:
                await upload.close()
                if saved_path is not None and saved_path.exists():
                    saved_path.unlink()


if __name__ == "__main__":
    unittest.main()
