"""Admin authentication, bcrypt verification, per-source throttling, and JWT revocation."""

from collections import deque
from datetime import datetime, timedelta, timezone
import hmac
import threading
import time
import uuid

import bcrypt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from sqlalchemy import delete
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.auth import RevokedAdminToken
from app.schemas.auth import AdminSessionResponse, AdminTokenResponse

_JWT_ALGORITHM = "HS256"
_MAX_FAILED_ATTEMPTS = 5
_THROTTLE_WINDOW_SECONDS = 900.0  # 15 minutes
_MAX_TRACKED_BUCKETS = 2048

_throttle_lock = threading.Lock()
_failed_attempts: dict[tuple[str, str], deque[float]] = {}

_bearer_scheme = HTTPBearer(auto_error=False)


def reset_login_throttle() -> None:
    """Clear in-memory failed login attempt counters (intended for isolated tests)."""
    with _throttle_lock:
        _failed_attempts.clear()


def _prune_bucket(bucket: deque[float], now: float) -> None:
    cutoff = now - _THROTTLE_WINDOW_SECONDS
    while bucket and bucket[0] < cutoff:
        bucket.popleft()


def check_login_throttle(client_ip: str, username: str) -> None:
    """Reject repeated failed logins from the same source IP + username pair."""
    key = (client_ip or "unknown", username.strip().lower())
    now = time.monotonic()
    with _throttle_lock:
        bucket = _failed_attempts.get(key)
        if not bucket:
            return
        _prune_bucket(bucket, now)
        if not bucket:
            _failed_attempts.pop(key, None)
            return
        if len(bucket) >= _MAX_FAILED_ATTEMPTS:
            retry_after = max(1, int(_THROTTLE_WINDOW_SECONDS - (now - bucket[0])))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed login attempts from this source. Please try again later.",
                headers={"Retry-After": str(retry_after)},
            )


def _record_failed_attempt(client_ip: str, username: str) -> None:
    key = (client_ip or "unknown", username.strip().lower())
    now = time.monotonic()
    with _throttle_lock:
        if key not in _failed_attempts and len(_failed_attempts) >= _MAX_TRACKED_BUCKETS:
            oldest_key = next(iter(_failed_attempts))
            _failed_attempts.pop(oldest_key, None)
        bucket = _failed_attempts.setdefault(key, deque())
        _prune_bucket(bucket, now)
        bucket.append(now)


def _clear_failed_attempts(client_ip: str, username: str) -> None:
    key = (client_ip or "unknown", username.strip().lower())
    with _throttle_lock:
        _failed_attempts.pop(key, None)


def _ensure_admin_configured() -> None:
    """Fail closed when admin credentials or JWT secret are missing/invalid."""
    if not settings.is_admin_auth_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Admin authentication is not configured on this server.",
        )


def authenticate_admin(
    username: str,
    password: str,
    client_ip: str,
) -> AdminTokenResponse:
    """Validate admin credentials with per-source throttling and return an expiring JWT."""
    _ensure_admin_configured()
    check_login_throttle(client_ip, username)

    normalized_user = username.strip()
    expected_user = settings.ADMIN_USERNAME
    user_matches = hmac.compare_digest(
        normalized_user.encode("utf-8"),
        expected_user.encode("utf-8"),
    )

    password_matches = False
    try:
        password_matches = bcrypt.checkpw(
            password.encode("utf-8"),
            settings.ADMIN_PASSWORD_HASH.encode("utf-8"),
        )
    except ValueError:
        password_matches = False

    if not (user_matches and password_matches):
        _record_failed_attempt(client_ip, username)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid administrator username or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    _clear_failed_attempts(client_ip, username)
    return create_access_token(expected_user)


def create_access_token(username: str) -> AdminTokenResponse:
    """Issue a signed HS256 JWT with unique jti and configured expiry."""
    _ensure_admin_configured()
    now = datetime.now(timezone.utc)
    expires_seconds = settings.ADMIN_TOKEN_EXPIRE_MINUTES * 60
    exp = now + timedelta(seconds=expires_seconds)
    payload = {
        "sub": username,
        "role": "admin",
        "jti": str(uuid.uuid4()),
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    token = jwt.encode(
        payload,
        settings.ADMIN_JWT_SECRET,
        algorithm=_JWT_ALGORITHM,
    )
    return AdminTokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=expires_seconds,
        username=username,
    )


def _decode_admin_jwt(token: str) -> dict[str, object]:
    """Decode and validate an HS256 admin JWT, requiring standard claims."""
    _ensure_admin_configured()
    try:
        payload = jwt.decode(
            token,
            settings.ADMIN_JWT_SECRET,
            algorithms=[_JWT_ALGORITHM],
            options={"require": ["sub", "role", "jti", "iat", "exp"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin session has expired. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid administrator authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if payload.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges are required for this action.",
        )

    return payload


def verify_access_token(token: str, db: Session) -> AdminSessionResponse:
    """Validate token signature, expiry, role, and PostgreSQL revocation table."""
    payload = _decode_admin_jwt(token)
    jti = str(payload["jti"])
    sub = str(payload["sub"])

    try:
        revoked = db.get(RevokedAdminToken, jti)
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Failed to verify administrator session state.",
        ) from exc

    if revoked is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin session has been logged out. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return AdminSessionResponse(authenticated=True, username=sub, role="admin")


def revoke_access_token(token: str, db: Session) -> None:
    """Persistently revoke an active admin JWT in PostgreSQL until its expiry."""
    payload = _decode_admin_jwt(token)
    jti = str(payload["jti"])
    exp_ts = int(payload["exp"])
    expires_at = datetime.fromtimestamp(exp_ts, tz=timezone.utc)
    now = datetime.now(timezone.utc)

    try:
        db.execute(
            delete(RevokedAdminToken).where(RevokedAdminToken.expires_at < now)
        )
        if db.get(RevokedAdminToken, jti) is None:
            db.add(RevokedAdminToken(jti=jti, expires_at=expires_at))
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Failed to persist logout revocation.",
        ) from exc


def require_admin(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: Session = Depends(get_db),
) -> AdminSessionResponse:
    """FastAPI dependency protecting administrative endpoints."""
    _ensure_admin_configured()
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Administrator authentication is required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return verify_access_token(credentials.credentials, db)
