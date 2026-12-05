import os
import re
import uuid
import json
import time
import shutil
import random
import datetime
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from typing import Optional

from app.database.session import get_db
from app.config import settings
from app.detection.pipeline import detection_pipeline
from app.detection.simulated import trigger_simulated_accident, SIMULATION_LOCATIONS
from app.detection.sample_video import ensure_sample_accident_video
from app.models.accident import Accident, AccidentSeverity, AccidentStatus, DetectionSource
from app.models.audit_log import AccidentEvent
from app.models.user import User, UserRole
from app.auth.dependencies import get_current_user, require_role
from app.dispatch.engine import DispatchEngine
from app.notifications.service import NotificationService
from app.websocket.connection_manager import ws_manager
from app.services.cache import upsert_cached_record, sync_dashboard_stats_cache
from app.schemas.accident import AccidentResponse

router = APIRouter(prefix="/detection", tags=["AI Detection"])


def time_now():
    return time.time()


@router.get("/status")
def get_detection_status():
    return {
        "is_running": detection_pipeline.is_running,
        "source": detection_pipeline.current_source,
        "fps": detection_pipeline.current_fps,
        "total_frames_processed": detection_pipeline.total_frames_processed,
        "latest_metrics": detection_pipeline.latest_metrics,
        "cooldown_remaining": max(
            0, int(detection_pipeline.cooldown_seconds - (time_now() - detection_pipeline.last_incident_time))
        ),
    }


@router.post("/start")
def start_detection(
    source_type: str = Form("DEMO"),
    stream_url: Optional[str] = Form(None),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR])),
):
    detection_pipeline.is_running = True
    detection_pipeline.current_source = source_type if not stream_url else f"{source_type}: {stream_url}"
    detection_pipeline.latest_metrics["status"] = "Active Scanning"
    return {"message": "Detection engine started", "source": detection_pipeline.current_source}


@router.post("/stop")
def stop_detection(
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR])),
):
    detection_pipeline.is_running = False
    detection_pipeline.latest_metrics["status"] = "Stopped"
    return {"message": "Detection engine stopped"}


async def _run_video_analysis_and_persist(
    video_path: str,
    display_name: str,
    db: Session,
    source_enum: DetectionSource = DetectionSource.UPLOAD,
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    address: Optional[str] = None,
):
    job_id = uuid.uuid4().hex[:10]
    job_dir = os.path.join("uploads", "videos", "jobs", job_id)

    try:
        analysis = detection_pipeline.analyze_video_file(video_path, output_job_dir=job_dir)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI video processing error: {str(e)}")

    peak_conf = analysis["peak_confidence"]
    accident_created = None
    assigned_ambulance_data = None

    rel_video_path = "/" + video_path.replace("\\", "/").lstrip("/")
    peak_rel_snapshot = f"/uploads/videos/jobs/{job_id}/peak.jpg"

    if analysis["accident_detected"]:
        existing_count = db.query(Accident).count()
        accident_id = f"RG-2026-{existing_count + 1:03d}"

        loc = random.choice(SIMULATION_LOCATIONS)
        acc_lat = latitude if latitude is not None else loc["latitude"]
        acc_lon = longitude if longitude is not None else loc["longitude"]
        acc_addr = address if address else f"{loc['address']} (Video Feed: {display_name})"

        severity = (
            AccidentSeverity.CRITICAL
            if peak_conf >= 85.0
            else AccidentSeverity.HIGH
            if peak_conf >= 70.0
            else AccidentSeverity.MEDIUM
        )
        is_confirmed = peak_conf >= settings.CONFIDENCE_THRESHOLD_CONFIRMED
        initial_status = AccidentStatus.VERIFIED if is_confirmed else AccidentStatus.VERIFICATION_PENDING

        # Copy annotated peak frame as official accident evidence snapshot
        os.makedirs("uploads/accidents", exist_ok=True)
        official_snapshot_file = os.path.join("uploads", "accidents", f"{accident_id}.jpg")
        if os.path.exists(analysis["peak_snapshot_path"]):
            shutil.copyfile(analysis["peak_snapshot_path"], official_snapshot_file)
            snapshot_url = f"/uploads/accidents/{accident_id}.jpg"
        else:
            snapshot_url = peak_rel_snapshot

        now = datetime.datetime.utcnow()
        signals = analysis["peak_signals"]
        details_text = (
            f"AI Video Analysis ({display_name}): Detected {analysis['classification']} at {analysis['peak_time_sec']}s "
            f"with {peak_conf:.1f}% confidence. Signals — Overlap: {signals.get('overlap_signal', 0)}, "
            f"Deceleration: {signals.get('deceleration_signal', 0)}, Trajectory: {signals.get('trajectory_signal', 0)}, "
            f"Stationary: {signals.get('stationary_signal', 0)}."
        )

        accident = Accident(
            id=accident_id,
            timestamp=now,
            latitude=acc_lat,
            longitude=acc_lon,
            address=acc_addr,
            severity=severity,
            ai_confidence=peak_conf,
            detection_source=source_enum,
            snapshot_url=snapshot_url,
            vehicle_count=max(2, analysis["vehicle_count"]),
            status=initial_status,
            details=details_text,
            created_at=now,
            updated_at=now,
        )
        db.add(accident)
        event = AccidentEvent(
            accident_id=accident.id,
            frame_index=int(analysis["peak_time_sec"] * analysis["fps"]),
            timestamp=now,
            confidence_score=peak_conf,
            vehicles_detected_count=accident.vehicle_count,
            event_type=f"AI Video Detection: {analysis['classification']}",
            details_json=json.dumps({**signals, "video": display_name, "peak_time_sec": analysis["peak_time_sec"]}),
        )
        db.add(event)
        db.commit()
        upsert_cached_record("accidents:all", AccidentResponse.model_validate(accident), prepend=True, max_len=100, ttl_seconds=60.0)
        sync_dashboard_stats_cache()

        await ws_manager.broadcast("accident_detected", {
            "id": accident.id,
            "address": accident.address,
            "latitude": accident.latitude,
            "longitude": accident.longitude,
            "severity": accident.severity.value,
            "ai_confidence": accident.ai_confidence,
            "status": accident.status.value,
            "timestamp": accident.timestamp.isoformat(),
            "snapshot_url": accident.snapshot_url,
            "vehicle_count": accident.vehicle_count,
        })

        if is_confirmed:
            try:
                dispatch = await DispatchEngine.dispatch_ambulance(db, accident.id)
                db.refresh(accident)
                if dispatch:
                    assigned_ambulance_data = {
                        "id": dispatch.ambulance_id,
                        "distance_km": dispatch.estimated_distance_km,
                        "eta_minutes": dispatch.estimated_eta_minutes,
                    }
            except Exception:
                pass
        else:
            await NotificationService.broadcast_browser_alert(
                db,
                title=f"Suspicious Video Incident: {accident.id}",
                message=f"Video '{display_name}' flagged {peak_conf:.1f}% confidence. Operator verification requested.",
                incident_id=accident.id,
            )

        accident_created = {
            "id": accident.id,
            "address": accident.address,
            "latitude": accident.latitude,
            "longitude": accident.longitude,
            "severity": accident.severity.value,
            "ai_confidence": accident.ai_confidence,
            "status": accident.status.value,
            "snapshot_url": accident.snapshot_url,
            "vehicle_count": accident.vehicle_count,
        }
        peak_rel_snapshot = snapshot_url

    return {
        "message": (
            f"Accident detected ({peak_conf:.1f}% confidence) and logged as {accident_created['id']}"
            if accident_created
            else f"Video analyzed ({analysis['frames_analyzed']} frames) — Normal traffic ({peak_conf:.1f}% peak)"
        ),
        "filename": display_name,
        "video_url": rel_video_path,
        "job_id": job_id,
        "fps": analysis["fps"],
        "analyzed_fps": analysis["analyzed_fps"],
        "duration_seconds": analysis["duration_seconds"],
        "frames_analyzed": analysis["frames_analyzed"],
        "accident_detected": analysis["accident_detected"],
        "peak_confidence": peak_conf,
        "peak_time_sec": analysis["peak_time_sec"],
        "classification": analysis["classification"],
        "peak_signals": analysis["peak_signals"],
        "vehicle_count": analysis["vehicle_count"],
        "snapshot_url": peak_rel_snapshot,
        "annotated_frames": analysis["annotated_frames"],
        "frames_telemetry": analysis["frames_telemetry"],
        "timeline_events": analysis["timeline_events"],
        "accident": accident_created,
        "assigned_ambulance": assigned_ambulance_data,
    }


