# RoadGuard AI — Verification & Testing Guide

## 1. Backend Automated Smoke Test

With the backend running at `http://localhost:8000` (inside `backend/venv`):

1. **Health & System Check**:
   - `GET http://localhost:8000/health` returns `200 OK` (`{"status": "healthy", ...}`).
   - `GET http://localhost:8000/api/system/status` returns live counts and database connectivity.
2. **Authentication & RBAC**:
   - **Owner Admin Login**: `POST /api/auth/login` with your `.env` `ADMIN_EMAIL` and `ADMIN_PASSWORD` returns JWT token + `role: "ADMIN"`.
   - **Self-Registration**: `POST /api/auth/register` with `full_name`, `email`, `password`, and `role` (`OPERATOR` or `AMBULANCE_DRIVER`) creates a user and blocks attempts to self-register as `ADMIN` (`403 Forbidden`).
   - **Role Enforcement**: Operators and Drivers calling `GET /api/auth/users` or `POST /api/auth/users` receive `403 Forbidden`; Admin receives `200 OK`.
3. **AI Video Accident Analysis**:
   - `POST /api/detection/analyze-sample` (Operator/Admin) processes `sample_accident_highway.mp4` and returns frame timeline, confidence score, and peak collision frame.
   - `POST /api/detection/upload-video` accepts custom `.mp4` / `.avi` / `.mov` uploads and creates a playback job under `/uploads/videos/jobs/`.
4. **Incident Dispatch & Ambulance Workflow**:
   - `POST /api/detection/simulate` (or AI collision detection) creates an `Accident` record (`RG-2026-XXX`).
   - `GET /api/ambulances/nearby?lat=19.1136&lng=72.8697` returns ambulances sorted by distance and ETA.
   - `POST /api/dispatch` assigns the ambulance (`DISPATCHED`).
   - Driver accepts/completes via `POST /api/dispatch/{id}/accept` and `PATCH /api/ambulances/{id}/status`.
5. **Notifications & Live Alerts**:
   - `POST /api/notifications/test` with a target phone number or `ntfy.sh` channel dispatches via Traccar SMS Gateway (if configured) and/or `ntfy.sh`, and logs the attempt in `GET /api/notifications`.

---

## 2. Frontend Build Verification

Run TypeScript type-checking and Vite production build inside `frontend/`:

```bash
cd frontend
npm run build
```

Expected: exits with code `0` and zero TypeScript errors.

---

## 3. End-to-End UI Checklist

1. **Login & Registration (`/login`)**:
   - Verify password visibility toggle (`Eye` / `EyeOff` icon) works on both Sign In and Register tabs.
   - Register a new Driver or Operator account and verify scoped sidebar navigation.
2. **Live AI Detection (`/detection`)**:
   - Click **Analyze Sample Crash Video** or upload a custom road video and watch annotated collision frames and confidence telemetry.
3. **Emergency Dispatch (`/`)**:
   - Click an accident marker on the map, open **Dispatch Ambulance**, confirm the modal renders cleanly above the map, and assign the nearest unit.
4. **Alert Center (`/alerts`)**:
   - Send a test alert to your phone number (Traccar SMS) or leave phone blank to verify `ntfy.sh` push notification delivery.
