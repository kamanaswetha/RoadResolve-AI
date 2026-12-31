"""Application configuration loaded from environment variables."""

import math
import os
from pathlib import Path

from dotenv import load_dotenv

# Load environment variables from backend/.env if present.
BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")


DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
DEFAULT_DETECTION_CONFIDENCE_THRESHOLD = 0.25
DEFAULT_DETECTION_IOU_THRESHOLD = 0.65
DEFAULT_DETECTION_MAX_DET = 100


def _parse_csv_list(raw_value: str, default: list[str]) -> list[str]:
    """Parse a comma-separated environment value, falling back to default if empty."""
    items = [item.strip() for item in raw_value.split(",") if item.strip()]
    return items or list(default)


def _resolve_backend_path(raw_path: str, default_path: Path) -> Path:
    """Resolve an optional path setting relative to BASE_DIR."""
    cleaned = raw_path.strip()
    if not cleaned:
        return default_path
    candidate = Path(cleaned)
    return candidate if candidate.is_absolute() else BASE_DIR / candidate


def _parse_float_setting(
    name: str,
    raw_value: str,
    default: float,
    *,
    min_value: float,
    max_value: float,
) -> float:
    """Parse and validate a bounded float setting, falling back on blank values."""
    cleaned = raw_value.strip()
    if not cleaned:
        return default
    try:
        value = float(cleaned)
    except ValueError as exc:
        raise ValueError(
            f"Invalid {name} configuration {raw_value!r}: expected a finite number "
            f"between {min_value} and {max_value}."
        ) from exc
    if not math.isfinite(value) or not (min_value <= value <= max_value):
        raise ValueError(
            f"Invalid {name} configuration {raw_value!r}: expected a finite number "
            f"between {min_value} and {max_value}."
        )
    return value


def _parse_int_setting(
    name: str,
    raw_value: str,
    default: int,
    *,
    min_value: int,
) -> int:
    """Parse and validate an integer setting, falling back on blank values."""
    cleaned = raw_value.strip()
    if not cleaned:
        return default
    try:
        value = int(cleaned)
    except ValueError as exc:
        raise ValueError(
            f"Invalid {name} configuration {raw_value!r}: expected an integer >= "
            f"{min_value}."
        ) from exc
    if value < min_value:
        raise ValueError(
            f"Invalid {name} configuration {raw_value!r}: expected an integer >= "
            f"{min_value}."
        )
    return value


class Settings:
    """Central configuration settings for the RoadResolve API."""

    APP_NAME: str = os.getenv("APP_NAME", "RoadResolve API")
    APP_DESCRIPTION: str = os.getenv(
        "APP_DESCRIPTION",
        "AI-powered Road Damage Detection and Repair Tracking System",
    )
    APP_VERSION: str = os.getenv("APP_VERSION", "1.0.0")
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    API_PREFIX: str = os.getenv("API_PREFIX", "/api/v1")
    DATABASE_URL: str = os.getenv("DATABASE_URL", "")
    CORS_ORIGINS: list[str] = _parse_csv_list(
        os.getenv("CORS_ORIGINS", ""),
        DEFAULT_CORS_ORIGINS,
    )

    # File upload settings
    UPLOAD_DIR: Path = BASE_DIR / "uploads"
    MAX_IMAGE_SIZE_BYTES: int = 5 * 1024 * 1024  # 5 MB

    # AI detection settings (Sparrow ONNX CPU inference)
    SPARROW_MODEL_PATH: Path = _resolve_backend_path(
        os.getenv("SPARROW_MODEL_PATH", ""),
        BASE_DIR / "models" / "sparrow-rdd2022.onnx",
    )
    DETECTION_CONFIDENCE_THRESHOLD: float = _parse_float_setting(
        "DETECTION_CONFIDENCE_THRESHOLD",
        os.getenv("DETECTION_CONFIDENCE_THRESHOLD", ""),
        DEFAULT_DETECTION_CONFIDENCE_THRESHOLD,
        min_value=0.0,
        max_value=1.0,
    )
    DETECTION_IOU_THRESHOLD: float = _parse_float_setting(
        "DETECTION_IOU_THRESHOLD",
        os.getenv("DETECTION_IOU_THRESHOLD", ""),
        DEFAULT_DETECTION_IOU_THRESHOLD,
        min_value=0.0,
        max_value=1.0,
    )
    DETECTION_MAX_DET: int = _parse_int_setting(
        "DETECTION_MAX_DET",
        os.getenv("DETECTION_MAX_DET", ""),
        DEFAULT_DETECTION_MAX_DET,
        min_value=1,
    )

    def get_database_url(self) -> str:
        """Return normalized DATABASE_URL configured for the psycopg2 driver."""
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql://", 1)
        if url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
        return url


settings = Settings()
