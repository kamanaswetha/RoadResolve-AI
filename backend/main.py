"""RoadResolve backend API entry point."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import api_router
from app.core.config import settings

# Initialize the FastAPI application using centralized settings.
app = FastAPI(
    title=settings.APP_NAME,
    description=settings.APP_DESCRIPTION,
    version=settings.APP_VERSION,
)

# Enable CORS for configured local frontend origins without credentials.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)

# Register modular API routes under the configured version prefix.
app.include_router(api_router, prefix=settings.API_PREFIX)


@app.get("/")
def read_root() -> dict[str, str]:
    """Return a welcome message and current backend status."""
    return {
        "message": "Welcome to the RoadResolve API",
        "status": "running",
    }


@app.get("/health")
def health_check() -> dict[str, str]:
    """Return the health status of the API."""
    return {
        "status": "healthy",
    }
