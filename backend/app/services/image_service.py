"""Service module for validating and storing uploaded road damage images."""

from io import BytesIO
import json
from pathlib import Path
import urllib.error
import urllib.parse
import urllib.request
import uuid

from fastapi import HTTPException, UploadFile, status
from PIL import Image, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from app.core.config import settings
from app.schemas.report import ImageUploadResponse

STORAGE_TIMEOUT_SECONDS = 15.0

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}
# Map Pillow's detected image format to canonical extension and MIME type.
PILLOW_FORMAT_METADATA: dict[str, tuple[str, str]] = {
    "JPEG": (".jpg", "image/jpeg"),
    "PNG": (".png", "image/png"),
    "WEBP": (".webp", "image/webp"),
}
READ_CHUNK_SIZE = 1024 * 1024  # 1 MB


async def _read_upload_with_limit(file: UploadFile, max_bytes: int) -> bytes:
    """Read uploaded file bytes while enforcing the maximum upload size."""
    chunks: list[bytes] = []
    total_bytes = 0

    while True:
        chunk = await file.read(READ_CHUNK_SIZE)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail="File size exceeds the 5 MB maximum upload limit.",
            )
        chunks.append(chunk)

    contents = b"".join(chunks)
    if not contents:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    return contents


def _validate_image_metadata(original_filename: str, content_type: str | None) -> None:
    """Validate filename extension and MIME type before inspecting image bytes."""
    extension = Path(original_filename).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported file extension. Allowed formats: JPEG, JPG, PNG, WEBP.",
        )

    if content_type:
        normalized_type = content_type.split(";")[0].strip().lower()
        if normalized_type != "application/octet-stream" and normalized_type not in ALLOWED_CONTENT_TYPES:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail="Unsupported content type. Allowed formats: JPEG, JPG, PNG, WEBP.",
            )


def _verify_image_content(contents: bytes) -> tuple[str, str]:
    """Verify actual image data using Pillow and return canonical extension and MIME type."""
    try:
        with Image.open(BytesIO(contents)) as img:
            detected_format = (img.format or "").upper()
            img.verify()

        if detected_format not in PILLOW_FORMAT_METADATA:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail="Unsupported image format. Allowed formats: JPEG, JPG, PNG, WEBP.",
            )

        # Re-open to decode pixel data and catch truncated or corrupted payloads.
        with Image.open(BytesIO(contents)) as img:
            img.load()
    except HTTPException:
        raise
    except (
        UnidentifiedImageError,
        Image.DecompressionBombError,
        OSError,
        SyntaxError,
        ValueError,
    ) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file.",
        ) from exc

    return PILLOW_FORMAT_METADATA[detected_format]


async def validate_and_read_image(
    file: UploadFile,
) -> tuple[bytes, str, str, str]:
    """Validate an uploaded image via metadata, 5 MB limit, and Pillow checks."""
    original_filename = Path(file.filename).name if file.filename else ""
    if not original_filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A filename is required for image upload.",
        )

    _validate_image_metadata(original_filename, file.content_type)
    contents = await _read_upload_with_limit(file, settings.MAX_IMAGE_SIZE_BYTES)
    canonical_ext, verified_content_type = await run_in_threadpool(
        _verify_image_content,
        contents,
    )
    return contents, original_filename, canonical_ext, verified_content_type


def _ensure_supabase_configured() -> tuple[str, str, str]:
    """Fail closed when Supabase storage is selected without valid configuration."""
    if not settings.is_supabase_storage_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cloud image storage is not configured on this server.",
        )
    return settings.SUPABASE_URL, settings.SUPABASE_SECRET_KEY, settings.SUPABASE_BUCKET


def _supabase_headers(secret_key: str, content_type: str | None = None) -> dict[str, str]:
    headers: dict[str, str] = {
        "apikey": secret_key,
    }
    if not secret_key.startswith("sb_secret_"):
        headers["Authorization"] = f"Bearer {secret_key}"
    if content_type:
        headers["Content-Type"] = content_type
    return headers


def _is_supabase_not_found(err: urllib.error.HTTPError) -> bool:
    if err.code == 404:
        return True
    if err.code == 400:
        try:
            body = err.read().decode("utf-8", errors="ignore")
            parsed = json.loads(body)
            return str(parsed.get("statusCode", "")) == "404" or "not_found" in str(
                parsed.get("error", "")
            ).lower()
        except Exception:
            return False
    return False


def _supabase_upload_bytes(
    object_name: str,
    contents: bytes,
    content_type: str,
) -> None:
    base_url, secret_key, bucket = _ensure_supabase_configured()
    safe_bucket = urllib.parse.quote(bucket, safe="")
    safe_object = urllib.parse.quote(object_name, safe="")
    url = f"{base_url}/storage/v1/object/{safe_bucket}/{safe_object}"
    headers = _supabase_headers(secret_key, content_type=content_type)
    headers["x-upsert"] = "false"

    req = urllib.request.Request(url, data=contents, method="POST", headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=STORAGE_TIMEOUT_SECONDS) as resp:
            if resp.status not in (200, 201):
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Failed to store uploaded image in cloud storage.",
                )
    except HTTPException:
        raise
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, OSError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cloud image storage is currently unavailable.",
        ) from exc


