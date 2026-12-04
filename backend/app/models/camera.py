import datetime
from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime
from app.database.session import Base

class Camera(Base):
    __tablename__ = "cameras"

    id = Column(String(50), primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    stream_url = Column(String(255), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    location_name = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True)
    resolution = Column(String(50), default="1920x1080")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
