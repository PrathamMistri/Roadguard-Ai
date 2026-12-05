import datetime
from sqlalchemy.orm import Session
from app.auth.jwt import get_password_hash, verify_password
from app.config import settings
from app.models.user import User, UserRole
from app.models.ambulance import Ambulance, AmbulanceStatus, AmbulanceType
from app.models.accident import Accident, AccidentSeverity, AccidentStatus, DetectionSource
from app.models.camera import Camera
from app.models.dispatch import Dispatch, DispatchStatus
from app.models.notification import Notification, NotificationType, NotificationStatus

def seed_database(db: Session):
    # Check if database is already seeded
    if db.query(User).count() > 0:
        return

    print("--- Seeding RoadGuard AI Database (Mumbai Region) ---")

    # 1. System Users (4 users with different roles)
    demo_password_hash = get_password_hash("RoadGuard@2026")

    users = [
        User(
            username="admin",
            email=settings.ADMIN_EMAIL,
            full_name=settings.ADMIN_NAME,
            hashed_password=get_password_hash(settings.ADMIN_PASSWORD),
            role=UserRole.ADMIN,
            phone_number="+919820011223",
        ),
        User(
            username="operator",
            email="operator@roadguard.ai",
            full_name="Pooja Kulkarni",
            hashed_password=demo_password_hash,
            role=UserRole.OPERATOR,
            phone_number="+919820033445",
        ),
        User(
            username="operator2",
            email="operator2@roadguard.ai",
            full_name="Rajesh Verma",
            hashed_password=demo_password_hash,
            role=UserRole.OPERATOR,
            phone_number="+919820044556",
        ),
        User(
            username="driver",
            email="driver@roadguard.ai",
            full_name="Sunil Tawde",
            hashed_password=demo_password_hash,
            role=UserRole.AMBULANCE_DRIVER,
            phone_number="+919820055667",
        ),
    ]
    db.add_all(users)
    db.commit()

    # 2. Ambulances (10 realistic units stationed across Mumbai)
    ambulances_data = [
        ("AMB-MH-01", "MH-02-EE-1001", "Sunil Tawde", "+919820055667", AmbulanceType.ALS, 19.1197, 72.8468, AmbulanceStatus.AVAILABLE, "Ventilator, Defibrillator, ECG Monitor, Oxygen"),
        ("AMB-MH-02", "MH-02-EE-1002", "Ganesh Jadhav", "+919820055668", AmbulanceType.ALS, 19.0596, 72.8295, AmbulanceStatus.AVAILABLE, "Full ICU Setup, Suction Unit, Stretcher, First Aid"),
        ("AMB-MH-03", "MH-02-EE-1003", "Sachin Kadam", "+919820055669", AmbulanceType.BLS, 19.0178, 72.8478, AmbulanceStatus.DISPATCHED, "Oxygen, Splints, Blood Pressure Monitor, First Aid"),
        ("AMB-MH-04", "MH-02-EE-1004", "Mahesh Shinde", "+919820055670", AmbulanceType.ALS, 19.0657, 72.8705, AmbulanceStatus.AVAILABLE, "Advanced Airway kit, Defibrillator, Emergency Drug kit"),
        ("AMB-MH-05", "MH-02-EE-1005", "Anand Sawant", "+919820055671", AmbulanceType.BLS, 19.1726, 72.8562, AmbulanceStatus.AVAILABLE, "Oxygen, Stretcher, Immobilizers"),
        ("AMB-MH-06", "MH-02-EE-1006", "Dinesh Patil", "+919820055672", AmbulanceType.ALS, 19.0728, 72.9005, AmbulanceStatus.EN_ROUTE, "Mobile Ventilator, Defibrillator, Syringe Pump"),
        ("AMB-MH-07", "MH-02-EE-1007", "Ramesh Salve", "+919820055673", AmbulanceType.PATIENT_TRANSPORT, 19.1363, 72.8277, AmbulanceStatus.AVAILABLE, "Foldable Stretcher, Basic Trauma Kit, Oxygen"),
        ("AMB-MH-08", "MH-02-EE-1008", "Vijay Gaikwad", "+919820055674", AmbulanceType.ALS, 19.0028, 72.8153, AmbulanceStatus.AVAILABLE, "Cardiac Monitor, Ventilator, Defibrillator"),
        ("AMB-MH-09", "MH-02-EE-1009", "Nitin Kamble", "+919820055675", AmbulanceType.BLS, 19.2183, 72.9781, AmbulanceStatus.OFFLINE, "Basic Life Support Kit, Oxygen"),
        ("AMB-MH-10", "MH-02-EE-1010", "Pravin More", "+919820055676", AmbulanceType.ALS, 19.0330, 73.0297, AmbulanceStatus.AVAILABLE, "ALS Transport Setup, Defibrillator, CPR unit"),
    ]

    for aid, reg, driver, phone, atype, lat, lon, stat, equip in ambulances_data:
        amb = Ambulance(
            id=aid,
            registration_number=reg,
            driver_name=driver,
            driver_contact_number=phone,
            ambulance_type=atype,
            latitude=lat,
            longitude=lon,
            status=stat,
            equipment_details=equip,
            gps_last_updated=datetime.datetime.utcnow(),
        )
        db.add(amb)
    db.commit()

    # 3. Cameras (5 traffic CCTV cameras in Mumbai)
    cameras = [
        Camera(id="CAM-WEH-01", name="WEH Andheri Flyover Northbound", stream_url="/streams/weh-andheri.mp4", latitude=19.1197, longitude=72.8468, location_name="Andheri Flyover, Western Express Highway"),
        Camera(id="CAM-BKC-02", name="BKC Connector Junction Camera 2", stream_url="/streams/bkc-junction.mp4", latitude=19.0664, longitude=72.8682, location_name="BKC Connector, Bandra East"),
        Camera(id="CAM-EEH-03", name="EEH Chembur Toll Plaza", stream_url="/streams/eeh-chembur.mp4", latitude=19.0560, longitude=72.8992, location_name="Eastern Express Highway, Chembur"),
        Camera(id="CAM-SCLR-04", name="SCLR Kurla Station Flyover", stream_url="/streams/sclr-kurla.mp4", latitude=19.0728, longitude=72.8805, location_name="Santa Cruz Chembur Link Road"),
        Camera(id="CAM-BWSL-05", name="Bandra-Worli Sea Link South Toll", stream_url="/streams/sea-link.mp4", latitude=19.0250, longitude=72.8180, location_name="Bandra Worli Sea Link Toll"),
    ]
    db.add_all(cameras)
    db.commit()

    # 4. 20 Sample Accidents across Mumbai with realistic distribution
    now = datetime.datetime.utcnow()
    accidents_seed = [
        ("RG-2026-001", now - datetime.timedelta(minutes=12), 19.1136, 72.8697, "Western Express Highway near Gundavali Metro, Andheri East", AccidentSeverity.CRITICAL, 94.2, DetectionSource.CCTV, 3, AccidentStatus.AMBULANCE_EN_ROUTE, "AMB-MH-01", "Multi-vehicle collision involving sedan and autorickshaw. High impact velocity, stationary vehicle post-impact."),
        ("RG-2026-002", now - datetime.timedelta(minutes=45), 19.0624, 72.8361, "Swami Vivekanand Road near Bandra Station West", AccidentSeverity.HIGH, 88.5, DetectionSource.WEBCAM, 2, AccidentStatus.PATIENT_TRANSPORTING, "AMB-MH-02", "Rear-end collision at traffic signal with motorcycle collision."),
        ("RG-2026-003", now - datetime.timedelta(hours=2, minutes=10), 19.0182, 72.8421, "Dr Baba Saheb Ambedkar Road, Dadar TT Circle", AccidentSeverity.MEDIUM, 76.4, DetectionSource.CCTV, 2, AccidentStatus.ARRIVED_AT_SCENE, "AMB-MH-03", "Side swipe between bus and private car at roundabout."),
        ("RG-2026-004", now - datetime.timedelta(hours=3, minutes=30), 19.0664, 72.8710, "BKC G-Block Main Avenue, Bandra East", AccidentSeverity.LOW, 52.1, DetectionSource.UPLOAD, 2, AccidentStatus.VERIFICATION_PENDING, None, "Minor fender bender during congestion. Low kinetic energy."),
        ("RG-2026-005", now - datetime.timedelta(hours=4, minutes=15), 19.1720, 72.8550, "SV Road junction near Borivali West Station", AccidentSeverity.HIGH, 84.0, DetectionSource.DEMO, 2, AccidentStatus.AMBULANCE_ASSIGNED, "AMB-MH-05", "Motorcycle skidding on wet road surface with barrier collision."),
        ("RG-2026-006", now - datetime.timedelta(hours=6, minutes=5), 19.0550, 72.8980, "Sion-Trombay Road, Chembur Naka", AccidentSeverity.CRITICAL, 96.0, DetectionSource.CCTV, 4, AccidentStatus.RESOLVED, "AMB-MH-06", "Multi-car pileup during morning peak hours. 3 patients transported."),
        ("RG-2026-007", now - datetime.timedelta(hours=7, minutes=40), 19.0300, 72.8200, "Worli Sea Face promenade curve", AccidentSeverity.MEDIUM, 68.3, DetectionSource.CCTV, 1, AccidentStatus.RESOLVED, "AMB-MH-08", "Single vehicle rollover due to high speed over wet curb."),
        ("RG-2026-008", now - datetime.timedelta(hours=9, minutes=20), 19.1350, 72.8310, "Juhu Circle, Gulmohar Cross Road", AccidentSeverity.LOW, 42.0, DetectionSource.CCTV, 2, AccidentStatus.FALSE_ALARM, None, "Sudden vehicle stop without collision. Cleared by operator review."),
        ("RG-2026-009", now - datetime.timedelta(hours=11, minutes=15), 19.0720, 72.8850, "Kurla-Kalina Link Road, Kurla West", AccidentSeverity.HIGH, 87.2, DetectionSource.CCTV, 2, AccidentStatus.RESOLVED, "AMB-MH-04", "Collision between tempo and private hatchback."),
        ("RG-2026-010", now - datetime.timedelta(hours=14, minutes=10), 19.2050, 72.9750, "Cadbury Junction, Eastern Express Highway, Thane", AccidentSeverity.CRITICAL, 91.5, DetectionSource.CCTV, 3, AccidentStatus.RESOLVED, "AMB-MH-09", "Heavy truck container shift causing side impact on two passenger sedans."),
        ("RG-2026-011", now - datetime.timedelta(hours=18), 18.9600, 72.8220, "Grant Road East flyover descent", AccidentSeverity.MEDIUM, 73.1, DetectionSource.UPLOAD, 2, AccidentStatus.RESOLVED, "AMB-MH-02", "Two-wheeler collision with auto rickshaw at intersection."),
        ("RG-2026-012", now - datetime.timedelta(hours=22), 19.1080, 72.8620, "Western Express Highway, Vile Parle East", AccidentSeverity.HIGH, 85.6, DetectionSource.CCTV, 2, AccidentStatus.RESOLVED, "AMB-MH-01", "Sedan crashed into highway lane divider median."),
        ("RG-2026-013", now - datetime.timedelta(days=1, hours=2), 19.0350, 73.0300, "Palm Beach Road near Sanpada Flyover, Navi Mumbai", AccidentSeverity.CRITICAL, 93.8, DetectionSource.CCTV, 3, AccidentStatus.RESOLVED, "AMB-MH-10", "High-speed rollover on open expressway stretch."),
        ("RG-2026-014", now - datetime.timedelta(days=1, hours=5), 19.1650, 72.9400, "LBS Marg, Bhandup West near Metro Station", AccidentSeverity.MEDIUM, 71.0, DetectionSource.WEBCAM, 2, AccidentStatus.RESOLVED, "AMB-MH-05", "Commercial truck collision with autorickshaw."),
        ("RG-2026-015", now - datetime.timedelta(days=1, hours=8), 19.0480, 72.8310, "Mount Mary Road ascent, Bandra West", AccidentSeverity.LOW, 48.0, DetectionSource.UPLOAD, 1, AccidentStatus.RESOLVED, None, "Car stalled against stone retaining wall with minor bumper scratch."),
        ("RG-2026-016", now - datetime.timedelta(days=1, hours=12), 19.0800, 72.8900, "Santacruz Chembur Link Road elevated segment", AccidentSeverity.HIGH, 89.4, DetectionSource.CCTV, 2, AccidentStatus.RESOLVED, "AMB-MH-06", "High velocity side-impact collision on flyover curve."),
        ("RG-2026-017", now - datetime.timedelta(days=1, hours=16), 18.9300, 72.8300, "DN Road, Fort near CST Railway Terminus", AccidentSeverity.MEDIUM, 67.5, DetectionSource.CCTV, 2, AccidentStatus.RESOLVED, "AMB-MH-03", "Bus collision with delivery van at signal junction."),
        ("RG-2026-018", now - datetime.timedelta(days=2, hours=3), 19.1250, 72.8520, "Andheri-Kurla Road, Chakala Metro Station", AccidentSeverity.HIGH, 82.3, DetectionSource.CCTV, 2, AccidentStatus.RESOLVED, "AMB-MH-01", "Commercial tanker brushed against taxi."),
        ("RG-2026-019", now - datetime.timedelta(days=2, hours=9), 19.0010, 72.8450, "Parel TT Circle flyover exit", AccidentSeverity.CRITICAL, 95.1, DetectionSource.CCTV, 2, AccidentStatus.RESOLVED, "AMB-MH-03", "Head-on collision during contraflow traffic diversion."),
        ("RG-2026-020", now - datetime.timedelta(days=2, hours=18), 19.0600, 72.8600, "Kalanagar Junction, Bandra East", AccidentSeverity.MEDIUM, 78.9, DetectionSource.DEMO, 2, AccidentStatus.RESOLVED, "AMB-MH-04", "Two private SUVs collided at right-turn lane."),
    ]

    for aid, ts, lat, lon, addr, sev, conf, src, vcnt, stat, amb_id, dtl in accidents_seed:
        acc = Accident(
            id=aid,
            timestamp=ts,
            latitude=lat,
            longitude=lon,
            address=addr,
            severity=sev,
            ai_confidence=conf,
            detection_source=src,
            snapshot_url=f"/uploads/accidents/{aid}.jpg",
            vehicle_count=vcnt,
            status=stat,
            assigned_ambulance_id=amb_id,
            details=dtl,
            created_at=ts,
            updated_at=ts + datetime.timedelta(minutes=10),
        )
        db.add(acc)

        # Seed dispatch history for active/resolved cases
        if amb_id:
            disp = Dispatch(
                accident_id=aid,
                ambulance_id=amb_id,
                dispatched_at=ts + datetime.timedelta(minutes=1),
                responded_at=ts + datetime.timedelta(minutes=2),
                arrived_scene_at=ts + datetime.timedelta(minutes=8) if stat in [AccidentStatus.ARRIVED_AT_SCENE, AccidentStatus.PATIENT_TRANSPORTING, AccidentStatus.RESOLVED] else None,
                completed_at=ts + datetime.timedelta(minutes=35) if stat == AccidentStatus.RESOLVED else None,
                status=DispatchStatus.COMPLETED if stat == AccidentStatus.RESOLVED else DispatchStatus.ACCEPTED,
                estimated_distance_km=3.4,
                estimated_eta_minutes=6.8,
            )
            db.add(disp)

    db.commit()

    # 5. Sample Notifications Log
    notifications = [
        Notification(
            recipient="Sunil Tawde (+919820055667)",
            notification_type=NotificationType.SMS,
            title="CRITICAL ACCIDENT DISPATCH",
            message="ROADGUARD AI ALERT: Accident detected at Western Express Highway near Gundavali Metro. Severity: CRITICAL. ETA 6 mins.",
            status=NotificationStatus.SIMULATED,
            incident_id="RG-2026-001",
            created_at=now - datetime.timedelta(minutes=11),
        ),
        Notification(
            recipient="Command Center Browser Broadcast",
            notification_type=NotificationType.BROWSER,
            title="Critical Incident Detected",
            message="AI Vision Pipeline flagged high-confidence collision (94.2%) at Andheri East.",
            status=NotificationStatus.SENT,
            incident_id="RG-2026-001",
            created_at=now - datetime.timedelta(minutes=12),
        ),
    ]
    db.add_all(notifications)
    db.commit()

    print("--- Database successfully seeded with 4 users, 10 ambulances, 5 cameras, 20 accidents ---")


