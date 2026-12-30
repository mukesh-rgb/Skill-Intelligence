"""
Course recommendation and learning pathway.

Input: the gaps from a skill-gap report and the AI course-to-subtopic coverage.

1. Relevance: a course is only considered if it covers at least one of the
   student's gap subtopics (no unrelated courses). Its benefit is the sum of
   (gap priority x coverage weight) over the gaps it covers.
2. Score = 0.50 relevance + 0.15 level fit + 0.15 quality evidence
           + 0.10 cost + 0.10 duration.
3. Pathway: greedy weighted set cover - repeatedly pick the course that covers
   the most still-uncovered priority, until ~90% of the gap priority is covered
   or 8 courses are chosen. Courses are then ordered by the learning order.
4. Every recommendation carries a plain-language explanation.
"""

from collections import defaultdict

LEVEL_NUM = {"Beginner": 1, "Intermediate": 2, "Advanced": 3}
GAP_LEVEL_NUM = {"Fundamentals": 1, "Intermediate": 2, "Advanced": 3}
QUALITY = {"official": 1.0, "university": 0.95, "expert": 0.9, "platform": 0.8, "community": 0.75}
COST = {"free": 1.0, "freemium": 0.85, "paid": 0.6}
DURATION = {"short": 1.0, "medium": 0.85, "long": 0.7}
EVIDENCE_TEXT = {
    "official": "official material from the technology's maintainers",
    "university": "a university course",
    "expert": "taught by recognised experts with assessments",
    "platform": "an established platform with hands-on exercises",
    "community": "a well-known free community resource",
}
COST_TEXT = {"free": "free", "freemium": "free to learn (paid certificate optional)", "paid": "paid"}


def recommend(gaps: list, courses: list, coverage: list, learning_order: list,
              max_courses: int = 8, target_cover: float = 0.9) -> dict:
    """
    gaps:     [{"subtopic_id", "priority", "level", "skill", "subtopic", "tier", "topic_id"}]
    courses:  [Course ORM objects]
    coverage: [CourseCoverage ORM objects]
    """
    gap_by_id = {g["subtopic_id"]: g for g in gaps}
    cov_by_course = defaultdict(dict)
    for c in coverage:
        if c.subtopic_id in gap_by_id:
            cov_by_course[c.course_id][c.subtopic_id] = c

    step_of_topic = {s["topic_id"]: s["step"] for s in learning_order}
    candidates = []
    for course in courses:
        covered = cov_by_course.get(course.id)
        if not covered:
            continue
        benefit = sum(gap_by_id[sid]["priority"] * c.weight for sid, c in covered.items())
        gap_levels = [GAP_LEVEL_NUM[gap_by_id[sid]["level"]] for sid in covered]
        avg_level = sum(gap_levels) / len(gap_levels)
        level_fit = 1 - abs(LEVEL_NUM.get(course.level, 2) - avg_level) / 2
        candidates.append({"course": course, "covered": covered, "benefit": benefit,
                           "level_fit": max(level_fit, 0)})

    if not candidates:
        return {"pathway": [], "ranked": [], "coverage_of_gaps": 0.0, "uncovered": gaps}

    max_benefit = max(c["benefit"] for c in candidates)
    for c in candidates:
        course = c["course"]
        c["relevance"] = c["benefit"] / max_benefit
        c["score"] = round(
            0.50 * c["relevance"] + 0.15 * c["level_fit"] + 0.15 * QUALITY.get(course.evidence, 0.75)
            + 0.10 * COST.get(course.cost, 0.8) + 0.10 * DURATION.get(course.duration, 0.85), 4)

    ranked = sorted(candidates, key=lambda c: -c["score"])

    # Greedy weighted set cover for the pathway
    total_priority = sum(g["priority"] for g in gaps) or 1
    remaining = {sid: g["priority"] for sid, g in gap_by_id.items()}
    chosen, chosen_ids = [], set()
    while len(chosen) < max_courses:
        covered_so_far = 1 - sum(remaining.values()) / total_priority
        if covered_so_far >= target_cover:
            break
        best, best_gain = None, 0.0
        for c in candidates:
            if c["course"].id in chosen_ids:
                continue
            gain = sum(remaining.get(sid, 0) * cov.weight for sid, cov in c["covered"].items())
            value = gain * (0.5 + c["score"])
            if gain > 0 and value > best_gain:
                best, best_gain = c, value
        if best is None:
            break
        chosen.append(best)
        chosen_ids.add(best["course"].id)
        for sid, cov in best["covered"].items():
            if sid in remaining:
                remaining[sid] *= (1 - cov.weight)

    def first_step(c):
        steps = [step_of_topic.get(gap_by_id[sid]["topic_id"], 999) for sid in c["covered"]]
        return min(steps)

    chosen.sort(key=lambda c: (first_step(c), -c["score"]))
    covered_ratio = 1 - sum(remaining.values()) / total_priority
    uncovered = [gap_by_id[sid] for sid, left in remaining.items() if left >= gap_by_id[sid]["priority"] * 0.99]

    return {
        "pathway": [_present(c, gap_by_id, i + 1, first_step(c)) for i, c in enumerate(chosen)],
        "ranked": [_present(c, gap_by_id) for c in ranked[:20]],
        "coverage_of_gaps": round(covered_ratio, 3),
        "uncovered": [{"subtopic": g["subtopic"], "skill": g["skill"], "level": g["level"]} for g in uncovered],
        "method": "Priority-weighted relevance + quality/level/cost/duration scoring + greedy set cover",
    }


def _present(c: dict, gap_by_id: dict, order: int = None, step: int = None) -> dict:
    course = c["course"]
    covered = sorted(c["covered"].items(), key=lambda kv: -gap_by_id[kv[0]]["priority"])
    high = [gap_by_id[sid] for sid, _ in covered if gap_by_id[sid]["tier"] == "High"]
    skills = sorted({gap_by_id[sid]["skill"] for sid, _ in covered})

    why = [f"Covers {len(covered)} of your gap subtopic(s) in {', '.join(skills)}"]
    if high:
        why.append(f"Includes {len(high)} high-priority gap(s): "
                   + ", ".join(g["subtopic"] for g in high[:3]) + ("..." if len(high) > 3 else ""))
    if c["level_fit"] >= 0.75:
        why.append(f"{course.level} level matches the level of your gaps")
    why.append(f"Quality evidence: {EVIDENCE_TEXT.get(course.evidence, course.evidence)}")
    why.append(f"Cost: {COST_TEXT.get(course.cost, course.cost)}")

    result = {
        "course_id": course.id, "title": course.title, "provider": course.provider, "url": course.url,
        "level": course.level, "duration": course.duration, "cost": course.cost, "evidence": course.evidence,
        "score": c["score"], "relevance": round(c["relevance"], 3),
        "covers": [{"subtopic_id": sid, "subtopic": gap_by_id[sid]["subtopic"], "skill": gap_by_id[sid]["skill"],
                    "level": gap_by_id[sid]["level"], "tier": gap_by_id[sid]["tier"],
                    "match": cov.source, "weight": cov.weight} for sid, cov in covered],
        "why": why,
    }
    if order is not None:
        result["order"] = order
        result["starts_at_step"] = step
    return result
