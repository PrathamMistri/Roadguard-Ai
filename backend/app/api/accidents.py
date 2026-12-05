from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from typing import List, Optional
import datetime

from app.database.session import get_db
from app.models.accident import Accident, AccidentStatus, AccidentSeverity
from app.schemas.accident import AccidentResponse, AccidentDetailResponse, AccidentCreate, AccidentUpdate, VerifyAccidentRequest
from app.auth.dependencies import get_current_user, require_role
from app.models.user import User, UserRole
from app.websocket.connection_manager import ws_manager
from app.services.snapshot_generator import generate_accident_snapshot
from app.dispatch.engine import DispatchEngine
from app.services.cache import app_cache, upsert_cached_record, sync_dashboard_stats_cache

router = APIRouter(prefix="/accidents", tags=["Accidents"])

@router.get("", response_model=List[AccidentResponse])
def get_accidents(
    status_filter: Optional[str] = Query(None, alias="status"),
    severity_filter: Optional[str] = Query(None, alias="severity"),
    limit: int = 100,
    offset: int = 0,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    use_cache = status_filter is None and severity_filter is None and limit == 100 and offset == 0
    if use_cache:
        cached = app_cache.get("accidents:all")
        if cached is not None:
            return cached

    query = db.query(Accident)
    if status_filter:
        query = query.filter(Accident.status == status_filter)
    if severity_filter:
        query = query.filter(Accident.severity == severity_filter)

    rows = query.order_by(Accident.timestamp.desc()).offset(offset).limit(limit).all()
    if use_cache:
        serialized = [AccidentResponse.model_validate(r) for r in rows]
        app_cache.set("accidents:all", serialized, ttl_seconds=30.0)
        return serialized
    return rows

@router.get("/{accident_id}", response_model=AccidentDetailResponse)
def get_accident(
    accident_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    acc = db.query(Accident).filter(Accident.id == accident_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Accident incident not found")
    return acc

@router.post("", response_model=AccidentResponse)
async def create_accident(
    acc_in: AccidentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR]))
):
    # Auto-generate ID if not passed
    existing_count = db.query(Accident).count()
    acc_id = acc_in.id or f"RG-2026-{existing_count + 1:03d}"
    
    snapshot_url = acc_in.snapshot_url
    if not snapshot_url:
        snapshot_url = generate_accident_snapshot(acc_id, severity=acc_in.severity.value, confidence=acc_in.ai_confidence)

    acc = Accident(
        id=acc_id,
        latitude=acc_in.latitude,
        longitude=acc_in.longitude,
        address=acc_in.address,
        severity=acc_in.severity,
        ai_confidence=acc_in.ai_confidence,
        detection_source=acc_in.detection_source,
        snapshot_url=snapshot_url,
        vehicle_count=acc_in.vehicle_count,
        status=AccidentStatus.DETECTED,
        details=acc_in.details,
    )
    db.add(acc)
    db.commit()
    upsert_cached_record("accidents:all", AccidentResponse.model_validate(acc), prepend=True, max_len=100, ttl_seconds=60.0)
    sync_dashboard_stats_cache()

    await ws_manager.broadcast("accident_detected", {
        "id": acc.id,
        "address": acc.address,
        "latitude": acc.latitude,
        "longitude": acc.longitude,
        "severity": acc.severity.value,
        "ai_confidence": acc.ai_confidence,
        "status": acc.status.value,
        "timestamp": acc.timestamp.isoformat(),
        "snapshot_url": acc.snapshot_url
    })
    return acc

@router.patch("/{accident_id}", response_model=AccidentResponse)
async def update_accident(
    accident_id: str,
    update_data: AccidentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR]))
):
    acc = db.query(Accident).filter(Accident.id == accident_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Accident not found")

    if update_data.status:
        acc.status = update_data.status
    if update_data.severity:
        acc.severity = update_data.severity
    if update_data.assigned_ambulance_id:
        acc.assigned_ambulance_id = update_data.assigned_ambulance_id
    if update_data.details:
        acc.details = update_data.details

    acc.updated_at = datetime.datetime.utcnow()
    db.commit()
    upsert_cached_record("accidents:all", AccidentResponse.model_validate(acc), prepend=True, max_len=100, ttl_seconds=60.0)
    sync_dashboard_stats_cache()

    await ws_manager.broadcast("accident_updated", {
        "accident_id": acc.id,
        "status": acc.status.value,
        "assigned_ambulance_id": acc.assigned_ambulance_id,
    })
    return acc

@router.post("/{accident_id}/verify", response_model=AccidentResponse)
async def verify_accident(
    accident_id: str,
    verify_req: VerifyAccidentRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR]))
):
    acc = db.query(Accident).filter(Accident.id == accident_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Accident not found")

    if verify_req.confirmed:
        acc.status = AccidentStatus.VERIFIED
        if verify_req.severity:
            acc.severity = verify_req.severity
        
        db.commit()
        upsert_cached_record("accidents:all", AccidentResponse.model_validate(acc), prepend=True, max_len=100, ttl_seconds=60.0)
        sync_dashboard_stats_cache()

        await ws_manager.broadcast("accident_verified", {
            "accident_id": acc.id,
            "status": "VERIFIED",
            "verified_by": current_user.username
        })

        # Trigger automatic ambulance dispatch
        try:
            await DispatchEngine.dispatch_ambulance(db, acc.id)
        except Exception as e:
            pass
    else:
        acc.status = AccidentStatus.FALSE_ALARM
        db.commit()
        upsert_cached_record("accidents:all", AccidentResponse.model_validate(acc), prepend=True, max_len=100, ttl_seconds=60.0)
        sync_dashboard_stats_cache()
        await ws_manager.broadcast("accident_updated", {
            "accident_id": acc.id,
            "status": "FALSE_ALARM"
        })

    return acc

@router.post("/{accident_id}/false-alarm", response_model=AccidentResponse)
async def mark_false_alarm(
    accident_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR]))
):
    acc = db.query(Accident).filter(Accident.id == accident_id).first()
    if not acc:
        raise HTTPException(status_code=404, detail="Accident not found")

    acc.status = AccidentStatus.FALSE_ALARM
    acc.updated_at = datetime.datetime.utcnow()
    db.commit()
    upsert_cached_record("accidents:all", AccidentResponse.model_validate(acc), prepend=True, max_len=100, ttl_seconds=60.0)
    sync_dashboard_stats_cache()

    await ws_manager.broadcast("accident_updated", {
        "accident_id": acc.id,
        "status": "FALSE_ALARM"
    })
    return acc
