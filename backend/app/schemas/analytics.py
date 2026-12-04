from pydantic import BaseModel
from typing import List, Dict, Any

class DashboardStats(BaseModel):
    total_accidents_today: int
    active_emergencies: int
    available_ambulances: int
    dispatched_ambulances: int
    average_response_time_minutes: float
    demo_mode: bool = True

class SeverityCount(BaseModel):
    severity: str
    count: int

class TrendPoint(BaseModel):
    date: str
    accidents: int
    response_time: float

class HotspotPoint(BaseModel):
    location: str
    latitude: float
    longitude: float
    accident_count: int
    risk_level: str
