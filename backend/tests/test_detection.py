"""Tests for Sparrow ONNX road-damage detection routes and service."""

from io import BytesIO
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import threading
import time
import unittest
from unittest.mock import patch
import urllib.error
import urllib.request
import uuid

from fastapi import HTTPException, UploadFile
import numpy as np
from PIL import Image
from starlette.datastructures import Headers

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_DIR.parent
SRC_ASSETS_DIR = REPO_ROOT / "roadresolve-frontend" / "src" / "assets"
DIST_ASSETS_DIR = REPO_ROOT / "roadresolve-frontend" / "dist" / "assets"


def _find_sample_image(stem: str) -> Path | None:
    """Locate a sample road image from frontend source or built dist assets if present."""
    direct = SRC_ASSETS_DIR / f"{stem}.jpg"
    if direct.is_file():
        return direct
    if DIST_ASSETS_DIR.is_dir():
        matches = sorted(DIST_ASSETS_DIR.glob(f"{stem}-*.jpg"))
        if matches:
            return matches[0]
    return None

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import _parse_float_setting, _parse_int_setting, settings
from app.services import detection_service, image_service


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _make_image_bytes(fmt: str) -> bytes:
    buf = BytesIO()
    Image.new("RGB", (32, 32), color=(120, 120, 120)).save(buf, format=fmt)
    return buf.getvalue()


def _start_uvicorn(extra_env: dict[str, str] | None = None) -> tuple[subprocess.Popen[bytes], str]:
    port = _find_free_port()
    base_url = f"http://127.0.0.1:{port}"
    env = os.environ.copy()
    if extra_env:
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
                with urllib.request.urlopen(f"{base_url}/health", timeout=2) as resp:
                    if resp.status == 200:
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


def _post_multipart(
    url: str,
    filename: str,
    content_type: str,
    data: bytes,
) -> tuple[int, dict]:
    boundary = f"----RoadResolveDetect{uuid.uuid4().hex}"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n"
    ).encode("utf-8") + data + f"\r\n--{boundary}--\r\n".encode("utf-8")

    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        return err.code, json.loads(err.read().decode("utf-8"))


class _DummySession:
    """Minimal mock ONNX session for deterministic unit tests."""

    def __init__(self, output_tensors: np.ndarray | list[np.ndarray]) -> None:
        self._outputs = (
            output_tensors if isinstance(output_tensors, list) else [output_tensors]
        )
        self.calls = 0

    def run(self, _output_names: object, _feed: dict) -> list[np.ndarray]:
        idx = min(self.calls, len(self._outputs) - 1)
        self.calls += 1
        return [self._outputs[idx]]


