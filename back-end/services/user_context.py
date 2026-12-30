"""Small helpers that load a user's saved state (answers, resume skills, target role)."""

from sqlalchemy.orm import Session

from models.admin import AdminUser
from models.assessment import Assessment
from models.career import CareerRole, UserTarget
from models.resume import ResumeAnalysis


def user_answers(db: Session, user_id: int) -> dict:
    return {a.subtopic_id: a.status for a in db.query(Assessment).filter(Assessment.user_id == user_id)}


def resume_skill_names(db: Session, user_id: int) -> set:
    record = (
        db.query(ResumeAnalysis)
        .filter(ResumeAnalysis.user_id == user_id)
        .order_by(ResumeAnalysis.created_at.desc(), ResumeAnalysis.id.desc())
        .first()
    )
    if not record or not record.skills:
        return set()
    return {
        s["name"] for s in record.skills.get("skills", [])
        if not str(s.get("category", "")).startswith("Other")
    }


def target_role(db: Session, user_id: int):
    target = db.query(UserTarget).filter(UserTarget.user_id == user_id).first()
    return db.get(CareerRole, target.role_id) if target else None


def is_admin(db: Session, user_id: int) -> bool:
    return db.query(AdminUser).filter(AdminUser.user_id == user_id).first() is not None
