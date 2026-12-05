from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
import os
import platform

from app.database.session import get_db
from app.config import settings
from app.models.accident import Accident
from app.models.ambulance import Ambulance
from app.models.notification import Notification
from app.models.user import User, UserRole
from app.auth.dependencies import get_current_user, require_role
from app.schemas.accident import AccidentResponse
from app.schemas.ambulance import AmbulanceResponse
from app.schemas.dispatch import NotificationResponse
from app.api.analytics import compute_dashboard_stats
from app.services.cache import app_cache

router = APIRouter(prefix="/system", tags=["System"])


@router.get("/bootstrap")
def get_bootstrap_data(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Returns initial accidents, ambulances, dashboard KPIs, and (if Admin/Operator) recent notifications
    in a single round-trip backed by in-memory TTL cache.
    """
    accidents = app_cache.get("accidents:all")
    if accidents is None:
        acc_rows = db.query(Accident).order_by(Accident.timestamp.desc()).limit(100).all()
        accidents = [AccidentResponse.model_validate(r) for r in acc_rows]
        app_cache.set("accidents:all", accidents, ttl_seconds=30.0)

    ambulances = app_cache.get("ambulances:all")
    if ambulances is None:
        amb_rows = db.query(Ambulance).all()
        ambulances = [AmbulanceResponse.model_validate(r) for r in amb_rows]
        app_cache.set("ambulances:all", ambulances, ttl_seconds=30.0)

    stats = compute_dashboard_stats(db)

    notifications = []
    if current_user.role in (UserRole.ADMIN, UserRole.OPERATOR):
        notifications = app_cache.get("notifications:50")
        if notifications is None:
            notif_rows = db.query(Notification).order_by(Notification.created_at.desc()).limit(50).all()
            notifications = [NotificationResponse.model_validate(r) for r in notif_rows]
            app_cache.set("notifications:50", notifications, ttl_seconds=30.0)

    return {
        "accidents": accidents,
        "ambulances": ambulances,
        "stats": stats,
        "notifications": notifications,
    }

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
