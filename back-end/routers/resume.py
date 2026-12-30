"""
Resume Intelligence routes (all require login).

POST /api/resume/upload  - upload a PDF/DOCX, extract text + skills, save to DB
GET  /api/resume/latest  - the user's most recent saved analysis (or null)
"""

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from ml.skill_extractor import extract_skills
from models.resume import ResumeAnalysis
from models.user import User
from routers.auth import get_current_user, get_db
from services.resume_parser import (
    MAX_FILE_SIZE,
    ResumeParseError,
    extract_resume_text,
)

router = APIRouter(
    prefix="/api/resume",
    tags=["Resume Intelligence"]
)


def to_response(record: ResumeAnalysis) -> dict:
    return {
        "id": record.id,
        "filename": record.filename,
        "file_type": record.file_type,
        "character_count": record.character_count,
        "word_count": record.word_count,
        "text": record.extracted_text,
        "skills": record.skills,
        "created_at": record.created_at.isoformat() if record.created_at else None,
    }


@router.post("/upload")
async def upload_resume(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Read at most 1 byte over the limit so huge files are rejected cheaply
    content = await file.read(MAX_FILE_SIZE + 1)

    try:
        result = extract_resume_text(file.filename, content)
    except ResumeParseError as error:
        raise HTTPException(status_code=400, detail=str(error))

    skill_result = extract_skills(result["text"])

    record = ResumeAnalysis(
        user_id=current_user.id,
        filename=file.filename[:255],
        file_type=result["file_type"],
        word_count=result["word_count"],
        character_count=result["character_count"],
        extracted_text=result["text"],
        skills=skill_result,
    )

    try:
        db.add(record)
        db.commit()
        db.refresh(record)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Resume was analyzed but could not be saved."
        )

    return to_response(record)


@router.get("/latest")
def latest_resume(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(ResumeAnalysis)
        .filter(ResumeAnalysis.user_id == current_user.id)
        .order_by(ResumeAnalysis.created_at.desc(), ResumeAnalysis.id.desc())
        .first()
    )

    return to_response(record) if record else None