class DetectionServiceUnitTest(unittest.TestCase):
    """Deterministic unit tests for Sparrow detection service logic."""

    def tearDown(self) -> None:
        detection_service.reset_detection_session()

    def test_missing_model_returns_unavailable_without_path_leak(self) -> None:
        detection_service.reset_detection_session()
        missing_path = BACKEND_DIR / "models" / "does_not_exist_12345.onnx"
        with patch.object(settings, "SPARROW_MODEL_PATH", missing_path):
            status_res = detection_service.get_detection_status()
            self.assertFalse(status_res.model_loaded)
            self.assertEqual(status_res.status, "unavailable")
            self.assertNotIn("does_not_exist", status_res.message)
            self.assertNotIn("\\", status_res.message)

            with self.assertRaises(detection_service.ModelUnavailableError) as ctx:
                detection_service.analyze_road_image_bytes(_make_image_bytes("PNG"))
            self.assertNotIn("does_not_exist", str(ctx.exception))

    def test_no_detections_returns_clean_empty_response(self) -> None:
        empty_out = np.zeros((1, 640, 6), dtype=np.float32)
        fake_loaded = detection_service._SparrowSession(
            session=_DummySession(empty_out),  # type: ignore[arg-type]
            input_name="images",
            in_h=640,
            in_w=640,
            class_names=["D00", "D10", "D20", "D40"],
        )
        with patch.object(detection_service, "_get_or_load_session", return_value=fake_loaded):
            res = detection_service.analyze_road_image_bytes(_make_image_bytes("PNG"))

        self.assertTrue(res.success)
        self.assertFalse(res.damage_detected)
        self.assertIsNone(res.suggested_damage_type)
        self.assertEqual(res.detections, [])
        self.assertEqual(res.image_width, 32)
        self.assertEqual(res.image_height, 32)

    def test_multi_class_selects_highest_confidence_and_keeps_all(self) -> None:
        raw = np.zeros((1, 640, 6), dtype=np.float32)
        # D00 Longitudinal Crack (conf 0.55) -> mapped_damage_type = crack
        raw[0, 0] = [100.0, 100.0, 220.0, 260.0, 0.55, 0.0]
        # D40 Pothole (conf 0.82) -> mapped_damage_type = pothole (highest)
        raw[0, 1] = [300.0, 300.0, 460.0, 460.0, 0.82, 3.0]

        fake_loaded = detection_service._SparrowSession(
            session=_DummySession(raw),  # type: ignore[arg-type]
            input_name="images",
            in_h=640,
            in_w=640,
            class_names=["D00", "D10", "D20", "D40"],
        )
        with patch.object(detection_service, "_get_or_load_session", return_value=fake_loaded):
            res = detection_service.analyze_road_image_bytes(_make_image_bytes("PNG"))

        self.assertTrue(res.damage_detected)
        self.assertEqual(res.suggested_damage_type.value, "pothole")
        self.assertEqual(len(res.detections), 2)
        self.assertEqual(res.detections[0].class_code, "D40")
        self.assertAlmostEqual(res.detections[0].confidence, 0.82, places=3)
        self.assertEqual(res.detections[1].class_code, "D00")
        self.assertAlmostEqual(res.detections[1].confidence, 0.55, places=3)

    def test_baseline_success_skips_fallback(self) -> None:
        raw_base = np.zeros((1, 640, 6), dtype=np.float32)
        raw_base[0, 0] = [100.0, 100.0, 300.0, 300.0, 0.42, 0.0]  # D00 crack
        raw_fb = np.zeros((1, 640, 6), dtype=np.float32)
        raw_fb[0, 0] = [150.0, 150.0, 400.0, 400.0, 0.90, 3.0]
        dummy = _DummySession([raw_base, raw_fb])
        fake_loaded = detection_service._SparrowSession(
            session=dummy,  # type: ignore[arg-type]
            input_name="images",
            in_h=640,
            in_w=640,
            class_names=["D00", "D10", "D20", "D40"],
        )
        with patch.object(detection_service, "_get_or_load_session", return_value=fake_loaded):
            res = detection_service.analyze_road_image_bytes(_make_image_bytes("PNG"))

        self.assertEqual(dummy.calls, 1)
        self.assertTrue(res.damage_detected)
        self.assertEqual(res.suggested_damage_type.value, "crack")
        self.assertEqual(res.detections[0].class_code, "D00")

    def test_empty_baseline_triggers_d40_fallback_with_exact_coord_restoration(self) -> None:
        # 1280x640 image with scale_factor=0.65 -> nw=416, nh=208, left=112, top=216
        # sx = 416/1280 = 0.325, sy = 208/640 = 0.325
        # Letterbox [112 + 100*0.325, 216 + 200*0.325, 112 + 500*0.325, 216 + 400*0.325]
        # = [144.5, 281.0, 274.5, 346.0] -> restores to [100, 200, 500, 400]
        buf = BytesIO()
        Image.new("RGB", (1280, 640), color=(90, 90, 90)).save(buf, format="PNG")
        img_bytes = buf.getvalue()

        empty_base = np.zeros((1, 640, 6), dtype=np.float32)
        fb_out = np.zeros((1, 640, 6), dtype=np.float32)
        fb_out[0, 0] = [144.5, 281.0, 274.5, 346.0, 0.72, 3.0]  # D40 >= 0.55

        dummy = _DummySession([empty_base, fb_out])
        fake_loaded = detection_service._SparrowSession(
            session=dummy,  # type: ignore[arg-type]
            input_name="images",
            in_h=640,
            in_w=640,
            class_names=["D00", "D10", "D20", "D40"],
        )
        with patch.object(detection_service, "_get_or_load_session", return_value=fake_loaded):
            res = detection_service.analyze_road_image_bytes(img_bytes)

        self.assertEqual(dummy.calls, 2)
        self.assertTrue(res.damage_detected)
        self.assertEqual(res.suggested_damage_type.value, "pothole")
        self.assertEqual(len(res.detections), 1)
        box = res.detections[0].bbox
        self.assertAlmostEqual(box.x1, 100.0, places=1)
        self.assertAlmostEqual(box.y1, 200.0, places=1)
        self.assertAlmostEqual(box.x2, 500.0, places=1)
        self.assertAlmostEqual(box.y2, 400.0, places=1)

    def test_fallback_rejects_low_confidence_d40_and_non_d40_and_respects_disable_flag(self) -> None:
        empty_base = np.zeros((1, 640, 6), dtype=np.float32)
        fb_out = np.zeros((1, 640, 6), dtype=np.float32)
        fb_out[0, 0] = [200.0, 200.0, 440.0, 440.0, 0.85, 1.0]  # D10 crack (rejected)
        fb_out[0, 1] = [210.0, 210.0, 420.0, 420.0, 0.48, 3.0]  # D40 < 0.55 (rejected)

        dummy = _DummySession([empty_base, fb_out])
        fake_loaded = detection_service._SparrowSession(
            session=dummy,  # type: ignore[arg-type]
            input_name="images",
            in_h=640,
            in_w=640,
            class_names=["D00", "D10", "D20", "D40"],
        )
        with patch.object(detection_service, "_get_or_load_session", return_value=fake_loaded):
            res = detection_service.analyze_road_image_bytes(_make_image_bytes("PNG"))
        self.assertEqual(dummy.calls, 2)
        self.assertFalse(res.damage_detected)
        self.assertEqual(res.detections, [])

        # Disabled fallback runs only baseline
        dummy_disabled = _DummySession([empty_base, fb_out])
        fake_loaded_disabled = detection_service._SparrowSession(
            session=dummy_disabled,  # type: ignore[arg-type]
            input_name="images",
            in_h=640,
            in_w=640,
            class_names=["D00", "D10", "D20", "D40"],
        )
        with (
            patch.object(settings, "DETECTION_ENABLE_FALLBACK", False),
            patch.object(
                detection_service, "_get_or_load_session", return_value=fake_loaded_disabled
            ),
        ):
            res_disabled = detection_service.analyze_road_image_bytes(_make_image_bytes("PNG"))
        self.assertEqual(dummy_disabled.calls, 1)
        self.assertFalse(res_disabled.damage_detected)


