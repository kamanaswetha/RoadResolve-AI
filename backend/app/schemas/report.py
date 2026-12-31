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

    @field_validator("title", mode="before")
    @classmethod
    def strip_and_validate_title(cls, value: object) -> object:
        """Strip surrounding whitespace and reject whitespace-only titles."""
        if isinstance(value, str):
            stripped = value.strip()
            if not stripped:
                raise ValueError("title must not be empty or whitespace only.")
            return stripped
        return value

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
    image_url: Optional[str] = None
    status: RepairStatus = RepairStatus.REPORTED
    repair_notes: Optional[str] = Field(default=None, max_length=500)
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class ReportCreateResponse(BaseModel):
    """Structured response returned after persisting a road damage report."""

    success: bool = True
    persisted: bool = True
    message: str
    report: ReportResponse


class ReportListResponse(BaseModel):
    """Envelope schema for listing road damage reports."""

    items: list[ReportResponse] = Field(default_factory=list)
    message: str


class RepairStatusUpdateResponse(BaseModel):
    """Structured response returned after updating repair status."""

    persisted: bool = True
    report_id: int
    requested_status: RepairStatus
    notes: Optional[str] = None
    updated_at: Optional[datetime] = None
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


class DuplicateCheckRequest(BaseModel):
    """Request payload for checking nearby potential duplicate reports."""

    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    damage_type: DamageType
    max_distance_metres: Optional[float] = Field(default=None, ge=1.0, le=5000.0)


class DuplicateCandidateResponse(BaseModel):
    """Single nearby report that may represent the same road damage issue."""

    report: ReportResponse
    distance_metres: float
    is_resolved: bool
    match_reason: str


class DuplicateCheckResponse(BaseModel):
    """Structured response returned by POST /api/v1/reports/check-duplicates."""

    checked: bool = True
    has_possible_duplicates: bool
    threshold_metres: float
    candidates: list[DuplicateCandidateResponse] = Field(default_factory=list)
    message: str
