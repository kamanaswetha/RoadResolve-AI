"""Database service layer for road damage reports and repair tracking."""

from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.report import Report
from app.schemas.report import ReportCreate, ReportStatusUpdate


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
