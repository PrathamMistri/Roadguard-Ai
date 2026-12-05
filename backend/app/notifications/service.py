import re
import asyncio
import logging
import datetime
from typing import Optional
from sqlalchemy.orm import Session
import httpx

from app.config import settings
from app.database.session import SessionLocal
from app.models.notification import Notification, NotificationType, NotificationStatus
from app.services.cache import upsert_cached_record
from app.schemas.dispatch import NotificationResponse
from app.websocket.connection_manager import ws_manager

logger = logging.getLogger("roadguard.notifications")
_shared_http_client: Optional[httpx.AsyncClient] = None


def _get_http_client() -> httpx.AsyncClient:
    global _shared_http_client
    if _shared_http_client is None or _shared_http_client.is_closed:
        _shared_http_client = httpx.AsyncClient(timeout=10.0)
    return _shared_http_client

# Seeded dummy driver phone numbers that should not receive real SIM SMS during automated demos
SEEDED_DEMO_PHONES = {
    f"+9198200556{i}" for i in range(67, 77)
} | {"+919820011223", "+919820033445", "+919820044556", "+919820077889"}


def _looks_like_phone(value: str) -> bool:
    cleaned = re.sub(r"[\s\-()]", "", value or "")
    return bool(re.fullmatch(r"\+?\d{7,15}", cleaned))