class DetectionAPIIntegrationTest(unittest.TestCase):
    """Live API tests for /api/v1/detection/status and /api/v1/detection/analyze."""

    proc: subprocess.Popen[bytes] | None = None
    base_url: str

    @classmethod
    def setUpClass(cls) -> None:
        cls.proc, cls.base_url = _start_uvicorn()

    @classmethod
    def tearDownClass(cls) -> None:
        _stop_uvicorn(cls.proc)
        cls.proc = None

    def test_status_reports_sparrow_ready(self) -> None:
        with urllib.request.urlopen(f"{self.base_url}/api/v1/detection/status", timeout=5) as resp:
            self.assertEqual(resp.status, 200)
            payload = json.loads(resp.read().decode("utf-8"))

        self.assertEqual(payload["status"], "ready")
        self.assertTrue(payload["model_loaded"])
        self.assertEqual(payload["model_name"], "sparrow-rdd2022")
        self.assertEqual(payload["classes"], ["D00", "D10", "D20", "D40"])
        self.assertNotIn("backend", payload["message"].lower())

    def test_validation_rejects_empty_corrupted_unsupported_and_oversized(self) -> None:
        analyze_url = f"{self.base_url}/api/v1/detection/analyze"

        code, _ = _post_multipart(analyze_url, "empty.jpg", "image/jpeg", b"")
        self.assertEqual(code, 400)

        code, _ = _post_multipart(analyze_url, "broken.jpg", "image/jpeg", b"not-an-image")
        self.assertEqual(code, 400)

        code, _ = _post_multipart(analyze_url, "notes.txt", "text/plain", b"hello")
        self.assertEqual(code, 415)

        code, _ = _post_multipart(
            analyze_url, "disguised.jpg", "image/jpeg", _make_image_bytes("GIF")
        )
        self.assertEqual(code, 415)

        oversized = b"x" * (5 * 1024 * 1024 + 10)
        code, _ = _post_multipart(analyze_url, "huge.jpg", "image/jpeg", oversized)
        self.assertEqual(code, 413)

    def test_real_sample_images_and_no_upload_duplication(self) -> None:
        uploads_before = set((BACKEND_DIR / "uploads").iterdir())
        analyze_url = f"{self.base_url}/api/v1/detection/analyze"

        sample_pothole = _find_sample_image("sample-pothole")
        sample_crack = _find_sample_image("sample-crack")
        sample_repaired = _find_sample_image("sample-repaired")

        if sample_pothole is not None:
            code, data = _post_multipart(
                analyze_url, "sample-pothole.jpg", "image/jpeg", sample_pothole.read_bytes()
            )
            self.assertEqual(code, 200)
            self.assertTrue(data["success"])
            self.assertTrue(data["damage_detected"])
            self.assertEqual(data["suggested_damage_type"], "pothole")
            self.assertGreaterEqual(len(data["detections"]), 1)
            self.assertEqual(data["image_width"], 1344)
            self.assertEqual(data["image_height"], 756)
            self.assertGreater(data["inference_time_ms"], 0)
            first = data["detections"][0]
            self.assertEqual(first["class_code"], "D40")
            self.assertEqual(first["mapped_damage_type"], "pothole")
            self.assertEqual(set(first["bbox"].keys()), {"x1", "y1", "x2", "y2"})

        if sample_crack is not None:
            code, data = _post_multipart(
                analyze_url, "sample-crack.jpg", "image/jpeg", sample_crack.read_bytes()
            )
            self.assertEqual(code, 200)
            self.assertTrue(data["damage_detected"])
            self.assertEqual(data["suggested_damage_type"], "crack")
            self.assertEqual(data["detections"][0]["class_code"], "D20")

        if sample_repaired is not None:
            code, data = _post_multipart(
                analyze_url, "sample-repaired.jpg", "image/jpeg", sample_repaired.read_bytes()
            )
            self.assertEqual(code, 200)
            self.assertFalse(data["damage_detected"])
            self.assertIsNone(data["suggested_damage_type"])
            self.assertEqual(data["detections"], [])

        uploads_after = set((BACKEND_DIR / "uploads").iterdir())
        self.assertEqual(uploads_before, uploads_after)


