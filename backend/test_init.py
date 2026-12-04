import sys
import os
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))

from app.database.session import engine, Base, SessionLocal
from app.database.seed_data import seed_database
from app.models.accident import Accident
from app.models.ambulance import Ambulance
from app.models.user import User

print("Creating database schema...")
Base.metadata.create_all(bind=engine)

print("Seeding database...")
db = SessionLocal()
seed_database(db)

user_count = db.query(User).count()
accident_count = db.query(Accident).count()
amb_count = db.query(Ambulance).count()

print(f"VERIFIED: Users={user_count}, Accidents={accident_count}, Ambulances={amb_count}")
db.close()
