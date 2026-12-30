"""
Resume text extraction.

Turns an uploaded PDF or DOCX file (raw bytes) into clean plain text.
The NLP skill extractor (next step) works on this text.

- PDF  -> PyMuPDF (imported as `fitz`)
- DOCX -> python-docx (paragraphs + tables)
"""

import io
import re

# Optional imports: if a library is missing, the backend still starts
# and only resume upload reports a clear error.
try:
    import fitz  # PyMuPDF
except ImportError:
    fitz = None

try:
    from docx import Document
except ImportError:
    Document = None

ALLOWED_EXTENSIONS = {".pdf", ".docx"}
MAX_FILE_SIZE_MB = 5
MAX_FILE_SIZE = MAX_FILE_SIZE_MB * 1024 * 1024


class ResumeParseError(Exception):
    """Raised when a file can't be read as a resume."""


def get_extension(filename: str) -> str:
    filename = (filename or "").lower().strip()
    dot = filename.rfind(".")
    return filename[dot:] if dot != -1 else ""


def validate_file(filename: str, content: bytes) -> str:
    """Checks extension, size and real file signature. Returns the extension."""
    ext = get_extension(filename)

    if ext not in ALLOWED_EXTENSIONS:
        raise ResumeParseError("Only PDF and DOCX files are allowed.")

    if not content:
        raise ResumeParseError("The uploaded file is empty.")

    if len(content) > MAX_FILE_SIZE:
        raise ResumeParseError(
            f"File is too large. Maximum size is {MAX_FILE_SIZE_MB} MB."
        )

    # Check the file's real signature, not just its name
    if ext == ".pdf" and not content.startswith(b"%PDF"):
        raise ResumeParseError("This file is not a valid PDF.")

    if ext == ".docx" and not content.startswith(b"PK"):
        raise ResumeParseError("This file is not a valid DOCX.")

    return ext


def extract_pdf_text(content: bytes) -> str:
    if fitz is None:
        raise ResumeParseError("PDF support is not installed on the server (pymupdf).")
    try:
        with fitz.open(stream=content, filetype="pdf") as pdf:
            if pdf.needs_pass:
                raise ResumeParseError("Password-protected PDFs are not supported.")
            return "\n".join(page.get_text("text") for page in pdf)
    except ResumeParseError:
        raise
    except Exception:
        raise ResumeParseError("Could not read this PDF file.")


def extract_docx_text(content: bytes) -> str:
    if Document is None:
        raise ResumeParseError("DOCX support is not installed on the server (python-docx).")
    try:
        document = Document(io.BytesIO(content))
    except Exception:
        raise ResumeParseError("Could not read this DOCX file.")

    lines = [p.text for p in document.paragraphs]

    # Many resumes put skills inside tables
    for table in document.tables:
        for row in table.rows:
            for cell in row.cells:
                lines.append(cell.text)

    return "\n".join(lines)


def clean_text(text: str) -> str:
    text = text.replace("\x00", " ")
    text = re.sub(r"[ \t ]+", " ", text)      # collapse spaces
    text = re.sub(r"\n\s*\n+", "\n", text)        # remove blank lines
    return text.strip()


def extract_resume_text(filename: str, content: bytes) -> dict:
    """Validates and extracts text. Returns text plus basic stats."""
    ext = validate_file(filename, content)

    raw = extract_pdf_text(content) if ext == ".pdf" else extract_docx_text(content)
    text = clean_text(raw)

    if len(text) < 50:
        raise ResumeParseError(
            "Very little text was found. If this is a scanned/image PDF, "
            "please upload a text-based PDF or DOCX."
        )

    return {
        "file_type": ext.lstrip("."),
        "text": text,
        "character_count": len(text),
        "word_count": len(text.split()),
    }
