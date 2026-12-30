"""
Courses discovered automatically from online catalogues.

status:
  auto_published - AI was confident; the course was added to the catalogue automatically
  pending        - AI was unsure; waits for an admin to approve or reject
  approved       - an admin approved it (it was added to the catalogue)
  rejected       - an admin rejected it, or it matched nothing relevant
"""

from sqlalchemy import JSON, Column, DateTime, Float, Integer, String, Text, UniqueConstraint
from sqlalchemy.sql import func

from database import Base


class CourseCandidate(Base):
    __tablename__ = "course_candidates"
    __table_args__ = (UniqueConstraint("source", "external_id", name="uq_candidate_source_id"),)

    id = Column(Integer, primary_key=True)
    source = Column(String(40), nullable=False)          # microsoft_learn / coursera
    external_id = Column(String(255), nullable=False)
    title = Column(String(255), nullable=False)
    provider = Column(String(200), nullable=False)
    url = Column(String(500), nullable=False)
    level = Column(String(20), nullable=False, default="Beginner")
    duration = Column(String(20), nullable=False, default="medium")
    cost = Column(String(20), nullable=False, default="free")
    evidence = Column(String(20), nullable=False, default="platform")
    description = Column(Text, nullable=False, default="")
    proposed_covers = Column(JSON, nullable=False, default=list)   # [{skill, level}]
    matched_concepts = Column(JSON, nullable=False, default=list)  # [{skill, level, subtopic, similarity}]
    confidence = Column(Float, nullable=False, default=0.0)
    status = Column(String(20), nullable=False, default="pending")
    course_id = Column(Integer, nullable=True)                     # set once published
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    reviewed_at = Column(DateTime(timezone=True), nullable=True)


class CourseSyncRun(Base):
    """One automatic catalogue update run (for the admin dashboard)."""

    __tablename__ = "course_sync_runs"

    id = Column(Integer, primary_key=True)
    started_at = Column(DateTime(timezone=True), server_default=func.now())
    finished_at = Column(DateTime(timezone=True), nullable=True)
    trigger = Column(String(20), nullable=False, default="schedule")  # schedule / manual
    stats = Column(JSON, nullable=False, default=dict)
    error = Column(Text, nullable=True)
