"""API routes for administrator authentication and session management."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.auth import (
    AdminLoginRequest,
    AdminLogoutResponse,
    AdminSessionResponse,
    AdminTokenResponse,
)
from app.services.auth_service import (
    authenticate_admin,
    require_admin,
    revoke_access_token,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])

_logout_bearer = HTTPBearer(auto_error=False)


@router.post("/login", response_model=AdminTokenResponse)
def admin_login(
    payload: AdminLoginRequest,
    request: Request,
) -> AdminTokenResponse:
    """Authenticate administrator credentials and issue a signed HS256 JWT."""
    client_ip = request.client.host if request.client else "unknown"
    return authenticate_admin(payload.username, payload.password, client_ip)


@router.post("/logout", response_model=AdminLogoutResponse)
def admin_logout(
    credentials: HTTPAuthorizationCredentials | None = Depends(_logout_bearer),
    db: Session = Depends(get_db),
) -> AdminLogoutResponse:
    """Persistently revoke the caller's admin JWT in PostgreSQL."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Administrator authentication token is required for logout.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    revoke_access_token(credentials.credentials, db)
    return AdminLogoutResponse(
        success=True,
        message="Signed out and invalidated administrator session.",
    )


@router.get("/me", response_model=AdminSessionResponse)
def admin_me(
    session: AdminSessionResponse = Depends(require_admin),
) -> AdminSessionResponse:
    """Validate the current administrator session token."""
    return session
