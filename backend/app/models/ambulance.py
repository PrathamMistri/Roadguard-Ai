import enum
import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, Enum, Text
from sqlalchemy.orm import relationship
from app.database.session import Base

class AmbulanceStatus(str, enum.Enum):
    AVAILABLE = "AVAILABLE"
    DISPATCHED = "DISPATCHED"
    EN_ROUTE = "EN_ROUTE"
    AT_ACCIDENT_SCENE = "AT_ACCIDENT_SCENE"
    PATIENT_ONBOARD = "PATIENT_ONBOARD"
    TRANSPORTING = "TRANSPORTING"
    OFFLINE = "OFFLINE"

class AmbulanceType(str, enum.Enum):
    BLS = "Basic Life Support (BLS)"
    ALS = "Advanced Life Support (ALS)"
    PATIENT_TRANSPORT = "Patient Transport (PTS)"

class Ambulance(Base):
    __tablename__ = "ambulances"

    id = Column(String(50), primary_key=True, index=True)  # e.g., AMB-MH-01
    registration_number = Column(String(50), unique=True, nullable=False)
    driver_name = Column(String(100), nullable=False)
    driver_contact_number = Column(String(20), nullable=False)
    ambulance_type = Column(Enum(AmbulanceType), default=AmbulanceType.ALS)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    gps_last_updated = Column(DateTime, default=datetime.datetime.utcnow)
    status = Column(Enum(AmbulanceStatus), default=AmbulanceStatus.AVAILABLE, index=True)
    equipment_details = Column(String(255), default="Defibrillator, Oxygen Cylinder, Ventilator, First Aid")

    accidents = relationship("Accident", back_populates="ambulance")
    dispatches = relationship("Dispatch", back_populates="ambulance")
