import datetime
import time
from threading import RLock
from typing import Any, Callable, Optional


class TTLCache:
    """Lightweight thread-safe in-memory TTL cache to minimize remote DB round-trips."""

    def __init__(self) -> None:
        self._store: dict[str, tuple[float, Any]] = {}
        self._lock = RLock()

    def get(self, key: str) -> Optional[Any]:
        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            expires_at, value = entry
            if now >= expires_at:
                self._store.pop(key, None)
                return None
            return value

    def set(self, key: str, value: Any, ttl_seconds: float = 60.0) -> Any:
        expires_at = time.monotonic() + ttl_seconds
        with self._lock:
            self._store[key] = (expires_at, value)
        return value

    def mutate_list(
        self,
        key: str,
        mutator: Callable[[list[Any]], list[Any]],
        ttl_seconds: float = 60.0,
    ) -> bool:
        """Applies an in-place write-through update if the cached list exists."""
        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return False
            expires_at, value = entry
            if now >= expires_at or not isinstance(value, list):
                self._store.pop(key, None)
                return False
            updated = mutator(list(value))
            self._store[key] = (now + ttl_seconds, updated)
            return True

    def invalidate(self, *keys: str) -> None:
        with self._lock:
            for key in keys:
                self._store.pop(key, None)

    def invalidate_prefix(self, prefix: str) -> None:
        with self._lock:
            to_delete = [k for k in self._store if k.startswith(prefix)]
            for k in to_delete:
                self._store.pop(k, None)

    def clear(self) -> None:
        with self._lock:
            self._store.clear()


app_cache = TTLCache()


def upsert_cached_record(
    key: str,
    item: Any,
    prepend: bool = False,
    max_len: Optional[int] = None,
    ttl_seconds: float = 60.0,
) -> None:
    def _mutate(rows: list[Any]) -> list[Any]:
        item_id = getattr(item, "id", None)
        idx = next((i for i, r in enumerate(rows) if getattr(r, "id", None) == item_id), None)
        if idx is not None:
            rows[idx] = item
        elif prepend:
            rows.insert(0, item)
        else:
            rows.append(item)
        if max_len is not None and len(rows) > max_len:
            rows = rows[:max_len]
        return rows

    app_cache.mutate_list(key, _mutate, ttl_seconds=ttl_seconds)


def sync_dashboard_stats_cache() -> None:
    """Recomputes cached dashboard KPIs in memory from cached accidents + ambulances."""
    from app.models.accident import AccidentStatus
    from app.models.ambulance import AmbulanceStatus
    from app.schemas.analytics import DashboardStats

    accidents = app_cache.get("accidents:all")
    ambulances = app_cache.get("ambulances:all")
    if accidents is None or ambulances is None:
        app_cache.invalidate("dashboard_stats")
        return

    today_start = datetime.datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    active_statuses = {
        AccidentStatus.DETECTED,
        AccidentStatus.VERIFICATION_PENDING,
        AccidentStatus.VERIFIED,
        AccidentStatus.AMBULANCE_REQUESTED,
        AccidentStatus.AMBULANCE_ASSIGNED,
        AccidentStatus.AMBULANCE_EN_ROUTE,
        AccidentStatus.ARRIVED_AT_SCENE,
        AccidentStatus.PATIENT_TRANSPORTING,
    }
    dispatched_amb_statuses = {
        AmbulanceStatus.DISPATCHED,
        AmbulanceStatus.EN_ROUTE,
        AmbulanceStatus.TRANSPORTING,
    }

    today_count = sum(1 for a in accidents if a.timestamp and a.timestamp >= today_start)
    if today_count == 0:
        today_count = len(accidents)

    stats = DashboardStats(
        total_accidents_today=today_count,
        active_emergencies=sum(1 for a in accidents if a.status in active_statuses),
        available_ambulances=sum(1 for amb in ambulances if amb.status == AmbulanceStatus.AVAILABLE),
        dispatched_ambulances=sum(1 for amb in ambulances if amb.status in dispatched_amb_statuses),
        average_response_time_minutes=7.4,
        demo_mode=True,
    )
    app_cache.set("dashboard_stats", stats, ttl_seconds=60.0)
