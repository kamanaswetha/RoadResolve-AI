"""Download and SHA-256 verify the official Sparrow RDD2022 ONNX model for deployment."""

import hashlib
import os
from pathlib import Path
import shutil
import sys
import urllib.error
import urllib.request

BACKEND_DIR = Path(__file__).resolve().parents[1]
DEFAULT_MODEL_PATH = BACKEND_DIR / "models" / "sparrow-rdd2022.onnx"
SPARROW_MODEL_URL = (
    "https://huggingface.co/Solenvo/sparrow-rdd2022/resolve/main/sparrow-rdd2022.onnx"
)
SPARROW_MODEL_SHA256 = (
    "dd23bb11f41dde3155398833464e9ce74efed153f6af64d4ab40cc046bfa1f20"
)
SPARROW_MODEL_SIZE_BYTES = 17786034
CHUNK_SIZE = 1024 * 1024  # 1 MB


def resolve_target_path(raw_env_path: str | None = None) -> Path:
    """Resolve SPARROW_MODEL_PATH relative to backend/ if provided, else default."""
    cleaned = (raw_env_path if raw_env_path is not None else os.getenv("SPARROW_MODEL_PATH", "")).strip()
    if not cleaned:
        return DEFAULT_MODEL_PATH
    candidate = Path(cleaned)
    return candidate if candidate.is_absolute() else BACKEND_DIR / candidate


def compute_sha256(file_path: Path) -> str:
    """Compute lowercase hexadecimal SHA-256 digest of a file."""
    digest = hashlib.sha256()
    with file_path.open("rb") as handle:
        while True:
            chunk = handle.read(CHUNK_SIZE)
            if not chunk:
                break
            digest.update(chunk)
    return digest.hexdigest()


def ensure_sparrow_model(
    target_path: Path | None = None,
    *,
    url: str = SPARROW_MODEL_URL,
    expected_sha256: str = SPARROW_MODEL_SHA256,
    expected_size: int = SPARROW_MODEL_SIZE_BYTES,
    timeout_seconds: float = 120.0,
) -> Path:
    """Ensure the exact verified Sparrow ONNX model exists at target_path."""
    dest = target_path or resolve_target_path()
    dest.parent.mkdir(parents=True, exist_ok=True)

    if dest.is_file():
        existing_size = dest.stat().st_size
        existing_sha = compute_sha256(dest)
        if existing_size == expected_size and existing_sha == expected_sha256:
            print(f"Sparrow ONNX model already verified at {dest} ({existing_size} bytes).")
            return dest
        print(
            f"Existing file at {dest} failed verification "
            f"(size={existing_size}, sha256={existing_sha}); re-downloading."
        )

    part_path = dest.with_suffix(dest.suffix + ".part")
    if part_path.exists():
        part_path.unlink()

    req = urllib.request.Request(
        url,
        method="GET",
        headers={"User-Agent": "RoadResolve-Build/1.0"},
    )
    digest = hashlib.sha256()
    total_bytes = 0

    try:
        with urllib.request.urlopen(req, timeout=timeout_seconds) as resp:
            with part_path.open("wb") as out:
                while True:
                    chunk = resp.read(CHUNK_SIZE)
                    if not chunk:
                        break
                    out.write(chunk)
                    digest.update(chunk)
                    total_bytes += len(chunk)
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, OSError) as exc:
        if part_path.exists():
            part_path.unlink()
        raise RuntimeError(f"Failed to download Sparrow ONNX model: {exc}") from exc

    actual_sha256 = digest.hexdigest()
    if total_bytes != expected_size or actual_sha256 != expected_sha256:
        if part_path.exists():
            part_path.unlink()
        raise RuntimeError(
            "Downloaded Sparrow ONNX model failed integrity verification: "
            f"expected size={expected_size} sha256={expected_sha256}, "
            f"got size={total_bytes} sha256={actual_sha256}."
        )

    shutil.move(str(part_path), str(dest))
    print(f"Downloaded and verified Sparrow ONNX model at {dest} ({total_bytes} bytes).")
    return dest


def main() -> int:
    try:
        ensure_sparrow_model()
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
