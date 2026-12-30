"""API routes for tracking road damage repair progress."""

from fastapi import APIRouter, Path

from app.schemas.report import RepairStatusUpdateResponse, ReportStatusUpdate

router = APIRouter(prefix="/repairs", tags=["Repairs"])


@router.get("/")
def list_repairs() -> dict[str, object]:
    """List repair tracking records (placeholder until database integration)."""
    return {
        "items": [],
        "message": "Repair tracking will be available once the database is connected.",
    }


@router.patch("/{report_id}/status", response_model=RepairStatusUpdateResponse)
def update_repair_status(
    payload: ReportStatusUpdate,
    report_id: int = Path(..., ge=1),
) -> RepairStatusUpdateResponse:
    """Validate a repair status update payload (database persistence pending)."""
    return RepairStatusUpdateResponse(
        persisted=False,
        report_id=report_id,
        requested_status=payload.status,
        notes=payload.notes,
        message=(
            "Repair status update validated; persistent status updates "
            "are not implemented yet."
        ),
    )
