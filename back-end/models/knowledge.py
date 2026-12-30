"""
Knowledge hierarchy: Skill -> Topic (competency level) -> Subtopic.

- Topic.level is one of Fundamentals / Intermediate / Advanced.
- Subtopic has difficulty and importance on a 1-5 scale.
- TopicPrerequisite links a topic to the topics that should be learned first
  (the previous level of the same skill, plus cross-skill prerequisites such as
  "Pandas Fundamentals requires Python Fundamentals").
"""

from sqlalchemy import Column, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship

from database import Base

LEVELS = ["Fundamentals", "Intermediate", "Advanced"]


class Skill(Base):
    __tablename__ = "skills"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), unique=True, nullable=False, index=True)
    category = Column(String(80), nullable=False, default="Other")
    description = Column(Text, nullable=True)

    topics = relationship(
        "Topic", back_populates="skill", cascade="all, delete-orphan",
        order_by="Topic.order"
    )


class Topic(Base):
    __tablename__ = "topics"
    __table_args__ = (UniqueConstraint("skill_id", "level", name="uq_topic_skill_level"),)

    id = Column(Integer, primary_key=True, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(120), nullable=False)
    level = Column(String(20), nullable=False)
    order = Column(Integer, nullable=False, default=0)

    skill = relationship("Skill", back_populates="topics")
    subtopics = relationship(
        "Subtopic", back_populates="topic", cascade="all, delete-orphan",
        order_by="Subtopic.order"
    )


class Subtopic(Base):
    __tablename__ = "subtopics"
    __table_args__ = (UniqueConstraint("topic_id", "name", name="uq_subtopic_topic_name"),)

    id = Column(Integer, primary_key=True, index=True)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    difficulty = Column(Integer, nullable=False, default=3)
    importance = Column(Integer, nullable=False, default=3)
    order = Column(Integer, nullable=False, default=0)

    topic = relationship("Topic", back_populates="subtopics")


class TopicPrerequisite(Base):
    __tablename__ = "topic_prerequisites"
    __table_args__ = (UniqueConstraint("topic_id", "prerequisite_topic_id", name="uq_topic_prereq"),)

    id = Column(Integer, primary_key=True)
    topic_id = Column(Integer, ForeignKey("topics.id", ondelete="CASCADE"), nullable=False, index=True)
    prerequisite_topic_id = Column(Integer, ForeignKey("topics.id", ondelete="CASCADE"), nullable=False)
