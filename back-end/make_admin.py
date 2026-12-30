"""
Gives a registered user admin/expert rights.

Usage (inside back-end, with the venv active):
    python make_admin.py you@example.com
"""

import sys

import models  # noqa: F401
from database import Base, SessionLocal, engine
from models.admin import AdminUser
from models.user import User


def main():
    if len(sys.argv) != 2:
        print("Usage: python make_admin.py <email>")
        sys.exit(1)

    email = sys.argv[1].strip().lower()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        if not user:
            print(f"No user with email {email}. Register first, then run this again.")
            sys.exit(1)
        if db.query(AdminUser).filter(AdminUser.user_id == user.id).first():
            print(f"{email} is already an admin.")
            return
        db.add(AdminUser(user_id=user.id))
        db.commit()
        print(f"{email} is now an admin. Log out and log in again to see the Admin page.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
