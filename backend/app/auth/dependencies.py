from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from typing import List

from app.database.session import get_db
from app.auth.jwt import decode_access_token
from app.models.user import User, UserRole
from app.services.cache import app_cache

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")


def _clone_detached_user(user: User) -> User:
    return User(
        id=user.id,
        username=user.username,
        email=user.email,
        full_name=user.full_name,
        hashed_password=user.hashed_password,
        role=user.role,
        phone_number=user.phone_number,
        is_active=user.is_active,
        created_at=user.created_at,
    )


def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required. Please log in.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if not token:
        raise credentials_exception

    payload = decode_access_token(token)
    if payload is None:
        raise credentials_exception

    username: str = payload.get("sub")
    if username is None:
        raise credentials_exception

    cache_key = f"user:{username}"
    cached_user = app_cache.get(cache_key)
    if cached_user is not None:
        if not cached_user.is_active:
            raise credentials_exception
        return cached_user

    user = db.query(User).filter(User.username == username).first()
    if user is None or not user.is_active:
        raise credentials_exception

    detached = _clone_detached_user(user)
    app_cache.set(cache_key, detached, ttl_seconds=180.0)
    return detached


def require_role(allowed_roles: List[UserRole]):
    def role_checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied for role {current_user.role.value}. Required: {[r.value for r in allowed_roles]}",
            )
        return current_user

    return role_checker
