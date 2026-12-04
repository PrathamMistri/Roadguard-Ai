from pydantic import BaseModel
from typing import Optional
import datetime
from app.models.ambulance import AmbulanceStatus, AmbulanceType

class AmbulanceBase(BaseModel):
    registration_number: str
    driver_name: str
    driver_contact_number: str
    ambulance_type: AmbulanceType = AmbulanceType.ALS
    latitude: float
    longitude: float
    status: AmbulanceStatus = AmbulanceStatus.AVAILABLE
    equipment_details: Optional[str] = None

class AmbulanceCreate(AmbulanceBase):
    id: Optional[str] = None

class AmbulanceStatusUpdate(BaseModel):
    status: AmbulanceStatus

class AmbulanceLocationUpdate(BaseModel):
    latitude: float
    longitude: float

class AmbulanceResponse(AmbulanceBase):
    id: str
    gps_last_updated: datetime.datetime

    class Config:
        from_attributes = True

class AmbulanceNearbyResponse(AmbulanceResponse):
    distance_km: float
    eta_minutes: float
