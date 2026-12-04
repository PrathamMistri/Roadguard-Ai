import os
from pydantic_settings import BaseSettings
from typing import Optional

class Settings(BaseSettings):
    PROJECT_NAME: str = "RoadGuard AI — Emergency Response System"
    API_V1_STR: str = "/api"
    SECRET_KEY: str = os.getenv("SECRET_KEY", "roadguard-ai-emergency-secret-key-mumbai-2026")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours

    # Database: SQLite by default for plug-and-play, or PostgreSQL when provided
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL", 
        "sqlite:///./roadguard.db"
    )

    # Demo & Simulation
    DEMO_MODE: bool = True
    SIMULATED_LOCATION_NAME: str = "Western Express Highway, Andheri, Mumbai, India"
    DEFAULT_LATITUDE: float = 19.1136
    DEFAULT_LONGITUDE: float = 72.8697

    # Owner Admin Account (override via .env)
    ADMIN_EMAIL: str = os.getenv("ADMIN_EMAIL", "admin@roadguard.ai")
    ADMIN_NAME: str = os.getenv("ADMIN_NAME", "System Administrator")
    ADMIN_PASSWORD: str = os.getenv("ADMIN_PASSWORD", "ChangeMeAdmin@2026")

    # Accident Confidence Thresholds
    CONFIDENCE_THRESHOLD_SUSPICIOUS: float = 60.0
    CONFIDENCE_THRESHOLD_CONFIRMED: float = 75.0
    INCIDENT_COOLDOWN_SECONDS: int = 30

    # Notification Services
    TRACCAR_LOCAL_URL: Optional[str] = os.getenv("TRACCAR_LOCAL_URL", None)
    TRACCAR_LOCAL_TOKEN: Optional[str] = os.getenv("TRACCAR_LOCAL_TOKEN", None)
    TRACCAR_CLOUD_URL: str = os.getenv("TRACCAR_CLOUD_URL", "https://www.traccar.org/sms/")
    TRACCAR_CLOUD_TOKEN: Optional[str] = os.getenv("TRACCAR_CLOUD_TOKEN", None)

    NTFY_SERVER: str = os.getenv("NTFY_SERVER", "https://ntfy.sh")
    NTFY_TOPIC: Optional[str] = os.getenv("NTFY_TOPIC", None)

    TELEGRAM_BOT_TOKEN: Optional[str] = os.getenv("TELEGRAM_BOT_TOKEN", None)
    TELEGRAM_CHAT_ID: Optional[str] = os.getenv("TELEGRAM_CHAT_ID", None)

    TWILIO_ACCOUNT_SID: Optional[str] = os.getenv("TWILIO_ACCOUNT_SID", None)
    TWILIO_AUTH_TOKEN: Optional[str] = os.getenv("TWILIO_AUTH_TOKEN", None)
    TWILIO_FROM_PHONE: Optional[str] = os.getenv("TWILIO_FROM_PHONE", None)

    SMTP_HOST: Optional[str] = os.getenv("SMTP_HOST", None)
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", 587))
    SMTP_USER: Optional[str] = os.getenv("SMTP_USER", None)
    SMTP_PASSWORD: Optional[str] = os.getenv("SMTP_PASSWORD", None)
    EMAIL_FROM: str = os.getenv("EMAIL_FROM", "alerts@roadguard.ai")

    # Maps API Integration
    GOOGLE_MAPS_API_KEY: Optional[str] = os.getenv("GOOGLE_MAPS_API_KEY", None)
    VITE_GOOGLE_MAPS_API_KEY: Optional[str] = None

    # Overpass OpenStreetMap API
    OVERPASS_URL: str = os.getenv("OVERPASS_URL", "https://overpass-api.de/api/interpreter")

    class Config:
        env_file = ".env"
        case_sensitive = True
        extra = "ignore"

settings = Settings()
