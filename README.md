# RoadGuard AI — Intelligent Road Accident Detection & Emergency Dispatch System

RoadGuard AI is a full-stack computer vision and emergency dispatch platform built with **FastAPI**, **React + TypeScript**, **OpenCV**, and **PostgreSQL (Supabase or local SQLite)**. It detects road collisions from CCTV traffic footage and uploaded videos, assigns the nearest available ambulance using Haversine routing, and broadcasts real-time SMS, mobile push, and WebSocket alerts.

---

## Key Capabilities

1. **AI Video Accident Detection (`OpenCV` Pipeline)**
   - Upload real `.mp4`, `.avi`, `.mov`, or `.mkv` dashcam/CCTV clips (`POST /api/detection/upload-video`) or analyze the bundled highway crash clip (`POST /api/detection/analyze-sample`).
   - Background subtraction (`MOG2`), centroid vehicle tracking, deceleration shock detection, motion-entropy chaos scoring, and post-collision stillness analysis.
   - Automatic peak-collision snapshot capture and annotated frame playback stream.
2. **Real-Time Dispatch & Live Emergency Map**
   - Haversine distance & ETA calculation across active ambulance units (`GET /api/ambulances/nearby`, `POST /api/dispatch`).
   - Interactive command map (`Leaflet` / `Google Maps` integration) showing active incidents, CCTV camera nodes, and live ambulance status.
   - Driver mission acceptance, rejection, arrival, and clearance workflow (`POST /api/dispatch/{id}/accept`, `PATCH /api/ambulances/{id}/status`).
3. **Free Real-Time Mobile SMS & Push Alerts**
   - **Traccar Android SMS Gateway**: Dispatches real cellular SMS messages over local Wi-Fi or Traccar Cloud relay (`TRACCAR_LOCAL_*` / `TRACCAR_CLOUD_*`).
   - **`ntfy.sh` Mobile Push**: Instant priority push alerts with Google Maps coordinates link (`NTFY_TOPIC`).
   - Optional **Telegram Bot**, **Twilio SMS**, **SMTP Email**, and live **WebSocket (`/ws`)** browser notifications.
4. **Role-Based Access Control (RBAC) & Self-Registration**
   - **Admin (`ADMIN`)**: Exclusive full-system administrator configured locally via environment variables (`ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD`), with access to all views including `Settings` and user management.
   - **Control Room Operator (`OPERATOR`)**: Self-registration or login via email/username + password; access to Command Dashboard, Live AI Detection, Accidents, Ambulances, Alerts, and Analytics.
   - **Ambulance Driver (`AMBULANCE_DRIVER`)**: Self-registration or login via email/username + password; scoped access to Driver Dispatch Missions, Accident Details, and Live Alerts.

---

## Project Structure

```text
├── backend/
│   ├── app/
│   │   ├── api/            # FastAPI routers (auth, accidents, ambulances, detection, dispatch, notifications, analytics, system)
│   │   ├── auth/           # JWT tokens, bcrypt hashing, and RBAC dependencies
│   │   ├── database/       # SQLAlchemy session, PostgreSQL/SQLite engine, seed data & owner admin enforcement
│   │   ├── detection/      # OpenCV accident pipeline, sample crash video generator, CCTV stream manager
│   │   ├── models/         # SQLAlchemy ORM models (User, Accident, Ambulance, Camera, Dispatch, Notification)
│   │   ├── notifications/  # Traccar SMS Gateway, ntfy.sh, Telegram, Twilio & Email dispatchers
│   │   ├── routing/        # Haversine ambulance proximity & dispatch helpers
│   │   ├── schemas/        # Pydantic v2 request/response schemas
│   │   ├── services/       # Snapshot generator
│   │   └── websocket/      # Live dashboard WebSocket connection manager
│   ├── uploads/            # Sample clip & generated incident snapshots
│   ├── .env.example        # Backend environment variable template
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/     # Sidebar, EmergencyMap, Modal, StatusBadge
│   │   ├── context/        # AuthContext & WebSocketContext
│   │   ├── pages/          # Login, Dashboard, LiveDetection, Accidents, Ambulances, Alerts, Analytics, Settings
│   │   ├── services/       # Typed Axios API client
│   │   └── types/          # TypeScript interfaces
│   ├── package.json
│   └── vite.config.ts
├── docs/
│   ├── ARCHITECTURE.md
│   └── TESTING.md
├── .env.example
├── .gitignore
└── docker-compose.yml
```

---

## Quick Start (Local Development)

### 1. Backend Setup

```bash
cd backend
python -m venv venv
# Windows PowerShell:
.\venv\Scripts\Activate.ps1
# Linux/macOS:
# source venv/bin/activate

pip install -r requirements.txt
```

Copy `backend/.env.example` to `backend/.env` and configure your local database and owner admin account:

```env
DATABASE_URL=sqlite:///./roadguard.db
ADMIN_EMAIL=your-admin@example.com
ADMIN_NAME="Your Admin Name"
ADMIN_PASSWORD=YourStrongPassword
```

Start the FastAPI backend:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

API docs will be available at `http://localhost:8000/api/docs`.

### 2. Frontend Setup

```bash
cd frontend
npm install
```

Copy `.env.example` to `frontend/.env` and adjust `VITE_API_URL` if needed:

```bash
npm run dev
```

Open `http://localhost:5173`.

---

## Authentication & Demo Accounts

- **Owner Admin**: Configured via `ADMIN_EMAIL`, `ADMIN_NAME`, and `ADMIN_PASSWORD` in `backend/.env` (never committed to git).
- **Operator & Driver Registration**: Use the **Register** tab on the login screen (`POST /api/auth/register`) to create an `OPERATOR` or `AMBULANCE_DRIVER` account using your name, email, phone (optional), and password.
- **Seeded Demo Accounts** (for local evaluation when `seed_database` initializes an empty database):
  - Operator: `operator` (`operator@roadguard.ai`) / `RoadGuard@2026`
  - Driver: `driver` (`driver@roadguard.ai`) / `RoadGuard@2026`

---

## Security Notes

- Never commit `.env`, `backend/.env`, `frontend/.env`, database files (`*.db`), or personal tokens/passwords.
- All sensitive keys (`DATABASE_URL`, `ADMIN_PASSWORD`, `GOOGLE_MAPS_API_KEY`, `TRACCAR_*_TOKEN`, `NTFY_TOPIC`) are read from local `.env` files ignored by `.gitignore`.
