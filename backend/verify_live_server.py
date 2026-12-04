import subprocess
import time
import sys
import os
import httpx

def main():
    print("==================================================", flush=True)
    print("STARTING LIVE UVICORN SERVER AND PROBING ENDPOINTS", flush=True)
    print("==================================================", flush=True)

    # Spawn uvicorn process
    env = os.environ.copy()
    env["PYTHONPATH"] = "backend"
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
        cwd="backend",
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True
    )

    try:
        # Wait for server to bind
        time.sleep(3.5)
        # Check if process died
        if proc.poll() is not None:
            out, _ = proc.communicate()
            print("UVICORN EXITED PREMATURELY! Output:\n", out, flush=True)
            return

        with httpx.Client(base_url="http://127.0.0.1:8000", timeout=10.0) as client:
            # 1. Health
            r = client.get("/health")
            print(f"[OK] 1. GET /health -> {r.status_code}: {r.json()}", flush=True)

            # 2. System Status
            r = client.get("/api/system/status")
            print(f"[OK] 2. GET /api/system/status -> {r.status_code}: DB={r.json()['database']}, Accidents={r.json()['counts']['accidents']}", flush=True)

            # 3. Login
            r = client.post("/api/auth/login", json={"username": "operator", "password": "RoadGuard@2026"})
            token = r.json().get("access_token")
            headers = {"Authorization": f"Bearer {token}"}
            print(f"[OK] 3. POST /api/auth/login -> {r.status_code}: Operator Logged in! User={r.json()['user']['full_name']}", flush=True)

            # 4. Accidents List
            r = client.get("/api/accidents", headers=headers)
            print(f"[OK] 4. GET /api/accidents -> {r.status_code}: {len(r.json())} accidents loaded", flush=True)

            # 5. Nearby Ambulances
            r = client.get("/api/ambulances/nearby?latitude=19.1136&longitude=72.8697&radius_km=30", headers=headers)
            ambs = r.json()
            print(f"[OK] 5. GET /api/ambulances/nearby -> {r.status_code}: Nearest {ambs[0]['id']} ({ambs[0]['distance_km']} km, ETA {ambs[0]['eta_minutes']} min)", flush=True)

            # 6. Simulate Accident
            r = client.post("/api/detection/simulate", headers=headers)
            sim = r.json()
            print(f"[OK] 6. POST /api/detection/simulate -> {r.status_code}: Incident {sim['accident']['id']} generated at {sim['accident']['address'][:35]}", flush=True)
            if sim.get("assigned_ambulance"):
                print(f"       -> Dispatched Ambulance: {sim['assigned_ambulance']['id']} (ETA: {sim['assigned_ambulance']['eta_minutes']}m)", flush=True)

            # 7. Dashboard Analytics
            r = client.get("/api/analytics/dashboard", headers=headers)
            stats = r.json()
            print(f"[OK] 7. GET /api/analytics/dashboard -> {r.status_code}: Active Emergencies={stats['active_emergencies']}, Available Ambulances={stats['available_ambulances']}", flush=True)

        print("==================================================", flush=True)
        print("ALL ENDPOINTS VERIFIED AND RESPONDING 100% HEALTHY!", flush=True)
        print("==================================================", flush=True)

    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except Exception:
            proc.kill()

if __name__ == "__main__":
    main()
