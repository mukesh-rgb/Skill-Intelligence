"""Importing this package registers every table with SQLAlchemy."""

from models.user import User  # noqa: F401
from models.resume import ResumeAnalysis  # noqa: F401
from models.knowledge import Skill, Topic, Subtopic, TopicPrerequisite  # noqa: F401
from models.career import CareerRole, RoleRequirement, UserTarget  # noqa: F401
from models.assessment import Assessment, AssessmentSnapshot  # noqa: F401
from models.course import Course, CourseCoverage, Enrollment  # noqa: F401
from models.report import GapReport  # noqa: F401
from models.admin import AdminUser  # noqa: F401
from models.course_candidate import CourseCandidate, CourseSyncRun  # noqa: F401
