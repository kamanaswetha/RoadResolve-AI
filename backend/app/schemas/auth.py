"""Pydantic schemas for admin authentication endpoints."""

from pydantic import BaseModel, Field


class AdminLoginRequest(BaseModel):
    """Credentials payload for POST /api/v1/auth/login."""

    username: str = Field(..., min_length=1, max_length=120)
    password: str = Field(..., min_length=1, max_length=256)


class AdminTokenResponse(BaseModel):
    """Signed JWT access token returned on successful admin authentication."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int
    username: str


class AdminSessionResponse(BaseModel):
    """Authenticated administrator session details."""

    authenticated: bool = True
    username: str
    role: str = "admin"


class AdminLogoutResponse(BaseModel):
    """Confirmation returned after revoking an admin access token."""

    success: bool = True
    message: str
