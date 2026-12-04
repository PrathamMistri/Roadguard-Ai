import cv2
import numpy as np
import time
import math
import os
import logging
from typing import List, Tuple, Dict, Any, Optional

from app.config import settings
from app.detection.tracker import VehicleTracker, TrackedVehicle

logger = logging.getLogger("roadguard.pipeline")


def compute_iou(boxA: Tuple[int, int, int, int], boxB: Tuple[int, int, int, int]) -> float:
    xA = max(boxA[0], boxB[0])
    yA = max(boxA[1], boxB[1])
    xB = min(boxA[2], boxB[2])
    yB = min(boxA[3], boxB[3])

    interArea = max(0, xB - xA) * max(0, yB - yA)
    boxAArea = (boxA[2] - boxA[0]) * (boxA[3] - boxA[1])
    boxBArea = (boxB[2] - boxB[0]) * (boxB[3] - boxB[1])

    denom = float(boxAArea + boxBArea - interArea)
    if denom <= 0:
        return 0.0
    return interArea / denom


def _nms_boxes(detections: List[Tuple[Tuple[int, int, int, int], str, float]], iou_thresh: float = 0.55):
    if not detections:
        return []
    # Sort by box area descending
    sorted_dets = sorted(detections, key=lambda d: (d[0][2] - d[0][0]) * (d[0][3] - d[0][1]), reverse=True)
    kept = []
    for det in sorted_dets:
        box = det[0]
        if all(compute_iou(box, k[0]) < iou_thresh for k in kept):
            kept.append(det)
    return kept


