from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
import os
import platform

from app.database.session import get_db
from app.config import settings
from app.models.accident import Accident
from app.models.ambulance import Ambulance
from app.models.user import User, UserRole
from app.auth.dependencies import require_role

router = APIRouter(prefix="/system", tags=["System"])

@router.get("/status")
def get_system_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    return {
        "system_name": settings.PROJECT_NAME,
        "status": "OPERATIONAL",
        "demo_mode": settings.DEMO_MODE,
        "database": "Connected",
        "counts": {
            "accidents": db.query(Accident).count(),
            "ambulances": db.query(Ambulance).count(),
        },
        "integrations": {
            "traccar_sms_gateway": "Active (Local + Cloud Fallback)" if (settings.TRACCAR_LOCAL_URL or settings.TRACCAR_CLOUD_TOKEN) else "Not Set",
            "mobile_push_ntfy": f"Active ({settings.NTFY_SERVER}/{settings.NTFY_TOPIC})" if settings.NTFY_TOPIC else "Disabled",
            "ntfy_topic": settings.NTFY_TOPIC,
            "telegram_bot": "Configured" if (settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_CHAT_ID) else "Optional (Not Set)",
            "twilio_sms": "Configured" if settings.TWILIO_ACCOUNT_SID else "Replaced by Free Traccar + ntfy.sh",
            "smtp_email": "Configured" if settings.SMTP_HOST else "Demo Simulated Mode",
            "yolo_ai_vision": "Active (Multi-Signal Pipeline)"
        },
        "thresholds": {
            "confidence_threshold_suspicious": settings.CONFIDENCE_THRESHOLD_SUSPICIOUS,
            "confidence_threshold_confirmed": settings.CONFIDENCE_THRESHOLD_CONFIRMED,
            "cooldown_seconds": settings.INCIDENT_COOLDOWN_SECONDS
        }
    }

@router.get("/health")
def health_check():
    return {"status": "ok", "service": "RoadGuard AI API"}
