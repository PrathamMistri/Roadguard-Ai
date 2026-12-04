import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, Text, ForeignKey
from sqlalchemy.orm import relationship
from app.database.session import Base

class AccidentEvent(Base):
    __tablename__ = "accident_events"

    id = Column(Integer, primary_key=True, index=True)
    accident_id = Column(String(50), ForeignKey("accidents.id", ondelete="CASCADE"), nullable=False)
    frame_index = Column(Integer, default=0)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    confidence_score = Column(Float, default=0.0)
    vehicles_detected_count = Column(Integer, default=0)
    event_type = Column(String(100), default="Collision Detected")
    details_json = Column(Text, nullable=True)

    accident = relationship("Accident", back_populates="events")

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=True)
    action = Column(String(100), nullable=False)
    entity_type = Column(String(50), nullable=False)
    entity_id = Column(String(50), nullable=True)
    details = Column(Text, nullable=True)
    ip_address = Column(String(50), nullable=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
