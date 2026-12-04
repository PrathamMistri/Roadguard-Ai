import sys
import os
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def run_tests():
    print("==================================================", flush=True)
    print("ROADGUARD AI: AUTOMATED END-TO-END API TEST SUITE", flush=True)
    print("==================================================", flush=True)

    # 1. Health check
    res = client.get("/health")
    assert res.status_code == 200, f"Health check failed: {res.text}"
    print("[PASS] 1. System Health Check: OK", flush=True)

    # 2. Auth Login with Seeded Demo Account
    login_res = client.post("/api/auth/login", json={"username": "operator", "password": "RoadGuard@2026"})
    assert login_res.status_code == 200, f"Login failed: {login_res.text}"
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    print(f"[PASS] 2. Authentication Login (Operator): OK (Token: {token[:20]}...)", flush=True)

    # 3. Get Accidents
    acc_res = client.get("/api/accidents", headers=headers)
    assert acc_res.status_code == 200, f"Accidents fetch failed: {acc_res.text}"
    accidents = acc_res.json()
    assert len(accidents) >= 20, f"Expected at least 20 seeded accidents, got {len(accidents)}"
    sample_acc = accidents[0]
    print(f"[PASS] 3. Accident Registry: OK ({len(accidents)} incidents retrieved, Sample: {sample_acc['id']})", flush=True)

    # 4. Nearby Ambulances (Haversine calculation)
    amb_res = client.get("/api/ambulances/nearby?latitude=19.1136&longitude=72.8697&radius_km=30", headers=headers)
    assert amb_res.status_code == 200, f"Nearby ambulances failed: {amb_res.text}"
    nearby_ambs = amb_res.json()
    assert len(nearby_ambs) > 0, "No nearby ambulances found"
    print(f"[PASS] 4. Proximity Ambulance Search: OK (Nearest: {nearby_ambs[0]['id']} - {nearby_ambs[0]['distance_km']}km, ETA: {nearby_ambs[0]['eta_minutes']}min)", flush=True)

    # 5. Simulate Accident Workflow
    sim_res = client.post("/api/detection/simulate", headers=headers)
    assert sim_res.status_code == 200, f"Simulation failed: {sim_res.text}"
    sim_data = sim_res.json()
    assert sim_data["success"] is True, "Simulation response success is false"
    sim_acc = sim_data["accident"]
    print(f"[PASS] 5. End-to-End Accident Simulation: OK (Created: {sim_acc['id']} at {sim_acc['address'][:35]}...)", flush=True)
    if sim_data.get("assigned_ambulance"):
        print(f"       -> Auto-assigned Ambulance: {sim_data['assigned_ambulance']['id']} (ETA: {sim_data['assigned_ambulance']['eta_minutes']}m)", flush=True)

    # 6. Dashboard Analytics
    dash_res = client.get("/api/analytics/dashboard", headers=headers)
    assert dash_res.status_code == 200, f"Dashboard stats failed: {dash_res.text}"
    stats = dash_res.json()
    print(f"[PASS] 6. Real-Time Command Analytics: OK (Active Emergencies: {stats['active_emergencies']}, Available Ambulances: {stats['available_ambulances']})", flush=True)

    # 7. Test Notification Dispatch
    notif_res = client.post(
        "/api/notifications/test",
        headers=headers,
        json={
            "recipient": "+919820055667",
            "notification_type": "SMS",
            "title": "ROADGUARD AI INTEGRATION ALERT",
            "message": "ROADGUARD AI ALERT: Automated verification test completed successfully."
        }
    )
    assert notif_res.status_code == 200, f"Notification test failed: {notif_res.text}"
    print(f"[PASS] 7. Notification Dispatch Service: OK (Status: {notif_res.json()['status']})", flush=True)

    print("==================================================", flush=True)
    print("ALL 7 END-TO-END TESTS PASSED WITH 100% SUCCESS!", flush=True)
    print("==================================================", flush=True)

if __name__ == "__main__":
    run_tests()
