"""End-to-end API tests for every module. Run with:  python -m pytest -q"""

import io

import fitz
from docx import Document


# ---------- helpers ----------
def skill_by_name(client, auth, name):
    return next(s for s in client.get("/api/skills", headers=auth).json() if s["name"] == name)


def subtopic_ids(skill, level):
    topic = next(t for t in skill["topics"] if t["level"] == level)
    return [st["id"] for st in topic["subtopics"]]


# ---------- auth ----------
def test_health(client):
    assert client.get("/api/health").json()["status"] == "healthy"


def test_login_wrong_password_rejected(client, auth):
    r = client.post("/api/auth/login", json={"email": "student@example.com", "password": "wrong-password"})
    assert r.status_code == 401


def test_protected_routes_need_token(client):
    for path in ["/api/auth/me", "/api/skills", "/api/assessment", "/api/roles", "/api/gap/latest", "/api/progress"]:
        assert client.get(path).status_code == 401, path


def test_me_returns_user(client, auth):
    me = client.get("/api/auth/me", headers=auth).json()
    assert me["email"] == "student@example.com"
    assert "hashed_password" not in me


# ---------- resume ----------
def test_resume_pdf_and_docx(client, auth):
    pdf = fitz.open()
    pdf.new_page().insert_text((50, 72), "SKILLS\nPython, SQL, Power BI, MS Excel\nI excel at teamwork.", fontsize=11)
    r = client.post("/api/resume/upload", headers=auth, files={"file": ("cv.pdf", pdf.tobytes())})
    assert r.status_code == 200
    names = {s["name"] for s in r.json()["skills"]["skills"]}
    assert {"Python", "SQL", "Power BI", "Microsoft Excel"} <= names

    doc = Document()
    doc.add_paragraph("Technical skills summary for a data analyst candidate")
    doc.add_table(rows=1, cols=1).cell(0, 0).text = "Tableau, Statistics, Pandas"
    buf = io.BytesIO()
    doc.save(buf)
    r = client.post("/api/resume/upload", headers=auth, files={"file": ("cv.docx", buf.getvalue())})
    assert r.status_code == 200
    assert client.get("/api/resume/latest", headers=auth).json()["filename"] == "cv.docx"


def test_resume_rejects_bad_files(client, auth):
    assert client.post("/api/resume/upload", headers=auth, files={"file": ("a.txt", b"hello")}).status_code == 400
    assert client.post("/api/resume/upload", headers=auth, files={"file": ("a.pdf", b"not a pdf" * 20)}).status_code == 400


def test_resume_is_private(client, other_auth):
    assert client.get("/api/resume/latest", headers=other_auth).json() is None


# ---------- hierarchy & assessment ----------
def test_hierarchy_shape(client, auth):
    skills = client.get("/api/skills", headers=auth).json()
    assert len(skills) >= 30
    python = next(s for s in skills if s["name"] == "Python")
    assert [t["level"] for t in python["topics"]] == ["Fundamentals", "Intermediate", "Advanced"]
    pandas = next(s for s in skills if s["name"] == "Pandas")
    assert {"skill": "Python", "level": "Fundamentals"} in pandas["prerequisites"]


def test_assessment_and_provisional_level(client, auth):
    sql = skill_by_name(client, auth, "SQL")
    answers = {i: "known" for i in subtopic_ids(sql, "Fundamentals")}
    r = client.put("/api/assessment", headers=auth, json={"answers": answers})
    assert r.status_code == 200
    level = next(s for s in r.json()["summary"] if s["skill"] == "SQL")
    assert level["level"] == "Fundamentals"
    assert level["basis"] == "self-reported"

    # invalid status is rejected
    bad = client.put("/api/assessment", headers=auth, json={"answers": {answers.__iter__().__next__(): "expert"}})
    assert bad.status_code == 400


def test_prerequisite_warning(client, auth):
    python = skill_by_name(client, auth, "Python")
    body = {i: "not_learned" for i in subtopic_ids(python, "Fundamentals")}
    body.update({i: "known" for i in subtopic_ids(python, "Advanced")})
    summary = client.put("/api/assessment", headers=auth, json={"answers": body}).json()["summary"]
    py = next(s for s in summary if s["skill"] == "Python")
    assert py["warnings"], "claiming Advanced without Fundamentals should be flagged"
    assert py["confidence"] in ("Low", "Medium")
    # reset Python answers
    client.put("/api/assessment", headers=auth, json={"answers": {i: None for i in body}})


def test_snapshots_and_compare(client, auth):
    snap = client.post("/api/assessment/snapshots", headers=auth, json={}).json()
    excel = skill_by_name(client, auth, "Microsoft Excel")
    client.put("/api/assessment", headers=auth, json={"answers": {i: "known" for i in subtopic_ids(excel, "Fundamentals")}})
    cmp = client.get(f"/api/assessment/compare?before={snap['id']}&after=current", headers=auth).json()
    assert cmp["improved"] >= 1
    assert any(s["skill"] == "Microsoft Excel" and s["change"] > 0 for s in cmp["skills"])


