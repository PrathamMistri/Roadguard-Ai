import sys
sys.path.insert(0, 'backend')
import time

def test_imp(name, fn):
    t0 = time.time()
    fn()
    print(f"Imported {name} in {time.time() - t0:.2f}s", flush=True)

test_imp("config", lambda: __import__("app.config"))
test_imp("database", lambda: __import__("app.database.session"))
test_imp("auth_router", lambda: __import__("app.api.auth"))
test_imp("accidents_router", lambda: __import__("app.api.accidents"))
test_imp("ambulances_router", lambda: __import__("app.api.ambulances"))
test_imp("dispatch_router", lambda: __import__("app.api.dispatch"))
test_imp("detection_router", lambda: __import__("app.api.detection"))
test_imp("analytics_router", lambda: __import__("app.api.analytics"))
test_imp("notifications_router", lambda: __import__("app.api.notifications"))
test_imp("system_router", lambda: __import__("app.api.system"))
print("All imports tested successfully!", flush=True)
