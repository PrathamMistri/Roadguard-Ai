import math
from typing import Tuple, List, Dict

def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calculate the great circle distance between two points on Earth in kilometers.
    """
    R = 6371.0  # Earth radius in kilometers

    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)

    a = (math.sin(delta_phi / 2.0) ** 2 +
         math.cos(phi1) * math.cos(phi2) * (math.sin(delta_lambda / 2.0) ** 2))
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))

    distance = R * c
    return round(distance, 2)

def estimate_eta_minutes(distance_km: float, average_speed_kmh: float = 38.0) -> float:
    """
    Estimate ETA in minutes based on distance and average emergency vehicle city speed.
    Adds a 2-minute base dispatch latency for realistic emergency dispatch estimation.
    """
    if distance_km <= 0.05:
        return 1.0
    travel_time_hours = distance_km / average_speed_kmh
    eta_minutes = travel_time_hours * 60.0 + 2.0  # +2 min dispatch & prep
    return round(eta_minutes, 1)

def generate_route_waypoints(start_lat: float, start_lon: float, end_lat: float, end_lon: float, num_points: int = 10) -> List[Dict[str, float]]:
    """
    Generates realistic interpolated route points with slight natural road jitter.
    """
    points = []
    for i in range(num_points + 1):
        ratio = i / float(num_points)
        # linear interpolation
        lat = start_lat + (end_lat - start_lat) * ratio
        lon = start_lon + (end_lon - start_lon) * ratio
        # small road curvature simulation
        if 0 < i < num_points:
            jitter = math.sin(ratio * math.pi) * 0.0012
            lat += jitter
            lon += jitter * 0.5
        points.append({"lat": round(lat, 6), "lng": round(lon, 6)})
    return points
