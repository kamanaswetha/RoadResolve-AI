"""API routes for AI-powered road damage detection."""

from fastapi import APIRouter, File, HTTPException, UploadFile, status
from starlette.concurrency import run_in_threadpool

from app.schemas.detection import DetectionAnalyzeResponse, DetectionStatusResponse
from app.services.detection_service import (
    ModelUnavailableError,
    analyze_road_image_bytes,
    get_detection_status,
)
from app.services.image_service import validate_and_read_image

router = APIRouter(prefix="/detection", tags=["AI Detection"])


@router.get("/status", response_model=DetectionStatusResponse)
def detection_status() -> DetectionStatusResponse:
    """Return the readiness status of the Sparrow ONNX AI detection service."""
    return get_detection_status()


@router.post("/analyze", response_model=DetectionAnalyzeResponse)
async def analyze_image(
    file: UploadFile = File(...),
) -> DetectionAnalyzeResponse:
    """Validate an uploaded road image and run Sparrow ONNX CPU inference."""
    try:
        contents, _, _, _ = await validate_and_read_image(file)
        return await run_in_threadpool(analyze_road_image_bytes, contents)
    except ModelUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    finally:
        await file.close()
