"""
Course Intelligence and Learning Pathway routes.

GET    /api/courses                 - course catalogue (optional ?skill=)
GET    /api/pathway                 - recommended courses for my latest gap report
GET    /api/enrollments             - my courses
POST   /api/enrollments             - add a course to my plan {"course_id"}
PATCH  /api/enrollments/{id}        - update status/progress
DELETE /api/enrollments/{id}        - remove from my plan
"""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ml.course_mapper import mapping_method
from ml.course_recommender import recommend
from models.course import Course, CourseCoverage, Enrollment
from models.report import GapReport
from models.user import User
from routers.auth import get_current_user, get_db
from services.user_context import target_role

router = APIRouter(prefix="/api", tags=["Courses & Learning Pathway"])


class EnrollIn(BaseModel):
    course_id: int


class EnrollUpdate(BaseModel):
    status: Optional[str] = None
    progress: Optional[int] = Field(default=None, ge=0, le=100)


def course_to_dict(c: Course) -> dict:
    return {"id": c.id, "title": c.title, "provider": c.provider, "url": c.url, "level": c.level,
            "duration": c.duration, "cost": c.cost, "evidence": c.evidence, "description": c.description,
            "covers": c.covers or []}


@router.get("/courses")
def list_courses(skill: Optional[str] = None, db: Session = Depends(get_db),
                 current_user: User = Depends(get_current_user)):
    courses = db.query(Course).order_by(Course.title).all()
    if skill:
        courses = [c for c in courses if any(x.get("skill") == skill for x in (c.covers or []))]
    return [course_to_dict(c) for c in courses]


def latest_report(db: Session, user_id: int):
    role = target_role(db, user_id)
    query = db.query(GapReport).filter(GapReport.user_id == user_id)
    if role:
        query = query.filter(GapReport.role_id == role.id)
    return query.order_by(GapReport.created_at.desc(), GapReport.id.desc()).first()


@router.get("/pathway")
def pathway(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    report = latest_report(db, current_user.id)
    if not report:
        return None
    data = report.report
    result = recommend(data["gaps"], db.query(Course).all(), db.query(CourseCoverage).all(),
                       data.get("learning_order", []))
    enrolled = {e.course_id: e.status for e in db.query(Enrollment).filter(Enrollment.user_id == current_user.id)}
    for item in result["pathway"] + result["ranked"]:
        item["enrollment_status"] = enrolled.get(item["course_id"])
    result.update({
        "report_id": report.id, "role": data["role"],
        "report_created_at": report.created_at.isoformat() if report.created_at else None,
        "gap_count": len(data["gaps"]), "mapping_method": mapping_method(),
    })
    return result


def enrollment_to_dict(e: Enrollment) -> dict:
    return {"id": e.id, "status": e.status, "progress": e.progress, "course": course_to_dict(e.course),
            "created_at": e.created_at.isoformat() if e.created_at else None,
            "completed_at": e.completed_at.isoformat() if e.completed_at else None}


@router.get("/enrollments")
def list_enrollments(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = db.query(Enrollment).filter(Enrollment.user_id == current_user.id).order_by(Enrollment.id).all()
    return [enrollment_to_dict(e) for e in rows]


@router.post("/enrollments")
def enroll(body: EnrollIn, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    if not db.get(Course, body.course_id):
        raise HTTPException(status_code=404, detail="Course not found")
    row = db.query(Enrollment).filter(Enrollment.user_id == current_user.id,
                                      Enrollment.course_id == body.course_id).first()
    if not row:
        row = Enrollment(user_id=current_user.id, course_id=body.course_id)
        db.add(row)
        db.commit()
        db.refresh(row)
    return enrollment_to_dict(row)


@router.patch("/enrollments/{enrollment_id}")
def update_enrollment(enrollment_id: int, body: EnrollUpdate, db: Session = Depends(get_db),
                      current_user: User = Depends(get_current_user)):
    row = db.query(Enrollment).filter(Enrollment.id == enrollment_id,
                                      Enrollment.user_id == current_user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Enrollment not found")
    if body.status is not None:
        if body.status not in ("planned", "in_progress", "completed"):
            raise HTTPException(status_code=400, detail="Invalid status")
        row.status = body.status
    if body.progress is not None:
        row.progress = body.progress
        if body.status is None:
            row.status = "completed" if body.progress == 100 else ("in_progress" if body.progress > 0 else "planned")
    if row.status == "completed":
        row.progress = 100
        row.completed_at = row.completed_at or datetime.now(timezone.utc)
    else:
        row.completed_at = None
    db.commit()
    db.refresh(row)
    return enrollment_to_dict(row)


@router.delete("/enrollments/{enrollment_id}")
def delete_enrollment(enrollment_id: int, db: Session = Depends(get_db),
                      current_user: User = Depends(get_current_user)):
    row = db.query(Enrollment).filter(Enrollment.id == enrollment_id,
                                      Enrollment.user_id == current_user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Enrollment not found")
    db.delete(row)
    db.commit()
    return {"deleted": True}
