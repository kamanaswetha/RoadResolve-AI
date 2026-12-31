"""SQLAlchemy ORM models for RoadResolve."""

from app.models.auth import RevokedAdminToken
from app.models.report import Report

__all__ = ["Report", "RevokedAdminToken"]
