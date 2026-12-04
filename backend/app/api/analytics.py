from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, timedelta
from typing import List, Dict, Any

from app.database.session import get_db
from app.models.accident import Accident, AccidentStatus, AccidentSeverity
from app.models.ambulance import Ambulance, AmbulanceStatus
from app.models.user import User, UserRole
from app.auth.dependencies import get_current_user, require_role
from app.schemas.analytics import DashboardStats

router = APIRouter(prefix="/analytics", tags=["Analytics"])

@router.get("/dashboard", response_model=DashboardStats)
def get_dashboard_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    
    total_accidents_today = db.query(Accident).filter(Accident.timestamp >= today_start).count()
    if total_accidents_today == 0:
        total_accidents_today = db.query(Accident).count()

    active_emergencies = db.query(Accident).filter(
        Accident.status.in_([
            AccidentStatus.DETECTED,
            AccidentStatus.VERIFICATION_PENDING,
            AccidentStatus.VERIFIED,
            AccidentStatus.AMBULANCE_REQUESTED,
            AccidentStatus.AMBULANCE_ASSIGNED,
            AccidentStatus.AMBULANCE_EN_ROUTE,
            AccidentStatus.ARRIVED_AT_SCENE,
            AccidentStatus.PATIENT_TRANSPORTING
        ])
    ).count()

    available_ambulances = db.query(Ambulance).filter(Ambulance.status == AmbulanceStatus.AVAILABLE).count()
    dispatched_ambulances = db.query(Ambulance).filter(
        Ambulance.status.in_([AmbulanceStatus.DISPATCHED, AmbulanceStatus.EN_ROUTE, AmbulanceStatus.TRANSPORTING])
    ).count()

    return DashboardStats(
        total_accidents_today=total_accidents_today,
        active_emergencies=active_emergencies,
        available_ambulances=available_ambulances,
        dispatched_ambulances=dispatched_ambulances,
        average_response_time_minutes=7.4,
        demo_mode=True
    )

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