def ensure_owner_admin(db: Session):
    """
    Ensures only the configured owner account (ADMIN_EMAIL in .env) holds the ADMIN role.
    """
    owner_email = settings.ADMIN_EMAIL.strip().lower()
    owner_name = settings.ADMIN_NAME.strip()

    dirty = False
    other_admins = (
        db.query(User)
        .filter(User.role == UserRole.ADMIN, User.username != "admin", User.email != owner_email)
        .all()
    )
    for other in other_admins:
        other.role = UserRole.OPERATOR
        dirty = True

    admin_user = (
        db.query(User)
        .filter((User.email == owner_email) | (User.username == "admin"))
        .first()
    )
    if admin_user:
        if admin_user.email != owner_email:
            admin_user.email = owner_email
            dirty = True
        if admin_user.full_name != owner_name:
            admin_user.full_name = owner_name
            dirty = True
        if admin_user.role != UserRole.ADMIN:
            admin_user.role = UserRole.ADMIN
            dirty = True
        if not admin_user.is_active:
            admin_user.is_active = True
            dirty = True
        if not verify_password(settings.ADMIN_PASSWORD, admin_user.hashed_password):
            admin_user.hashed_password = get_password_hash(settings.ADMIN_PASSWORD)
            dirty = True
    else:
        db.add(
            User(
                username="admin",
                email=owner_email,
                full_name=owner_name,
                hashed_password=get_password_hash(settings.ADMIN_PASSWORD),
                role=UserRole.ADMIN,
                phone_number="+919820011223",
                is_active=True,
            )
        )
        dirty = True

    if dirty:
        db.commit()
