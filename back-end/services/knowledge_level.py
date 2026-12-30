"""
Provisional knowledge level estimation (from SELF-REPORTED answers).

For each skill:
- Each answered subtopic contributes a value: known = 1, unsure = 0.5, not_learned = 0.
- Values are weighted by importance and difficulty, so knowing hard, important
  concepts counts more than easy, minor ones.
- Coverage per level (Fundamentals / Intermediate / Advanced) decides the
  provisional level: a level counts as reached when its weighted coverage is at
  least 70% AND every lower level is reached (levels build on each other).
- Prerequisite consistency: claiming to know a subtopic while marking its
  prerequisite topic as mostly not learned is flagged and lowers confidence.

This is an ESTIMATE of self-reported knowledge, not verified proficiency.
"""

from models.knowledge import LEVELS

VALUE = {"known": 1.0, "unsure": 0.5, "not_learned": 0.0}
LEVEL_REACHED = 0.70


def subtopic_weight(subtopic) -> float:
    return subtopic.importance * (1 + 0.25 * (subtopic.difficulty - 1))


def topic_score(subtopics, answers: dict):
    """Weighted coverage of one topic. Unanswered subtopics count as 0 but are reported."""
    total = sum(subtopic_weight(s) for s in subtopics)
    if total == 0:
        return None, 0
    got = sum(subtopic_weight(s) * VALUE.get(answers.get(s.id), 0.0) for s in subtopics)
    answered = sum(1 for s in subtopics if s.id in answers)
    return got / total, answered


def skill_level(skill_id: int, graph: dict, answers: dict) -> dict:
    topics = graph["topics_by_skill"].get(skill_id, {})
    levels = {}
    total_subs = answered_total = known = unsure = 0
    weighted_got = weighted_total = 0.0

    for level in LEVELS:
        topic = topics.get(level)
        subs = graph["subs_by_topic"].get(topic.id, []) if topic else []
        score, answered = topic_score(subs, answers)
        levels[level] = None if score is None else round(score, 3)
        total_subs += len(subs)
        answered_total += answered
        for s in subs:
            w = subtopic_weight(s)
            weighted_total += w
            weighted_got += w * VALUE.get(answers.get(s.id), 0.0)
            known += answers.get(s.id) == "known"
            unsure += answers.get(s.id) == "unsure"

    # Highest level reached with every lower level also reached
    reached = None
    for level in LEVELS:
        if levels[level] is not None and levels[level] >= LEVEL_REACHED:
            reached = level
        elif levels[level] is not None:
            break

    if answered_total == 0:
        label = "Not assessed"
    elif reached is None:
        label = "Beginner" if known or unsure else "Not started"
    else:
        label = reached

    # Prerequisite consistency checks (claims that skip foundations).
    # Walks ALL earlier prerequisites, e.g. Advanced -> Intermediate -> Fundamentals.
    warnings = []
    for level in LEVELS:
        topic = topics.get(level)
        if not topic:
            continue
        claims = [s for s in graph["subs_by_topic"].get(topic.id, []) if answers.get(s.id) == "known"]
        if not claims:
            continue
        seen, stack = set(), list(graph["prereqs"].get(topic.id, ()))
        while stack:
            prereq_id = stack.pop()
            if prereq_id in seen:
                continue
            seen.add(prereq_id)
            stack.extend(graph["prereqs"].get(prereq_id, ()))
            prereq = graph["topics"][prereq_id]
            score, answered = topic_score(graph["subs_by_topic"].get(prereq_id, []), answers)
            if answered and score is not None and score < 0.4:
                message = (f"You marked {level} items as known, but most of "
                           f"{graph['skills'][prereq.skill_id].name} {prereq.level} as not learned.")
                if message not in warnings:
                    warnings.append(message)

    answered_ratio = answered_total / total_subs if total_subs else 0
    unsure_ratio = unsure / answered_total if answered_total else 0
    if answered_ratio >= 0.8 and not warnings and unsure_ratio < 0.25:
        confidence = "High"
    elif answered_ratio >= 0.4 and len(warnings) <= 1:
        confidence = "Medium"
    else:
        confidence = "Low"

    return {
        "skill_id": skill_id,
        "skill": graph["skills"][skill_id].name,
        "category": graph["skills"][skill_id].category,
        "score": round(weighted_got / weighted_total, 3) if weighted_total else 0.0,
        "level": label,
        "levels": levels,
        "answered": answered_total,
        "total": total_subs,
        "known": known,
        "unsure": unsure,
        "confidence": confidence,
        "warnings": warnings,
        "basis": "self-reported",
    }


def assessment_summary(graph: dict, answers: dict, only_answered: bool = True) -> list:
    skills_with_answers = {
        graph["topics"][graph["subtopics"][sid].topic_id].skill_id
        for sid in answers if sid in graph["subtopics"]
    }
    ids = skills_with_answers if only_answered else graph["skills"].keys()
    result = [skill_level(sid, graph, answers) for sid in ids]
    result.sort(key=lambda r: (-r["score"], r["skill"]))
    return result
