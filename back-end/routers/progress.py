"""
Learning Progress routes.

GET /api/progress  - my learning progress: enrolled courses, which gaps the
                     completed courses address (to reassess), coverage history.
GET /api/overview  - small status summary for the dashboard cards.
"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from models.assessment import Assessment, AssessmentSnapshot
from models.course import CourseCoverage, Enrollment
from models.report import GapReport
from models.resume import ResumeAnalysis
from models.user import User
from routers.auth import get_current_user, get_db
from routers.courses import enrollment_to_dict, latest_report
from services.user_context import is_admin, target_role

router = APIRouter(prefix="/api", tags=["Learning Progress"])


@router.get("/progress")
def progress(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    enrollments = db.query(Enrollment).filter(Enrollment.user_id == current_user.id).all()
    counts = {s: sum(1 for e in enrollments if e.status == s) for s in ("planned", "in_progress", "completed")}
    avg = round(sum(e.progress for e in enrollments) / len(enrollments)) if enrollments else 0

    # Gaps that completed courses cover -> suggest reassessing them (completion != proficiency)
    to_reassess = []
    report = latest_report(db, current_user.id)
    completed_ids = [e.course_id for e in enrollments if e.status == "completed"]
    if report and completed_ids:
        gaps = {g["subtopic_id"]: g for g in report.report.get("gaps", [])}
        covered = (db.query(CourseCoverage)
                   .filter(CourseCoverage.course_id.in_(completed_ids),
                           CourseCoverage.subtopic_id.in_(list(gaps) or [-1])).all())
        seen = set()
        for c in covered:
            if c.subtopic_id in seen:
                continue
            seen.add(c.subtopic_id)
            g = gaps[c.subtopic_id]
            to_reassess.append({"subtopic_id": g["subtopic_id"], "subtopic": g["subtopic"], "skill": g["skill"],
                                "level": g["level"], "tier": g["tier"]})
        to_reassess.sort(key=lambda g: (g["skill"], g["level"], g["subtopic"]))

    history = (db.query(GapReport).filter(GapReport.user_id == current_user.id)
               .order_by(GapReport.created_at.asc(), GapReport.id.asc()).all())
    return {
        "enrollments": [enrollment_to_dict(e) for e in enrollments],
        "counts": counts,
        "average_progress": avg,
        "to_reassess": to_reassess,
        "coverage_history": [{"id": r.id, "role": r.report.get("role", {}).get("name"), "coverage": r.coverage,
                              "gap_count": r.report.get("summary", {}).get("gap_count"),
                              "created_at": r.created_at.isoformat() if r.created_at else None} for r in history],
        "snapshots": db.query(AssessmentSnapshot).filter(AssessmentSnapshot.user_id == current_user.id).count(),
        "note": "Course progress is self-reported. Completing a course does not verify proficiency - "
                "reassess the related subtopics honestly after finishing.",
    }


@router.get("/overview")
def overview(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    resume = (db.query(ResumeAnalysis).filter(ResumeAnalysis.user_id == current_user.id)
              .order_by(ResumeAnalysis.created_at.desc(), ResumeAnalysis.id.desc()).first())
    answered = db.query(Assessment).filter(Assessment.user_id == current_user.id).count()
    known = db.query(Assessment).filter(Assessment.user_id == current_user.id, Assessment.status == "known").count()
    role = target_role(db, current_user.id)
    report = latest_report(db, current_user.id)
    enrollments = db.query(Enrollment).filter(Enrollment.user_id == current_user.id).all()
    return {
        "resume": {"filename": resume.filename, "skills": (resume.skills or {}).get("total_skills", 0)} if resume else None,
        "assessment": {"answered": answered, "known": known},
        "target": {"name": role.name, "slug": role.slug} if role else None,
        "gap": {"coverage": report.coverage, "gap_count": report.report.get("summary", {}).get("gap_count"),
                "high_priority": report.report.get("summary", {}).get("high_priority")} if report else None,
        "learning": {"courses": len(enrollments),
                     "completed": sum(1 for e in enrollments if e.status == "completed"),
                     "average_progress": round(sum(e.progress for e in enrollments) / len(enrollments)) if enrollments else 0},
        "is_admin": is_admin(db, current_user.id),
    }