# ---------- roles & gap analysis ----------
def test_roles_and_target(client, auth):
    roles = client.get("/api/roles", headers=auth).json()
    assert len(roles) == 8
    da = next(r for r in roles if r["slug"] == "data-analyst")
    assert da["onet"][0]["code"] == "15-2051.01"
    assert client.put("/api/target", headers=auth, json={"role_slug": "nope"}).status_code == 404
    assert client.put("/api/target", headers=auth, json={"role_slug": "data-analyst"}).json()["role"]["slug"] == "data-analyst"


def test_gap_analysis(client, auth):
    report = client.post("/api/gap/analyze", headers=auth, json={}).json()
    s = report["summary"]
    assert 0 <= s["coverage"] <= 1
    assert s["met"] >= len(subtopic_ids(skill_by_name(client, auth, "SQL"), "Fundamentals"))
    assert report["gaps"] and report["gaps"][0]["priority"] == 100
    assert all(g["tier"] in ("High", "Medium", "Low") for g in report["gaps"])
    # known SQL fundamentals must not appear as gaps
    sql_fund = set(subtopic_ids(skill_by_name(client, auth, "SQL"), "Fundamentals"))
    assert not sql_fund & {g["subtopic_id"] for g in report["gaps"]}
    # learning order respects prerequisites: Fundamentals before Intermediate of the same skill
    order = [(o["skill"], o["level"]) for o in report["learning_order"]]
    for skill, level in order:
        if level == "Intermediate" and (skill, "Fundamentals") in order:
            assert order.index((skill, "Fundamentals")) < order.index((skill, level))
    assert "not a judgement of job readiness" in report["disclaimer"]
    assert client.get("/api/gap/latest", headers=auth).json()["id"] == report["id"]


def test_gap_requires_target(client, other_auth):
    assert client.post("/api/gap/analyze", headers=other_auth, json={}).status_code == 400


# ---------- pathway & progress ----------
def test_pathway_only_relevant_courses(client, auth):
    data = client.get("/api/pathway", headers=auth).json()
    report = client.get("/api/gap/latest", headers=auth).json()
    gap_ids = {g["subtopic_id"] for g in report["gaps"]}
    assert data["pathway"], "expected at least one recommended course"
    for course in data["pathway"] + data["ranked"]:
        assert course["covers"], "every recommendation must cover a gap"
        assert {c["subtopic_id"] for c in course["covers"]} <= gap_ids
        assert course["why"]
    assert 0 < data["coverage_of_gaps"] <= 1


def test_enrollment_progress_and_reassess(client, auth):
    course = client.get("/api/pathway", headers=auth).json()["pathway"][0]
    e = client.post("/api/enrollments", headers=auth, json={"course_id": course["course_id"]}).json()
    assert e["status"] == "planned"
    e = client.patch(f"/api/enrollments/{e['id']}", headers=auth, json={"progress": 50}).json()
    assert e["status"] == "in_progress"
    e = client.patch(f"/api/enrollments/{e['id']}", headers=auth, json={"status": "completed"}).json()
    assert e["progress"] == 100 and e["completed_at"]
    progress = client.get("/api/progress", headers=auth).json()
    assert progress["counts"]["completed"] == 1
    assert progress["to_reassess"], "completed course should suggest concepts to reassess"
    overview = client.get("/api/overview", headers=auth).json()
    assert overview["learning"]["completed"] == 1 and overview["target"]["slug"] == "data-analyst"


# ---------- admin ----------
def test_admin_requires_permission_then_works(client, auth):
    assert client.get("/api/admin/stats", headers=auth).status_code == 403

    from database import SessionLocal
    from models.admin import AdminUser
    from models.user import User
    db = SessionLocal()
    user = db.query(User).filter(User.email == "student@example.com").first()
    db.add(AdminUser(user_id=user.id))
    db.commit()
    db.close()

    stats = client.get("/api/admin/stats", headers=auth).json()
    assert stats["skills"] >= 30 and stats["courses"] >= 50

    # add a skill, a concept, a course that covers it, and check the AI mapping linked them
    skill = client.post("/api/admin/skills", headers=auth, json={"name": "Rust Test Skill", "category": "Programming Languages"}).json()
    tree = client.get("/api/admin/hierarchy", headers=auth).json()
    node = next(s for s in tree if s["id"] == skill["id"])
    fund = next(t for t in node["topics"] if t["level"] == "Fundamentals")
    client.post(f"/api/admin/topics/{fund['id']}/subtopics", headers=auth, json={"name": "Ownership and Borrowing"})
    course = client.post("/api/admin/courses", headers=auth, json={
        "title": "Test Rust Course", "provider": "Test", "url": "https://example.com/rust-test",
        "level": "Beginner", "duration": "short", "cost": "free", "evidence": "community",
        "description": "Learn ownership and borrowing in Rust.",
        "covers": [{"skill": "Rust Test Skill", "level": "Fundamentals"}]}).json()
    assert course["coverage_links"] >= 1

    # sync never duplicates
    again = client.post("/api/admin/sync", headers=auth).json()
    assert again["skills_added"] == 0 and again["courses_added"] == 0

    assert client.delete(f"/api/admin/courses/{course['id']}", headers=auth).status_code == 200
    assert client.delete(f"/api/admin/skills/{skill['id']}", headers=auth).status_code == 200