class DetectionMissingModelAPITest(unittest.TestCase):
    """Verify HTTP 503 behavior when SPARROW_MODEL_PATH points to a missing file."""

    proc: subprocess.Popen[bytes] | None = None
    base_url: str

    @classmethod
    def setUpClass(cls) -> None:
        cls.proc, cls.base_url = _start_uvicorn(
            extra_env={"SPARROW_MODEL_PATH": "models/nonexistent_sparrow_test.onnx"}
        )

    @classmethod
    def tearDownClass(cls) -> None:
        _stop_uvicorn(cls.proc)
        cls.proc = None

    def test_missing_model_endpoints(self) -> None:
        with urllib.request.urlopen(f"{self.base_url}/api/v1/detection/status", timeout=5) as resp:
            self.assertEqual(resp.status, 200)
            status_body = json.loads(resp.read().decode("utf-8"))
        self.assertEqual(status_body["status"], "unavailable")
        self.assertFalse(status_body["model_loaded"])
        self.assertNotIn("nonexistent_sparrow_test", status_body["message"])

        code, err_body = _post_multipart(
            f"{self.base_url}/api/v1/detection/analyze",
            "road.png",
            "image/png",
            _make_image_bytes("PNG"),
        )
        self.assertEqual(code, 503)
        self.assertNotIn("nonexistent_sparrow_test", err_body["detail"])
        self.assertNotIn("\\", err_body["detail"])


