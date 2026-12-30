"""Pydantic schemas for road damage reports and repair tracking."""

from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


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
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    address: Optional[str] = Field(default=None, max_length=255)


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


class ImageUploadResponse(BaseModel):
    """Schema returned after uploading and validating a road image."""

    success: bool = True
    image_id: str
    stored_filename: str
    original_filename: str
    storage_path: str
    file_size: int
    content_type: str
