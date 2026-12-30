"""Loads the knowledge hierarchy from the database into plain Python structures."""

from collections import defaultdict

from sqlalchemy.orm import Session

from models.knowledge import LEVELS, Skill, Subtopic, Topic, TopicPrerequisite


def load_graph(db: Session) -> dict:
    skills = {s.id: s for s in db.query(Skill).all()}
    topics = {t.id: t for t in db.query(Topic).all()}
    subtopics = db.query(Subtopic).all()

    subs_by_topic = defaultdict(list)
    for st in subtopics:
        subs_by_topic[st.topic_id].append(st)
    for lst in subs_by_topic.values():
        lst.sort(key=lambda s: (s.order, s.id))

    topics_by_skill = defaultdict(dict)
    for t in topics.values():
        topics_by_skill[t.skill_id][t.level] = t

    prereqs = defaultdict(set)
    for p in db.query(TopicPrerequisite).all():
        prereqs[p.topic_id].add(p.prerequisite_topic_id)

    return {
        "skills": skills,
        "topics": topics,
        "subtopics": {st.id: st for st in subtopics},
        "subs_by_topic": subs_by_topic,
        "topics_by_skill": topics_by_skill,
        "prereqs": prereqs,
    }


def level_index(level: str) -> int:
    return LEVELS.index(level) if level in LEVELS else 0
