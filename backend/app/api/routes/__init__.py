"""API routes for road damage reports, AI detection, and repair tracking."""

from fastapi import APIRouter

from app.api.routes import detection, repairs, reports

# Central router that aggregates all modular feature routers.
api_router = APIRouter()
api_router.include_router(reports.router)
api_router.include_router(detection.router)
api_router.include_router(repairs.router)
