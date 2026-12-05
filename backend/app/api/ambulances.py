from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from typing import List, Optional
import datetime

from app.database.session import get_db
from app.models.ambulance import Ambulance, AmbulanceStatus
from app.schemas.ambulance import AmbulanceResponse, AmbulanceNearbyResponse, AmbulanceStatusUpdate, AmbulanceLocationUpdate, AmbulanceCreate
from app.auth.dependencies import get_current_user, require_role
from app.models.user import User, UserRole
from app.dispatch.engine import DispatchEngine
from app.websocket.connection_manager import ws_manager
from app.services.cache import app_cache, upsert_cached_record, sync_dashboard_stats_cache

router = APIRouter(prefix="/ambulances", tags=["Ambulances"])

@router.get("", response_model=List[AmbulanceResponse])
def get_ambulances(
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not status_filter:
        cached = app_cache.get("ambulances:all")
        if cached is not None:
            return cached
    query = db.query(Ambulance)
    if status_filter:
        query = query.filter(Ambulance.status == status_filter)
    rows = query.all()
    if not status_filter:
        serialized = [AmbulanceResponse.model_validate(r) for r in rows]
        app_cache.set("ambulances:all", serialized, ttl_seconds=30.0)
        return serialized
    return rows

@router.get("/nearby", response_model=List[AmbulanceNearbyResponse])
def get_nearby_ambulances(
    latitude: float = Query(...),
    longitude: float = Query(...),
    radius_km: float = Query(25.0),
    only_available: bool = Query(True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    nearby = DispatchEngine.get_nearby_ambulances(
        db, latitude, longitude, max_radius_km=radius_km, only_available=only_available
    )
    response = []
    for item in nearby:
        amb = item["ambulance"]
        response.append(
            AmbulanceNearbyResponse(
                id=amb.id,
                registration_number=amb.registration_number,
                driver_name=amb.driver_name,
                driver_contact_number=amb.driver_contact_number,
                ambulance_type=amb.ambulance_type,
                latitude=amb.latitude,
                longitude=amb.longitude,
                status=amb.status,
                equipment_details=amb.equipment_details,
                gps_last_updated=amb.gps_last_updated,
                distance_km=item["distance_km"],
                eta_minutes=item["eta_minutes"]
            )
        )
    return response

@router.get("/{ambulance_id}", response_model=AmbulanceResponse)
def get_ambulance(
    ambulance_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    amb = db.query(Ambulance).filter(Ambulance.id == ambulance_id).first()
    if not amb:
        raise HTTPException(status_code=404, detail="Ambulance not found")
    return amb

@router.patch("/{ambulance_id}/status", response_model=AmbulanceResponse)
async def update_ambulance_status(
    ambulance_id: str,
    status_update: AmbulanceStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR, UserRole.AMBULANCE_DRIVER]))
):
    amb = db.query(Ambulance).filter(Ambulance.id == ambulance_id).first()
    if not amb:
        raise HTTPException(status_code=404, detail="Ambulance not found")

    amb.status = status_update.status
    db.commit()
    upsert_cached_record("ambulances:all", AmbulanceResponse.model_validate(amb), ttl_seconds=60.0)
    sync_dashboard_stats_cache()

    await ws_manager.broadcast("ambulance_status_updated", {
        "ambulance_id": amb.id,
        "status": amb.status.value
    })
    return amb

@router.post("/{ambulance_id}/location", response_model=AmbulanceResponse)
async def update_ambulance_location(
    ambulance_id: str,
    location: AmbulanceLocationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR, UserRole.AMBULANCE_DRIVER]))
):
    amb = db.query(Ambulance).filter(Ambulance.id == ambulance_id).first()
    if not amb:
        raise HTTPException(status_code=404, detail="Ambulance not found")

    amb.latitude = location.latitude
    amb.longitude = location.longitude
    amb.gps_last_updated = datetime.datetime.utcnow()
    db.commit()
    upsert_cached_record("ambulances:all", AmbulanceResponse.model_validate(amb), ttl_seconds=60.0)

    await ws_manager.broadcast("ambulance_location_updated", {
        "ambulance_id": amb.id,
        "latitude": amb.latitude,
        "longitude": amb.longitude,
        "gps_last_updated": amb.gps_last_updated.isoformat()
    })
    return amb
