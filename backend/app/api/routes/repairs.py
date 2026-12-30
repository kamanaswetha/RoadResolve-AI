"""API routes for tracking road damage repair progress."""

from fastapi import APIRouter

from app.schemas.report import ReportStatusUpdate

router = APIRouter(prefix="/repairs", tags=["Repairs"])


@router.get("/")
def list_repairs() -> dict[str, object]:
    """List repair tracking records (placeholder until database integration)."""
    return {
        "items": [],
        "message": "Repair tracking will be available once the database is connected.",
    }


@router.patch("/{report_id}/status")
def update_repair_status(
    report_id: int,
    payload: ReportStatusUpdate,
) -> dict[str, object]:
    """Validate a repair status update payload (database persistence pending)."""
    return {
        "report_id": report_id,
        "requested_status": payload.status,
        "notes": payload.notes,
        "message": "Repair status update validated. Database persistence is not connected yet.",
    }
