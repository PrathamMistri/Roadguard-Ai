from pydantic import BaseModel, Field
from typing import Optional
from app.models.user import UserRole
import datetime

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserResponse"

class TokenData(BaseModel):
    username: Optional[str] = None
    role: Optional[str] = None

class UserLogin(BaseModel):
    username: str
    password: str

class UserCreate(BaseModel):
    username: Optional[str] = None
    email: str
    full_name: str
    password: str = Field(..., min_length=6)
    role: UserRole = UserRole.OPERATOR
    phone_number: Optional[str] = None

class UserResponse(BaseModel):
    id: int
    username: str
    email: str
    full_name: str
    role: UserRole
    phone_number: Optional[str] = None
    is_active: bool
    created_at: datetime.datetime

    class Config:
        from_attributes = True

Token.update_forward_refs()
