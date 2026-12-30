"""API routes for submitting and viewing road damage reports."""

from fastapi import APIRouter, Depends, File, UploadFile, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.report import (
    ImageUploadResponse,
    ReportCreate,
    ReportCreateResponse,
    ReportListResponse,
    ReportResponse,
)
from app.services import report_service
from app.services.image_service import ensure_uploaded_image_exists, save_uploaded_image

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/", response_model=ReportListResponse)
def list_reports(db: Session = Depends(get_db)) -> ReportListResponse:
    """List stored road damage reports, newest first."""
    reports = report_service.list_reports(db)
    return ReportListResponse(
        items=[ReportResponse.model_validate(item) for item in reports],
        message=f"Retrieved {len(reports)} report(s).",
    )


@router.post(
    "/",
    response_model=ReportCreateResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_report(
    payload: ReportCreate,
    db: Session = Depends(get_db),
) -> ReportCreateResponse:
    """Validate and persist a new road damage report in PostgreSQL."""
    if payload.image_id is not None:
        ensure_uploaded_image_exists(payload.image_id)

    saved_report = report_service.create_report(db, payload)
    return ReportCreateResponse(
        success=True,
        persisted=True,
        message="Report created and persisted in PostgreSQL.",
        report=ReportResponse.model_validate(saved_report),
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
