"""
AI mapping for automatically discovered courses.

A new course from an online catalogue only has a title and a description.
To use it in recommendations we need its "covers" (skill + competency level).

1. Relevance gate: the NLP skill extractor (spaCy + taxonomy + semantic step)
   reads the title and description. If no skill from our knowledge hierarchy
   is mentioned, the course is irrelevant and is skipped.
2. Concept matching: the description is split into phrases and compared with
   every concept of the detected skills using Sentence Transformers (TF-IDF
   fallback). Strong and medium matches are grouped by skill + level.
3. Covers = groups with at least one strong match or two medium matches. If
   none qualify, the skill is assumed at the course's own level (low confidence).
4. Confidence (0-1) grows with the number and strength of matches and whether
   the skill is named in the title. High-confidence courses are published
   automatically; the rest wait for admin review.
"""

from collections import defaultdict

from ml.course_mapper import _phrases, subtopic_text
from ml.embeddings import similarity_matrix, thresholds
from ml.skill_extractor import extract_skills

COURSE_LEVEL_TO_TOPIC = {"Beginner": "Fundamentals", "Intermediate": "Intermediate", "Advanced": "Advanced"}


def infer_covers(course: dict, subtopics: list, hierarchy_skills: set) -> dict:
    """
    course:     {"title", "description", "level"}
    subtopics:  [{"id", "skill", "level", "name"}] for the whole hierarchy
    returns     {"relevant": bool, "covers": [...], "matches": [...], "confidence": float, "skills": [...]}
    """
    text = f"{course.get('title', '')}\n{course.get('description', '')}"
    detected = {s["name"] for s in extract_skills(text)["skills"]} & hierarchy_skills
    if not detected:
        return {"relevant": False, "covers": [], "matches": [], "confidence": 0.0, "skills": []}

    candidates = [s for s in subtopics if s["skill"] in detected]
    phrases = _phrases(course.get("description", "")) + [course.get("title", "")]
    sims = similarity_matrix(phrases, [subtopic_text(s["skill"], s["name"]) for s in candidates])
    best = sims.max(axis=0) if sims.size else []
    limits = thresholds()

    groups = defaultdict(lambda: {"strong": 0, "medium": 0})
    matches = []
    for subtopic, score in zip(candidates, best):
        score = float(score)
        key = (subtopic["skill"], subtopic["level"])
        if score >= limits["strong"]:
            groups[key]["strong"] += 1
        elif score >= limits["medium"]:
            groups[key]["medium"] += 1
        else:
            continue
        matches.append({"skill": subtopic["skill"], "level": subtopic["level"],
                        "subtopic": subtopic["name"], "similarity": round(score, 3)})

    covers = [{"skill": s, "level": l} for (s, l), g in groups.items() if g["strong"] >= 1 or g["medium"] >= 2]
    if not covers:
        level = COURSE_LEVEL_TO_TOPIC.get(course.get("level"), "Fundamentals")
        covers = [{"skill": s, "level": level} for s in sorted(detected)]

    strong = sum(g["strong"] for g in groups.values())
    medium = sum(g["medium"] for g in groups.values())
    title = course.get("title", "").lower()
    named_in_title = any(s.lower() in title for s in detected)
    confidence = min(1.0, (strong + 0.5 * medium) / 3) * (1.0 if named_in_title else 0.8)

    matches.sort(key=lambda m: -m["similarity"])
    return {"relevant": True, "covers": covers, "matches": matches[:15],
            "confidence": round(confidence, 3), "skills": sorted(detected)}
