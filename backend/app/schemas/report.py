"""Pydantic schemas for road damage reports and repair tracking."""

from datetime import datetime
from enum import Enum
from typing import Optional
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class DamageType(str, Enum):
    """Supported categories of road surface damage."""

    POTHOLE = "pothole"
    CRACK = "crack"
    RUTTING = "rutting"
    SURFACE_WEAR = "surface_wear"
    OTHER = "other"


class SeverityLevel(str, Enum):
    """Severity classification for a reported road damage issue."""

    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class RepairStatus(str, Enum):
    """Lifecycle states for tracking road damage repairs."""

    REPORTED = "reported"
    VERIFIED = "verified"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"


class ReportBase(BaseModel):
    """Shared fields for road damage report payloads."""

    title: str = Field(..., min_length=3, max_length=120)
    description: Optional[str] = Field(default=None, max_length=1000)
    damage_type: DamageType = DamageType.POTHOLE
    severity: SeverityLevel = SeverityLevel.MEDIUM
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    address: Optional[str] = Field(default=None, max_length=255)
    landmark: Optional[str] = Field(default=None, max_length=255)
    reported_by: Optional[str] = Field(default=None, max_length=120)
    image_id: Optional[str] = Field(default=None)

    @field_validator("image_id")
    @classmethod
    def validate_image_id(cls, value: Optional[str]) -> Optional[str]:
        """Ensure image_id, when provided, is a valid UUID string."""
        if value is None:
            return None
        try:
            return str(uuid.UUID(value.strip()))
        except ValueError as exc:
            raise ValueError("image_id must be a valid UUID string.") from exc

    @model_validator(mode="after")
    def validate_coordinates_pair(self) -> "ReportBase":
        """Require latitude and longitude to be either both provided or both None."""
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError(
                "Both latitude and longitude must be provided together."
            )
        return self


class ReportCreate(ReportBase):
    """Schema used when submitting a new road damage report."""


class ReportStatusUpdate(BaseModel):
    """Schema used to update the repair status of an existing report."""

    status: RepairStatus
    notes: Optional[str] = Field(default=None, max_length=500)


class ReportResponse(ReportBase):
    """Schema returned for stored road damage reports."""

    id: int
    status: RepairStatus = RepairStatus.REPORTED
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class ReportCreateResponse(BaseModel):
    """Validation-stage response for report creation (persistence pending)."""

    success: bool = True
    persisted: bool = False
    message: str
    report: ReportCreate


class ReportListResponse(BaseModel):
    """Envelope schema for listing road damage reports."""

    items: list[ReportResponse] = Field(default_factory=list)
    message: str


class RepairStatusUpdateResponse(BaseModel):
    """Validation-stage response for repair status updates (persistence pending)."""

    persisted: bool = False
    report_id: int
    requested_status: RepairStatus
    notes: Optional[str] = None
    message: str


class ImageUploadResponse(BaseModel):
    """Schema returned after uploading and validating a road image."""

    success: bool = True
    image_id: str
    stored_filename: str
    original_filename: str
    storage_path: str
    file_size: int
    content_type: str
