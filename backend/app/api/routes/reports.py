"""API routes for submitting and viewing road damage reports."""

from fastapi import APIRouter, Depends, File, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.core.config import settings
from app.db.session import get_db
from app.models.report import Report
from app.schemas.report import (
    DuplicateCandidateResponse,
    DuplicateCheckRequest,
    DuplicateCheckResponse,
    ImageUploadResponse,
    RepairStatus,
    ReportCreate,
    ReportCreateResponse,
    ReportListResponse,
    ReportResponse,
)
from app.services import report_service
from app.services.image_service import (
    build_image_url,
    ensure_uploaded_image_exists,
    get_uploaded_image_bytes,
    resolve_uploaded_image_path,
    save_uploaded_image,
)

router = APIRouter(prefix="/reports", tags=["Reports"])


def _to_report_response(report: Report) -> ReportResponse:
    """Convert an ORM Report instance into ReportResponse with its image URL."""
    response = ReportResponse.model_validate(report)
    response.image_url = build_image_url(response.image_id)
    return response


@router.get("/", response_model=ReportListResponse)
def list_reports(db: Session = Depends(get_db)) -> ReportListResponse:
    """List stored road damage reports, newest first."""
    reports = report_service.list_reports(db)
    return ReportListResponse(
        items=[_to_report_response(item) for item in reports],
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
        report=_to_report_response(saved_report),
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


@router.get("/images/{image_id}")
async def get_uploaded_road_image(image_id: str) -> Response:
    """Serve a validated uploaded road damage image by its UUID."""
    if settings.STORAGE_BACKEND == "supabase":
        image_bytes, media_type = await run_in_threadpool(
            get_uploaded_image_bytes,
            image_id,
        )
        return Response(
            content=image_bytes,
            media_type=media_type,
            headers={"Cache-Control": "public, max-age=3600"},
        )

    image_path, media_type = resolve_uploaded_image_path(image_id)
    return FileResponse(
        path=image_path,
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=3600"},
    )


@router.post("/check-duplicates", response_model=DuplicateCheckResponse)
def check_duplicate_reports(
    payload: DuplicateCheckRequest,
    db: Session = Depends(get_db),
) -> DuplicateCheckResponse:
    """Return nearby existing reports of the same damage type for citizen review."""
    threshold = (
        payload.max_distance_metres
        if payload.max_distance_metres is not None
        else settings.DUPLICATE_DISTANCE_METRES
    )
    matches = report_service.find_possible_duplicates(db, payload, threshold)

    candidates: list[DuplicateCandidateResponse] = []
    for report, distance in matches:
        is_resolved = report.status == RepairStatus.RESOLVED
        reason = (
            f"Within {distance:.1f} m · Already resolved ({report.damage_type.value})"
            if is_resolved
            else f"Within {distance:.1f} m · Same damage category ({report.damage_type.value})"
        )
        candidates.append(
            DuplicateCandidateResponse(
                report=_to_report_response(report),
                distance_metres=distance,
                is_resolved=is_resolved,
                match_reason=reason,
            )
        )

    active_count = sum(1 for item in candidates if not item.is_resolved)
    if not candidates:
        message = f"No existing reports found within {threshold:.0f} m."
    elif active_count > 0:
        message = (
            f"Found {len(candidates)} nearby report(s) within {threshold:.0f} m "
            f"({active_count} active)."
        )
    else:
        message = (
            f"Found {len(candidates)} resolved report(s) within {threshold:.0f} m."
        )

    return DuplicateCheckResponse(
        checked=True,
        has_possible_duplicates=len(candidates) > 0,
        threshold_metres=threshold,
        candidates=candidates,
        message=message,
    )
