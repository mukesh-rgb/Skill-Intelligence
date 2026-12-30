"""
Self-reported knowledge assessment.

Assessment: the user's current answer for one subtopic
  status = "known" | "not_learned" | "unsure"   (all SELF-REPORTED)

AssessmentSnapshot: a saved copy of all answers at a point in time, used to
compare an earlier assessment with a later reassessment.
"""

from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.sql import func

from database import Base

STATUSES = ("known", "not_learned", "unsure")


class Assessment(Base):
    __tablename__ = "assessments"
    __table_args__ = (UniqueConstraint("user_id", "subtopic_id", name="uq_assessment_user_subtopic"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    subtopic_id = Column(Integer, ForeignKey("subtopics.id", ondelete="CASCADE"), nullable=False)
    status = Column(String(20), nullable=False)
    source = Column(String(30), nullable=False, default="self-reported")
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class AssessmentSnapshot(Base):
    __tablename__ = "assessment_snapshots"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    label = Column(String(120), nullable=True)
    answers = Column(JSON, nullable=False)   # {subtopic_id: status}
    summary = Column(JSON, nullable=False)   # per-skill provisional levels at that time
    created_at = Column(DateTime(timezone=True), server_default=func.now())
