import enum
import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, Enum, ForeignKey, Text
from sqlalchemy.orm import relationship
from app.database.session import Base

class DispatchStatus(str, enum.Enum):
    PENDING = "PENDING"
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"
    TIMEOUT = "TIMEOUT"
    COMPLETED = "COMPLETED"

class Dispatch(Base):
    __tablename__ = "dispatches"

    id = Column(Integer, primary_key=True, index=True)
    accident_id = Column(String(50), ForeignKey("accidents.id", ondelete="CASCADE"), nullable=False)
    ambulance_id = Column(String(50), ForeignKey("ambulances.id", ondelete="CASCADE"), nullable=False)
    dispatched_at = Column(DateTime, default=datetime.datetime.utcnow)
    responded_at = Column(DateTime, nullable=True)
    arrived_scene_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    status = Column(Enum(DispatchStatus), default=DispatchStatus.PENDING)
    rejection_reason = Column(String(255), nullable=True)
    estimated_distance_km = Column(Float, default=0.0)
    estimated_eta_minutes = Column(Float, default=0.0)

    accident = relationship("Accident", back_populates="dispatches")
    ambulance = relationship("Ambulance", back_populates="dispatches")
