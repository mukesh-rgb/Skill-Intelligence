# Skill Intelligence

**AI-Powered Personalized Skill Gap Analysis and Career-Oriented Learning Pathway System**

Upload your resume, pick a target tech role, and find out which concepts you're missing and which courses teach them.

**Live site:** https://skill-intelligence-xi.vercel.app
**API health check:** https://skill-intelligence-api-hwzu.onrender.com/api/health

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?logo=tailwindcss&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-336791?logo=postgresql&logoColor=white)
![spaCy](https://img.shields.io/badge/NLP-spaCy-09A3D5)
![scikit-learn](https://img.shields.io/badge/ML-scikit--learn-F7931E?logo=scikitlearn&logoColor=white)
![Deployed](https://img.shields.io/badge/Deployed-Vercel_+_Render-000000?logo=vercel)

> The free backend sleeps when nobody uses it. If the first sign-in takes up to a minute, it's waking up.

![Home dashboard](docs/screenshots/home.png)

---

## Contents
1. [What it does](#1-what-it-does)
2. [Screenshots](#2-screenshots)
3. [How it works](#3-how-it-works)
4. [AI / ML components](#4-ai--ml-components)
5. [Automatic course updates](#5-automatic-course-updates)
6. [Datasets](#6-datasets)
7. [Tech stack and architecture](#7-tech-stack-and-architecture)
8. [Project structure](#8-project-structure)
9. [Run it locally](#9-run-it-locally-windows-powershell)
10. [Deployment](#10-deployment)
11. [Testing and evaluation](#11-testing-and-evaluation)
12. [API overview](#12-api-overview)
13. [Limitations and responsible use](#13-limitations-and-responsible-use)
14. [Roadmap](#14-roadmap)

---

## 1. What it does

| Step | What the student does | What the system does |
|---|---|---|
| 1. Resume | Uploads a PDF or DOCX | Extracts the text and finds technical skills with NLP |
| 2. My skills | Marks concepts as *I know this*, *Not learned* or *Not sure* | Estimates a provisional level (Fundamentals / Intermediate / Advanced) for each skill |
| 3. Target role | Picks one of 8 tech roles | Loads the skills, depth and importance that role needs (based on O*NET) |
| 4. Skill gaps | Clicks *Find my gaps* | Ranks every missing concept by priority and builds a prerequisite-aware learning order |
| 5. Courses | Browses the recommended plan | Picks the fewest courses that cover the most high-priority gaps, and explains each choice |
| 6. Progress | Tracks courses, then re-marks skills | Compares snapshots before and after, and shows how coverage changed |
| Admin | Maintains skills, roles and courses | Reviews courses fetched automatically each day |

**37 skills · 414 concepts · 8 roles · 76 curated courses + daily automatic updates**

## 2. Screenshots

| Sign in | Resume skill extraction |
|---|---|
| ![Sign in](docs/screenshots/login.png) | ![Resume](docs/screenshots/resume.png) |

| Mark the skills you know | Choose a target role |
|---|---|
| ![My skills](docs/screenshots/skills.png) | ![Target role](docs/screenshots/target-role.png) |

| Skill gap report | Course recommendations |
|---|---|
| ![Skill gaps](docs/screenshots/skill-gaps.png) | ![Courses](docs/screenshots/courses.png) |

| Progress and reassessment | Mobile |
|---|---|
| ![Progress](docs/screenshots/progress.png) | <img src="docs/screenshots/mobile-home.png" width="260" alt="Mobile home"> |

## 3. How it works

```mermaid
flowchart LR
    A[Resume PDF/DOCX] -->|PyMuPDF / python-docx| B[Resume text]
    B -->|spaCy PhraseMatcher + semantic matching| C[Detected skills]
    C --> D[Self-assessment<br/>Skill → Level → Concept]
    D -->|importance × difficulty weighting| E[Provisional level per skill]
    F[Target role<br/>O*NET-based requirements] --> G[Gap analysis]
    E --> G
    G -->|priority score + topological sort| H[Ranked gaps + learning order]
    H -->|weighted set cover| I[Course pathway with reasons]
    I --> J[Progress tracking + reassessment]
    J --> D
```

## 4. AI / ML components

| Component | File | Method |
|---|---|---|
| Resume parsing | `back-end/services/resume_parser.py` | PyMuPDF for PDF, python-docx for DOCX, text cleaning |
| Resume skill extraction | `back-end/ml/skill_extractor.py` | spaCy tokenizer + PhraseMatcher over a 190+ skill taxonomy (case-sensitive matching for ambiguous names like "R", "C", "Excel"), overlap resolution, and a Skills-section fallback for unknown skills |
| Semantic skill matching | `ml/skill_extractor.py`, `ml/embeddings.py` | Unrecognised Skills-section items are compared with every taxonomy alias using Sentence Transformer embeddings (all-MiniLM-L6-v2, cosine similarity). Falls back to TF-IDF word + character n-grams when the model isn't available |
| Course → concept mapping | `ml/course_mapper.py` | Each course's curated skill/level coverage is refined to individual concepts by semantic similarity between the course description and every concept |
| Provisional knowledge level | `services/knowledge_level.py` | Answers weighted by concept importance and difficulty; a level counts as reached at ≥70% weighted coverage with all lower levels reached; prerequisite-consistency checks lower the confidence |
| Skill gap analysis | `ml/gap_analyzer.py` | priority = skill weight (core 1.0 / important 0.7 / optional 0.4) × concept importance × gap size × foundation factor × (1 + 0.15 × topics unlocked), normalised to 0–100 and grouped into High / Medium / Low; Kahn's topological sort over the prerequisite graph gives the learning order |
| Course recommendation | `ml/course_recommender.py` | score = 0.5 relevance + 0.15 level fit + 0.15 quality evidence + 0.1 cost + 0.1 duration; greedy weighted set cover picks up to 8 courses targeting 90% of gap priority; every course gets a plain-language explanation |
| Auto course mapping | `ml/course_auto_mapper.py` | Relevance gate using the skill extractor, then concept mapping with a confidence score |

## 5. Automatic course updates

`back-end/services/course_sync.py` keeps the course catalogue current without manual entry:

1. Every 24 hours the backend fetches new courses from the **Microsoft Learn Catalog API** and the **Coursera public Catalog API** (no API keys needed).
2. The NLP skill extractor skips courses unrelated to the skill hierarchy.
3. The AI mapper links each remaining course to concepts and scores its confidence.
4. Courses with confidence ≥ `AUTO_PUBLISH_CONFIDENCE` (default 0.6) are **published automatically** and appear in matching students' plans right away. The rest wait in **Admin → Auto updates** for approval.

Admins can also press **Run now** and remove any auto-published course.

## 6. Datasets

| File | Contents | Source |
|---|---|---|
| `datasets/skills_taxonomy.json` | 190+ technical skills with aliases, used by the NLP extractor | Curated |
| `datasets/knowledge_hierarchy.json` | 37 skills → 3 competency levels → 414 concepts, with difficulty, importance and prerequisites | Curated from official documentation and common curricula |
| `datasets/career_roles.json` | 8 tech roles with required skills, importance and target depth | [O*NET-SOC 2019](https://www.onetonline.org/) occupation codes, [ESCO](https://esco.ec.europa.eu/en) labels |
| `datasets/courses.json` | 76 real courses (official docs, universities, Kaggle, freeCodeCamp, Coursera...) with level, duration, cost and quality-evidence type | Each URL checked by hand |
| `datasets/evaluation/resume_skill_eval.json` | Hand-labelled resume snippets for measuring extraction quality | Synthetic |

The datasets are loaded into the database automatically the first time the backend starts. Admins can add missing items later with **Admin → Sync datasets**, which never overwrites edits.

O*NET has no separate codes for some modern roles (for example Machine Learning Engineer). In those cases the closest occupation is used and labelled "closest O*NET match".

## 7. Tech stack and architecture

```mermaid
flowchart LR
    U[Browser] --> V[Vercel<br/>Next.js frontend]
    V -->|HTTPS JSON + JWT| R[Render<br/>FastAPI + NLP/ML]
    R --> S[(Supabase<br/>PostgreSQL)]
    R -->|daily| M[Microsoft Learn API]
    R -->|daily| C[Coursera API]
    K[cron-job.org<br/>ping every 10 min] -.keeps awake.-> R
```

| Layer | Technology |
|---|---|
| Frontend | Next.js (App Router), React, Tailwind CSS, Lucide icons, Plus Jakarta Sans, Devicon skill logos |
| Backend | Python, FastAPI, SQLAlchemy 2, JWT (python-jose), Argon2 password hashing (pwdlib) |
| Database | PostgreSQL on Supabase (18 tables) |
| Resume processing | PyMuPDF (PDF), python-docx (DOCX) |
| NLP / ML | spaCy, Sentence Transformers (all-MiniLM-L6-v2), scikit-learn (TF-IDF), NumPy, SciPy |
| Hosting | Vercel (frontend), Render (backend), Supabase (database) |

## 8. Project structure

```
Skill-Intelligence/
├── front-end/                      Next.js website
│   ├── app/
│   │   ├── page.tsx                Sign-in page
│   │   ├── register/page.js        Create-account page
│   │   ├── dashboard/page.js       Top bar, tabs and home page
│   │   ├── lib/api.js              API client (reads NEXT_PUBLIC_API_URL)
│   │   ├── globals.css             Design tokens (yellow + white theme)
│   │   └── components/
│   │       ├── ResumeIntelligence.js   Resume upload + extracted skills
│   │       ├── SkillAssessment.js      Mark concepts known / not learned / not sure
│   │       ├── CareerTarget.js         Choose a target role
│   │       ├── GapAnalysis.js          Gap report and learning order
│   │       ├── LearningPathway.js      Course recommendations
│   │       ├── LearningProgress.js     Progress + before/after comparison
│   │       ├── AdminPanel.js           Admin / expert module
│   │       ├── CourseCard.js, SkillIcon.js, AuthLayout.js, Brand.js, ui.js
│   └── public/skill-icons/         Devicon SVG logos (MIT licence)
│
├── back-end/                       FastAPI server
│   ├── main.py                     App, CORS, startup seeding, daily course-sync scheduler
│   ├── database.py                 SQLAlchemy engine (DATABASE_URL)
│   ├── routers/                    auth, resume, knowledge, careers, gap, courses, progress, admin
│   ├── models/                     SQLAlchemy tables
│   ├── services/                   resume parser, seeding, knowledge levels, course sources + sync
│   ├── ml/                         skill extractor, embeddings, gap analyzer, recommender, mappers
│   ├── evaluation/evaluate_ml.py   Skill-extraction precision / recall / F1
│   ├── tests/                      Automated API tests (pytest)
│   ├── make_admin.py               Grant admin rights to a user
│   ├── requirements.txt            Core packages (used on Render)
│   └── requirements-ml.txt         Adds Sentence Transformers
│
├── datasets/                       Knowledge hierarchy, roles, courses, taxonomy, evaluation set
├── docs/screenshots/               Images used in this README
├── DEPLOYMENT.md                   Step-by-step deployment guide
├── install-packages.bat            One-time local backend setup (Windows)
└── start-app.bat                   Starts backend + frontend locally (Windows)
```

## 9. Run it locally (Windows, PowerShell)

**You need:** Python 3.12, Node.js 20+, and a PostgreSQL database (a free Supabase project works).

### Backend
```powershell
cd back-end
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements-ml.txt      # or requirements.txt to skip Sentence Transformers
copy .env.example .env                   # then fill in DATABASE_URL and JWT_SECRET_KEY
uvicorn main:app --reload
```
- API docs: http://127.0.0.1:8000/docs
- The first start creates all tables, loads the datasets, and downloads the ~90 MB MiniLM model once.

### Frontend
```powershell
cd front-end
npm install
npm run dev
```
Open http://localhost:3000. The frontend calls `http://127.0.0.1:8000` unless `NEXT_PUBLIC_API_URL` is set.

### Make yourself an admin
Register in the app first, then:
```powershell
cd back-end
python make_admin.py your@email.com
```
Sign out and back in. An **Admin** tab appears.

## 10. Deployment

| Part | Host | Plan | Settings |
|---|---|---|---|
| Frontend | Vercel | Hobby (free) | Root `front-end`, env `NEXT_PUBLIC_API_URL` |
| Backend | Render | Free | Root `back-end`, build `pip install -r requirements.txt`, start `uvicorn main:app --host 0.0.0.0 --port $PORT` |
| Database | Supabase | Free | Connection string in Render's `DATABASE_URL` |
| Keep-awake | cron-job.org | Free | GET `/api/health` every 10 minutes |

Backend environment variables: `DATABASE_URL`, `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `ALLOWED_ORIGINS`, `PYTHON_VERSION=3.12.8`, `DISABLE_SENTENCE_TRANSFORMERS=1`, `AUTO_COURSE_SYNC=1`, `COURSERA_MAX_PAGES=10`.

The free Render instance has 512 MB of memory, which is too small for PyTorch. The live site therefore uses the TF-IDF similarity backend (`DISABLE_SENTENCE_TRANSFORMERS=1`). Local runs use Sentence Transformers.

Every `git push` to `main` redeploys both Vercel and Render automatically. Full guide: [DEPLOYMENT.md](DEPLOYMENT.md).

## 11. Testing and evaluation

```powershell
cd back-end
python -m pytest -q                  # 20 end-to-end API tests on a temporary SQLite database
python evaluation\evaluate_ml.py     # precision / recall / F1 of skill extraction
```
The test suite never touches the real database.

| Check | Result |
|---|---|
| Automated API tests | 20 passed |
| Skill extraction (TF-IDF backend, 8 labelled samples) | precision 1.00, recall 0.97 |
| Course → concept mapping | 414 / 414 concepts covered by at least one course |

The evaluation set is small and synthetic, and it was written alongside the skill taxonomy, so these scores are optimistic. A larger set of real, anonymised resumes is planned (see Roadmap).

## 12. API overview

| Area | Endpoints |
|---|---|
| Health | `GET /api/health` |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` |
| Resume | `POST /api/resume/upload`, `GET /api/resume/latest` |
| Assessment | `GET /api/skills`, `GET/PUT /api/assessment`, `POST/GET /api/assessment/snapshots`, `GET /api/assessment/compare` |
| Roles | `GET /api/roles`, `GET/PUT /api/target` |
| Gap analysis | `POST /api/gap/analyze`, `GET /api/gap/latest`, `GET /api/gap/history`, `GET /api/gap/{id}` |
| Learning | `GET /api/courses`, `GET /api/pathway`, `GET/POST/PATCH/DELETE /api/enrollments` |
| Progress | `GET /api/progress`, `GET /api/overview` |
| Admin | `/api/admin/*`: stats, dataset sync, hierarchy, skills, subtopics, roles, courses, course-sync runs, candidates (approve / reject) |

Interactive docs: `/docs` on the backend URL.

## 13. Limitations and responsible use

- Knowledge levels come from **self-reported** answers. They are estimates, not test results.
- The system **does not decide whether someone is job-ready**. It's a learning guide.
- Completing a course is **not treated as verified proficiency**. Students are asked to re-mark the related concepts honestly.
- Role requirements are curated from O*NET occupations and can differ from a specific employer's job description.
- Uploaded resume files are not stored. Only the extracted text and skills are saved.

## 14. Roadmap

- Public landing page and a "Try the demo" account
- Forgot-password emails and account settings
- Larger evaluation set of real, anonymised resumes
- Short quizzes to verify knowledge, kept separate from self-reported answers
- More roles beyond tech/IT

---

**Author:** Mukesh Thirumalai, B.Tech Artificial Intelligence and Data Science, Kumaraguru College of Technology · GitHub [@mukesh-rgb](https://github.com/mukesh-rgb)

Skill logos from [Devicon](https://devicon.dev) (MIT licence). Occupation data from O*NET and ESCO.
