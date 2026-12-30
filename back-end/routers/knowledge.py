"""
Skill Knowledge Assessment routes.

GET  /api/skills                      - full Skill -> Topic -> Subtopic hierarchy
GET  /api/assessment                  - my answers + provisional level per skill
PUT  /api/assessment                  - save answers {subtopic_id: "known"|"not_learned"|"unsure"|null}
POST /api/assessment/snapshots        - save the current assessment as a snapshot
GET  /api/assessment/snapshots        - list my snapshots
GET  /api/assessment/compare          - compare two snapshots (or a snapshot with "current")
"""

from typing import Dict, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from models.assessment import STATUSES, Assessment, AssessmentSnapshot
from models.knowledge import LEVELS
from models.user import User
from routers.auth import get_current_user, get_db
from services.knowledge_graph import load_graph
from services.knowledge_level import assessment_summary
from services.user_context import resume_skill_names, user_answers

router = APIRouter(prefix="/api", tags=["Skill Assessment"])


class AnswersIn(BaseModel):
    answers: Dict[int, Optional[str]]


class SnapshotIn(BaseModel):
    label: Optional[str] = Field(default=None, max_length=120)


def hierarchy(graph: dict) -> list:
    result = []
    for skill in sorted(graph["skills"].values(), key=lambda s: (s.category, s.name)):
        topics = []
        for level in LEVELS:
            topic = graph["topics_by_skill"].get(skill.id, {}).get(level)
            if not topic:
                continue
            topics.append({
                "id": topic.id, "level": topic.level,
                "subtopics": [
                    {"id": st.id, "name": st.name, "difficulty": st.difficulty, "importance": st.importance}
                    for st in graph["subs_by_topic"].get(topic.id, [])
                ],
            })
        prereqs = []
        first = graph["topics_by_skill"].get(skill.id, {}).get("Fundamentals")
        if first:
            for pid in graph["prereqs"].get(first.id, ()):
                p = graph["topics"][pid]
                if p.skill_id != skill.id:
                    prereqs.append({"skill": graph["skills"][p.skill_id].name, "level": p.level})
        result.append({"id": skill.id, "name": skill.name, "category": skill.category,
                       "description": skill.description, "prerequisites": prereqs, "topics": topics})
    return result


@router.get("/skills")
def get_skills(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return hierarchy(load_graph(db))


@router.get("/assessment")
def get_assessment(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    graph = load_graph(db)
    answers = user_answers(db, current_user.id)
    return {
        "answers": answers,
        "summary": assessment_summary(graph, answers),
        "resume_skills": sorted(resume_skill_names(db, current_user.id)),
        "basis": "self-reported",
    }


@router.put("/assessment")
def save_assessment(body: AnswersIn, db: Session = Depends(get_db),
                    current_user: User = Depends(get_current_user)):
    graph = load_graph(db)
    existing = {a.subtopic_id: a for a in db.query(Assessment).filter(Assessment.user_id == current_user.id)}

    for subtopic_id, status in body.answers.items():
        if subtopic_id not in graph["subtopics"]:
            raise HTTPException(status_code=400, detail=f"Unknown subtopic {subtopic_id}")
        if status is not None and status not in STATUSES:
            raise HTTPException(status_code=400, detail=f"Invalid status '{status}'")

        row = existing.get(subtopic_id)
        if status is None:
            if row:
                db.delete(row)
        elif row:
            row.status = status
        else:
            db.add(Assessment(user_id=current_user.id, subtopic_id=subtopic_id, status=status))
    db.commit()

    answers = user_answers(db, current_user.id)
    return {"answers": answers, "summary": assessment_summary(graph, answers)}


@router.post("/assessment/snapshots")
def create_snapshot(body: SnapshotIn, db: Session = Depends(get_db),
                    current_user: User = Depends(get_current_user)):
    graph = load_graph(db)
    answers = user_answers(db, current_user.id)
    if not answers:
        raise HTTPException(status_code=400, detail="Answer at least one subtopic before saving.")
    count = db.query(AssessmentSnapshot).filter(AssessmentSnapshot.user_id == current_user.id).count()
    snap = AssessmentSnapshot(
        user_id=current_user.id,
        label=body.label or ("Initial assessment" if count == 0 else f"Reassessment {count}"),
        answers={str(k): v for k, v in answers.items()},
        summary=assessment_summary(graph, answers),
    )
    db.add(snap)
    db.commit()
    db.refresh(snap)
    return {"id": snap.id, "label": snap.label, "created_at": snap.created_at.isoformat() if snap.created_at else None}


@router.get("/assessment/snapshots")
def list_snapshots(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    snaps = (db.query(AssessmentSnapshot).filter(AssessmentSnapshot.user_id == current_user.id)
             .order_by(AssessmentSnapshot.created_at.asc(), AssessmentSnapshot.id.asc()).all())
    return [{"id": s.id, "label": s.label, "created_at": s.created_at.isoformat() if s.created_at else None,
             "answered": len(s.answers), "known": sum(1 for v in s.answers.values() if v == "known")}
            for s in snaps]


def _answers_for(db: Session, user_id: int, ref: str) -> tuple:
    if ref == "current":
        return user_answers(db, user_id), "Current answers"
    snap = db.query(AssessmentSnapshot).filter(
        AssessmentSnapshot.id == int(ref), AssessmentSnapshot.user_id == user_id).first()
    if not snap:
        raise HTTPException(status_code=404, detail="Snapshot not found")
    return {int(k): v for k, v in snap.answers.items()}, snap.label


@router.get("/assessment/compare")
def compare(before: str, after: str = "current", db: Session = Depends(get_db),
            current_user: User = Depends(get_current_user)):
    graph = load_graph(db)
    a, label_a = _answers_for(db, current_user.id, before)
    b, label_b = _answers_for(db, current_user.id, after)

    summary_a = {s["skill"]: s for s in assessment_summary(graph, a)}
    summary_b = {s["skill"]: s for s in assessment_summary(graph, b)}
    skills = []
    for name in sorted(set(summary_a) | set(summary_b)):
        sa, sb = summary_a.get(name), summary_b.get(name)
        skills.append({
            "skill": name,
            "before": {"score": sa["score"], "level": sa["level"]} if sa else None,
            "after": {"score": sb["score"], "level": sb["level"]} if sb else None,
            "change": round((sb["score"] if sb else 0) - (sa["score"] if sa else 0), 3),
        })
    skills.sort(key=lambda s: -s["change"])

    rank = {None: 0, "not_learned": 0, "unsure": 1, "known": 2}
    changes = []
    for sid in set(a) | set(b):
        if a.get(sid) == b.get(sid) or sid not in graph["subtopics"]:
            continue
        st = graph["subtopics"][sid]
        topic = graph["topics"][st.topic_id]
        changes.append({
            "subtopic": st.name, "skill": graph["skills"][topic.skill_id].name, "level": topic.level,
            "before": a.get(sid), "after": b.get(sid),
            "direction": "improved" if rank[b.get(sid)] > rank[a.get(sid)] else "declined",
        })
    changes.sort(key=lambda c: (c["direction"] != "improved", c["skill"], c["subtopic"]))
    return {
        "before_label": label_a, "after_label": label_b,
        "skills": skills, "changes": changes,
        "improved": sum(1 for c in changes if c["direction"] == "improved"),
        "declined": sum(1 for c in changes if c["direction"] == "declined"),
    }
