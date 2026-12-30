"""
Career Role routes.

GET /api/roles        - all career roles with their required skills
GET /api/target       - my selected target role (or null)
PUT /api/target       - select a target role {"role_slug": "..."}
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from models.career import CareerRole, UserTarget
from models.user import User
from routers.auth import get_current_user, get_db
from services.knowledge_graph import load_graph, level_index
from models.knowledge import LEVELS

router = APIRouter(prefix="/api", tags=["Career Roles"])


class TargetIn(BaseModel):
    role_slug: str


def role_to_dict(role: CareerRole, graph: dict = None) -> dict:
    order = {"core": 0, "important": 1, "optional": 2}
    reqs = sorted(role.requirements, key=lambda r: (order.get(r.importance, 3), r.skill.name))
    requirements = []
    for r in reqs:
        item = {"skill_id": r.skill_id, "skill": r.skill.name, "category": r.skill.category,
                "importance": r.importance, "target_level": r.target_level}
        if graph:
            topics = graph["topics_by_skill"].get(r.skill_id, {})
            item["subtopic_count"] = sum(
                len(graph["subs_by_topic"].get(topics[lv].id, []))
                for lv in LEVELS[: level_index(r.target_level) + 1] if lv in topics
            )
        requirements.append(item)
    return {"id": role.id, "name": role.name, "slug": role.slug, "description": role.description,
            "onet": role.onet or [], "esco": role.esco or {}, "requirements": requirements,
            "required_subtopics": sum(r.get("subtopic_count", 0) for r in requirements)}


@router.get("/roles")
def list_roles(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    graph = load_graph(db)
    return [role_to_dict(r, graph) for r in db.query(CareerRole).order_by(CareerRole.id).all()]


@router.get("/target")
def get_target(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    target = db.query(UserTarget).filter(UserTarget.user_id == current_user.id).first()
    if not target:
        return None
    return {"role": role_to_dict(target.role, load_graph(db)),
            "selected_at": target.selected_at.isoformat() if target.selected_at else None}


@router.put("/target")
def set_target(body: TargetIn, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    role = db.query(CareerRole).filter(CareerRole.slug == body.role_slug).first()
    if not role:
        raise HTTPException(status_code=404, detail="Career role not found")
    target = db.query(UserTarget).filter(UserTarget.user_id == current_user.id).first()
    if target:
        target.role_id = role.id
    else:
        db.add(UserTarget(user_id=current_user.id, role_id=role.id))
    db.commit()
    return get_target(db, current_user)
