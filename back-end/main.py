import asyncio
import logging
import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

import models  # noqa: E402,F401  (registers every table)
from database import Base, SessionLocal, engine  # noqa: E402
from routers.admin import router as admin_router  # noqa: E402
from routers.auth import router as auth_router  # noqa: E402
from routers.careers import router as careers_router  # noqa: E402
from routers.courses import router as courses_router  # noqa: E402
from routers.gap import router as gap_router  # noqa: E402
from routers.knowledge import router as knowledge_router  # noqa: E402
from routers.progress import router as progress_router  # noqa: E402
from routers.resume import router as resume_router  # noqa: E402
from services.course_sync import due_for_sync, run_sync_safely  # noqa: E402
from services.seed import seed_if_empty  # noqa: E402

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("startup")


AUTO_COURSE_SYNC = os.getenv("AUTO_COURSE_SYNC", "1") == "1"
COURSE_SYNC_INTERVAL_HOURS = float(os.getenv("COURSE_SYNC_INTERVAL_HOURS", "24"))


async def course_sync_scheduler():
    """Checks every hour and runs the automatic course update once per interval."""
    await asyncio.sleep(60)  # let the app finish starting first
    while True:
        db = SessionLocal()
        try:
            due = due_for_sync(db, COURSE_SYNC_INTERVAL_HOURS)
        except Exception as error:
            log.warning("Course sync check failed: %s", error)
            due = False
        finally:
            db.close()
        if due:
            log.info("Starting automatic course catalogue update")
            result = await asyncio.to_thread(run_sync_safely, "schedule")
            log.info("Course catalogue update finished: %s", result)
        await asyncio.sleep(3600)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create any missing tables (existing tables and data are left untouched)
    Base.metadata.create_all(bind=engine)

    # First start: load skills, roles and courses from /datasets
    db = SessionLocal()
    try:
        result = seed_if_empty(db)
        if result.get("seeded"):
            log.info("Seeded database from datasets: %s", result)
    finally:
        db.close()

    task = asyncio.create_task(course_sync_scheduler()) if AUTO_COURSE_SYNC else None
    yield
    if task:
        task.cancel()


app = FastAPI(
    title="Skill Intelligence System API",
    description="AI-Powered Personalized Skill Gap Analysis and Career-Oriented Learning Pathway System",
    version="1.0.0",
    lifespan=lifespan,
)

# Frontend communication (add your Vercel URL via ALLOWED_ORIGINS when deployed)
origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(resume_router)
app.include_router(knowledge_router)
app.include_router(careers_router)
app.include_router(gap_router)
app.include_router(courses_router)
app.include_router(progress_router)
app.include_router(admin_router)


@app.get("/")
def home():
    return {
        "message": "Skill Intelligence System Backend is running!",
        "status": "success"
    }


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "application": "Skill Intelligence System",
        "backend": "FastAPI"
    }
