"""
Course-to-subtopic mapping (AI step).

Each course in the catalogue is curated with the skill + competency level it
teaches (e.g. "SQL Intermediate"). That is too coarse for recommendations, so
this module maps every course to individual SUBTOPICS:

1. Curated coverage: every subtopic inside a curated topic gets a base weight.
2. Semantic evidence: the course description is split into phrases and each
   phrase is compared with every subtopic ("SQL: Window Functions ...") using
   Sentence Transformers (or TF-IDF fallback).
   - A curated subtopic the description explicitly talks about is boosted.
   - A subtopic OUTSIDE the curated levels (but in a curated skill) is added
     only on strong similarity, so courses are never linked to unrelated skills.
"""

import re

import numpy as np

from ml.embeddings import backend_name, similarity_matrix, thresholds

BASE_WEIGHT = 0.6        # curated topic, not specifically mentioned
MENTIONED_WEIGHT = 1.0   # curated topic and the description mentions the subtopic
SEMANTIC_ONLY_WEIGHT = 0.5


def _phrases(text: str) -> list:
    parts = re.split(r"[,;:.]|\band\b|\bwith\b", text or "")
    phrases = [p.strip() for p in parts if len(p.strip()) > 2]
    return phrases or [text or ""]


def subtopic_text(skill_name: str, subtopic_name: str) -> str:
    return f"{skill_name}: {subtopic_name}"


def map_course(course: dict, subtopics: list) -> list:
    """
    course:    {"description", "covers": [{"skill", "level"}]}
    subtopics: [{"id", "skill", "level", "name"}] for the whole hierarchy
    returns:   [{"subtopic_id", "weight", "source", "similarity"}]
    """
    curated = {(c["skill"], c["level"]) for c in course.get("covers", [])}
    curated_skills = {skill for skill, _ in curated}

    candidates = [s for s in subtopics if s["skill"] in curated_skills]
    if not candidates:
        return []

    phrases = _phrases(course.get("description", "")) + [course.get("title", "")]
    sims = similarity_matrix(phrases, [subtopic_text(s["skill"], s["name"]) for s in candidates])
    best = sims.max(axis=0) if sims.size else np.zeros(len(candidates))
    limits = thresholds()

    results = []
    for subtopic, score in zip(candidates, best):
        score = float(score)
        in_curated = (subtopic["skill"], subtopic["level"]) in curated
        if in_curated:
            if score >= limits["medium"]:
                results.append({"subtopic_id": subtopic["id"], "weight": MENTIONED_WEIGHT,
                                "source": "curated+semantic", "similarity": round(score, 3)})
            else:
                results.append({"subtopic_id": subtopic["id"], "weight": BASE_WEIGHT,
                                "source": "curated", "similarity": round(score, 3)})
        elif score >= limits["strong"]:
            results.append({"subtopic_id": subtopic["id"], "weight": SEMANTIC_ONLY_WEIGHT,
                            "source": "semantic", "similarity": round(score, 3)})
    return results


def mapping_method() -> str:
    return backend_name()