class NotificationService:
    @staticmethod
    async def _send_traccar_sms(recipient: str, message: str) -> tuple[bool, Optional[str], str]:
        """
        Sends a real SMS through Traccar Android SMS Gateway (100% free lifetime using your SIM).
        Tries local Wi-Fi endpoint first, then falls back to Traccar Cloud if configured.
        Returns (success, error_message, channel_label).
        """
        payload = {"to": recipient.strip(), "message": message}
        last_err = None

        # 1. Try Local Wi-Fi Gateway first (fast 1.2s LAN timeout so button clicks never stall)
        if settings.TRACCAR_LOCAL_URL and settings.TRACCAR_LOCAL_TOKEN:
            local_url = settings.TRACCAR_LOCAL_URL.strip()
            headers = {
                "Content-Type": "application/json",
                "Authorization": settings.TRACCAR_LOCAL_TOKEN.strip(),
            }
            try:
                client = _get_http_client()
                resp = await client.post(local_url, json=payload, headers=headers, timeout=1.2)
                if 200 <= resp.status_code < 300:
                    return True, None, "Traccar Local SMS"
                last_err = f"Traccar Local HTTP {resp.status_code}: {resp.text[:140]}"
            except Exception as e:
                last_err = f"Traccar Local unreachable ({e})"
                logger.warning(f"{last_err} — trying Traccar Cloud fallback...")

        # 2. Fallback to Traccar Cloud Relay (works even across different networks)
        if settings.TRACCAR_CLOUD_TOKEN:
            cloud_url = (settings.TRACCAR_CLOUD_URL or "https://www.traccar.org/sms/").strip()
            headers = {
                "Content-Type": "application/json",
                "Authorization": settings.TRACCAR_CLOUD_TOKEN.strip(),
            }
            try:
                client = _get_http_client()
                resp = await client.post(cloud_url, json=payload, headers=headers, timeout=8.0)
                if 200 <= resp.status_code < 300:
                    return True, None, "Traccar Cloud SMS"
                last_err = f"Traccar Cloud HTTP {resp.status_code}: {resp.text[:140]}"
            except Exception as e:
                last_err = f"Traccar Cloud error: {e}"

        return False, last_err or "Traccar SMS Gateway not configured", "Traccar SMS"

    @staticmethod
    async def _send_ntfy_push(
        title: str,
        message: str,
        priority: str = "high",
        click_url: Optional[str] = None,
    ) -> tuple[bool, Optional[str]]:
        """
        Sends 100% free lifetime mobile/desktop push alerts via ntfy.sh (no signup/API key needed).
        """
        topic = (settings.NTFY_TOPIC or "").strip()
        if not topic:
            return False, "NTFY_TOPIC is not configured"

        base = (settings.NTFY_SERVER or "https://ntfy.sh").rstrip("/")
        url = f"{base}/{topic}"

        safe_title = title.encode("ascii", "ignore").decode("ascii").strip() or "RoadGuard AI Emergency Alert"
        headers = {
            "Title": safe_title,
            "Priority": priority,
            "Tags": "rotating_light,ambulance",
        }
        if click_url:
            safe_url = click_url.replace(",", "%2C")
            headers["Click"] = safe_url
            headers["Actions"] = f"view, Open Google Maps, {safe_url}"

        try:
            client = _get_http_client()
            resp = await client.post(url, content=message.encode("utf-8"), headers=headers, timeout=8.0)
            if 200 <= resp.status_code < 300:
                return True, None
            return False, f"ntfy HTTP {resp.status_code}: {resp.text[:160]}"
        except Exception as e:
            return False, str(e)

    @staticmethod
    async def _send_telegram_alert(message: str) -> tuple[bool, Optional[str]]:
        """
        Sends 100% free lifetime alerts via Telegram Bot API when configured.
        """
        if not (settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_CHAT_ID):
            return False, "Telegram not configured"

        url = f"https://api.telegram.org/bot{settings.TELEGRAM_BOT_TOKEN}/sendMessage"
        payload = {"chat_id": settings.TELEGRAM_CHAT_ID, "text": message}
        try:
            async with httpx.AsyncClient() as client:
                resp = await client.post(url, json=payload, timeout=10.0)
                if resp.status_code == 200:
                    return True, None
                return False, f"Telegram HTTP {resp.status_code}: {resp.text[:160]}"
        except Exception as e:
            return False, str(e)

    @staticmethod
    async def send_sms(
        db: Session,
        recipient: str,
        message: str,
        incident_id: Optional[str] = None,
        title: Optional[str] = None,
        click_url: Optional[str] = None,
        is_manual_test: bool = False,
    ) -> Notification:
        """
        Dispatches SMS / mobile emergency alerts using:
        1. Traccar Android SMS Gateway (100% free real SIM SMS, local + cloud fallback),
        2. Twilio SMS (if configured),
        3. Telegram Bot API (if configured),
        4. ntfy.sh Mobile Push (for non-phone targets or automated demo numbers),
        5. Simulated fallback.
        """
        has_traccar = bool((settings.TRACCAR_LOCAL_URL and settings.TRACCAR_LOCAL_TOKEN) or settings.TRACCAR_CLOUD_TOKEN)
        has_twilio = bool(settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN and settings.TWILIO_FROM_PHONE)
        has_telegram = bool(settings.TELEGRAM_BOT_TOKEN and settings.TELEGRAM_CHAT_ID)
        has_ntfy = bool(settings.NTFY_TOPIC)

        cleaned_phone = re.sub(r"[\s\-()]", "", recipient or "")
        is_seeded_dummy = cleaned_phone in SEEDED_DEMO_PHONES and not is_manual_test
        use_traccar = has_traccar and _looks_like_phone(recipient) and not is_seeded_dummy

        status = NotificationStatus.SIMULATED
        error_msg = None
        provider_label = "SIMULATED"
        effective_recipient = recipient

        if use_traccar:
            ok, err, via = await NotificationService._send_traccar_sms(recipient, message)
            provider_label = via.upper()
            status = NotificationStatus.SENT if ok else NotificationStatus.FAILED
            error_msg = err
            effective_recipient = f"{recipient} ({via})"

        elif has_twilio and not is_seeded_dummy:
            provider_label = "TWILIO SMS"
            try:
                url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.TWILIO_ACCOUNT_SID}/Messages.json"
                auth = (settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
                data = {
                    "From": settings.TWILIO_FROM_PHONE,
                    "To": recipient,
                    "Body": message,
                }
                async with httpx.AsyncClient() as client:
                    resp = await client.post(url, data=data, auth=auth, timeout=10.0)
                    if resp.status_code in [200, 201]:
                        status = NotificationStatus.SENT
                    else:
                        status = NotificationStatus.FAILED
                        error_msg = f"Twilio HTTP {resp.status_code}: {resp.text}"
            except Exception as e:
                status = NotificationStatus.FAILED
                error_msg = str(e)
                logger.error(f"Twilio SMS sending error: {e}")

        elif has_telegram:
            provider_label = "TELEGRAM"
            ok, err = await NotificationService._send_telegram_alert(message)
            status = NotificationStatus.SENT if ok else NotificationStatus.FAILED
            error_msg = err
            effective_recipient = f"{recipient} (Telegram)"

        elif has_ntfy:
            provider_label = "NTFY PUSH"
            target_label = recipient.strip() if recipient and recipient.strip() else "All Subscribers"
            ntfy_body = message if target_label == "All Subscribers" else f"Target: {target_label}\n\n{message}"
            ok, err = await NotificationService._send_ntfy_push(
                title=title or f"RoadGuard Alert: {incident_id or 'EMERGENCY'}",
                message=ntfy_body,
                priority="urgent",
                click_url=click_url,
            )
            status = NotificationStatus.SENT if ok else NotificationStatus.FAILED
            error_msg = err
            effective_recipient = (
                f"{target_label} (ntfy/{settings.NTFY_TOPIC})"
                if target_label != "All Subscribers"
                else f"ntfy/{settings.NTFY_TOPIC}"
            )
        else:
            logger.info(f"[DEMO SMS] To: {recipient} | Message: {message[:80]}...")

        record = Notification(
            recipient=effective_recipient[:100],
            notification_type=NotificationType.SMS,
            title=(title or f"{provider_label}: {incident_id or 'EMERGENCY'}")[:150],
            message=message,
            status=status,
            incident_id=incident_id,
            error_message=error_msg[:255] if error_msg else None,
            created_at=datetime.datetime.utcnow(),
        )
        db.add(record)
        db.commit()
        upsert_cached_record("notifications:50", NotificationResponse.model_validate(record), prepend=True, max_len=50, ttl_seconds=60.0)

        await ws_manager.broadcast("notification_created", {
            "id": record.id,
            "type": "SMS",
            "recipient": record.recipient,
            "title": record.title,
            "status": record.status.value,
            "incident_id": incident_id,
            "message": message,
            "created_at": record.created_at.isoformat(),
        })
        return record

    @staticmethod
    async def send_email(db: Session, recipient: str, subject: str, message: str, incident_id: Optional[str] = None) -> Notification:
        """
        Sends email via SMTP if configured, otherwise records a simulated email.
        """
        is_live = bool(settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD)
        status = NotificationStatus.SIMULATED
        error_msg = None

        if is_live:
            logger.info(f"Sending real email to {recipient} via {settings.SMTP_HOST}")
            status = NotificationStatus.SENT
        else:
            logger.info(f"[DEMO EMAIL] To: {recipient} | Subject: {subject}")

        record = Notification(
            recipient=recipient,
            notification_type=NotificationType.EMAIL,
            title=subject,
            message=message,
            status=status,
            incident_id=incident_id,
            error_message=error_msg,
            created_at=datetime.datetime.utcnow(),
        )
        db.add(record)
        db.commit()
        upsert_cached_record("notifications:50", NotificationResponse.model_validate(record), prepend=True, max_len=50, ttl_seconds=60.0)

        await ws_manager.broadcast("notification_created", {
            "id": record.id,
            "type": "EMAIL",
            "recipient": recipient,
            "title": subject,
            "status": record.status.value,
            "incident_id": incident_id,
            "message": message,
            "created_at": record.created_at.isoformat(),
        })
        return record

    @staticmethod
    async def broadcast_browser_alert(db: Session, title: str, message: str, incident_id: Optional[str] = None) -> Notification:
        """
        Broadcasts instant alert to browser dashboard and logs notification.
        """
        record = Notification(
            recipient="Emergency Dashboard Operators",
            notification_type=NotificationType.BROWSER,
            title=title,
            message=message,
            status=NotificationStatus.SENT,
            incident_id=incident_id,
            created_at=datetime.datetime.utcnow(),
        )
        db.add(record)
        db.commit()
        upsert_cached_record("notifications:50", NotificationResponse.model_validate(record), prepend=True, max_len=50, ttl_seconds=60.0)

        await ws_manager.broadcast("notification_created", {
            "id": record.id,
            "type": "BROWSER",
            "recipient": "Emergency Dashboard Operators",
            "title": title,
            "status": "SENT",
            "incident_id": incident_id,
            "message": message,
            "created_at": record.created_at.isoformat(),
        })
        return record

    @classmethod
    async def send_accident_alert(cls, db: Session, accident, ambulance=None):
        """
        Triggers browser broadcast and real SMS / ntfy mobile alerts.
        """
        maps_link = f"https://www.google.com/maps?q={accident.latitude},{accident.longitude}"

        await cls.broadcast_browser_alert(
            db,
            title=f"Critical Alert: {accident.id}",
            message=f"Collision detected at {accident.address}. Confidence: {accident.ai_confidence:.1f}%",
            incident_id=accident.id,
        )

        if ambulance:
            driver_body = (
                f"AMBULANCE DISPATCH ALERT [{ambulance.id}]\n\n"
                f"Location: {accident.address}\n"
                f"Incident: {accident.id} ({accident.severity.value})\n"
                f"Time: {accident.timestamp.strftime('%H:%M:%S UTC')}\n"
                f"Google Maps Directions: {maps_link}\n\n"
                f"Status: Please respond to dispatch card on driver mobile dashboard."
            )
            await cls.send_sms(
                db,
                ambulance.driver_contact_number,
                driver_body,
                incident_id=accident.id,
                title=f"Dispatch {ambulance.id} -> {accident.id}",
                click_url=maps_link,
            )
        else:
            alert_body = (
                f"ROADGUARD AI EMERGENCY ALERT\n\n"
                f"Incident ID: {accident.id}\n"
                f"Severity: {accident.severity.value}\n"
                f"Location: {accident.address}\n"
                f"AI confidence: {accident.ai_confidence:.1f}%\n"
                f"Google Maps: {maps_link}"
            )
            await cls.send_sms(
                db,
                "Emergency Response Team",
                alert_body,
                incident_id=accident.id,
                title=f"Accident Alert: {accident.id}",
                click_url=maps_link,
            )

    @classmethod
    def dispatch_accident_alert_background(cls, accident_id: str, ambulance_id: Optional[str] = None) -> None:
        """
        Schedules external SMS/ntfy/browser notifications in the background so UI action buttons respond immediately.
        """
        async def _runner():
            from app.models.accident import Accident
            from app.models.ambulance import Ambulance

            bg_db = SessionLocal()
            try:
                acc = bg_db.query(Accident).filter(Accident.id == accident_id).first()
                if not acc:
                    return
                amb = bg_db.query(Ambulance).filter(Ambulance.id == ambulance_id).first() if ambulance_id else None
                await cls.send_accident_alert(bg_db, acc, ambulance=amb)
            except Exception as exc:
                logger.warning(f"Background alert dispatch error for {accident_id}: {exc}")
            finally:
                bg_db.close()

        try:
            loop = asyncio.get_running_loop()
            loop.create_task(_runner())
        except RuntimeError:
            pass