def _supabase_fetch_image(normalized_id: str) -> tuple[bytes, str]:
    """Download a validated image UUID from private Supabase Storage."""
    base_url, secret_key, bucket = _ensure_supabase_configured()
    safe_bucket = urllib.parse.quote(bucket, safe="")
    headers = _supabase_headers(secret_key)

    for ext, media_type in PILLOW_FORMAT_METADATA.values():
        safe_object = urllib.parse.quote(f"{normalized_id}{ext}", safe="")
        url = f"{base_url}/storage/v1/object/authenticated/{safe_bucket}/{safe_object}"
        req = urllib.request.Request(url, method="GET", headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=STORAGE_TIMEOUT_SECONDS) as resp:
                data = resp.read()
                return data, media_type
        except urllib.error.HTTPError as err:
            if _is_supabase_not_found(err):
                continue
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Cloud image storage is currently unavailable.",
            ) from err
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Cloud image storage is currently unavailable.",
            ) from exc

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"Uploaded image '{normalized_id}' was not found.",
    )


def _supabase_object_exists(normalized_id: str) -> bool:
    """Verify whether a validated image UUID exists in private Supabase Storage."""
    base_url, secret_key, bucket = _ensure_supabase_configured()
    safe_bucket = urllib.parse.quote(bucket, safe="")
    headers = _supabase_headers(secret_key)

    for ext, _ in PILLOW_FORMAT_METADATA.values():
        safe_object = urllib.parse.quote(f"{normalized_id}{ext}", safe="")
        url = f"{base_url}/storage/v1/object/authenticated/{safe_bucket}/{safe_object}"
        req = urllib.request.Request(url, method="HEAD", headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=STORAGE_TIMEOUT_SECONDS) as resp:
                if resp.status == 200:
                    return True
        except urllib.error.HTTPError as err:
            if _is_supabase_not_found(err):
                continue
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Cloud image storage is currently unavailable.",
            ) from err
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Cloud image storage is currently unavailable.",
            ) from exc

    return False


async def save_uploaded_image(file: UploadFile) -> ImageUploadResponse:
    """Validate an uploaded road image and store it in local or Supabase storage."""
    contents, original_filename, canonical_ext, verified_content_type = (
        await validate_and_read_image(file)
    )

    image_id = str(uuid.uuid4())
    stored_filename = f"{image_id}{canonical_ext}"

    if settings.STORAGE_BACKEND == "supabase":
        await run_in_threadpool(
            _supabase_upload_bytes,
            stored_filename,
            contents,
            verified_content_type,
        )
        storage_path = f"{settings.SUPABASE_BUCKET}/{stored_filename}"
    else:
        upload_dir = settings.UPLOAD_DIR
        try:
            upload_dir.mkdir(parents=True, exist_ok=True)
            destination = upload_dir / stored_filename
            destination.write_bytes(contents)
        except OSError as exc:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to save uploaded image to storage.",
            ) from exc
        storage_path = f"uploads/{stored_filename}"

    return ImageUploadResponse(
        success=True,
        image_id=image_id,
        stored_filename=stored_filename,
        original_filename=original_filename,
        storage_path=storage_path,
        file_size=len(contents),
        content_type=verified_content_type,
    )


def _normalize_image_id(image_id: str) -> str:
    try:
        return str(uuid.UUID(image_id.strip()))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="image_id must be a valid UUID string.",
        ) from exc


def resolve_uploaded_image_path(image_id: str) -> tuple[Path, str]:
    """Resolve a validated UUID image_id to its local file path and MIME type."""
    normalized_id = _normalize_image_id(image_id)
    upload_dir = settings.UPLOAD_DIR.resolve()
    for ext, media_type in PILLOW_FORMAT_METADATA.values():
        candidate = (upload_dir / f"{normalized_id}{ext}").resolve()
        if candidate.is_relative_to(upload_dir) and candidate.is_file():
            return candidate, media_type

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"Uploaded image '{normalized_id}' was not found.",
    )


def get_uploaded_image_bytes(image_id: str) -> tuple[bytes, str]:
    """Retrieve validated image bytes and MIME type from the active storage backend."""
    normalized_id = _normalize_image_id(image_id)
    if settings.STORAGE_BACKEND == "supabase":
        return _supabase_fetch_image(normalized_id)
    image_path, media_type = resolve_uploaded_image_path(normalized_id)
    return image_path.read_bytes(), media_type


def build_image_url(image_id: str | None) -> str | None:
    """Return the relative API retrieval path for an uploaded image UUID."""
    if not image_id:
        return None
    try:
        normalized_id = str(uuid.UUID(image_id.strip()))
    except ValueError:
        return None
    api_prefix = settings.API_PREFIX.rstrip("/")
    return f"{api_prefix}/reports/images/{normalized_id}"


def ensure_uploaded_image_exists(image_id: str) -> None:
    """Verify that image_id is a valid UUID matching an uploaded image."""
    normalized_id = _normalize_image_id(image_id)
    if settings.STORAGE_BACKEND == "supabase":
        if not _supabase_object_exists(normalized_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Uploaded image '{normalized_id}' was not found.",
            )
        return
    resolve_uploaded_image_path(normalized_id)