class DetectionConfigValidationTest(unittest.TestCase):
    """Verify blank-fallback and strict range validation for detection settings."""

    def test_blank_detection_env_values_fall_back_to_defaults(self) -> None:
        self.assertEqual(
            _parse_float_setting(
                "DETECTION_CONFIDENCE_THRESHOLD",
                "   ",
                0.25,
                min_value=0.0,
                max_value=1.0,
            ),
            0.25,
        )
        self.assertEqual(
            _parse_float_setting(
                "DETECTION_IOU_THRESHOLD",
                "",
                0.65,
                min_value=0.0,
                max_value=1.0,
            ),
            0.65,
        )
        self.assertEqual(
            _parse_int_setting("DETECTION_MAX_DET", "  ", 100, min_value=1),
            100,
        )

        env = os.environ.copy()
        env["DETECTION_CONFIDENCE_THRESHOLD"] = ""
        env["DETECTION_IOU_THRESHOLD"] = "   "
        env["DETECTION_MAX_DET"] = ""
        proc = subprocess.run(
            [
                sys.executable,
                "-c",
                (
                    "import json; from app.core.config import settings; "
                    "print(json.dumps({"
                    "'conf': settings.DETECTION_CONFIDENCE_THRESHOLD, "
                    "'iou': settings.DETECTION_IOU_THRESHOLD, "
                    "'max_det': settings.DETECTION_MAX_DET}))"
                ),
            ],
            cwd=str(BACKEND_DIR),
            env=env,
            capture_output=True,
            text=True,
            check=True,
        )
        loaded = json.loads(proc.stdout.strip())
        self.assertEqual(loaded["conf"], 0.25)
        self.assertEqual(loaded["iou"], 0.65)
        self.assertEqual(loaded["max_det"], 100)

    def test_invalid_detection_env_values_raise_clear_errors(self) -> None:
        for bad_float in ("abc", "-0.1", "1.01", "nan", "inf"):
            with self.subTest(bad_float=bad_float):
                with self.assertRaises(ValueError) as ctx:
                    _parse_float_setting(
                        "DETECTION_CONFIDENCE_THRESHOLD",
                        bad_float,
                        0.25,
                        min_value=0.0,
                        max_value=1.0,
                    )
                self.assertIn("DETECTION_CONFIDENCE_THRESHOLD", str(ctx.exception))

        for bad_int in ("abc", "10.5", "0", "-3"):
            with self.subTest(bad_int=bad_int):
                with self.assertRaises(ValueError) as ctx:
                    _parse_int_setting(
                        "DETECTION_MAX_DET",
                        bad_int,
                        100,
                        min_value=1,
                    )
                self.assertIn("DETECTION_MAX_DET", str(ctx.exception))

        env = os.environ.copy()
        env["DETECTION_IOU_THRESHOLD"] = "1.5"
        proc = subprocess.run(
            [sys.executable, "-c", "from app.core.config import settings"],
            cwd=str(BACKEND_DIR),
            env=env,
            capture_output=True,
            text=True,
        )
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("DETECTION_IOU_THRESHOLD", proc.stderr)


class ImageValidationThreadpoolTest(unittest.IsolatedAsyncioTestCase):
    """Verify Pillow verification runs off the event loop and preserves validation rules."""

    async def test_verify_image_content_runs_in_worker_thread_without_saving(self) -> None:
        loop_thread_id = threading.get_ident()
        observed_threads: list[int] = []
        original_verify = image_service._verify_image_content

        def wrapped_verify(contents: bytes) -> tuple[str, str]:
            observed_threads.append(threading.get_ident())
            return original_verify(contents)

        uploads_before = set((BACKEND_DIR / "uploads").iterdir())
        png_bytes = _make_image_bytes("PNG")
        upload = UploadFile(
            file=BytesIO(png_bytes),
            filename="road.png",
            headers=Headers({"content-type": "image/png"}),
        )

        with patch.object(image_service, "_verify_image_content", side_effect=wrapped_verify):
            contents, orig_name, ext, ctype = await image_service.validate_and_read_image(
                upload
            )
        await upload.close()

        self.assertEqual(contents, png_bytes)
        self.assertEqual(orig_name, "road.png")
        self.assertEqual(ext, ".png")
        self.assertEqual(ctype, "image/png")
        self.assertEqual(len(observed_threads), 1)
        self.assertNotEqual(observed_threads[0], loop_thread_id)
        self.assertEqual(uploads_before, set((BACKEND_DIR / "uploads").iterdir()))

    async def test_validate_and_read_image_preserves_error_codes(self) -> None:
        cases = [
            ("empty.jpg", "image/jpeg", b"", 400),
            ("corrupt.jpg", "image/jpeg", b"invalid-bytes", 400),
            ("disguised.jpg", "image/jpeg", _make_image_bytes("GIF"), 415),
            ("notes.txt", "text/plain", b"hello", 415),
            ("huge.jpg", "image/jpeg", b"x" * (5 * 1024 * 1024 + 1), 413),
        ]
        for filename, content_type, payload, expected_code in cases:
            with self.subTest(filename=filename, expected_code=expected_code):
                upload = UploadFile(
                    file=BytesIO(payload),
                    filename=filename,
                    headers=Headers({"content-type": content_type}),
                )
                try:
                    with self.assertRaises(HTTPException) as ctx:
                        await image_service.validate_and_read_image(upload)
                    self.assertEqual(ctx.exception.status_code, expected_code)
                finally:
                    await upload.close()


if __name__ == "__main__":
    unittest.main()
