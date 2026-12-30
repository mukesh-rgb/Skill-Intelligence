"""
Creates all tables and loads the datasets (skills, roles, courses).
The backend also does this automatically on start-up; run this manually if you
want to check the database connection and seeding separately:

    python init_db.py
"""

import models  # noqa: F401  (registers every table)
from database import Base, SessionLocal, engine
from services.seed import seed_if_empty


def create_tables():
    try:
        Base.metadata.create_all(bind=engine)
        print("Database tables created successfully!")

        db = SessionLocal()
        try:
            result = seed_if_empty(db)
            print("Seeding:", result)
        finally:
            db.close()

    except Exception as error:
        print("Table creation failed!")
        print("Error:", error)


if __name__ == "__main__":
    create_tables()
