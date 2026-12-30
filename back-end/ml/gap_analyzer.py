"""
AI-based skill gap analysis.

Compares the student's (self-reported) knowledge with a career role's
requirements and produces a prioritised, prerequisite-aware learning plan.

Requirement model
  A role requires a skill up to a target level, e.g. "SQL - core - Intermediate"
  means every SQL subtopic in Fundamentals AND Intermediate is required.

Gap size per required subtopic
  known -> 0 (met), unsure -> 0.5 (partial gap), not_learned / not assessed -> 1.

Priority score (0-100) of a gap subtopic
  = skill weight (core 1.0 / important 0.7 / optional 0.4)
  x subtopic importance (1-5, normalised)
  x gap size
  x foundation factor (Fundamentals 1.0, Intermediate 0.85, Advanced 0.7)
  x (1 + 0.15 x number of other required gap topics it unlocks)
  Gaps that block many other gaps (foundations) rise to the top.

Learning order
  Topics with gaps are ordered with a topological sort over the prerequisite
  graph (previous level of the same skill + cross-skill prerequisites), choosing
  the highest-priority available topic first. You never get Advanced SQL before
  SQL Fundamentals.

Output is a coverage estimate of SELF-REPORTED knowledge against the role
requirements. It does not say whether someone is job-ready.
"""

import heapq
from collections import defaultdict
from datetime import datetime, timezone

from models.career import IMPORTANCE_WEIGHTS
from models.knowledge import LEVELS
from services.knowledge_graph import level_index

GAP_SIZE = {"known": 0.0, "unsure": 0.5, "not_learned": 1.0, None: 1.0}
FOUNDATION_FACTOR = {"Fundamentals": 1.0, "Intermediate": 0.85, "Advanced": 0.7}

DISCLAIMER = (
    "This report compares your self-reported knowledge with the skills commonly required "
    "for this role. It is a learning guide, not a judgement of job readiness, and course "
    "completion is not the same as verified proficiency."
)


def _tier(score: float) -> str:
    if score >= 60:
        return "High"
    if score >= 35:
        return "Medium"
    return "Low"


def _ancestors(topic_id: int, prereqs: dict) -> set:
    seen, stack = set(), [topic_id]
    while stack:
        for p in prereqs.get(stack.pop(), ()):
            if p not in seen:
                seen.add(p)
                stack.append(p)
    return seen


