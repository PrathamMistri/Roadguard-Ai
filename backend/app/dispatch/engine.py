import logging
import datetime
from typing import List, Optional, Tuple, Dict, Any
from sqlalchemy.orm import Session

from app.models.accident import Accident, AccidentStatus
from app.models.ambulance import Ambulance, AmbulanceStatus
from app.models.dispatch import Dispatch, DispatchStatus
from app.services.haversine import haversine_distance, estimate_eta_minutes
from app.notifications.service import NotificationService
from app.websocket.connection_manager import ws_manager
from app.services.cache import upsert_cached_record, sync_dashboard_stats_cache
from app.schemas.accident import AccidentResponse
from app.schemas.ambulance import AmbulanceResponse

logger = logging.getLogger("roadguard.dispatch")

class DispatchEngine:
    @staticmethod
    def get_nearby_ambulances(
        db: Session,
        latitude: float,
        longitude: float,
        max_radius_km: float = 25.0,
        only_available: bool = False
    ) -> List[Dict[str, Any]]:
        """
        Calculates Haversine distance from accident to all ambulances and ranks them by proximity.
        """
        query = db.query(Ambulance)
        if only_available:
            query = query.filter(Ambulance.status == AmbulanceStatus.AVAILABLE)
        
        ambulances = query.all()
        results = []
        for amb in ambulances:
            dist = haversine_distance(latitude, longitude, amb.latitude, amb.longitude)
            if dist <= max_radius_km:
                eta = estimate_eta_minutes(dist)
                results.append({
                    "ambulance": amb,
                    "distance_km": dist,
                    "eta_minutes": eta,
                })
        
        # Sort by distance
        results.sort(key=lambda x: x["distance_km"])
        return results

    @classmethod
    async def dispatch_ambulance(
        cls,
        db: Session,
        accident_id: str,
        ambulance_id: Optional[str] = None,
        manual_override: bool = False
    ) -> Optional[Dispatch]:
        """
        Step 7, 10: Find and assign nearest available ambulance.
        """
        accident = db.query(Accident).filter(Accident.id == accident_id).first()
        if not accident:
            raise ValueError(f"Accident {accident_id} not found")

        target_ambulance = None
        if ambulance_id:
            target_ambulance = db.query(Ambulance).filter(Ambulance.id == ambulance_id).first()
            if not target_ambulance:
                raise ValueError(f"Ambulance {ambulance_id} not found")
        else:
            nearby = DispatchEngine.get_nearby_ambulances(
                db, accident.latitude, accident.longitude, only_available=True
            )
            if not nearby:
                logger.warning(f"No available ambulances found within radius for accident {accident_id}")
                return None
            target_ambulance = nearby[0]["ambulance"]

        dist = haversine_distance(accident.latitude, accident.longitude, target_ambulance.latitude, target_ambulance.longitude)
        eta = estimate_eta_minutes(dist)

        # Update Ambulance Status
        target_ambulance.status = AmbulanceStatus.DISPATCHED
        
        # Update Accident Status
        accident.assigned_ambulance_id = target_ambulance.id
        accident.status = AccidentStatus.AMBULANCE_ASSIGNED
        accident.updated_at = datetime.datetime.utcnow()

        # Create Dispatch Record
        dispatch = Dispatch(
            accident_id=accident.id,
            ambulance_id=target_ambulance.id,
            dispatched_at=datetime.datetime.utcnow(),
            status=DispatchStatus.PENDING,
            estimated_distance_km=dist,
            estimated_eta_minutes=eta
        )
        db.add(dispatch)
        db.commit()
        upsert_cached_record("accidents:all", AccidentResponse.model_validate(accident), prepend=True, max_len=100, ttl_seconds=60.0)
        upsert_cached_record("ambulances:all", AmbulanceResponse.model_validate(target_ambulance), ttl_seconds=60.0)
        sync_dashboard_stats_cache()

        # Broadcast WebSocket events
        await ws_manager.broadcast("ambulance_dispatched", {
            "dispatch_id": dispatch.id,
            "accident_id": accident.id,
            "ambulance_id": target_ambulance.id,
            "driver_name": target_ambulance.driver_name,
            "estimated_distance_km": dist,
            "estimated_eta_minutes": eta,
            "status": "DISPATCHED"
        })
        await ws_manager.broadcast("accident_updated", {
            "accident_id": accident.id,
            "status": accident.status.value,
            "assigned_ambulance_id": target_ambulance.id
        })

        # Send external alerts asynchronously so button click returns immediately
        NotificationService.dispatch_accident_alert_background(accident.id, ambulance_id=target_ambulance.id)

        return dispatch

    @classmethod
    async def handle_driver_response(
        cls,
        db: Session,
        dispatch_id: int,
        accepted: bool,
        rejection_reason: Optional[str] = None
    ) -> Dispatch:
        """
        Step 12: Ambulance driver accepts or rejects dispatch request.
        If rejected, automatically escalate to the next available ambulance.
        """
        dispatch = db.query(Dispatch).filter(Dispatch.id == dispatch_id).first()
        if not dispatch:
            raise ValueError(f"Dispatch {dispatch_id} not found")

        ambulance = db.query(Ambulance).filter(Ambulance.id == dispatch.ambulance_id).first()
        accident = db.query(Accident).filter(Accident.id == dispatch.accident_id).first()

        dispatch.responded_at = datetime.datetime.utcnow()

        if accepted:
            dispatch.status = DispatchStatus.ACCEPTED
            if ambulance:
                ambulance.status = AmbulanceStatus.EN_ROUTE
            if accident:
                accident.status = AccidentStatus.AMBULANCE_EN_ROUTE

            db.commit()
            if accident:
                upsert_cached_record("accidents:all", AccidentResponse.model_validate(accident), prepend=True, max_len=100, ttl_seconds=60.0)
            if ambulance:
                upsert_cached_record("ambulances:all", AmbulanceResponse.model_validate(ambulance), ttl_seconds=60.0)
            sync_dashboard_stats_cache()

            await ws_manager.broadcast("ambulance_accepted", {
                "dispatch_id": dispatch.id,
                "accident_id": accident.id if accident else None,
                "ambulance_id": ambulance.id if ambulance else None,
                "status": "EN_ROUTE"
            })
        else:
            # Rejection workflow
            dispatch.status = DispatchStatus.REJECTED
            dispatch.rejection_reason = rejection_reason or "Driver unavailable"
            if ambulance:
                ambulance.status = AmbulanceStatus.AVAILABLE
            if accident:
                accident.assigned_ambulance_id = None
                accident.status = AccidentStatus.AMBULANCE_REQUESTED

            db.commit()
            if accident:
                upsert_cached_record("accidents:all", AccidentResponse.model_validate(accident), prepend=True, max_len=100, ttl_seconds=60.0)
            if ambulance:
                upsert_cached_record("ambulances:all", AmbulanceResponse.model_validate(ambulance), ttl_seconds=60.0)
            sync_dashboard_stats_cache()

            await ws_manager.broadcast("ambulance_rejected", {
                "dispatch_id": dispatch.id,
                "ambulance_id": ambulance.id if ambulance else None,
                "rejection_reason": dispatch.rejection_reason
            })

            # Auto-assign next nearest ambulance
            if accident:
                next_nearby = cls.get_nearby_ambulances(
                    db, accident.latitude, accident.longitude, only_available=True
                )
                if next_nearby:
                    next_amb = next_nearby[0]["ambulance"]
                    logger.info(f"Escalating dispatch of {accident.id} to next unit {next_amb.id}")
                    await cls.dispatch_ambulance(db, accident.id, ambulance_id=next_amb.id)

        return dispatch
