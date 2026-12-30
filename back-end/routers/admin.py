"""
Admin / Expert module (admin users only).

Knowledge hierarchy : skills, subtopics, cross-skill prerequisites
Career roles        : role details and skill requirements
Courses             : catalogue entries (AI coverage mapping recomputed on save)
Datasets            : controlled sync from /datasets (adds missing items only)
"""

from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ml.embeddings import backend_name
from models.assessment import Assessment
from models.career import CareerRole, RoleRequirement
from models.course import Course, CourseCoverage
from models.course_candidate import CourseCandidate, CourseSyncRun
from services.course_sync import AUTO_PUBLISH_CONFIDENCE, is_running, publish, run_sync_safely
from models.knowledge import LEVELS, Skill, Subtopic, Topic, TopicPrerequisite
from models.user import User
from routers.auth import get_current_user, get_db
from routers.careers import role_to_dict
from routers.courses import course_to_dict
from routers.knowledge import hierarchy
from services.knowledge_graph import load_graph
from services.seed import ensure_level_chain, rebuild_course_coverage, sync_from_datasets
from services.user_context import is_admin

router = APIRouter(prefix="/api/admin", tags=["Admin"])


def require_admin(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> User:
    if not is_admin(db, current_user.id):
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user


# ---------- schemas ----------
class SkillIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="Other", max_length=80)
    description: Optional[str] = None


class SubtopicIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    difficulty: int = Field(default=3, ge=1, le=5)
    importance: int = Field(default=3, ge=1, le=5)
    description: Optional[str] = None


class PrereqIn(BaseModel):
    skill_id: int
    level: str


class RequirementIn(BaseModel):
    skill_id: int
    importance: str = "important"
    target_level: str = "Fundamentals"


class RoleIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    slug: str = Field(min_length=1, max_length=120, pattern=r"^[a-z0-9-]+$")
    description: Optional[str] = None
    requirements: List[RequirementIn] = []


class CoverIn(BaseModel):
    skill: str
    level: str


