"""API routes for submitting and viewing road damage reports."""

from fastapi import APIRouter, File, UploadFile, status

from app.schemas.report import ImageUploadResponse, ReportCreate
from app.services.image_service import save_uploaded_image

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/")
def list_reports() -> dict[str, object]:
    """List road damage reports (placeholder until database integration)."""
    return {
        "items": [],
        "message": "Report listing will be available once the database is connected.",
    }


@router.post("/")
def create_report(payload: ReportCreate) -> dict[str, object]:
    """Validate a road damage report payload (database persistence pending)."""
    return {
        "message": "Report payload validated. Database persistence is not connected yet.",
        "received": payload,
    }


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
