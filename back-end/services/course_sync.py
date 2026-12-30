"""
Automatic course catalogue updates.

run_sync():
  1. Fetch new courses from each online source (Microsoft Learn, Coursera).
  2. Skip ones already seen or already in the catalogue (same URL).
  3. AI mapping (ml/course_auto_mapper.py): skip irrelevant courses, infer
     which skills/levels each course covers, and score confidence.
  4. Confidence >= AUTO_PUBLISH_CONFIDENCE  -> published automatically
     (course added + concept coverage computed), so students get it in their
     Learning Pathway straight away.
     Otherwise -> "pending" for an admin to approve or reject.

The scheduler in main.py calls this every COURSE_SYNC_INTERVAL_HOURS (default 24).
"""

import logging
import os
import threading
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from ml.course_auto_mapper import infer_covers
from models.course import Course
from models.course_candidate import CourseCandidate, CourseSyncRun
from models.knowledge import Skill
from services.course_sources import SOURCES
from services.seed import all_subtopics, rebuild_course_coverage

log = logging.getLogger("course_sync")

AUTO_PUBLISH_CONFIDENCE = float(os.getenv("AUTO_PUBLISH_CONFIDENCE", "0.6"))


def publish(db: Session, cand: CourseCandidate, covers: list = None) -> Course:
    course = Course(title=cand.title[:255], provider=cand.provider, url=cand.url, level=cand.level,
                    duration=cand.duration, cost=cand.cost, evidence=cand.evidence,
                    description=cand.description, covers=covers or cand.proposed_covers)
    db.add(course)
    db.flush()
    rebuild_course_coverage(db, [course.id])
    cand.course_id = course.id
    return course


def process_items(db: Session, items: list, stats: dict) -> None:
    subtopics = all_subtopics(db)
    hierarchy = {s.name for s in db.query(Skill).all()}
    known_urls = {u for (u,) in db.query(Course.url).all()}
    seen = {(s, e) for s, e in db.query(CourseCandidate.source, CourseCandidate.external_id).all()}

    for item in items:
        stats["fetched"] += 1
        if (item["source"], item["external_id"]) in seen:
            stats["already_seen"] += 1
            continue
        if item["url"] in known_urls:
            stats["already_in_catalogue"] += 1
            continue

        result = infer_covers(item, subtopics, hierarchy)
        if not result["relevant"]:
            stats["irrelevant"] += 1
            continue

        cand = CourseCandidate(**item, proposed_covers=result["covers"], matched_concepts=result["matches"],
                               confidence=result["confidence"])
        db.add(cand)
        db.flush()
        seen.add((item["source"], item["external_id"]))

        if result["confidence"] >= AUTO_PUBLISH_CONFIDENCE:
            publish(db, cand)
            cand.status = "auto_published"
            known_urls.add(cand.url)
            stats["auto_published"] += 1
        else:
            cand.status = "pending"
            stats["pending"] += 1
        db.commit()


def run_sync(db: Session, trigger: str = "schedule", sources: list = None, fetchers: dict = None) -> dict:
    fetchers = fetchers or SOURCES
    run = CourseSyncRun(trigger=trigger, stats={})
    db.add(run)
    db.commit()

    stats = {"fetched": 0, "already_seen": 0, "already_in_catalogue": 0, "irrelevant": 0,
             "auto_published": 0, "pending": 0, "errors": {}}
    for name in sources or fetchers.keys():
        try:
            items = fetchers[name]()
            log.info("Fetched %d items from %s", len(items), name)
            process_items(db, items, stats)
        except Exception as error:  # one failing source must not stop the others
            db.rollback()
            stats["errors"][name] = str(error)[:300]
            log.warning("Course source %s failed: %s", name, error)

    run.stats = stats
    run.finished_at = datetime.now(timezone.utc)
    db.commit()
    return {"run_id": run.id, **stats}


def due_for_sync(db: Session, hours: float) -> bool:
    last = db.query(CourseSyncRun).order_by(CourseSyncRun.started_at.desc(), CourseSyncRun.id.desc()).first()
    if not last or not last.started_at:
        return True
    started = last.started_at if last.started_at.tzinfo else last.started_at.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc) - started >= timedelta(hours=hours)


_lock = threading.Lock()


def run_sync_safely(trigger: str = "schedule") -> dict:
    """Runs one sync with its own DB session; never two at the same time."""
    from database import SessionLocal

    if not _lock.acquire(blocking=False):
        return {"skipped": "A course update is already running."}
    db = SessionLocal()
    try:
        return run_sync(db, trigger=trigger)
    finally:
        db.close()
        _lock.release()


def is_running() -> bool:
    return _lock.locked()
