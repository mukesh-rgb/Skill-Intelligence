"""Course catalogue, course-to-subtopic coverage, and user enrolments."""

from sqlalchemy import (JSON, Column, DateTime, Float, ForeignKey, Integer, String, Text,
                        UniqueConstraint)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from database import Base


class Course(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    provider = Column(String(200), nullable=False)
    url = Column(String(500), unique=True, nullable=False)
    level = Column(String(20), nullable=False, default="Beginner")
    duration = Column(String(20), nullable=False, default="medium")   # short/medium/long
    cost = Column(String(20), nullable=False, default="free")         # free/freemium/paid
    evidence = Column(String(20), nullable=False, default="platform") # quality evidence type
    description = Column(Text, nullable=False, default="")
    covers = Column(JSON, nullable=False, default=list)               # [{skill, level}] curated

    coverage = relationship("CourseCoverage", cascade="all, delete-orphan", back_populates="course")


class CourseCoverage(Base):
    """How strongly a course covers one subtopic (0-1), and how that was decided."""

    __tablename__ = "course_coverage"
    __table_args__ = (UniqueConstraint("course_id", "subtopic_id", name="uq_course_subtopic"),)

    id = Column(Integer, primary_key=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    subtopic_id = Column(Integer, ForeignKey("subtopics.id", ondelete="CASCADE"), nullable=False, index=True)
    weight = Column(Float, nullable=False)
    source = Column(String(30), nullable=False)        # curated / curated+semantic / semantic
    similarity = Column(Float, nullable=True)

    course = relationship("Course", back_populates="coverage")


class Enrollment(Base):
    __tablename__ = "enrollments"
    __table_args__ = (UniqueConstraint("user_id", "course_id", name="uq_enrollment"),)

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False)
    status = Column(String(20), nullable=False, default="planned")  # planned/in_progress/completed
    progress = Column(Integer, nullable=False, default=0)          # 0-100, self-reported
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    completed_at = Column(DateTime(timezone=True), nullable=True)

    course = relationship("Course")
