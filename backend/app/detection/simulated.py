import random
import datetime
import logging
from sqlalchemy.orm import Session

from app.models.accident import Accident, AccidentSeverity, AccidentStatus, DetectionSource
from app.models.ambulance import Ambulance, AmbulanceStatus
from app.models.dispatch import Dispatch, DispatchStatus
from app.models.audit_log import AccidentEvent
from app.services.snapshot_generator import generate_accident_snapshot
from app.services.haversine import haversine_distance, estimate_eta_minutes
from app.notifications.service import NotificationService
from app.websocket.connection_manager import ws_manager

logger = logging.getLogger("roadguard.simulation")

SIMULATION_LOCATIONS = [
    {
        "address": "Western Express Highway near Andheri Flyover, Andheri East, Mumbai",
        "latitude": 19.1197,
        "longitude": 72.8468,
        "vehicles": 2,
        "details": "High kinetic side-impact collision between SUV and passenger car after emergency lane departure."
    },
    {
        "address": "Bandra-Kurla Complex (BKC) G-Block Avenue, Bandra East, Mumbai",
        "latitude": 19.0664,
        "longitude": 72.8682,
        "vehicles": 3,
        "details": "Multi-car rear-end pileup at commercial crossing intersection. Debris scattered across lanes."
    },
    {
        "address": "Sion-Trombay Road near Chembur Naka, Chembur, Mumbai",
        "latitude": 19.0560,
        "longitude": 72.8992,
        "vehicles": 2,
        "details": "Commercial delivery mini-truck collided with two-wheeler. Rapid deceleration detected."
    },
    {
        "address": "Bandra Worli Sea Link Toll Plaza South Approach, Mumbai",
        "latitude": 19.0250,
        "longitude": 72.8180,
        "vehicles": 2,
        "details": "High velocity vehicle barrier contact followed by stationary vehicle persistence."
    },
    {
        "address": "SV Road Junction near Borivali Station West, Borivali, Mumbai",
        "latitude": 19.1720,
        "longitude": 72.8550,
        "vehicles": 2,
        "details": "Intersection collision with sudden trajectory diversion and vehicular overlap."
    }
]

async def trigger_simulated_accident(db: Session) -> dict:
    """
    Executes the complete end-to-end simulated emergency response workflow:
    Detection -> Verification -> Ambulance Discovery -> Auto-Dispatch -> Timeline
    """
    # 1. Select realistic Mumbai location
    loc = random.choice(SIMULATION_LOCATIONS)
    # Generate unique ID
    existing_count = db.query(Accident).count()
    accident_id = f"RG-2026-{existing_count + 1:03d}"
    
    severity = random.choice([AccidentSeverity.HIGH, AccidentSeverity.CRITICAL])
    confidence = round(random.uniform(86.5, 96.8), 1)

    # 2. Capture and generate synthetic CCTV snapshot
    snapshot_url = generate_accident_snapshot(accident_id, severity=severity.value, confidence=confidence)

    now = datetime.datetime.utcnow()

    # 3. Create Accident Incident Record
    accident = Accident(
        id=accident_id,
        timestamp=now,
        latitude=loc["latitude"],
        longitude=loc["longitude"],
        address=loc["address"],
        severity=severity,
        ai_confidence=confidence,
        detection_source=DetectionSource.SIMULATION,
        snapshot_url=snapshot_url,
        vehicle_count=loc["vehicles"],
        status=AccidentStatus.VERIFIED,  # Auto-verified in simulation
        details=loc["details"],
        created_at=now,
        updated_at=now
    )
    db.add(accident)
    db.commit()

    # Create Event Record
    event = AccidentEvent(
        accident_id=accident.id,
        frame_index=142,
        timestamp=now,
        confidence_score=confidence,
        vehicles_detected_count=loc["vehicles"],
        event_type="Multi-Vehicle Collision Detected",
        details_json=f'{{"overlap_signal": 38.5, "deceleration_signal": 28.0, "trajectory_signal": 16.5, "stationary_signal": 20.0, "location": "{loc["address"]}"}}'
    )
    db.add(event)
    db.commit()

    # Broadcast initial accident detected event
    await ws_manager.broadcast("accident_detected", {
        "id": accident.id,
        "address": accident.address,
        "latitude": accident.latitude,
        "longitude": accident.longitude,
        "severity": accident.severity.value,
        "ai_confidence": accident.ai_confidence,
        "status": accident.status.value,
        "timestamp": accident.timestamp.isoformat(),
        "snapshot_url": accident.snapshot_url
    })

    # 4. Find Nearest Available Ambulance
    available_ambulances = db.query(Ambulance).filter(Ambulance.status == AmbulanceStatus.AVAILABLE).all()
    selected_ambulance = None
    min_dist = float('inf')
    eta_min = 5.0

    for amb in available_ambulances:
        dist = haversine_distance(accident.latitude, accident.longitude, amb.latitude, amb.longitude)
        if dist < min_dist:
            min_dist = dist
            selected_ambulance = amb

    if selected_ambulance:
        eta_min = estimate_eta_minutes(min_dist)
        selected_ambulance.status = AmbulanceStatus.EN_ROUTE  # Simulate immediate driver acceptance in demo
        accident.assigned_ambulance_id = selected_ambulance.id
        accident.status = AccidentStatus.AMBULANCE_EN_ROUTE

        # Create Dispatch Record
        dispatch = Dispatch(
            accident_id=accident.id,
            ambulance_id=selected_ambulance.id,
            dispatched_at=now,
            responded_at=now + datetime.timedelta(seconds=4),
            status=DispatchStatus.ACCEPTED,
            estimated_distance_km=min_dist,
            estimated_eta_minutes=eta_min
        )
        db.add(dispatch)

    db.commit()
    db.refresh(accident)

    # 5. Send Multi-Channel Notifications
    await NotificationService.send_accident_alert(
        db,
        accident,
        ambulance=selected_ambulance
    )

    # Broadcast updated states
    await ws_manager.broadcast("accident_updated", {
        "accident_id": accident.id,
        "status": accident.status.value,
        "assigned_ambulance_id": selected_ambulance.id if selected_ambulance else None,
    })

    if selected_ambulance:
        await ws_manager.broadcast("ambulance_dispatched", {
            "dispatch_id": dispatch.id if 'dispatch' in locals() else 0,
            "accident_id": accident.id,
            "ambulance_id": selected_ambulance.id,
            "driver_name": selected_ambulance.driver_name,
            "estimated_distance_km": min_dist,
            "estimated_eta_minutes": eta_min,
            "status": "EN_ROUTE"
        })

    return {
        "success": True,
        "demo_mode": True,
        "accident": {
            "id": accident.id,
            "address": accident.address,
            "latitude": accident.latitude,
            "longitude": accident.longitude,
            "severity": accident.severity.value,
            "ai_confidence": accident.ai_confidence,
            "status": accident.status.value,
            "snapshot_url": accident.snapshot_url,
            "vehicle_count": accident.vehicle_count
        },
        "assigned_ambulance": {
            "id": selected_ambulance.id if selected_ambulance else None,
            "driver_name": selected_ambulance.driver_name if selected_ambulance else None,
            "contact": selected_ambulance.driver_contact_number if selected_ambulance else None,
            "distance_km": min_dist if selected_ambulance else 0,
            "eta_minutes": eta_min if selected_ambulance else 0
        } if selected_ambulance else None
    }