@router.post("/upload-video")
async def upload_video(
    file: UploadFile = File(...),
    latitude: Optional[float] = Form(None),
    longitude: Optional[float] = Form(None),
    address: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR])),
):
    """
    Uploads any road/CCTV/dashcam video file, processes it with OpenCV vehicle tracking
    and multi-signal accident detection, and automatically logs & dispatches on detection.
    """
    os.makedirs("uploads/videos", exist_ok=True)
    raw_name = os.path.basename(file.filename or "uploaded_video.mp4")
    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", raw_name)
    unique_name = f"{uuid.uuid4().hex[:6]}_{safe_name}"
    file_path = os.path.join("uploads", "videos", unique_name)

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    detection_pipeline.is_running = True
    detection_pipeline.current_source = f"UPLOAD: {raw_name}"

    return await _run_video_analysis_and_persist(
        video_path=file_path,
        display_name=raw_name,
        db=db,
        source_enum=DetectionSource.UPLOAD,
        latitude=latitude,
        longitude=longitude,
        address=address,
    )


@router.post("/analyze-sample")
async def analyze_sample_video(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR])),
):
    """
    Generates (if needed) and runs the real OpenCV AI detection pipeline on the built-in
    highway collision sample video (.mp4).
    """
    sample_path = ensure_sample_accident_video("uploads/videos/sample_accident_highway.mp4")
    detection_pipeline.is_running = True
    detection_pipeline.current_source = "VIDEO: sample_accident_highway.mp4"

    return await _run_video_analysis_and_persist(
        video_path=sample_path,
        display_name="sample_accident_highway.mp4",
        db=db,
        source_enum=DetectionSource.DEMO,
    )


@router.get("/sample-video")
def download_sample_video():
    """
    Provides the sample highway collision MP4 so users can download and upload it manually.
    """
    sample_path = ensure_sample_accident_video("uploads/videos/sample_accident_highway.mp4")
    return FileResponse(
        sample_path,
        media_type="video/mp4",
        filename="roadguard_sample_accident.mp4",
    )


@router.post("/simulate")
async def simulate_accident_event(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.ADMIN, UserRole.OPERATOR])),
):
    """
    Simulates a high-confidence accident with immediate multi-signal verification,
    snapshot generation, and ambulance proximity ranking & dispatch.
    """
    result = await trigger_simulated_accident(db)
    return result
