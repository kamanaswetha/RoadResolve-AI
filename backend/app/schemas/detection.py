"""Pydantic schemas for Sparrow ONNX road damage detection endpoints."""

from typing import Optional

from pydantic import BaseModel, Field

from app.schemas.report import DamageType


class DetectionStatusResponse(BaseModel):
    """Readiness status for the AI road-damage detection service."""

    status: str
    model_loaded: bool
    model_name: str
    classes: list[str]
    message: str


class BoundingBox(BaseModel):
    """Bounding box coordinates in original image pixel space."""

    x1: float
    y1: float
    x2: float
    y2: float


class DetectionItem(BaseModel):
    """Single detected road damage region returned by Sparrow ONNX inference."""

    class_code: str
    class_label: str
    mapped_damage_type: DamageType
    confidence: float = Field(..., ge=0.0, le=1.0)
    bbox: BoundingBox


class DetectionAnalyzeResponse(BaseModel):
    """Response payload for POST /api/v1/detection/analyze."""

    success: bool = True
    damage_detected: bool
    suggested_damage_type: Optional[DamageType] = None
    detections: list[DetectionItem] = Field(default_factory=list)
    image_width: int = Field(..., ge=1)
    image_height: int = Field(..., ge=1)
    inference_time_ms: float = Field(..., ge=0.0)
    message: str