class AccidentAnalysisPipeline:
    def __init__(self):
        self.tracker = VehicleTracker()
        self.last_incident_time: float = 0.0
        self.cooldown_seconds: float = settings.INCIDENT_COOLDOWN_SECONDS
        self.consecutive_suspicious_frames: int = 0
        self.persistence_threshold: int = 4
        self.incident_history: List[Dict[str, Any]] = []
        self.is_running: bool = False
        self.current_source: str = "DEMO"
        self.current_fps: float = 30.0
        self.total_frames_processed: int = 0
        self.latest_frame: Optional[np.ndarray] = None
        self.latest_metrics: Dict[str, Any] = {
            "confidence_score": 0.0,
            "classification": "NORMAL",
            "active_vehicles": 0,
            "status": "Monitoring",
            "signals": {}
        }
        self._yolo_model = None
        self._yolo_checked = False

    def _get_yolo_model(self):
        if self._yolo_checked:
            return self._yolo_model
        self._yolo_checked = True
        try:
            from ultralytics import YOLO
            model_path = os.path.join(os.path.dirname(__file__), "yolov8n.pt")
            if os.path.exists(model_path):
                self._yolo_model = YOLO(model_path)
                logger.info("Loaded local YOLOv8n model for vehicle detection.")
        except Exception:
            self._yolo_model = None
        return self._yolo_model

    def detect_vehicles_in_frame(
        self,
        frame: np.ndarray,
        bg_subtractor: Optional[cv2.BackgroundSubtractorMOG2] = None,
        held_boxes: Optional[List[Dict[str, Any]]] = None,
    ) -> List[Tuple[Tuple[int, int, int, int], str, float]]:
        """
        Detects vehicles (Car, Motorcycle, Bus, Truck) using YOLOv8 when available,
        or OpenCV MOG2 foreground segmentation + contour classification + edge persistence.
        """
        yolo = self._get_yolo_model()
        if yolo is not None:
            results = yolo(frame, verbose=False, classes=[2, 3, 5, 7])
            class_map = {2: "Car", 3: "Motorcycle", 5: "Bus", 7: "Truck"}
            dets = []
            for r in results:
                for box in r.boxes:
                    x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())
                    cls_id = int(box.cls[0])
                    conf = float(box.conf[0])
                    dets.append(((x1, y1, x2, y2), class_map.get(cls_id, "Car"), conf))
            return _nms_boxes(dets)

        h, w = frame.shape[:2]
        frame_area = h * w
        detections: List[Tuple[Tuple[int, int, int, int], str, float]] = []

        if bg_subtractor is not None:
            fg_mask = bg_subtractor.apply(frame)
            # Remove shadows (value 127 in MOG2)
            _, fg_mask = cv2.threshold(fg_mask, 200, 255, cv2.THRESH_BINARY)

            kernel_open = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
            kernel_close = cv2.getStructuringElement(cv2.MORPH_RECT, (13, 9))
            fg_mask = cv2.morphologyEx(fg_mask, cv2.MORPH_OPEN, kernel_open)
            fg_mask = cv2.morphologyEx(fg_mask, cv2.MORPH_CLOSE, kernel_close)
            fg_mask = cv2.dilate(fg_mask, kernel_open, iterations=1)

            contours, _ = cv2.findContours(fg_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            for cnt in contours:
                area = cv2.contourArea(cnt)
                if area < 700 or area > frame_area * 0.42:
                    continue
                x, y, bw, bh = cv2.boundingRect(cnt)
                if bw < 18 or bh < 14:
                    continue
                # Exclude top/bottom HUD watermark strips if present
                if y > h - 26 and bh < 24:
                    continue
                aspect = bw / float(bh)
                if aspect < 0.25 or aspect > 5.0:
                    continue

                if area < 1300:
                    label = "Motorcycle"
                elif area < 4800:
                    label = "Car"
                elif area < 8500:
                    label = "SUV"
                else:
                    label = "Truck"

                conf = min(0.96, 0.72 + min(0.24, area / 20000.0))
                detections.append(((x, y, x + bw, y + bh), label, round(conf, 2)))

        # Re-emit stopped vehicles whose foreground mask faded but edges still exist
        if held_boxes:
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            edges = cv2.Canny(gray, 60, 160)
            for hb in held_boxes:
                bx1, by1, bx2, by2 = hb["bbox"]
                if any(compute_iou((bx1, by1, bx2, by2), d[0]) > 0.3 for d in detections):
                    continue
                roi = edges[max(0, by1):min(h, by2), max(0, bx1):min(w, bx2)]
                if roi.size > 0 and float(np.mean(roi > 0)) > 0.04:
                    detections.append((hb["bbox"], hb["label"], 0.85))

        return _nms_boxes(detections)

    def analyze_frame_events(
        self,
        vehicles: List[TrackedVehicle],
        impact_shock: float = 0.0,
        merged_collision_boost: float = 0.0,
    ) -> Tuple[float, str, Dict[str, Any]]:
        """
        Multi-signal accident analysis combining:
        1. Vehicle proximity & IoU bounding box overlap (plus merged collision blobs)
        2. Sudden deceleration (+ optical flow kinetic shock)
        3. Abrupt trajectory deviation
        4. Stationary state following abnormal movement
        """
        if len(vehicles) < 2 and merged_collision_boost <= 0.0:
            base = min(35.0, impact_shock)
            cls = "NORMAL"
            return round(base, 1), cls, {
                "overlap_signal": round(merged_collision_boost, 1),
                "deceleration_signal": round(impact_shock, 1),
                "trajectory_signal": 0.0,
                "stationary_signal": 0.0,
            }

        max_overlap_score = merged_collision_boost
        max_deceleration_score = impact_shock
        max_trajectory_score = 0.0
        max_stationary_score = 0.0

        for i in range(len(vehicles)):
            v1 = vehicles[i]

            # Signal 2: Sudden Deceleration
            if len(v1.speed_history) >= 5:
                past_avg_speed = sum(v1.speed_history[:-2]) / max(1, len(v1.speed_history[:-2]))
                current_speed = v1.speed
                if past_avg_speed > 3.0 and current_speed < 1.8:
                    decel_ratio = (past_avg_speed - current_speed) / past_avg_speed
                    max_deceleration_score = max(max_deceleration_score, min(30.0, decel_ratio * 32.0))

            # Signal 4: Stationary post-motion
            if v1.is_stationary and len(v1.speed_history) >= 6 and max(v1.speed_history) > 3.5:
                max_stationary_score = max(max_stationary_score, 20.0)

            # Pairwise signals
            for j in range(i + 1, len(vehicles)):
                v2 = vehicles[j]

                dist = math.hypot(v1.centroid[0] - v2.centroid[0], v1.centroid[1] - v2.centroid[1])
                iou = compute_iou(v1.bbox, v2.bbox)

                # Signal 1: IoU / Proximity
                if iou > 0.05:
                    overlap_pts = min(40.0, iou * 85.0 + 18.0)
                    max_overlap_score = max(max_overlap_score, overlap_pts)
                elif dist < 85:
                    # Only score proximity strongly if at least one vehicle is slowing/stationary or diverging
                    if v1.speed < 2.5 or v2.speed < 2.5 or merged_collision_boost > 0:
                        proximity_pts = (85 - dist) / 85.0 * 32.0
                        max_overlap_score = max(max_overlap_score, proximity_pts)

                # Signal 3: Trajectory angle divergence / opposing approach
                angle_diff = abs(v1.heading - v2.heading)
                if angle_diff > math.pi:
                    angle_diff = 2 * math.pi - angle_diff
                if dist < 110 and angle_diff > 0.9:
                    max_trajectory_score = max(max_trajectory_score, 18.0)

        # Weighted composite confidence score (0 to 100)
        confidence = (
            min(40.0, max_overlap_score) +
            min(30.0, max_deceleration_score) +
            min(18.0, max_trajectory_score) +
            min(20.0, max_stationary_score)
        )
        confidence = min(100.0, max(0.0, confidence))

        if confidence < 40.0:
            classification = "NORMAL"
        elif confidence < 60.0:
            classification = "POSSIBLE_INCIDENT"
        elif confidence < 80.0:
            classification = "SUSPICIOUS_INCIDENT"
        else:
            classification = "HIGH_CONFIDENCE_INCIDENT"

        signals = {
            "overlap_signal": round(min(40.0, max_overlap_score), 1),
            "deceleration_signal": round(min(30.0, max_deceleration_score), 1),
            "trajectory_signal": round(min(18.0, max_trajectory_score), 1),
            "stationary_signal": round(min(20.0, max_stationary_score), 1),
        }
        return round(confidence, 1), classification, signals

    def render_hud_overlay(
        self,
        frame: np.ndarray,
        vehicles: List[TrackedVehicle],
        confidence: float,
        classification: str,
        signals: Dict[str, Any],
    ) -> np.ndarray:
        """
        Draws vehicle bounding boxes, tracking IDs, trajectory paths, and telemetry HUD on frame.
        """
        annotated = frame.copy()
        h, w, _ = annotated.shape

        for v in vehicles:
            color = (0, 200, 40)  # Green for normal
            if classification in ["SUSPICIOUS_INCIDENT", "HIGH_CONFIDENCE_INCIDENT"] and (v.speed < 2.2 or v.is_stationary):
                color = (0, 0, 235)  # Red for involved/stopped vehicle
            elif classification == "POSSIBLE_INCIDENT" and v.speed < 2.5:
                color = (0, 180, 240)  # Amber

            x1, y1, x2, y2 = v.bbox
            cv2.rectangle(annotated, (x1, y1), (x2, y2), color, 2)

            state_tag = "STOPPED" if v.is_stationary else f"{v.speed:.1f}px/f"
            label_text = f"{v.label} #{v.track_id} [{state_tag}]"
            text_w = min(w - x1 - 4, len(label_text) * 7 + 8)
            cv2.rectangle(annotated, (x1, max(0, y1 - 20)), (x1 + text_w, max(0, y1)), color, -1)
            cv2.putText(annotated, label_text, (x1 + 3, max(13, y1 - 5)), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (255, 255, 255), 1, cv2.LINE_AA)

            if len(v.history) > 1:
                for k in range(1, len(v.history)):
                    cv2.line(annotated, v.history[k - 1], v.history[k], color, 1, lineType=cv2.LINE_AA)

        # Header HUD Bar
        cv2.rectangle(annotated, (0, 0), (w, 52), (11, 17, 32), -1)
        cv2.line(annotated, (0, 52), (w, 52), (31, 45, 74), 1)

        cv2.putText(annotated, f"ROADGUARD AI VISION | SRC: {self.current_source[:34]}", (15, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.48, (241, 245, 249), 1, cv2.LINE_AA)
        cv2.putText(annotated, f"TRACKED VEHICLES: {len(vehicles)} | FPS: {self.current_fps:.1f}", (15, 42), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (148, 163, 184), 1, cv2.LINE_AA)

        badge_color = (0, 200, 40)
        if classification == "HIGH_CONFIDENCE_INCIDENT":
            badge_color = (0, 0, 235)
        elif classification == "SUSPICIOUS_INCIDENT":
            badge_color = (0, 140, 245)
        elif classification == "POSSIBLE_INCIDENT":
            badge_color = (0, 210, 235)

        cv2.circle(annotated, (w - 205, 24), 6, badge_color, -1)
        cv2.putText(annotated, f"{classification}", (w - 193, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (241, 245, 249), 1, cv2.LINE_AA)
        cv2.putText(annotated, f"CONFIDENCE: {confidence:.1f}%", (w - 205, 45), cv2.FONT_HERSHEY_SIMPLEX, 0.40, badge_color, 1, cv2.LINE_AA)

        return annotated

    def analyze_video_file(self, video_path: str, output_job_dir: str, max_analyzed_frames: int = 180) -> Dict[str, Any]:
        """
        Reads an uploaded video file with OpenCV, tracks vehicles frame-by-frame,
        computes multi-signal accident confidence scores + optical-flow kinetic shock,
        saves annotated preview frames + peak impact snapshot, and returns full telemetry.
        """
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            raise ValueError(f"OpenCV could not open video file: {video_path}")

        os.makedirs(output_job_dir, exist_ok=True)
        src_fps = cap.get(cv2.CAP_PROP_FPS)
        if not src_fps or math.isnan(src_fps) or src_fps <= 1.0:
            src_fps = 24.0
        total_raw_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        duration_sec = round(total_raw_frames / src_fps, 2) if total_raw_frames > 0 else 0.0

        # Sample evenly so processing completes quickly while preserving temporal resolution
        sample_step = 1
        if total_raw_frames > max_analyzed_frames:
            sample_step = max(1, total_raw_frames // max_analyzed_frames)
        elif src_fps > 30:
            sample_step = 2

        target_w, target_h = 760, 428
        tracker = VehicleTracker(max_disappeared=22, max_distance=95.0)
        bg_subtractor = cv2.createBackgroundSubtractorMOG2(history=120, varThreshold=42, detectShadows=True)

        prev_gray_small = None
        prev_flow_mag = 0.0
        held_boxes: List[Dict[str, Any]] = []
        recent_collision_decay = 0.0

        frames_telemetry: List[Dict[str, Any]] = []
        timeline_events: List[Dict[str, Any]] = []
        annotated_frame_urls: List[str] = []

        peak_confidence = -1.0
        peak_classification = "NORMAL"
        peak_signals = {"overlap_signal": 0.0, "deceleration_signal": 0.0, "trajectory_signal": 0.0, "stationary_signal": 0.0}
        peak_time_sec = 0.0
        peak_vehicle_count = 0
        peak_annotated_frame: Optional[np.ndarray] = None
        last_event_bucket = -10

        raw_idx = 0
        analyzed_count = 0
        self.current_fps = round(src_fps / sample_step, 1)
        self.current_source = os.path.basename(video_path)

        try:
            while analyzed_count < max_analyzed_frames:
                ret, raw_frame = cap.read()
                if not ret:
                    break

                if raw_idx % sample_step != 0:
                    raw_idx += 1
                    continue

                frame = cv2.resize(raw_frame, (target_w, target_h))
                time_sec = round(raw_idx / src_fps, 2)

                # Optical flow kinetic impact & turbulence signal
                gray_small = cv2.cvtColor(cv2.resize(frame, (190, 107)), cv2.COLOR_BGR2GRAY)
                impact_shock = 0.0
                if prev_gray_small is not None:
                    flow = cv2.calcOpticalFlowFarneback(prev_gray_small, gray_small, None, 0.5, 2, 11, 2, 5, 1.1, 0)
                    mag, ang = cv2.cartToPolar(flow[..., 0], flow[..., 1])
                    mean_mag = float(np.mean(mag))
                    active_flow = mag[mag > 1.2]
                    ang_std = float(np.std(ang[mag > 1.2])) if active_flow.size > 12 else 0.0

                    # Sudden deceleration spike or chaotic angular collision burst
                    if prev_flow_mag > 1.0 and mean_mag < prev_flow_mag * 0.55 and (prev_flow_mag - mean_mag) > 0.6:
                        impact_shock = max(impact_shock, min(25.0, (prev_flow_mag - mean_mag) * 14.0))
                    if active_flow.size > 20 and ang_std > 1.65:
                        impact_shock = max(impact_shock, min(22.0, ang_std * 10.0))

                    prev_flow_mag = 0.6 * prev_flow_mag + 0.4 * mean_mag
                prev_gray_small = gray_small

                # Detect and track vehicles
                detections = self.detect_vehicles_in_frame(frame, bg_subtractor=bg_subtractor, held_boxes=held_boxes)
                prev_active = list(tracker.objects.values())
                vehicles = tracker.update(detections)

                # Check if two previously close moving vehicles merged into one collision contour
                if len(prev_active) >= 2 and len(vehicles) < len(prev_active):
                    for a_i in range(len(prev_active)):
                        for a_j in range(a_i + 1, len(prev_active)):
                            va, vb = prev_active[a_i], prev_active[a_j]
                            if math.hypot(va.centroid[0] - vb.centroid[0], va.centroid[1] - vb.centroid[1]) < 95:
                                if va.speed > 1.5 or vb.speed > 1.5:
                                    recent_collision_decay = 32.0

                # Update held boxes ONLY for vehicles that were genuinely moving and then slowed/stopped
                new_held = []
                for v in vehicles:
                    was_moving = len(v.speed_history) >= 5 and max(v.speed_history) > 3.2
                    if was_moving and (v.speed < 2.0 or v.is_stationary):
                        new_held.append({"bbox": v.bbox, "label": v.label, "ttl": 45})
                for old in held_boxes:
                    if old["ttl"] > 1 and not any(compute_iou(old["bbox"], nh["bbox"]) > 0.35 for nh in new_held):
                        new_held.append({**old, "ttl": old["ttl"] - 1})
                held_boxes = new_held

                recent_collision_decay = max(0.0, recent_collision_decay - 0.8)

                confidence, classification, signals = self.analyze_frame_events(
                    vehicles,
                    impact_shock=impact_shock,
                    merged_collision_boost=recent_collision_decay,
                )

                # Smooth slight post-impact persistence boost once collision is active
                if recent_collision_decay > 10.0 and any(v.is_stationary for v in vehicles):
                    confidence = min(100.0, max(confidence, 78.0 + min(18.0, recent_collision_decay * 0.5)))
                    if confidence >= 80.0:
                        classification = "HIGH_CONFIDENCE_INCIDENT"
                    elif confidence >= 60.0:
                        classification = "SUSPICIOUS_INCIDENT"
                    signals["stationary_signal"] = max(signals["stationary_signal"], 18.0)

                annotated = self.render_hud_overlay(frame, vehicles, confidence, classification, signals)

                # Save annotated preview frame (cap around 90 JPEGs for snappy playback fallback)
                save_stride = 1 if (total_raw_frames // max(1, sample_step)) <= 90 else 2
                if analyzed_count % save_stride == 0:
                    fname = f"f_{analyzed_count:04d}.jpg"
                    fpath = os.path.join(output_job_dir, fname)
                    cv2.imwrite(fpath, annotated, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
                    rel_job = output_job_dir.replace("\\", "/")
                    if not rel_job.startswith("/"):
                        rel_job = "/" + rel_job
                    annotated_frame_urls.append(f"{rel_job}/{fname}")

                if confidence > peak_confidence:
                    peak_confidence = confidence
                    peak_classification = classification
                    peak_signals = signals
                    peak_time_sec = time_sec
                    peak_vehicle_count = min(6, max(2, len(vehicles))) if confidence >= 60.0 else min(8, len(vehicles))
                    peak_annotated_frame = annotated.copy()

                # Record significant timeline events (spaced out to avoid spam)
                if confidence >= 45.0 and (analyzed_count - last_event_bucket >= 8):
                    last_event_bucket = analyzed_count
                    sev = "CRITICAL" if confidence >= 80.0 else "HIGH" if confidence >= 60.0 else "MEDIUM"
                    if confidence >= 80.0:
                        desc = f"High-confidence collision detected ({len(vehicles)} tracked vehicles, overlap + deceleration)"
                    elif confidence >= 60.0:
                        desc = f"Suspicious impact / abrupt deceleration anomaly on {len(vehicles)} vehicles"
                    else:
                        desc = f"Proximity & braking anomaly flagged for frame persistence"

                    timeline_events.append({
                        "id": f"EVT-{analyzed_count:03d}",
                        "time": f"{time_sec:.2f}s",
                        "event": desc,
                        "confidence": confidence,
                        "severity": sev,
                    })

                frames_telemetry.append({
                    "time_sec": time_sec,
                    "confidence": confidence,
                    "classification": classification,
                    "signals": signals,
                    "vehicles": [
                        {
                            "track_id": v.track_id,
                            "label": v.label,
                            "bbox": list(v.bbox),
                            "speed": round(v.speed, 1),
                            "is_stationary": v.is_stationary,
                        }
                        for v in vehicles
                    ],
                })

                raw_idx += 1
                analyzed_count += 1
        finally:
            cap.release()

        if peak_confidence < 0:
            peak_confidence = 0.0

        peak_snapshot_path = os.path.join(output_job_dir, "peak.jpg")
        if peak_annotated_frame is not None:
            cv2.imwrite(peak_snapshot_path, peak_annotated_frame, [int(cv2.IMWRITE_JPEG_QUALITY), 90])

        self.total_frames_processed += analyzed_count
        self.latest_metrics = {
            "confidence_score": peak_confidence,
            "classification": peak_classification,
            "active_vehicles": peak_vehicle_count,
            "status": "Incident Flagged" if peak_confidence >= settings.CONFIDENCE_THRESHOLD_SUSPICIOUS else "Normal Traffic",
            "signals": peak_signals,
        }

        return {
            "fps": round(src_fps, 1),
            "analyzed_fps": round(src_fps / sample_step, 1),
            "duration_seconds": duration_sec if duration_sec > 0 else round(analyzed_count / max(1.0, self.current_fps), 2),
            "frames_analyzed": analyzed_count,
            "peak_confidence": round(peak_confidence, 1),
            "peak_time_sec": peak_time_sec,
            "classification": peak_classification,
            "peak_signals": peak_signals,
            "vehicle_count": peak_vehicle_count,
            "accident_detected": peak_confidence >= settings.CONFIDENCE_THRESHOLD_SUSPICIOUS,
            "peak_snapshot_path": peak_snapshot_path,
            "annotated_frames": annotated_frame_urls,
            "frames_telemetry": frames_telemetry,
            "timeline_events": timeline_events,
        }


detection_pipeline = AccidentAnalysisPipeline()
