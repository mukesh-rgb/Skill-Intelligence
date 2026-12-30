"""
ML evaluation for the project report.

1. Resume skill extraction: precision / recall / F1 on a hand-labelled
   evaluation set (datasets/evaluation/resume_skill_eval.json), comparing
   - rule-based only (spaCy PhraseMatcher + taxonomy)
   - full pipeline (rule-based + semantic matching)
2. Course-to-subtopic mapping: how many subtopics have course coverage and how
   coverage links were decided (curated / curated+semantic / semantic).

Run from the back-end folder (venv active):
    python evaluation/evaluate_ml.py
Results are also saved to datasets/evaluation/results.json
"""

import json
import os
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

ROOT = Path(__file__).resolve().parent.parent.parent
EVAL_FILE = ROOT / "datasets" / "evaluation" / "resume_skill_eval.json"
RESULTS_FILE = ROOT / "datasets" / "evaluation" / "results.json"


def prf(predicted: set, expected: set) -> dict:
    tp = len(predicted & expected)
    precision = tp / len(predicted) if predicted else 0.0
    recall = tp / len(expected) if expected else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {"tp": tp, "fp": len(predicted - expected), "fn": len(expected - predicted),
            "precision": precision, "recall": recall, "f1": f1}


def evaluate_extraction() -> dict:
    import ml.skill_extractor as extractor
    from ml.embeddings import backend_name

    samples = json.load(open(EVAL_FILE, encoding="utf-8"))["samples"]
    results = {}
    for mode in ("rule_based", "full_pipeline"):
        if mode == "rule_based":
            original = extractor.semantic_match
            extractor.semantic_match = lambda items: {}
        totals = Counter()
        per_sample = []
        for s in samples:
            out = extractor.extract_skills(s["text"])
            predicted = {k["name"] for k in out["skills"] if not k["category"].startswith("Other")}
            expected = set(s["expected"])
            m = prf(predicted, expected)
            totals.update({"tp": m["tp"], "fp": m["fp"], "fn": m["fn"]})
            per_sample.append({"id": s["id"], **{k: round(v, 3) if isinstance(v, float) else v for k, v in m.items()},
                               "missed": sorted(expected - predicted), "extra": sorted(predicted - expected)})
        if mode == "rule_based":
            extractor.semantic_match = original
        p = totals["tp"] / (totals["tp"] + totals["fp"]) if totals["tp"] + totals["fp"] else 0
        r = totals["tp"] / (totals["tp"] + totals["fn"]) if totals["tp"] + totals["fn"] else 0
        f = 2 * p * r / (p + r) if p + r else 0
        results[mode] = {"micro_precision": round(p, 3), "micro_recall": round(r, 3), "micro_f1": round(f, 3),
                         "samples": per_sample}
    results["similarity_backend"] = backend_name()
    return results


def evaluate_course_mapping() -> dict:
    os.environ.setdefault("DATABASE_URL", "sqlite:///./_eval_tmp.db")
    os.environ.setdefault("JWT_SECRET_KEY", "evaluation-only-secret-key-not-used")
    import models  # noqa: F401
    from database import Base, SessionLocal, engine
    from models.course import CourseCoverage
    from models.knowledge import Subtopic
    from services.seed import seed_if_empty

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_if_empty(db)
        links = db.query(CourseCoverage).all()
        total_subtopics = db.query(Subtopic).count()
        covered = {l.subtopic_id for l in links}
        sources = Counter(l.source for l in links)
        return {"subtopics": total_subtopics, "subtopics_with_courses": len(covered),
                "subtopic_coverage": round(len(covered) / total_subtopics, 3) if total_subtopics else 0,
                "links": len(links), "links_by_source": dict(sources)}
    finally:
        db.close()


def main():
    extraction = evaluate_extraction()
    print("\n=== Resume skill extraction (similarity backend: %s) ===" % extraction["similarity_backend"])
    for mode in ("rule_based", "full_pipeline"):
        r = extraction[mode]
        print(f"{mode:14s} precision={r['micro_precision']:.3f} recall={r['micro_recall']:.3f} F1={r['micro_f1']:.3f}")
    for s in extraction["full_pipeline"]["samples"]:
        if s["missed"] or s["extra"]:
            print(f"  {s['id']}: missed={s['missed']} extra={s['extra']}")

    mapping = None
    if os.getenv("DATABASE_URL", "").startswith("sqlite") or "--with-db" in sys.argv:
        mapping = evaluate_course_mapping()
        print("\n=== Course-to-subtopic mapping ===")
        print(json.dumps(mapping, indent=2))
    else:
        print("\n(Course mapping check skipped: pass --with-db to run it against your configured database.)")

    RESULTS_FILE.write_text(json.dumps({"extraction": extraction, "course_mapping": mapping}, indent=2))
    print(f"\nSaved results to {RESULTS_FILE}")


if __name__ == "__main__":
    main()
