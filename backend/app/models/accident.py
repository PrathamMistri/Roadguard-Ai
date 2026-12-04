import enum
import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, Enum, Text, ForeignKey
from sqlalchemy.orm import relationship
from app.database.session import Base

class AccidentSeverity(str, enum.Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"

class AccidentStatus(str, enum.Enum):
    DETECTED = "DETECTED"
    VERIFICATION_PENDING = "VERIFICATION_PENDING"
    VERIFIED = "VERIFIED"
    AMBULANCE_REQUESTED = "AMBULANCE_REQUESTED"
    AMBULANCE_ASSIGNED = "AMBULANCE_ASSIGNED"
    AMBULANCE_EN_ROUTE = "AMBULANCE_EN_ROUTE"
    ARRIVED_AT_SCENE = "ARRIVED_AT_SCENE"
    PATIENT_TRANSPORTING = "PATIENT_TRANSPORTING"
    RESOLVED = "RESOLVED"
    FALSE_ALARM = "FALSE_ALARM"

class DetectionSource(str, enum.Enum):
    WEBCAM = "WEBCAM"
    CCTV = "CCTV"
    UPLOAD = "UPLOAD"
    DEMO = "DEMO"
    SIMULATION = "SIMULATION"

class Accident(Base):
    __tablename__ = "accidents"

    id = Column(String(50), primary_key=True, index=True)  # e.g., RG-2026-001
    timestamp = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    address = Column(String(255), nullable=False)
    severity = Column(Enum(AccidentSeverity), default=AccidentSeverity.HIGH, nullable=False)
    ai_confidence = Column(Float, default=0.0)
    detection_source = Column(Enum(DetectionSource), default=DetectionSource.SIMULATION)
    snapshot_url = Column(String(255), nullable=True)
    vehicle_count = Column(Integer, default=2)
    status = Column(Enum(AccidentStatus), default=AccidentStatus.DETECTED, index=True)
    
    # Assignments
    assigned_ambulance_id = Column(String(50), ForeignKey("ambulances.id", ondelete="SET NULL"), nullable=True)
    
    details = Column(Text, nullable=True)  # JSON description / multi-signal diagnostic
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    # Relationships
    ambulance = relationship("Ambulance", back_populates="accidents")
    dispatches = relationship("Dispatch", back_populates="accident", cascade="all, delete-orphan")
    events = relationship("AccidentEvent", back_populates="accident", cascade="all, delete-orphan")
