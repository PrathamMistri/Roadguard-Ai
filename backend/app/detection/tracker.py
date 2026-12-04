import math
from typing import Dict, List, Tuple, Optional

class TrackedVehicle:
    def __init__(self, track_id: int, label: str, bbox: Tuple[int, int, int, int]):
        self.track_id = track_id
        self.label = label
        self.bbox = bbox  # (x1, y1, x2, y2)
        self.centroid = self._calc_centroid(bbox)
        self.history: List[Tuple[int, int]] = [self.centroid]
        self.speed = 0.0  # pixels per frame
        self.speed_history: List[float] = [0.0]
        self.heading = 0.0  # radians
        self.disappeared_frames = 0
        self.is_stationary = False
        self.stationary_frames = 0

    def _calc_centroid(self, bbox: Tuple[int, int, int, int]) -> Tuple[int, int]:
        x1, y1, x2, y2 = bbox
        return (int((x1 + x2) / 2), int((y1 + y2) / 2))

    def update(self, bbox: Tuple[int, int, int, int]):
        self.bbox = bbox
        new_centroid = self._calc_centroid(bbox)
        
        # Calculate instantaneous speed and heading
        dx = new_centroid[0] - self.centroid[0]
        dy = new_centroid[1] - self.centroid[1]
        dist = math.hypot(dx, dy)
        self.speed = dist
        self.speed_history.append(dist)
        if len(self.speed_history) > 30:
            self.speed_history.pop(0)

        if dist > 1.5:
            self.heading = math.atan2(dy, dx)
            self.stationary_frames = 0
            self.is_stationary = False
        else:
            self.stationary_frames += 1
            if self.stationary_frames > 6:
                self.is_stationary = True

        self.centroid = new_centroid
        self.history.append(new_centroid)
        if len(self.history) > 25:
            self.history.pop(0)
        self.disappeared_frames = 0

class VehicleTracker:
    def __init__(self, max_disappeared: int = 15, max_distance: float = 85.0):
        self.next_id = 1
        self.objects: Dict[int, TrackedVehicle] = {}
        self.max_disappeared = max_disappeared
        self.max_distance = max_distance

    def update(self, detections: List[Tuple[Tuple[int, int, int, int], str, float]]) -> List[TrackedVehicle]:
        """
        detections: List of (bbox, label, confidence)
        """
        if len(detections) == 0:
            for obj_id in list(self.objects.keys()):
                self.objects[obj_id].disappeared_frames += 1
                if self.objects[obj_id].disappeared_frames > self.max_disappeared:
                    del self.objects[obj_id]
            return list(self.objects.values())

        if len(self.objects) == 0:
            for bbox, label, conf in detections:
                self.objects[self.next_id] = TrackedVehicle(self.next_id, label, bbox)
                self.next_id += 1
            return list(self.objects.values())

        # Match existing objects to detections based on centroid distance
        object_ids = list(self.objects.keys())
        object_centroids = [self.objects[oid].centroid for oid in object_ids]

        det_centroids = []
        for bbox, _, _ in detections:
            x1, y1, x2, y2 = bbox
            det_centroids.append((int((x1 + x2) / 2), int((y1 + y2) / 2)))

        matched_detections = set()
        matched_objects = set()

        # Greedy closest match
        for o_idx, oid in enumerate(object_ids):
            o_center = object_centroids[o_idx]
            best_dist = float('inf')
            best_d_idx = -1

            for d_idx, d_center in enumerate(det_centroids):
                if d_idx in matched_detections:
                    continue
                d = math.hypot(o_center[0] - d_center[0], o_center[1] - d_center[1])
                if d < best_dist:
                    best_dist = d
                    best_d_idx = d_idx

            if best_dist < self.max_distance and best_d_idx != -1:
                bbox, label, _ = detections[best_d_idx]
                self.objects[oid].update(bbox)
                matched_objects.add(oid)
                matched_detections.add(best_d_idx)
            else:
                self.objects[oid].disappeared_frames += 1
                if self.objects[oid].disappeared_frames > self.max_disappeared:
                    del self.objects[oid]

        # Register new detections
        for d_idx, (bbox, label, _) in enumerate(detections):
            if d_idx not in matched_detections:
                self.objects[self.next_id] = TrackedVehicle(self.next_id, label, bbox)
                self.next_id += 1

        return list(self.objects.values())
