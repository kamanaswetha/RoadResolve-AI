"""API routes for AI-powered road damage detection."""

from fastapi import APIRouter, File, HTTPException, UploadFile

from app.services.detection_service import analyze_road_image, get_detection_status

router = APIRouter(prefix="/detection", tags=["AI Detection"])


@router.get("/status")
def detection_status() -> dict[str, object]:
    """Return the readiness status of the AI detection service."""
    return get_detection_status()


@router.post("/analyze")
def analyze_image(file: UploadFile = File(...)) -> dict[str, object]:
    """Accept a road image upload for AI damage detection (not yet implemented)."""
    filename = file.filename or "uploaded_image"
    try:
        return analyze_road_image(filename)
    except NotImplementedError as exc:
        raise HTTPException(status_code=501, detail=str(exc)) from exc