def analyze(role, graph: dict, answers: dict, resume_skills: set = None) -> dict:
    resume_skills = resume_skills or set()

    # 1. Collect required topics
    required_topics = {}   # topic_id -> (requirement, skill)
    for req in role.requirements:
        skill_topics = graph["topics_by_skill"].get(req.skill_id, {})
        for level in LEVELS[: level_index(req.target_level) + 1]:
            topic = skill_topics.get(level)
            if topic is not None:
                required_topics[topic.id] = req

    # 2. Gap per required subtopic
    gap_topics = set()
    subtopic_rows = []
    for topic_id, req in required_topics.items():
        topic = graph["topics"][topic_id]
        for st in graph["subs_by_topic"].get(topic_id, []):
            status = answers.get(st.id)
            gap = GAP_SIZE.get(status, 1.0)
            subtopic_rows.append((st, topic, req, status, gap))
            if gap > 0:
                gap_topics.add(topic_id)

    # 3. How many other gap topics does each gap topic unlock?
    unlocks = defaultdict(int)
    for topic_id in gap_topics:
        for ancestor in _ancestors(topic_id, graph["prereqs"]):
            if ancestor in gap_topics:
                unlocks[ancestor] += 1

    # 4. Score gaps
    gaps, per_skill = [], defaultdict(lambda: {"got": 0.0, "total": 0.0, "levels": defaultdict(lambda: [0.0, 0.0])})
    counts = {"met": 0, "partial": 0, "missing": 0, "not_assessed": 0}
    for st, topic, req, status, gap in subtopic_rows:
        skill = graph["skills"][topic.skill_id]
        weight = IMPORTANCE_WEIGHTS.get(req.importance, 0.7)
        stats = per_skill[skill.id]
        stats["got"] += st.importance * (1 - gap)
        stats["total"] += st.importance
        stats["levels"][topic.level][0] += st.importance * (1 - gap)
        stats["levels"][topic.level][1] += st.importance

        if status is None:
            counts["not_assessed"] += 1
        elif gap == 0:
            counts["met"] += 1
        elif gap < 1:
            counts["partial"] += 1
        else:
            counts["missing"] += 1

        if gap == 0:
            continue

        score = (
            weight * (st.importance / 5) * gap * FOUNDATION_FACTOR[topic.level]
            * (1 + 0.15 * unlocks[topic.id])
        )
        reasons = [f"{req.importance.capitalize()} skill for this role"]
        if topic.level == "Fundamentals":
            reasons.append("Foundation concept")
        if unlocks[topic.id]:
            reasons.append(f"Unlocks {unlocks[topic.id]} other required topic(s)")
        if st.importance >= 5:
            reasons.append("High-importance subtopic")
        if status == "unsure":
            reasons.append("You marked this as 'not sure'")
        elif status is None:
            reasons.append("Not assessed yet")
        if skill.name in resume_skills:
            reasons.append("Skill appears on your resume - quick win to confirm")

        gaps.append({
            "subtopic_id": st.id, "subtopic": st.name, "skill": skill.name, "skill_id": skill.id,
            "topic_id": topic.id, "level": topic.level, "status": status or "not_assessed",
            "importance": st.importance, "difficulty": st.difficulty,
            "raw_score": score, "reasons": reasons,
        })

    top = max((g["raw_score"] for g in gaps), default=1) or 1
    for g in gaps:
        g["priority"] = round(100 * g.pop("raw_score") / top, 1)
        g["tier"] = _tier(g["priority"])
    gaps.sort(key=lambda g: (-g["priority"], level_index(g["level"]), g["skill"]))

    # 5. Per-skill coverage
    skills = []
    total_got = total_weight = 0.0
    for req in role.requirements:
        stats = per_skill.get(req.skill_id)
        if not stats or not stats["total"]:
            continue
        weight = IMPORTANCE_WEIGHTS.get(req.importance, 0.7)
        coverage = stats["got"] / stats["total"]
        total_got += weight * stats["got"]
        total_weight += weight * stats["total"]
        skill_gaps = [g for g in gaps if g["skill_id"] == req.skill_id]
        skills.append({
            "skill": graph["skills"][req.skill_id].name, "skill_id": req.skill_id,
            "importance": req.importance, "target_level": req.target_level,
            "coverage": round(coverage, 3),
            "levels": {lv: round(v[0] / v[1], 3) for lv, v in stats["levels"].items() if v[1]},
            "gap_count": len(skill_gaps),
            "high_priority_gaps": sum(1 for g in skill_gaps if g["tier"] == "High"),
            "on_resume": graph["skills"][req.skill_id].name in resume_skills,
            "status": "Covered" if coverage >= 0.85 else "Partially covered" if coverage >= 0.4 else "Gap",
        })
    order = {"core": 0, "important": 1, "optional": 2}
    skills.sort(key=lambda s: (order.get(s["importance"], 3), s["coverage"]))

    # 6. Learning order: topological sort over gap topics, highest priority first
    topic_priority = defaultdict(float)
    for g in gaps:
        topic_priority[g["topic_id"]] = max(topic_priority[g["topic_id"]], g["priority"])
    indegree = {t: 0 for t in gap_topics}
    dependents = defaultdict(list)
    for t in gap_topics:
        for p in graph["prereqs"].get(t, ()):
            if p in gap_topics:
                indegree[t] += 1
                dependents[p].append(t)
    heap = [(-topic_priority[t], t) for t, d in indegree.items() if d == 0]
    heapq.heapify(heap)
    learning_order = []
    while heap:
        _, t = heapq.heappop(heap)
        topic = graph["topics"][t]
        learning_order.append({
            "step": len(learning_order) + 1, "topic_id": t,
            "skill": graph["skills"][topic.skill_id].name, "level": topic.level,
            "priority": topic_priority[t],
            "subtopics": [g["subtopic"] for g in gaps if g["topic_id"] == t],
        })
        for d in dependents[t]:
            indegree[d] -= 1
            if indegree[d] == 0:
                heapq.heappush(heap, (-topic_priority[d], d))

    total = sum(counts.values())
    coverage = total_got / total_weight if total_weight else 0.0
    return {
        "role": {"id": role.id, "name": role.name, "slug": role.slug},
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "summary": {
            "coverage": round(coverage, 3),
            "required_subtopics": total,
            **counts,
            "gap_count": len(gaps),
            "high_priority": sum(1 for g in gaps if g["tier"] == "High"),
            "assessed_ratio": round(1 - counts["not_assessed"] / total, 3) if total else 0,
        },
        "skills": skills,
        "gaps": gaps,
        "learning_order": learning_order,
        "method": "Weighted requirement coverage + prerequisite-aware priority scoring + topological ordering",
        "basis": "self-reported",
        "disclaimer": DISCLAIMER,
    }
