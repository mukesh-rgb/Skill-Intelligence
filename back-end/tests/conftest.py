"""
Test setup: runs the real FastAPI app against a temporary SQLite database,
so tests never touch your Supabase data.
"""

import os
import sys
import tempfile
from pathlib import Path

import pytest

_db_file = Path(tempfile.gettempdir()) / "skill_intelligence_test.db"
if _db_file.exists():
    _db_file.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{_db_file}"
os.environ["JWT_SECRET_KEY"] = "test-secret-key-for-automated-tests-only"
os.environ.setdefault("DISABLE_SENTENCE_TRANSFORMERS", "1")  # fast, deterministic TF-IDF backend
os.environ["AUTO_COURSE_SYNC"] = "0"  # no network calls during tests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient  # noqa: E402

from main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


def _register_and_login(client, email):
    client.post("/api/auth/register", json={"full_name": "Test Student", "email": email, "password": "Test@12345"})
    token = client.post("/api/auth/login", json={"email": email, "password": "Test@12345"}).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="session")
def auth(client):
    return _register_and_login(client, "student@example.com")


@pytest.fixture(scope="session")
def other_auth(client):
    return _register_and_login(client, "other@example.com")
