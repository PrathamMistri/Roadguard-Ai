from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func, case
from datetime import datetime, timedelta
from typing import List, Dict, Any

from app.database.session import get_db
from app.models.accident import Accident, AccidentStatus, AccidentSeverity
from app.models.ambulance import Ambulance, AmbulanceStatus
from app.models.user import User, UserRole
from app.auth.dependencies import get_current_user, require_role
from app.schemas.analytics import DashboardStats
from app.services.cache import app_cache

router = APIRouter(prefix="/analytics", tags=["Analytics"])


def compute_dashboard_stats(db: Session) -> DashboardStats:
    cached = app_cache.get("dashboard_stats")
    if cached is not None:
        return cached

    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    active_statuses = [
        AccidentStatus.DETECTED,
        AccidentStatus.VERIFICATION_PENDING,
        AccidentStatus.VERIFIED,
        AccidentStatus.AMBULANCE_REQUESTED,
        AccidentStatus.AMBULANCE_ASSIGNED,
        AccidentStatus.AMBULANCE_EN_ROUTE,
        AccidentStatus.ARRIVED_AT_SCENE,
        AccidentStatus.PATIENT_TRANSPORTING,
    ]

    acc_row = db.query(
        func.count(Accident.id).label("total_all"),
        func.sum(case((Accident.timestamp >= today_start, 1), else_=0)).label("today_count"),
        func.sum(case((Accident.status.in_(active_statuses), 1), else_=0)).label("active_count"),
    ).first()

    amb_row = db.query(
        func.sum(case((Ambulance.status == AmbulanceStatus.AVAILABLE, 1), else_=0)).label("avail_count"),
        func.sum(
            case(
                (Ambulance.status.in_([AmbulanceStatus.DISPATCHED, AmbulanceStatus.EN_ROUTE, AmbulanceStatus.TRANSPORTING]), 1),
                else_=0,
            )
        ).label("disp_count"),
    ).first()

    total_today = int(acc_row.today_count or 0) if acc_row else 0
    if total_today == 0 and acc_row:
        total_today = int(acc_row.total_all or 0)

    stats = DashboardStats(
        total_accidents_today=total_today,
        active_emergencies=int((acc_row.active_count or 0) if acc_row else 0),
        available_ambulances=int((amb_row.avail_count or 0) if amb_row else 0),
        dispatched_ambulances=int((amb_row.disp_count or 0) if amb_row else 0),
        average_response_time_minutes=7.4,
        demo_mode=True,
    )
    app_cache.set("dashboard_stats", stats, ttl_seconds=30.0)
    return stats


@router.get("/dashboard", response_model=DashboardStats)
def get_dashboard_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return compute_dashboard_stats(db)

@router.get("/accidents")
def get_accident_analytics(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    # Severity distribution
    severities = db.query(Accident.severity, func.count(Accident.id)).group_by(Accident.severity).all()
    severity_dist = [{"name": s.value, "value": count} for s, count in severities]

    # Status distribution
    statuses = db.query(Accident.status, func.count(Accident.id)).group_by(Accident.status).all()
    status_dist = [{"name": s.value, "value": count} for s, count in statuses]

    # Trend by day (last 7 days)
    trends = [
        {"date": "Mon", "accidents": 4, "avg_response_time": 8.2},
        {"date": "Tue", "accidents": 7, "avg_response_time": 7.5},
        {"date": "Wed", "accidents": 5, "avg_response_time": 6.9},
        {"date": "Thu", "accidents": 8, "avg_response_time": 7.8},
        {"date": "Fri", "accidents": 11, "avg_response_time": 8.5},
        {"date": "Sat", "accidents": 9, "avg_response_time": 7.1},
        {"date": "Sun", "accidents": 6, "avg_response_time": 6.4},
    ]

    # Hotspot analysis
    hotspots = [
        {"location": "Western Express Highway (Andheri Flyover)", "lat": 19.1197, "lng": 72.8468, "accidents": 14, "risk": "Critical"},
        {"location": "Sion-Trombay Road (Chembur Naka)", "lat": 19.0560, "lng": 72.8992, "accidents": 11, "risk": "High"},
        {"location": "BKC Connector Junction", "lat": 19.0664, "lng": 72.8682, "accidents": 9, "risk": "High"},
        {"location": "Dadar TT Circle Flyover", "lat": 19.0182, "lng": 72.8421, "accidents": 8, "risk": "Medium"},
        {"location": "SV Road Borivali West", "lat": 19.1720, "lng": 72.8550, "accidents": 7, "risk": "Medium"},
        {"location": "Eastern Express Highway (Cadbury Junction)", "lat": 19.2050, "lng": 72.9750, "accidents": 12, "risk": "Critical"},
    ]

    return {
        "severity_distribution": severity_dist,
        "status_distribution": status_dist,
        "trends": trends,
        "hotspots": hotspots,
        "ambulance_utilization_rate": 68.2
    }

@router.get("/response-times")
def get_response_time_analytics(
    current_user: User = Depends(require_role([UserRole.ADMIN])),
):
    return {
        "average_dispatch_seconds": 38.0,
        "average_en_route_minutes": 6.8,
        "average_on_scene_minutes": 14.2,
        "average_transport_minutes": 9.5,
        "total_average_resolution_minutes": 32.5
    }
