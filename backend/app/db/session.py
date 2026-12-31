"""Synchronous SQLAlchemy engine, session factory, and FastAPI DB dependency."""

from collections.abc import Generator
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import Engine, create_engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.db.base import Base

_engine: Optional[Engine] = None
_session_factory: Optional[sessionmaker[Session]] = None


def get_engine() -> Engine:
    """Create or return the singleton SQLAlchemy engine from environment config."""
    global _engine
    if _engine is not None:
        return _engine

    database_url = settings.get_database_url()
    if not database_url:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set it in backend/.env or environment variables."
        )

    _engine = create_engine(database_url, pool_pre_ping=True)
    return _engine


def get_session_factory() -> sessionmaker[Session]:
    """Create or return the singleton synchronous sessionmaker."""
    global _session_factory
    if _session_factory is None:
        _session_factory = sessionmaker(
            bind=get_engine(),
            autoflush=False,
            autocommit=False,
        )
    return _session_factory


def init_db() -> None:
    """Safely initialize database tables if they do not already exist."""
    import app.models  # noqa: F401  # Register ORM models with Base.metadata.

    engine = get_engine()
    Base.metadata.create_all(bind=engine)


def get_db() -> Generator[Session, None, None]:
    """Yield a synchronous database session and ensure rollback/cleanup."""
    try:
        session_factory = get_session_factory()
        db = session_factory()
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database configuration is missing.",
        ) from exc

    try:
        yield db
    except HTTPException:
        db.rollback()
        raise
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database operation failed.",
        ) from exc
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
