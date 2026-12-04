# System Architecture — RoadGuard AI

## High-Level Data Flow

```text
[ Uploaded Video / CCTV Feed ]
              │
              ▼
[ OpenCV Detection Pipeline (MOG2 + Optical Flow + Centroid Tracking) ]
              │ (Collision / High Anomaly Confidence)
              ▼
[ FastAPI Backend + SQLAlchemy (PostgreSQL / Supabase / SQLite) ]
     ├──► Saves Accident + Peak Frame Snapshot (/uploads/accidents/...)
     ├──► Haversine Ambulance Matcher (/api/ambulances/nearby, /api/dispatch)
     ├──► Multi-Channel Alert Engine (Traccar SMS / ntfy.sh / Telegram / Twilio / SMTP)
     └──► WebSocket (/ws) Live Broadcast ──► [ React Operator & Driver UI ]
```

---

## 1. Backend Modules (`backend/app/`)

- **`config.py`**: Loads environment settings (`DATABASE_URL`, `SECRET_KEY`, `ADMIN_*`, `TRACCAR_*`, `NTFY_*`, `GOOGLE_MAPS_API_KEY`).
- **`database/session.py` & `seed_data.py`**:
  - Supports PostgreSQL (including Supabase Session Pooler SSL connections) and zero-config SQLite fallback.
  - Seeds sample Mumbai CCTV cameras, ambulance fleet, incidents, and demo accounts on first startup.
  - Runs `ensure_owner_admin(db)` on startup so only the environment-configured owner account holds the `ADMIN` role.
- **`auth/jwt.py` & `api/auth.py`**:
  - Uses `bcrypt` password hashing and `HS256` JWT Bearer tokens.
  - Supports self-registration (`POST /api/auth/register`) strictly scoped to `OPERATOR` and `AMBULANCE_DRIVER`.
  - Enforces role-based authorization (`ADMIN`-only user management & settings access, `OPERATOR` dispatch controls, `AMBULANCE_DRIVER` scoped mission queue).
- **`detection/pipeline.py` & `api/detection.py`**:
  - Analyzes uploaded dashcam/CCTV videos frame-by-frame with OpenCV `MOG2` background subtraction, bounding-box tracking, sudden deceleration detection, motion-entropy scoring, and post-impact stillness checks.
  - Extracts frames to `/uploads/videos/jobs/{job_id}/`, records peak impact frame, and optionally registers an `Accident` + emergency broadcast when confidence meets threshold.
- **`routing/haversine.py` & `api/dispatch.py`**:
  - Ranks available ambulances by Haversine distance (`km`) and estimated minutes (`ETA`) from the incident coordinates.
  - Tracks dispatch lifecycle: `PENDING` -> `ACCEPTED` -> `EN_ROUTE` -> `ARRIVED` -> `COMPLETED` / `REJECTED`.
- **`notifications/service.py`**:
  - Sends live SMS via Traccar Android SMS Gateway (local Wi-Fi endpoint first, automatic Traccar Cloud relay fallback).
  - Publishes high-priority push alerts with Google Maps coordinates links to `ntfy.sh`, plus optional Telegram, Twilio, and SMTP channels.
  - Persists every delivery status (`SENT`, `FAILED`, `SIMULATED`) to the `notifications` table.

---

## 2. Frontend Modules (`frontend/src/`)

- **`context/AuthContext.tsx`**: Manages JWT session persistence in `localStorage`, role-based route protection (`Admin`, `Operator`, `Ambulance Driver`), and `register` / `login` / `logout` flows.
- **`context/WebSocketContext.tsx`**: Connects to `/ws` for real-time accident creation, status changes, and toast alerts.
- **`components/map/EmergencyMap.tsx`**: Renders live accidents, CCTV cameras, and ambulance positions with `Leaflet` / `Google Maps` links and isolated map z-index stacking so confirmation modals render cleanly above the map.
- **`pages/`**:
  - `DashboardPage.tsx`: Live KPI strip, emergency map, recent incidents, and quick dispatch access.
  - `LiveDetectionPage.tsx`: Real MP4/AVI/MOV upload, built-in highway sample clip analyzer, frame playback timeline, and simulated camera trigger.
  - `AccidentsPage.tsx` & `AmbulancesPage.tsx`: Incident verification, false-alarm filtering, fleet status tracking, and driver mission console.
  - `AlertsPage.tsx`: Dispatch notification audit log + custom phone/channel test alert trigger.
  - `AnalyticsPage.tsx`: Severity breakdown, confidence metrics, and response time analytics.
  - `SettingsPage.tsx`: Admin-only system thresholds, map configuration, and RBAC user creation/activation controls.
