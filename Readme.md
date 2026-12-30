# AI-Powered Personalized Skill Gap Analysis and Career-Oriented Learning Pathway System

A full-stack AI/ML web application that helps students:

1. Upload a resume and **extract technical skills with NLP**.
2. **Self-assess** their knowledge on a Skill → Topic → Subtopic hierarchy.
3. Choose a **target tech career role** (linked to O*NET occupations).
4. Get a **prioritised, prerequisite-aware skill gap report**.
5. Receive a **personalised course pathway** with an explanation for every course.
6. **Track progress, reassess, and compare** their knowledge over time.
7. Let **admins/experts** maintain skills, roles and courses.

> The system works with **self-reported** knowledge. It does not decide whether someone is job-ready,
> and completing a course is not treated as verified proficiency.

---

## 1. Architecture

```
Next.js (React, Tailwind, Lucide)  ──HTTP/JSON + JWT──▶  FastAPI (Python)
   front-end/app                                          back-end/
   ├─ page.tsx (login)                                    ├─ routers/   (REST API)
   ├─ register/                                           ├─ services/  (parsing, seeding, levels)
   ├─ dashboard/ (all modules)                            ├─ ml/        (NLP, semantic matching,
   └─ components/                                         │              gap analysis, recommender)
                                                          └─ models/    (SQLAlchemy tables)
                                                                   │
                                                     PostgreSQL (Supabase)
datasets/  ← knowledge hierarchy, career roles, courses, skill taxonomy, evaluation set
```

| Layer | Technology |
|---|---|
| Frontend | Next.js (App Router), React, Tailwind CSS, Lucide React |
| Backend | Python, FastAPI, SQLAlchemy, JWT (python-jose), Argon2 (pwdlib) |
| Database | PostgreSQL on Supabase |
| Resume processing | PyMuPDF (PDF), python-docx (DOCX) |
| NLP / ML | spaCy, Sentence Transformers (all-MiniLM-L6-v2), scikit-learn (TF-IDF fallback), NumPy |

## 2. AI/ML components

| Component | File | Method |
|---|---|---|
| Resume skill extraction | `back-end/ml/skill_extractor.py` | spaCy tokenizer + PhraseMatcher over a 190+ skill taxonomy (case-sensitive matching for ambiguous names like "R", "C", "Excel"), overlap resolution, Skills-section fallback for unknown skills |
| Semantic skill matching | `ml/skill_extractor.py`, `ml/embeddings.py` | Unrecognised Skills-section items are compared with every taxonomy alias using Sentence Transformer embeddings (cosine similarity). TF-IDF word + character n-grams are used automatically if Sentence Transformers isn't installed |
| Course → concept mapping | `ml/course_mapper.py` | Each course's curated skill/level coverage is refined to individual concepts by phrase-level semantic similarity between the course description and every concept |
| Provisional knowledge level | `services/knowledge_level.py` | Answers weighted by concept importance and difficulty; a level is "reached" at ≥70% weighted coverage with all lower levels reached; prerequisite-consistency checks lower confidence |
| Skill gap analysis | `ml/gap_analyzer.py` | Weighted requirement coverage; priority = skill weight × importance × gap size × foundation factor × (1 + 0.15 × topics unlocked); topological sort over the prerequisite graph for the learning order |
| Course recommendation | `ml/course_recommender.py` | Relevance from covered gap priority + level fit + quality evidence + cost + duration; greedy weighted set cover chooses the pathway; every course gets a plain-language explanation |

### Automatic course updates
`services/course_sync.py` + `ml/course_auto_mapper.py` keep the catalogue current without manual entry:

1. Every 24 hours the backend fetches new courses from the **Microsoft Learn Catalog API** and the **Coursera public Catalog API** (no keys needed).
2. The NLP skill extractor skips courses unrelated to the skill hierarchy.
3. Sentence Transformers maps each remaining course to concepts and scores its confidence.
4. Courses with confidence ≥ `AUTO_PUBLISH_CONFIDENCE` (default 0.6) are **published automatically** and immediately appear in matching students' pathways. Others wait in **Admin → Auto Updates** for approval.
Admins can also click **Run now**, and can remove any auto-published course.

## 3. Datasets (`datasets/`)

| File | Contents | Sources |
|---|---|---|
| `skills_taxonomy.json` | 190+ technical skills with aliases, used by the NLP extractor | Curated |
| `knowledge_hierarchy.json` | 37 skills → 3 competency levels → 414 concepts, with difficulty, importance and prerequisites | Curated from official documentation and common curricula |
| `career_roles.json` | 8 tech roles with required skills, importance and target level | O*NET-SOC 2019 occupation codes ([onetonline.org](https://www.onetonline.org/)), ESCO occupation labels ([esco.ec.europa.eu](https://esco.ec.europa.eu/en)) |
| `courses.json` | 76 real courses (official docs, universities, Kaggle, freeCodeCamp, Coursera, ...) with level, duration bucket, cost and quality-evidence type | Each URL checked by hand |
| `evaluation/resume_skill_eval.json` | Hand-labelled synthetic resume snippets for measuring extraction quality | Synthetic |

The datasets are loaded into the database automatically the first time the backend starts.
Admins can add missing items later with **Admin → Sync datasets**; it never overwrites edits.

O*NET has no separate codes for some modern roles (e.g. Machine Learning Engineer). In those cases the closest
occupation is used and labelled "closest O*NET match".

## 4. Running locally (Windows, PowerShell)

### Backend
```powershell
cd "C:\Users\manit\Desktop\Skill intelligent-syatem\back-end"
.\venv\Scripts\Activate.ps1
pip install -r requirements-ml.txt      # or requirements.txt to skip Sentence Transformers
uvicorn main:app --reload
```
- API docs: http://127.0.0.1:8000/docs
- First start creates all tables and loads the datasets (and downloads the ~90 MB MiniLM model once).

### Frontend
```powershell
cd "C:\Users\manit\Desktop\Skill intelligent-syatem\front-end"
npm install
npm run dev
```
Open http://localhost:3000

### Make yourself an admin
Register in the app first, then:
```powershell
cd "C:\Users\manit\Desktop\Skill intelligent-syatem\back-end"
python make_admin.py your@email.com
```
Log out and back in; an **Admin** item appears in the sidebar.

## 5. Testing and evaluation

```powershell
cd back-end
python -m pytest -q                         # 20 end-to-end API tests on a temporary SQLite DB
python evaluation\evaluate_ml.py            # precision / recall / F1 of skill extraction
```
The test suite never touches your Supabase data.

The evaluation set is small and synthetic, and it was written alongside the skill taxonomy,
so its scores are optimistic. For the report, also test on a few real (anonymised) resumes.

## 6. API overview

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Resume | `POST /api/resume/upload`, `GET /api/resume/latest` |
| Assessment | `GET /api/skills`, `GET/PUT /api/assessment`, `POST/GET /api/assessment/snapshots`, `GET /api/assessment/compare` |
| Roles | `GET /api/roles`, `GET/PUT /api/target` |
| Gap analysis | `POST /api/gap/analyze`, `GET /api/gap/latest`, `GET /api/gap/history`, `GET /api/gap/{id}` |
| Learning | `GET /api/courses`, `GET /api/pathway`, `GET/POST/PATCH/DELETE /api/enrollments` |
| Progress | `GET /api/progress`, `GET /api/overview` |
| Admin | `/api/admin/*` (stats, sync, hierarchy, skills, subtopics, roles, courses) |

## 7. Deployment

See `DEPLOYMENT.md`.
