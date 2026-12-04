import enum
import datetime
from sqlalchemy import Column, Integer, String, DateTime, Enum, Text
from app.database.session import Base

class NotificationType(str, enum.Enum):
    SMS = "SMS"
    EMAIL = "EMAIL"
    BROWSER = "BROWSER"
    WEBSOCKET = "WEBSOCKET"

class NotificationStatus(str, enum.Enum):
    SENT = "SENT"
    FAILED = "FAILED"
    SIMULATED = "SIMULATED"

class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    recipient = Column(String(100), nullable=False)
    notification_type = Column(Enum(NotificationType), default=NotificationType.BROWSER)
    title = Column(String(150), nullable=False)
    message = Column(Text, nullable=False)
    status = Column(Enum(NotificationStatus), default=NotificationStatus.SIMULATED)
    incident_id = Column(String(50), nullable=True, index=True)
    error_message = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
