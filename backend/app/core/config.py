"""Application configuration loaded from environment variables."""

import os
from pathlib import Path

from dotenv import load_dotenv

# Load environment variables from backend/.env if present.
BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")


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

    # File upload settings
    UPLOAD_DIR: Path = BASE_DIR / "uploads"
    MAX_IMAGE_SIZE_BYTES: int = 5 * 1024 * 1024  # 5 MB


settings = Settings()
