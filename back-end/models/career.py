"""Career roles and their skill requirements, plus each user's selected target role."""

from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from database import Base

IMPORTANCE_WEIGHTS = {"core": 1.0, "important": 0.7, "optional": 0.4}


class CareerRole(Base):
    __tablename__ = "career_roles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), unique=True, nullable=False)
    slug = Column(String(120), unique=True, nullable=False, index=True)
    description = Column(Text, nullable=True)
    # O*NET occupation references and ESCO lookup label
    onet = Column(JSON, nullable=True)
    esco = Column(JSON, nullable=True)

    requirements = relationship(
        "RoleRequirement", back_populates="role", cascade="all, delete-orphan"
    )


class RoleRequirement(Base):
    __tablename__ = "role_requirements"
    __table_args__ = (UniqueConstraint("role_id", "skill_id", name="uq_role_skill"),)

    id = Column(Integer, primary_key=True)
    role_id = Column(Integer, ForeignKey("career_roles.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_id = Column(Integer, ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    importance = Column(String(20), nullable=False, default="important")  # core/important/optional
    target_level = Column(String(20), nullable=False, default="Fundamentals")

    role = relationship("CareerRole", back_populates="requirements")
    skill = relationship("Skill")


class UserTarget(Base):
    __tablename__ = "user_targets"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    role_id = Column(Integer, ForeignKey("career_roles.id", ondelete="CASCADE"), nullable=False)
    selected_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    role = relationship("CareerRole")
