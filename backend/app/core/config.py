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
DEFAULT_DETECTION_ENABLE_FALLBACK = True
DEFAULT_DETECTION_FALLBACK_SCALE = 0.65
DEFAULT_DETECTION_FALLBACK_MIN_CONFIDENCE = 0.55
DEFAULT_DUPLICATE_DISTANCE_METRES = 50.0
DEFAULT_ADMIN_TOKEN_EXPIRE_MINUTES = 60
DEFAULT_STORAGE_BACKEND = "local"
DEFAULT_SUPABASE_BUCKET = "road-damage-images"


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


def _parse_bool_setting(name: str, raw_value: str, default: bool) -> bool:
    """Parse a boolean environment setting, falling back on blank values."""
    cleaned = raw_value.strip().lower()
    if not cleaned:
        return default
    if cleaned in {"1", "true", "yes", "on"}:
        return True
    if cleaned in {"0", "false", "no", "off"}:
        return False
    raise ValueError(
        f"Invalid {name} configuration {raw_value!r}: expected a boolean (true/false)."
    )


def _parse_storage_backend(raw_value: str) -> str:
    """Parse STORAGE_BACKEND setting ('local' or 'supabase'), defaulting to 'local'."""
    cleaned = raw_value.strip().lower()
    if not cleaned:
        return DEFAULT_STORAGE_BACKEND
    if cleaned in {"local", "supabase"}:
        return cleaned
    raise ValueError(
        f"Invalid STORAGE_BACKEND configuration {raw_value!r}: "
        "expected 'local' or 'supabase'."
    )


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
    DETECTION_ENABLE_FALLBACK: bool = _parse_bool_setting(
        "DETECTION_ENABLE_FALLBACK",
        os.getenv("DETECTION_ENABLE_FALLBACK", ""),
        DEFAULT_DETECTION_ENABLE_FALLBACK,
    )
    DETECTION_FALLBACK_SCALE: float = _parse_float_setting(
        "DETECTION_FALLBACK_SCALE",
        os.getenv("DETECTION_FALLBACK_SCALE", ""),
        DEFAULT_DETECTION_FALLBACK_SCALE,
        min_value=0.25,
        max_value=1.0,
    )
    DETECTION_FALLBACK_MIN_CONFIDENCE: float = _parse_float_setting(
        "DETECTION_FALLBACK_MIN_CONFIDENCE",
        os.getenv("DETECTION_FALLBACK_MIN_CONFIDENCE", ""),
        DEFAULT_DETECTION_FALLBACK_MIN_CONFIDENCE,
        min_value=0.0,
        max_value=1.0,
    )
    DUPLICATE_DISTANCE_METRES: float = _parse_float_setting(
        "DUPLICATE_DISTANCE_METRES",
        os.getenv("DUPLICATE_DISTANCE_METRES", ""),
        DEFAULT_DUPLICATE_DISTANCE_METRES,
        min_value=1.0,
        max_value=5000.0,
    )

    # Admin authentication settings (fail closed if missing/invalid)
    ADMIN_USERNAME: str = os.getenv("ADMIN_USERNAME", "").strip()
    ADMIN_PASSWORD_HASH: str = os.getenv("ADMIN_PASSWORD_HASH", "").strip()
    ADMIN_JWT_SECRET: str = os.getenv("ADMIN_JWT_SECRET", "").strip()
    ADMIN_TOKEN_EXPIRE_MINUTES: int = _parse_int_setting(
        "ADMIN_TOKEN_EXPIRE_MINUTES",
        os.getenv("ADMIN_TOKEN_EXPIRE_MINUTES", ""),
        DEFAULT_ADMIN_TOKEN_EXPIRE_MINUTES,
        min_value=5,
    )

    # Image storage settings ('local' for dev, 'supabase' for production)
    STORAGE_BACKEND: str = _parse_storage_backend(
        os.getenv("STORAGE_BACKEND", "")
    )
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    SUPABASE_SECRET_KEY: str = os.getenv("SUPABASE_SECRET_KEY", "").strip()
    SUPABASE_BUCKET: str = (
        os.getenv("SUPABASE_BUCKET", "").strip() or DEFAULT_SUPABASE_BUCKET
    )

    def is_supabase_storage_configured(self) -> bool:
        """Return True when Supabase Storage URL, secret key, and bucket are set."""
        return bool(
            self.SUPABASE_URL.startswith(("https://", "http://"))
            and self.SUPABASE_SECRET_KEY
            and self.SUPABASE_BUCKET
        )

    def is_admin_auth_configured(self) -> bool:
        """Return True only when admin username, bcrypt hash, and >=32B JWT secret are set."""
        if not self.ADMIN_USERNAME:
            return False
        if not self.ADMIN_PASSWORD_HASH.startswith(("$2a$", "$2b$", "$2y$")):
            return False
        if len(self.ADMIN_PASSWORD_HASH) < 59:
            return False
        if len(self.ADMIN_JWT_SECRET.encode("utf-8")) < 32:
            return False
        return True

    def get_database_url(self) -> str:
        """Return normalized DATABASE_URL configured for the psycopg2 driver."""
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql://", 1)
        if url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
        return url


settings = Settings()
