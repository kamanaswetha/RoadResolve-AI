"""Application configuration loaded from environment variables."""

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


def _parse_csv_list(raw_value: str, default: list[str]) -> list[str]:
    """Parse a comma-separated environment value, falling back to default if empty."""
    items = [item.strip() for item in raw_value.split(",") if item.strip()]
    return items or list(default)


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

    def get_database_url(self) -> str:
        """Return normalized DATABASE_URL configured for the psycopg2 driver."""
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql://", 1)
        if url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+psycopg2://", 1)
        return url


settings = Settings()
