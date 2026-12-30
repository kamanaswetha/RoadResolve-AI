"""SQLAlchemy ORM model for road damage reports and repair tracking."""

from datetime import datetime
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, Enum as SAEnum, Float, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.schemas.report import DamageType, RepairStatus, SeverityLevel


def _enum_values(enum_cls: type) -> list[str]:
    """Persist lowercase enum string values rather than Python member names."""
    return [member.value for member in enum_cls]


class Report(Base):
    """Database model representing a reported road damage issue."""

    __tablename__ = "reports"
    __table_args__ = (
        CheckConstraint(
            "latitude IS NULL OR (latitude >= -90 AND latitude <= 90)",
            name="ck_reports_latitude_range",
        ),
        CheckConstraint(
            "longitude IS NULL OR (longitude >= -180 AND longitude <= 180)",
            name="ck_reports_longitude_range",
        ),
        CheckConstraint(
            "(latitude IS NULL AND longitude IS NULL) "
            "OR (latitude IS NOT NULL AND longitude IS NOT NULL)",
            name="ck_reports_coordinates_pair",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)
    damage_type: Mapped[DamageType] = mapped_column(
        SAEnum(
            DamageType,
            native_enum=False,
            length=32,
            values_callable=_enum_values,
        ),
        nullable=False,
        default=DamageType.POTHOLE,
    )
    severity: Mapped[SeverityLevel] = mapped_column(
        SAEnum(
            SeverityLevel,
            native_enum=False,
            length=16,
            values_callable=_enum_values,
        ),
        nullable=False,
        default=SeverityLevel.MEDIUM,
    )
    status: Mapped[RepairStatus] = mapped_column(
        SAEnum(
            RepairStatus,
            native_enum=False,
            length=24,
            values_callable=_enum_values,
        ),
        nullable=False,
        default=RepairStatus.REPORTED,
        index=True,
    )
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    address: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    landmark: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    reported_by: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    image_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True, index=True)
    repair_notes: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        index=True,
    )
    updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
        onupdate=func.now(),
    )
