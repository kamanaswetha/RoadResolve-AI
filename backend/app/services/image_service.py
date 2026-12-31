"""Service module for validating and storing uploaded road damage images."""

from io import BytesIO
from pathlib import Path
import uuid

from fastapi import HTTPException, UploadFile, status
from PIL import Image, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool

from app.core.config import settings
from app.schemas.report import ImageUploadResponse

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


async def save_uploaded_image(file: UploadFile) -> ImageUploadResponse:
    """Validate an uploaded road image and store it with a UUID filename."""
    contents, original_filename, canonical_ext, verified_content_type = (
        await validate_and_read_image(file)
    )

    image_id = str(uuid.uuid4())
    stored_filename = f"{image_id}{canonical_ext}"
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

    return ImageUploadResponse(
        success=True,
        image_id=image_id,
        stored_filename=stored_filename,
        original_filename=original_filename,
        storage_path=f"uploads/{stored_filename}",
        file_size=len(contents),
        content_type=verified_content_type,
    )


def resolve_uploaded_image_path(image_id: str) -> tuple[Path, str]:
    """Resolve a validated UUID image_id to its stored file path and MIME type."""
    try:
        normalized_id = str(uuid.UUID(image_id.strip()))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="image_id must be a valid UUID string.",
        ) from exc

    upload_dir = settings.UPLOAD_DIR.resolve()
    for ext, media_type in PILLOW_FORMAT_METADATA.values():
        candidate = (upload_dir / f"{normalized_id}{ext}").resolve()
        if candidate.is_relative_to(upload_dir) and candidate.is_file():
            return candidate, media_type

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"Uploaded image '{normalized_id}' was not found.",
    )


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
    """Verify that image_id is a valid UUID matching an uploaded image file."""
    resolve_uploaded_image_path(image_id)
