"""
Skill Gap Analysis routes.

POST /api/gap/analyze     - run the gap analysis for my target role and save the report
GET  /api/gap/latest      - most recent report for my current target role (or null)
GET  /api/gap/history     - coverage over time (all my reports)
GET  /api/gap/{report_id} - one saved report
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ml.gap_analyzer import analyze
from models.career import CareerRole
from models.report import GapReport
from models.user import User
from routers.auth import get_current_user, get_db
from services.knowledge_graph import load_graph
from services.user_context import resume_skill_names, target_role, user_answers

router = APIRouter(prefix="/api/gap", tags=["Skill Gap Analysis"])


class AnalyzeIn(BaseModel):
    role_slug: Optional[str] = None


def _out(report: GapReport) -> dict:
    data = dict(report.report)
    data["id"] = report.id
    data["created_at"] = report.created_at.isoformat() if report.created_at else None
    return data


def run_analysis(db: Session, user_id: int, role) -> GapReport:
    graph = load_graph(db)
    result = analyze(role, graph, user_answers(db, user_id), resume_skill_names(db, user_id))
    report = GapReport(user_id=user_id, role_id=role.id, coverage=result["summary"]["coverage"], report=result)
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


@router.post("/analyze")
def analyze_gap(body: AnalyzeIn = AnalyzeIn(), db: Session = Depends(get_db),
                current_user: User = Depends(get_current_user)):
    if body.role_slug:
        role = db.query(CareerRole).filter(CareerRole.slug == body.role_slug).first()
    else:
        role = target_role(db, current_user.id)
    if not role:
        raise HTTPException(status_code=400, detail="Select a target career role first.")
    return _out(run_analysis(db, current_user.id, role))


@router.get("/latest")
def latest(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    role = target_role(db, current_user.id)
    query = db.query(GapReport).filter(GapReport.user_id == current_user.id)
    if role:
        query = query.filter(GapReport.role_id == role.id)
    report = query.order_by(GapReport.created_at.desc(), GapReport.id.desc()).first()
    return _out(report) if report else None


@router.get("/history")
def history(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    reports = (db.query(GapReport).filter(GapReport.user_id == current_user.id)
               .order_by(GapReport.created_at.asc(), GapReport.id.asc()).all())
    return [{"id": r.id, "role": r.report.get("role", {}).get("name"), "coverage": r.coverage,
             "gap_count": r.report.get("summary", {}).get("gap_count"),
             "created_at": r.created_at.isoformat() if r.created_at else None} for r in reports]


@router.get("/{report_id}")
def get_report(report_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    report = db.query(GapReport).filter(GapReport.id == report_id, GapReport.user_id == current_user.id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    return _out(report)
