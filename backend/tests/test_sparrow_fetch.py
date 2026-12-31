"""Unit tests for the Render build-time Sparrow ONNX model provisioning script."""

import hashlib
from io import BytesIO
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from scripts import fetch_sparrow_model


class _FakeModelResponse:
    def __init__(self, payload: bytes) -> None:
        self._buf = BytesIO(payload)

    def read(self, size: int = -1) -> bytes:
        return self._buf.read(size)

    def __enter__(self) -> "_FakeModelResponse":
        return self

    def __exit__(self, *_args: object) -> None:
        return None


class FetchSparrowModelTest(unittest.TestCase):
    """Verify SHA-256 verification and fail-closed error handling."""

    def test_skips_download_when_existing_file_matches_sha256(self) -> None:
        payload = b"verified-sparrow-onnx-bytes"
        digest = hashlib.sha256(payload).hexdigest()
        with tempfile.TemporaryDirectory() as tmpdir:
            target = Path(tmpdir) / "sparrow-rdd2022.onnx"
            target.write_bytes(payload)

            with patch(
                "scripts.fetch_sparrow_model.urllib.request.urlopen",
                side_effect=AssertionError("Should not download when checksum matches"),
            ):
                result = fetch_sparrow_model.ensure_sparrow_model(
                    target_path=target,
                    expected_sha256=digest,
                    expected_size=len(payload),
                )
            self.assertEqual(result, target)

    def test_downloads_and_verifies_sha256(self) -> None:
        payload = b"downloaded-sparrow-onnx-bytes"
        digest = hashlib.sha256(payload).hexdigest()
        with tempfile.TemporaryDirectory() as tmpdir:
            target = Path(tmpdir) / "models" / "sparrow-rdd2022.onnx"

            with patch(
                "scripts.fetch_sparrow_model.urllib.request.urlopen",
                return_value=_FakeModelResponse(payload),
            ):
                result = fetch_sparrow_model.ensure_sparrow_model(
                    target_path=target,
                    expected_sha256=digest,
                    expected_size=len(payload),
                )
            self.assertEqual(result, target)
            self.assertEqual(target.read_bytes(), payload)
            self.assertFalse(target.with_suffix(".onnx.part").exists())

    def test_fails_and_cleans_up_on_checksum_mismatch(self) -> None:
        payload = b"corrupted-sparrow-onnx-bytes"
        with tempfile.TemporaryDirectory() as tmpdir:
            target = Path(tmpdir) / "models" / "sparrow-rdd2022.onnx"

            with patch(
                "scripts.fetch_sparrow_model.urllib.request.urlopen",
                return_value=_FakeModelResponse(payload),
            ):
                with self.assertRaises(RuntimeError) as ctx:
                    fetch_sparrow_model.ensure_sparrow_model(
                        target_path=target,
                        expected_sha256="0" * 64,
                        expected_size=len(payload),
                    )
            self.assertIn("failed integrity verification", str(ctx.exception))
            self.assertFalse(target.exists())
            self.assertFalse(target.with_suffix(".onnx.part").exists())


if __name__ == "__main__":
    unittest.main()
