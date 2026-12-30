"""Automatic course updates, tested with fake catalogue data (no network)."""

from database import SessionLocal
from models.course import Course, CourseCoverage
from models.course_candidate import CourseCandidate
from services.course_sources import normalise_coursera, normalise_microsoft
from services.course_sync import run_sync

MS_ITEM = {
    "uid": "learn.test.sql-analytics", "title": "Analyze data with SQL window functions",
    "summary": "Write SQL queries with window functions such as ROW_NUMBER, RANK and LAG, "
               "use common table expressions, subqueries and CASE expressions to analyze data.",
    "levels": ["intermediate"], "roles": ["data-analyst"], "products": ["azure-sql-database"],
    "duration_in_minutes": 180, "url": "https://learn.microsoft.com/en-us/training/paths/test-sql/?WT.mc_id=api_CatalogApi",
}
COURSERA_ITEMS = [
    {"id": "abc1", "slug": "italian-cooking", "name": "Italian Cooking Basics",
     "description": "Learn to make fresh pasta and tomato sauce at home.", "workload": "2 hours/week for 4 weeks"},
    {"id": "abc2", "slug": "intro-data-thinking", "name": "Thinking with Data",
     "description": "A gentle introduction to working with data and a little Python for beginners.",
     "workload": "3 hours"},
]


def fake_fetchers():
    return {
        "microsoft_learn": lambda: [normalise_microsoft(MS_ITEM)],
        "coursera": lambda: [normalise_coursera(i) for i in COURSERA_ITEMS],
        "broken": lambda: (_ for _ in ()).throw(RuntimeError("network down")),
    }


def test_normalisers():
    ms = normalise_microsoft(MS_ITEM)
    assert ms["url"] == "https://learn.microsoft.com/en-us/training/paths/test-sql/"
    assert ms["level"] == "Intermediate" and ms["duration"] == "short" and ms["evidence"] == "official"
    co = normalise_coursera(COURSERA_ITEMS[0])
    assert co["url"] == "https://www.coursera.org/learn/italian-cooking" and co["cost"] == "freemium"


def test_sync_publishes_skips_and_queues(client):
    db = SessionLocal()
    try:
        before = db.query(Course).count()
        stats = run_sync(db, trigger="manual", fetchers=fake_fetchers())
        assert stats["fetched"] == 3
        assert stats["irrelevant"] == 1                     # cooking course skipped
        assert stats["auto_published"] + stats["pending"] == 2
        assert "broken" in stats["errors"]                  # one bad source doesn't stop the others

        sql = db.query(CourseCandidate).filter(CourseCandidate.external_id == "learn.test.sql-analytics").one()
        assert sql.status == "auto_published"
        assert {"skill": "SQL", "level": "Intermediate"} in sql.proposed_covers
        assert db.query(CourseCoverage).filter(CourseCoverage.course_id == sql.course_id).count() > 0
        assert db.query(Course).count() == before + 1 + (1 if stats["auto_published"] == 2 else 0)

        again = run_sync(db, trigger="manual", fetchers=fake_fetchers())
        assert again["already_seen"] == 2 and again["auto_published"] == 0
    finally:
        db.close()


def test_admin_review_queue(client, auth):
    # the admin test in test_api.py grants admin to this user; grant here too in case of order
    from models.admin import AdminUser
    from models.user import User
    db = SessionLocal()
    user = db.query(User).filter(User.email == "student@example.com").first()
    if not db.query(AdminUser).filter(AdminUser.user_id == user.id).first():
        db.add(AdminUser(user_id=user.id))
        db.commit()
    pending = db.query(CourseCandidate).filter(CourseCandidate.status == "pending").first()
    db.close()

    status = client.get("/api/admin/course-sync", headers=auth).json()
    assert status["counts"]["auto_published"] >= 1 and status["runs"]

    if pending:
        listed = client.get("/api/admin/candidates?status=pending", headers=auth).json()
        assert any(c["id"] == pending.id for c in listed)
        r = client.post(f"/api/admin/candidates/{pending.id}/approve", headers=auth,
                        json={"covers": [{"skill": "Python", "level": "Fundamentals"}]})
        assert r.status_code == 200 and r.json()["coverage_links"] > 0
        assert client.post(f"/api/admin/candidates/{pending.id}/approve", headers=auth).status_code == 400

    published = client.get("/api/admin/candidates?status=auto_published", headers=auth).json()
    r = client.post(f"/api/admin/candidates/{published[0]['id']}/reject", headers=auth)
    assert r.status_code == 200
    assert client.get("/api/admin/candidates?status=rejected", headers=auth).json()
