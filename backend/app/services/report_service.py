"""Database service layer for road damage reports and repair tracking."""

from datetime import datetime, timezone
import math

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.report import Report
from app.schemas.report import (
    DuplicateCheckRequest,
    RepairStatus,
    ReportCreate,
    ReportStatusUpdate,
)

_EARTH_RADIUS_METRES = 6_371_000.0


def create_report(db: Session, payload: ReportCreate) -> Report:
    """Insert a new road damage report into PostgreSQL and return the saved row."""
    report = Report(
        title=payload.title,
        description=payload.description,
        damage_type=payload.damage_type,
        severity=payload.severity,
        latitude=payload.latitude,
        longitude=payload.longitude,
        address=payload.address,
        landmark=payload.landmark,
        reported_by=payload.reported_by,
        image_id=payload.image_id,
    )

    try:
        db.add(report)
        db.commit()
        db.refresh(report)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Failed to persist report in the database.",
        ) from exc

    return report


def _haversine_metres(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute great-circle distance between two WGS84 coordinates in metres."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    return 2.0 * _EARTH_RADIUS_METRES * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def find_possible_duplicates(
    db: Session,
    payload: DuplicateCheckRequest,
    threshold_metres: float,
    *,
    limit: int = 10,
) -> list[tuple[Report, float]]:
    """Find geocoded reports of the same damage category within threshold_metres.

    Active reports are ordered ahead of resolved reports, both sorted by distance.
    Reports without GPS coordinates are never treated as geographic matches.
    """
    lat_delta = threshold_metres / 111_000.0
    cos_lat = max(0.1, abs(math.cos(math.radians(payload.latitude))))
    lng_delta = threshold_metres / (111_000.0 * cos_lat)

    try:
        stmt = select(Report).where(
            Report.latitude.is_not(None),
            Report.longitude.is_not(None),
            Report.damage_type == payload.damage_type,
            Report.latitude >= payload.latitude - lat_delta,
            Report.latitude <= payload.latitude + lat_delta,
            Report.longitude >= payload.longitude - lng_delta,
            Report.longitude <= payload.longitude + lng_delta,
        )
        candidates = list(db.execute(stmt).scalars().all())
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Failed to query existing reports for duplicate detection.",
        ) from exc

    matches: list[tuple[Report, float]] = []
    for report in candidates:
        if report.latitude is None or report.longitude is None:
            continue
        distance = _haversine_metres(
            payload.latitude,
            payload.longitude,
            report.latitude,
            report.longitude,
        )
        if distance <= threshold_metres:
            matches.append((report, round(distance, 1)))

    matches.sort(
        key=lambda entry: (
            entry[0].status == RepairStatus.RESOLVED,
            entry[1],
            -entry[0].id,
        )
    )
    return matches[:limit]


def list_reports(db: Session) -> list[Report]:
    """Return all stored road damage reports, newest first."""
    try:
        stmt = select(Report).order_by(Report.created_at.desc(), Report.id.desc())
        return list(db.execute(stmt).scalars().all())
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Failed to retrieve reports from the database.",
        ) from exc


def list_repairs(db: Session) -> list[Report]:
    """Return stored reports with repair tracking status and notes."""
    try:
        stmt = select(Report).order_by(
            Report.updated_at.desc().nulls_last(),
            Report.created_at.desc(),
            Report.id.desc(),
        )
        return list(db.execute(stmt).scalars().all())
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Failed to retrieve repair records from the database.",
        ) from exc


def update_repair_status(
    db: Session,
    report_id: int,
    payload: ReportStatusUpdate,
) -> Report:
    """Update a report's repair status and notes in PostgreSQL."""
    try:
        report = db.get(Report, report_id)
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Failed to look up the report in the database.",
        ) from exc

    if report is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Report {report_id} was not found.",
        )

    report.status = payload.status
    if payload.notes is not None:
        report.repair_notes = payload.notes
    report.updated_at = datetime.now(timezone.utc)

    try:
        db.commit()
        db.refresh(report)
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Failed to persist repair status update in the database.",
        ) from exc

    return report


def _haversine_metres(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute great-circle distance between two WGS84 coordinates in metres."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    return 2.0 * _EARTH_RADIUS_METRES * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def find_possible_duplicates(
    db: Session,
    payload: DuplicateCheckRequest,
    threshold_metres: float,
    *,
    limit: int = 10,
) -> list[tuple[Report, float]]:
    """Find geocoded reports of the same damage category within threshold_metres.

    Active reports are ordered ahead of resolved reports, both sorted by distance.
    Reports without GPS coordinates are never treated as geographic matches.
    """
    lat_delta = threshold_metres / 111_000.0
    cos_lat = max(0.1, abs(math.cos(math.radians(payload.latitude))))
    lng_delta = threshold_metres / (111_000.0 * cos_lat)

    try:
        stmt = select(Report).where(
            Report.latitude.is_not(None),
            Report.longitude.is_not(None),
            Report.damage_type == payload.damage_type,
            Report.latitude >= payload.latitude - lat_delta,
            Report.latitude <= payload.latitude + lat_delta,
            Report.longitude >= payload.longitude - lng_delta,
            Report.longitude <= payload.longitude + lng_delta,
        )
        candidates = list(db.execute(stmt).scalars().all())
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Failed to query existing reports for duplicate detection.",
        ) from exc

    matches: list[tuple[Report, float]] = []
    for report in candidates:
        if report.latitude is None or report.longitude is None:
            continue
        distance = _haversine_metres(
            payload.latitude,
            payload.longitude,
            report.latitude,
            report.longitude,
        )
        if distance <= threshold_metres:
            matches.append((report, round(distance, 1)))

    matches.sort(
        key=lambda entry: (
            entry[0].status == RepairStatus.RESOLVED,
            entry[1],
            -entry[0].id,
        )
    )
    return matches[:limit]
