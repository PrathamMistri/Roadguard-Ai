from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List

from app.database.session import get_db
from app.models.notification import Notification
from app.schemas.dispatch import NotificationResponse, NotificationCreateTest
from app.notifications.service import NotificationService
from app.auth.dependencies import get_current_user, require_role
from app.models.user import User, UserRole
from app.services.cache import app_cache

router = APIRouter(prefix="/notifications", tags=["Notifications"])

@router.get("", response_model=List[NotificationResponse])
def get_notifications(
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR])),
):
    if limit == 50:
        cached = app_cache.get("notifications:50")
        if cached is not None:
            return cached
    rows = db.query(Notification).order_by(Notification.created_at.desc()).limit(limit).all()
    if limit == 50:
        serialized = [NotificationResponse.model_validate(r) for r in rows]
        app_cache.set("notifications:50", serialized, ttl_seconds=30.0)
        return serialized
    return rows

@router.post("/test", response_model=NotificationResponse)
async def send_test_notification(
    test_req: NotificationCreateTest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR]))
):
    if test_req.notification_type == "NTFY":
        record = await NotificationService.send_sms(
            db,
            recipient="",
            message=test_req.message,
            incident_id=test_req.incident_id,
            title=test_req.title,
            is_manual_test=False,
        )
    elif test_req.notification_type == "SMS":
        record = await NotificationService.send_sms(
            db,
            recipient=test_req.recipient,
            message=test_req.message,
            incident_id=test_req.incident_id,
            title=test_req.title,
            is_manual_test=True,
        )
    elif test_req.notification_type == "EMAIL":
        record = await NotificationService.send_email(
            db, recipient=test_req.recipient, subject=test_req.title, message=test_req.message, incident_id=test_req.incident_id
        )
    else:
        record = await NotificationService.broadcast_browser_alert(
            db, title=test_req.title, message=test_req.message, incident_id=test_req.incident_id
        )
    return record