class CourseIn(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    provider: str = Field(min_length=1, max_length=200)
    url: str = Field(min_length=8, max_length=500, pattern=r"^https?://")
    level: str = "Beginner"
    duration: str = "medium"
    cost: str = "free"
    evidence: str = "platform"
    description: str = ""
    covers: List[CoverIn] = []


def _check_level(level: str):
    if level not in LEVELS:
        raise HTTPException(status_code=400, detail=f"Level must be one of {LEVELS}")


# ---------- status ----------
@router.get("/me")
def admin_me(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return {"is_admin": is_admin(db, current_user.id)}


@router.get("/stats")
def stats(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    return {
        "skills": db.query(Skill).count(), "subtopics": db.query(Subtopic).count(),
        "roles": db.query(CareerRole).count(), "courses": db.query(Course).count(),
        "coverage_links": db.query(CourseCoverage).count(), "users": db.query(User).count(),
        "assessment_answers": db.query(Assessment).count(), "similarity_backend": backend_name(),
    }


@router.post("/sync")
def sync(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    return sync_from_datasets(db)


@router.post("/remap-courses")
def remap(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    links = rebuild_course_coverage(db)
    db.commit()
    return {"coverage_links": links, "method": backend_name()}


# ---------- skills / hierarchy ----------
@router.get("/hierarchy")
def get_hierarchy(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    return hierarchy(load_graph(db))


@router.post("/skills")
def create_skill(body: SkillIn, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    if db.query(Skill).filter(Skill.name == body.name).first():
        raise HTTPException(status_code=409, detail="Skill already exists")
    skill = Skill(name=body.name.strip(), category=body.category, description=body.description)
    db.add(skill)
    db.flush()
    for i, level in enumerate(LEVELS):
        db.add(Topic(skill_id=skill.id, name=level, level=level, order=i))
    db.flush()
    ensure_level_chain(db, skill)
    db.commit()
    return {"id": skill.id, "name": skill.name}


@router.put("/skills/{skill_id}")
def update_skill(skill_id: int, body: SkillIn, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    skill = db.get(Skill, skill_id)
    if not skill:
        raise HTTPException(status_code=404, detail="Skill not found")
    clash = db.query(Skill).filter(Skill.name == body.name, Skill.id != skill_id).first()
    if clash:
        raise HTTPException(status_code=409, detail="Another skill has this name")
    skill.name, skill.category, skill.description = body.name.strip(), body.category, body.description
    db.commit()
    return {"id": skill.id, "name": skill.name}


@router.delete("/skills/{skill_id}")
def delete_skill(skill_id: int, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    skill = db.get(Skill, skill_id)
    if not skill:
        raise HTTPException(status_code=404, detail="Skill not found")
    topic_ids = [t.id for t in skill.topics]
    sub_ids = [s.id for t in skill.topics for s in t.subtopics]
    db.query(TopicPrerequisite).filter(
        (TopicPrerequisite.topic_id.in_(topic_ids)) | (TopicPrerequisite.prerequisite_topic_id.in_(topic_ids))
    ).delete(synchronize_session=False)
    if sub_ids:
        db.query(Assessment).filter(Assessment.subtopic_id.in_(sub_ids)).delete(synchronize_session=False)
        db.query(CourseCoverage).filter(CourseCoverage.subtopic_id.in_(sub_ids)).delete(synchronize_session=False)
    db.query(RoleRequirement).filter(RoleRequirement.skill_id == skill_id).delete(synchronize_session=False)
    db.delete(skill)
    db.commit()
    return {"deleted": True}


@router.put("/skills/{skill_id}/prerequisites")
def set_prerequisites(skill_id: int, body: List[PrereqIn], db: Session = Depends(get_db),
                      admin: User = Depends(require_admin)):
    skill = db.get(Skill, skill_id)
    if not skill:
        raise HTTPException(status_code=404, detail="Skill not found")
    first = db.query(Topic).filter(Topic.skill_id == skill_id, Topic.level == "Fundamentals").first()
    own = [t.id for t in skill.topics]
    # remove existing cross-skill prerequisites of the Fundamentals topic
    for p in db.query(TopicPrerequisite).filter(TopicPrerequisite.topic_id == first.id).all():
        if p.prerequisite_topic_id not in own:
            db.delete(p)
    for p in body:
        _check_level(p.level)
        if p.skill_id == skill_id:
            continue
        topic = db.query(Topic).filter(Topic.skill_id == p.skill_id, Topic.level == p.level).first()
        if topic:
            db.add(TopicPrerequisite(topic_id=first.id, prerequisite_topic_id=topic.id))
    db.commit()
    return {"updated": True}


@router.post("/topics/{topic_id}/subtopics")
def create_subtopic(topic_id: int, body: SubtopicIn, db: Session = Depends(get_db),
                    admin: User = Depends(require_admin)):
    topic = db.get(Topic, topic_id)
    if not topic:
        raise HTTPException(status_code=404, detail="Topic not found")
    if db.query(Subtopic).filter(Subtopic.topic_id == topic_id, Subtopic.name == body.name).first():
        raise HTTPException(status_code=409, detail="Subtopic already exists in this topic")
    order = db.query(Subtopic).filter(Subtopic.topic_id == topic_id).count()
    st = Subtopic(topic_id=topic_id, order=order, **body.model_dump())
    db.add(st)
    db.flush()
    # Link to courses that already cover this skill/level
    skill_name = topic.skill.name
    course_ids = [c.id for c in db.query(Course).all()
                  if any(x.get("skill") == skill_name for x in (c.covers or []))]
    if course_ids:
        rebuild_course_coverage(db, course_ids)
    db.commit()
    return {"id": st.id, "name": st.name}


@router.put("/subtopics/{subtopic_id}")
def update_subtopic(subtopic_id: int, body: SubtopicIn, db: Session = Depends(get_db),
                    admin: User = Depends(require_admin)):
    st = db.get(Subtopic, subtopic_id)
    if not st:
        raise HTTPException(status_code=404, detail="Subtopic not found")
    for key, value in body.model_dump().items():
        setattr(st, key, value)
    db.commit()
    return {"id": st.id, "name": st.name}


@router.delete("/subtopics/{subtopic_id}")
def delete_subtopic(subtopic_id: int, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    st = db.get(Subtopic, subtopic_id)
    if not st:
        raise HTTPException(status_code=404, detail="Subtopic not found")
    db.query(Assessment).filter(Assessment.subtopic_id == subtopic_id).delete(synchronize_session=False)
    db.query(CourseCoverage).filter(CourseCoverage.subtopic_id == subtopic_id).delete(synchronize_session=False)
    db.delete(st)
    db.commit()
    return {"deleted": True}


# ---------- roles ----------
def _apply_requirements(db: Session, role: CareerRole, reqs: List[RequirementIn]):
    db.query(RoleRequirement).filter(RoleRequirement.role_id == role.id).delete(synchronize_session=False)
    seen = set()
    for r in reqs:
        _check_level(r.target_level)
        if r.importance not in ("core", "important", "optional"):
            raise HTTPException(status_code=400, detail="Importance must be core, important or optional")
        if r.skill_id in seen or not db.get(Skill, r.skill_id):
            continue
        seen.add(r.skill_id)
        db.add(RoleRequirement(role_id=role.id, skill_id=r.skill_id, importance=r.importance,
                               target_level=r.target_level))


@router.get("/roles")
def admin_roles(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    graph = load_graph(db)
    return [role_to_dict(r, graph) for r in db.query(CareerRole).order_by(CareerRole.id).all()]


@router.post("/roles")
def create_role(body: RoleIn, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    if db.query(CareerRole).filter((CareerRole.slug == body.slug) | (CareerRole.name == body.name)).first():
        raise HTTPException(status_code=409, detail="A role with this name or slug exists")
    role = CareerRole(name=body.name, slug=body.slug, description=body.description, onet=[], esco={})
    db.add(role)
    db.flush()
    _apply_requirements(db, role, body.requirements)
    db.commit()
    return {"id": role.id, "slug": role.slug}


@router.put("/roles/{role_id}")
def update_role(role_id: int, body: RoleIn, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    role = db.get(CareerRole, role_id)
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    clash = db.query(CareerRole).filter(
        ((CareerRole.slug == body.slug) | (CareerRole.name == body.name)) & (CareerRole.id != role_id)).first()
    if clash:
        raise HTTPException(status_code=409, detail="Another role uses this name or slug")
    role.name, role.slug, role.description = body.name, body.slug, body.description
    _apply_requirements(db, role, body.requirements)
    db.commit()
    return {"id": role.id, "slug": role.slug}


@router.delete("/roles/{role_id}")
def delete_role(role_id: int, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    role = db.get(CareerRole, role_id)
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    db.delete(role)
    db.commit()
    return {"deleted": True}


# ---------- courses ----------
def _validate_course(body: CourseIn, db: Session):
    if body.level not in ("Beginner", "Intermediate", "Advanced"):
        raise HTTPException(status_code=400, detail="Invalid course level")
    if body.duration not in ("short", "medium", "long") or body.cost not in ("free", "freemium", "paid"):
        raise HTTPException(status_code=400, detail="Invalid duration or cost")
    if body.evidence not in ("official", "university", "expert", "platform", "community"):
        raise HTTPException(status_code=400, detail="Invalid evidence type")
    names = {s.name for s in db.query(Skill).all()}
    for c in body.covers:
        _check_level(c.level)
        if c.skill not in names:
            raise HTTPException(status_code=400, detail=f"Unknown skill '{c.skill}'")


@router.get("/courses")
def admin_courses(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    out = []
    for c in db.query(Course).order_by(Course.title).all():
        item = course_to_dict(c)
        item["coverage_links"] = len(c.coverage)
        out.append(item)
    return out


@router.post("/courses")
def create_course(body: CourseIn, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    _validate_course(body, db)
    if db.query(Course).filter(Course.url == body.url).first():
        raise HTTPException(status_code=409, detail="A course with this URL exists")
    data = body.model_dump()
    course = Course(**data)
    db.add(course)
    db.flush()
    links = rebuild_course_coverage(db, [course.id])
    db.commit()
    return {"id": course.id, "coverage_links": links}


@router.put("/courses/{course_id}")
def update_course(course_id: int, body: CourseIn, db: Session = Depends(get_db),
                  admin: User = Depends(require_admin)):
    course = db.get(Course, course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    _validate_course(body, db)
    clash = db.query(Course).filter(Course.url == body.url, Course.id != course_id).first()
    if clash:
        raise HTTPException(status_code=409, detail="Another course uses this URL")
    for key, value in body.model_dump().items():
        setattr(course, key, value)
    db.flush()
    links = rebuild_course_coverage(db, [course.id])
    db.commit()
    return {"id": course.id, "coverage_links": links}


@router.delete("/courses/{course_id}")
def delete_course(course_id: int, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    course = db.get(Course, course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    db.delete(course)
    db.commit()
    return {"deleted": True}


# ---------- automatic course updates ----------
class ApproveIn(BaseModel):
    covers: Optional[List[CoverIn]] = None


def candidate_to_dict(c: CourseCandidate) -> dict:
    return {"id": c.id, "source": c.source, "title": c.title, "provider": c.provider, "url": c.url,
            "level": c.level, "duration": c.duration, "cost": c.cost, "evidence": c.evidence,
            "description": c.description, "proposed_covers": c.proposed_covers, "matched_concepts": c.matched_concepts,
            "confidence": c.confidence, "status": c.status, "course_id": c.course_id,
            "created_at": c.created_at.isoformat() if c.created_at else None}


@router.get("/course-sync")
def course_sync_status(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    import os
    runs = db.query(CourseSyncRun).order_by(CourseSyncRun.started_at.desc(), CourseSyncRun.id.desc()).limit(10).all()
    counts = {s: db.query(CourseCandidate).filter(CourseCandidate.status == s).count()
              for s in ("auto_published", "pending", "approved", "rejected")}
    return {
        "running": is_running(),
        "enabled": os.getenv("AUTO_COURSE_SYNC", "1") == "1",
        "interval_hours": float(os.getenv("COURSE_SYNC_INTERVAL_HOURS", "24")),
        "auto_publish_confidence": AUTO_PUBLISH_CONFIDENCE,
        "counts": counts,
        "runs": [{"id": r.id, "trigger": r.trigger, "stats": r.stats, "error": r.error,
                  "started_at": r.started_at.isoformat() if r.started_at else None,
                  "finished_at": r.finished_at.isoformat() if r.finished_at else None} for r in runs],
    }


@router.post("/course-sync")
def course_sync_now(background: BackgroundTasks, admin: User = Depends(require_admin)):
    if is_running():
        return {"started": False, "message": "An update is already running."}
    background.add_task(run_sync_safely, "manual")
    return {"started": True, "message": "Course update started. It can take a few minutes."}


@router.get("/candidates")
def list_candidates(status: str = "pending", db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    rows = (db.query(CourseCandidate).filter(CourseCandidate.status == status)
            .order_by(CourseCandidate.confidence.desc(), CourseCandidate.id.desc()).limit(200).all())
    return [candidate_to_dict(c) for c in rows]


@router.post("/candidates/{candidate_id}/approve")
def approve_candidate(candidate_id: int, body: ApproveIn = ApproveIn(), db: Session = Depends(get_db),
                      admin: User = Depends(require_admin)):
    from datetime import datetime, timezone
    cand = db.get(CourseCandidate, candidate_id)
    if not cand:
        raise HTTPException(status_code=404, detail="Candidate not found")
    if cand.status in ("approved", "auto_published"):
        raise HTTPException(status_code=400, detail="Already published")
    if db.query(Course).filter(Course.url == cand.url).first():
        raise HTTPException(status_code=409, detail="A course with this URL already exists")
    covers = [c.model_dump() for c in body.covers] if body.covers else None
    if covers:
        names = {s.name for s in db.query(Skill).all()}
        for c in covers:
            _check_level(c["level"])
            if c["skill"] not in names:
                raise HTTPException(status_code=400, detail=f"Unknown skill '{c['skill']}'")
    course = publish(db, cand, covers)
    cand.status = "approved"
    cand.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    return {"course_id": course.id, "coverage_links": len(course.coverage)}


@router.post("/candidates/{candidate_id}/reject")
def reject_candidate(candidate_id: int, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    from datetime import datetime, timezone
    cand = db.get(CourseCandidate, candidate_id)
    if not cand:
        raise HTTPException(status_code=404, detail="Candidate not found")
    if cand.course_id:
        course = db.get(Course, cand.course_id)
        if course:
            db.delete(course)
        cand.course_id = None
    cand.status = "rejected"
    cand.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    return {"rejected": True}
