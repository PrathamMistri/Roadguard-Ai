from pydantic import BaseModel, Field
from typing import Optional, List, Any
import datetime
from app.models.accident import AccidentSeverity, AccidentStatus, DetectionSource

class AccidentBase(BaseModel):
    latitude: float
    longitude: float
    address: str
    severity: AccidentSeverity = AccidentSeverity.HIGH
    ai_confidence: float = Field(default=0.0, ge=0.0, le=100.0)
    detection_source: DetectionSource = DetectionSource.SIMULATION
    snapshot_url: Optional[str] = None
    vehicle_count: int = 2
    details: Optional[str] = None

class AccidentCreate(AccidentBase):
    id: Optional[str] = None

class AccidentUpdate(BaseModel):
    status: Optional[AccidentStatus] = None
    severity: Optional[AccidentSeverity] = None
    assigned_ambulance_id: Optional[str] = None
    details: Optional[str] = None

class VerifyAccidentRequest(BaseModel):
    confirmed: bool = True
    severity: Optional[AccidentSeverity] = None
    notes: Optional[str] = None

class AccidentResponse(AccidentBase):
    id: str
    timestamp: datetime.datetime
    status: AccidentStatus
    assigned_ambulance_id: Optional[str] = None
    created_at: datetime.datetime
    updated_at: datetime.datetime

    class Config:
        from_attributes = True

class AccidentDetailResponse(AccidentResponse):
    ambulance: Optional[Any] = None
    dispatches: List[Any] = []
    events: List[Any] = []

    class Config:
        from_attributes = True
