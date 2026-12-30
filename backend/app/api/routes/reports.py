"""API routes for submitting and viewing road damage reports."""

from fastapi import APIRouter, File, UploadFile, status

from app.schemas.report import (
    ImageUploadResponse,
    ReportCreate,
    ReportCreateResponse,
    ReportListResponse,
)
from app.services.image_service import ensure_uploaded_image_exists, save_uploaded_image

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/", response_model=ReportListResponse)
def list_reports() -> ReportListResponse:
    """List road damage reports (placeholder until database integration)."""
    return ReportListResponse(
        items=[],
        message="Report listing will be available once the database is connected.",
    )


@router.post(
    "/",
    response_model=ReportCreateResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_report(payload: ReportCreate) -> ReportCreateResponse:
    """Validate a road damage report payload (database persistence pending)."""
    if payload.image_id is not None:
        ensure_uploaded_image_exists(payload.image_id)

    return ReportCreateResponse(
        success=True,
        persisted=False,
        message=(
            "Report payload validated (temporary validation-stage response; "
            "database persistence is not connected yet)."
        ),
        report=payload,
    )


@router.post(
    "/upload-image",
    response_model=ImageUploadResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_road_image(
    file: UploadFile = File(...),
) -> ImageUploadResponse:
    """Validate and store an uploaded road damage image."""
    try:
        return await save_uploaded_image(file)
    finally:
        await file.close()
