"""
Loads the public/curated datasets in /datasets into the database.

- seed_if_empty(): first start only, fills every table.
- sync_from_datasets(): admin "controlled update" - ADDS anything missing from
  the dataset files but never overwrites or deletes what an admin edited.
- rebuild_course_coverage(): recomputes the AI course-to-subtopic mapping.
"""

import json
from pathlib import Path

from sqlalchemy.orm import Session

from ml.course_mapper import map_course
from models.career import CareerRole, RoleRequirement
from models.course import Course, CourseCoverage
from models.knowledge import LEVELS, Skill, Subtopic, Topic, TopicPrerequisite

DATASETS = Path(__file__).resolve().parent.parent.parent / "datasets"


def _load(name: str) -> dict:
    with open(DATASETS / name, encoding="utf-8") as f:
        return json.load(f)


def _topic(db: Session, skill: Skill, level: str) -> Topic:
    topic = db.query(Topic).filter(Topic.skill_id == skill.id, Topic.level == level).first()
    if topic is None:
        topic = Topic(skill_id=skill.id, name=level, level=level, order=LEVELS.index(level))
        db.add(topic)
        db.flush()
    return topic


def ensure_level_chain(db: Session, skill: Skill) -> None:
    """Each level of a skill requires the previous level."""
    topics = {t.level: t for t in db.query(Topic).filter(Topic.skill_id == skill.id)}
    for lower, higher in zip(LEVELS, LEVELS[1:]):
        if lower in topics and higher in topics:
            _add_prereq(db, topics[higher].id, topics[lower].id)


def _add_prereq(db: Session, topic_id: int, prereq_id: int) -> None:
    exists = db.query(TopicPrerequisite).filter(
        TopicPrerequisite.topic_id == topic_id,
        TopicPrerequisite.prerequisite_topic_id == prereq_id,
    ).first()
    if not exists and topic_id != prereq_id:
        db.add(TopicPrerequisite(topic_id=topic_id, prerequisite_topic_id=prereq_id))


def sync_hierarchy(db: Session) -> dict:
    data = _load("knowledge_hierarchy.json")
    added = {"skills": 0, "subtopics": 0}

    for s in data["skills"]:
        skill = db.query(Skill).filter(Skill.name == s["name"]).first()
        if skill is None:
            skill = Skill(name=s["name"], category=s["category"], description=s.get("description"))
            db.add(skill)
            db.flush()
            added["skills"] += 1

        for t in s["topics"]:
            topic = _topic(db, skill, t["level"])
            existing = {st.name for st in db.query(Subtopic).filter(Subtopic.topic_id == topic.id)}
            for order, st in enumerate(t["subtopics"]):
                if st["name"] in existing:
                    continue
                db.add(Subtopic(topic_id=topic.id, name=st["name"], difficulty=st["difficulty"],
                                importance=st["importance"], order=order))
                added["subtopics"] += 1
        db.flush()
        ensure_level_chain(db, skill)

    # cross-skill prerequisites: this skill's Fundamentals requires <skill> at <level>
    for s in data["skills"]:
        skill = db.query(Skill).filter(Skill.name == s["name"]).first()
        first = _topic(db, skill, "Fundamentals")
        for p in s.get("prerequisites", []):
            other = db.query(Skill).filter(Skill.name == p["skill"]).first()
            if other:
                _add_prereq(db, first.id, _topic(db, other, p["level"]).id)
    db.flush()
    return added


def sync_roles(db: Session) -> int:
    data = _load("career_roles.json")
    added = 0
    for r in data["roles"]:
        role = db.query(CareerRole).filter(CareerRole.slug == r["slug"]).first()
        if role is None:
            role = CareerRole(name=r["name"], slug=r["slug"], description=r["description"],
                              onet=r.get("onet"), esco=r.get("esco"))
            db.add(role)
            db.flush()
            added += 1
            for req in r["requirements"]:
                skill = db.query(Skill).filter(Skill.name == req["skill"]).first()
                if skill:
                    db.add(RoleRequirement(role_id=role.id, skill_id=skill.id,
                                           importance=req["importance"], target_level=req["target_level"]))
    db.flush()
    return added


def all_subtopics(db: Session) -> list:
    rows = (
        db.query(Subtopic, Topic, Skill)
        .join(Topic, Subtopic.topic_id == Topic.id)
        .join(Skill, Topic.skill_id == Skill.id)
        .all()
    )
    return [{"id": st.id, "name": st.name, "level": t.level, "skill": sk.name} for st, t, sk in rows]


def rebuild_course_coverage(db: Session, course_ids: list = None) -> int:
    subtopics = all_subtopics(db)
    query = db.query(Course)
    if course_ids:
        query = query.filter(Course.id.in_(course_ids))
    count = 0
    for course in query.all():
        db.query(CourseCoverage).filter(CourseCoverage.course_id == course.id).delete()
        mapping = map_course(
            {"title": course.title, "description": course.description, "covers": course.covers or []},
            subtopics,
        )
        for m in mapping:
            db.add(CourseCoverage(course_id=course.id, **m))
            count += 1
    db.flush()
    return count


def sync_courses(db: Session) -> list:
    data = _load("courses.json")
    new_ids = []
    for c in data["courses"]:
        if db.query(Course).filter(Course.url == c["url"]).first():
            continue
        course = Course(title=c["title"], provider=c["provider"], url=c["url"], level=c["level"],
                        duration=c["duration"], cost=c["cost"], evidence=c["evidence"],
                        description=c["description"], covers=c["covers"])
        db.add(course)
        db.flush()
        new_ids.append(course.id)
    return new_ids


def sync_from_datasets(db: Session) -> dict:
    hierarchy = sync_hierarchy(db)
    roles = sync_roles(db)
    new_courses = sync_courses(db)
    mapped = rebuild_course_coverage(db, new_courses) if new_courses else 0
    db.commit()
    return {"skills_added": hierarchy["skills"], "subtopics_added": hierarchy["subtopics"],
            "roles_added": roles, "courses_added": len(new_courses), "coverage_links": mapped}


def seed_if_empty(db: Session) -> dict:
    if db.query(Skill).first() is not None:
        return {"seeded": False}
    result = sync_from_datasets(db)
    result["seeded"] = True
    return result
