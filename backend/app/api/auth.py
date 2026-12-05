import re
import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import timedelta
from typing import List, Optional

from app.database.session import get_db
from app.config import settings
from app.models.user import User, UserRole
from app.schemas.auth import UserLogin, UserCreate, UserResponse, Token
from app.auth.jwt import verify_password, get_password_hash, create_access_token
from app.auth.dependencies import get_current_user, require_role, _clone_detached_user
from app.services.cache import app_cache

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _generate_unique_username(db: Session, preferred: Optional[str], email: str, full_name: str) -> str:
    base = (preferred or "").strip() or email.split("@")[0] or full_name
    base = re.sub(r"[^a-zA-Z0-9_]", "_", base).strip("_").lower() or "user"
    base = base[:36]
    candidate = base
    while db.query(User).filter(User.username == candidate).first():
        candidate = f"{base[:30]}_{uuid.uuid4().hex[:4]}"
    return candidate


@router.post("/login", response_model=Token)
def login(login_data: UserLogin, db: Session = Depends(get_db)):
    identifier = (login_data.username or "").strip()
    user = (
        db.query(User)
        .filter((func.lower(User.email) == identifier.lower()) | (User.username == identifier))
        .first()
    )
    if not user or not verify_password(login_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email/username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user account")

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    token = create_access_token(
        data={"sub": user.username, "role": user.role.value},
        expires_delta=access_token_expires,
    )
    app_cache.set(f"user:{user.username}", _clone_detached_user(user), ttl_seconds=180.0)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user,
    }


@router.post("/register", response_model=Token)
def register(user_in: UserCreate, db: Session = Depends(get_db)):
    if user_in.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin Operator account is restricted and cannot be registered.",
        )

    clean_email = user_in.email.strip().lower()
    if not clean_email or "@" not in clean_email:
        raise HTTPException(status_code=400, detail="Please provide a valid email address")

    existing_email = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if existing_email:
        raise HTTPException(status_code=400, detail="Email is already registered")

    if user_in.username:
        existing_uname = db.query(User).filter(User.username == user_in.username.strip()).first()
        if existing_uname:
            raise HTTPException(status_code=400, detail="Username is already taken")

    username = _generate_unique_username(db, user_in.username, clean_email, user_in.full_name)

    user = User(
        username=username,
        email=clean_email,
        full_name=user_in.full_name.strip(),
        hashed_password=get_password_hash(user_in.password),
        role=user_in.role,
        phone_number=user_in.phone_number.strip() if user_in.phone_number else None,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    app_cache.set(f"user:{user.username}", _clone_detached_user(user), ttl_seconds=180.0)

    access_token_expires = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    token = create_access_token(
        data={"sub": user.username, "role": user.role.value},
        expires_delta=access_token_expires,
    )
    app_cache.set(f"user:{user.username}", _clone_detached_user(user), ttl_seconds=180.0)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user,
    }


@router.get("/me", response_model=UserResponse)
def get_current_user_profile(current_user: User = Depends(get_current_user)):
    return current_user


@router.get("/users", response_model=List[UserResponse])
def list_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    return db.query(User).order_by(User.id.asc()).all()


@router.post("/users", response_model=UserResponse)
def create_operator_user(
    user_in: UserCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    if user_in.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the primary Admin Operator account is permitted.",
        )

    clean_email = user_in.email.strip().lower()
    existing = (
        db.query(User)
        .filter(
            (func.lower(User.email) == clean_email)
            | (User.username == (user_in.username or "").strip())
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="Username or Email already registered")

    username = _generate_unique_username(db, user_in.username, clean_email, user_in.full_name)

    user = User(
        username=username,
        email=clean_email,
        full_name=user_in.full_name.strip(),
        hashed_password=get_password_hash(user_in.password),
        role=user_in.role,
        phone_number=user_in.phone_number,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    app_cache.set(f"user:{user.username}", _clone_detached_user(user), ttl_seconds=180.0)
    return user


@router.patch("/users/{user_id}/toggle", response_model=UserResponse)
def toggle_user_active(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.role == UserRole.ADMIN:
        raise HTTPException(status_code=400, detail="Cannot deactivate primary Admin Operator")
    user.is_active = not user.is_active
    db.commit()
    db.refresh(user)
    app_cache.invalidate(f"user:{user.username}")
    return user
