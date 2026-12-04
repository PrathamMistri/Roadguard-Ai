import os
import asyncio
import logging
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database.session import engine, Base, SessionLocal
from app.database.seed_data import seed_database, ensure_owner_admin
from app.services.snapshot_generator import generate_accident_snapshot
from app.websocket.connection_manager import ws_manager

# Import API routers
from app.api.auth import router as auth_router
from app.api.accidents import router as accidents_router
from app.api.ambulances import router as ambulances_router
from app.api.dispatch import router as dispatch_router
from app.api.detection import router as detection_router
from app.api.analytics import router as analytics_router
from app.api.notifications import router as notifications_router
from app.api.system import router as system_router

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("roadguard.main")

from contextlib import asynccontextmanager

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("--- [STARTUP] Initializing RoadGuard AI Database and Seed Data ---", flush=True)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
        ensure_owner_admin(db)
        from app.models.accident import Accident
        accidents = db.query(Accident).all()
        for acc in accidents:
            generate_accident_snapshot(acc.id, severity=acc.severity.value, confidence=acc.ai_confidence)
    finally:
        db.close()
    print("--- [STARTUP] RoadGuard AI Ready to Serve Emergency Operations ---", flush=True)
    yield

app = FastAPI(
    title="RoadGuard AI — Emergency Response & Accident Detection System",
    description="Full-stack AI-powered road accident detection and ambulance dispatch coordination platform.",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create static uploads directory for snapshots
os.makedirs("uploads/accidents", exist_ok=True)
os.makedirs("uploads/videos", exist_ok=True)
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# Include Routers
app.include_router(auth_router, prefix=settings.API_V1_STR)
app.include_router(accidents_router, prefix=settings.API_V1_STR)
app.include_router(ambulances_router, prefix=settings.API_V1_STR)
app.include_router(dispatch_router, prefix=settings.API_V1_STR)
app.include_router(detection_router, prefix=settings.API_V1_STR)
app.include_router(analytics_router, prefix=settings.API_V1_STR)
app.include_router(notifications_router, prefix=settings.API_V1_STR)
app.include_router(system_router, prefix=settings.API_V1_STR)

@app.get("/health")
def root_health():
    return {"status": "healthy", "system": settings.PROJECT_NAME, "mode": "DEMO MODE"}

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            # Keep connection open and listen for ping/client messages
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
