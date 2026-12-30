from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, JSON
from sqlalchemy.sql import func

from database import Base


class ResumeAnalysis(Base):
    """One row per resume upload. The latest row is the user's current resume."""

    __tablename__ = "resume_analyses"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    filename = Column(String(255), nullable=False)
    file_type = Column(String(10), nullable=False)

    word_count = Column(Integer, nullable=False)
    character_count = Column(Integer, nullable=False)

    extracted_text = Column(Text, nullable=False)

    # Full NLP result: skills list, categories, method, taxonomy version
    skills = Column(JSON, nullable=False)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
