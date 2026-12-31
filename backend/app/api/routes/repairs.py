"""API routes for tracking road damage repair progress."""

from fastapi import APIRouter, Depends, Path
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.auth import AdminSessionResponse
from app.schemas.report import (
    RepairStatusUpdateResponse,
    ReportListResponse,
    ReportResponse,
    ReportStatusUpdate,
)
from app.services import report_service
from app.services.auth_service import require_admin

router = APIRouter(prefix="/repairs", tags=["Repairs"])


@router.get("/", response_model=ReportListResponse)
def list_repairs(db: Session = Depends(get_db)) -> ReportListResponse:
    """List stored reports with their repair tracking status and notes."""
    repairs = report_service.list_repairs(db)
    return ReportListResponse(
        items=[ReportResponse.model_validate(item) for item in repairs],
        message=f"Retrieved {len(repairs)} repair record(s).",
    )


@router.patch("/{report_id}/status", response_model=RepairStatusUpdateResponse)
def update_repair_status(
    payload: ReportStatusUpdate,
    report_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    _admin: AdminSessionResponse = Depends(require_admin),
) -> RepairStatusUpdateResponse:
    """Update and persist the repair status and notes for a report."""
    updated = report_service.update_repair_status(db, report_id, payload)
    return RepairStatusUpdateResponse(
        persisted=True,
        report_id=updated.id,
        requested_status=updated.status,
        notes=updated.repair_notes,
        updated_at=updated.updated_at,
        message="Repair status updated and persisted in PostgreSQL.",
    )
