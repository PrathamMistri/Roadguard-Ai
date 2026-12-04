from pydantic import BaseModel
from typing import Optional
import datetime
from app.models.dispatch import DispatchStatus

class DispatchCreate(BaseModel):
    accident_id: str
    ambulance_id: Optional[str] = None  # None = auto-select nearest available
    manual_override: bool = False

class DispatchActionRequest(BaseModel):
    accepted: bool
    rejection_reason: Optional[str] = None

class DispatchResponse(BaseModel):
    id: int
    accident_id: str
    ambulance_id: str
    dispatched_at: datetime.datetime
    responded_at: Optional[datetime.datetime] = None
    arrived_scene_at: Optional[datetime.datetime] = None
    completed_at: Optional[datetime.datetime] = None
    status: DispatchStatus
    rejection_reason: Optional[str] = None
    estimated_distance_km: float
    estimated_eta_minutes: float

    class Config:
        from_attributes = True

class NotificationResponse(BaseModel):
    id: int
    recipient: str
    notification_type: str
    title: str
    message: str
    status: str
    incident_id: Optional[str] = None
    error_message: Optional[str] = None
    created_at: datetime.datetime

    class Config:
        from_attributes = True

class NotificationCreateTest(BaseModel):
    recipient: str
    notification_type: str
    title: str
    message: str
    incident_id: Optional[str] = "RG-TEST-001"
