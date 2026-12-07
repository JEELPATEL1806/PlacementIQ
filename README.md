# PlacementIQ - AI-Powered Placement & Career Intelligence Platform

College-aware placement platform: resume analysis, ML placement prediction, skill score, **college-specific company matching**
(FAISS + Sentence Transformers), skill-gap analysis, Gemini-powered interview preparation, learning roadmap, alumni network and a leaderboard.

## 1. Where do I paste my Gemini API key?

**File: `backend/.env`** (create it by copying `backend/.env.example`; on Windows: `copy .env.example .env`)

```env
GEMINI_API_KEY=AIza...your-key...
GEMINI_MODEL=gemini-3.5-flash-lite
```
* Get a key at https://aistudio.google.com/apikey. Pick a model name from the model list in Google AI Studio (if you leave `GEMINI_MODEL` as the `[GEMINI MODEL NAME]` placeholder the app uses `gemini-3.5-flash-lite`).
* Replace **every** `[PASTE ... HERE]` value in `backend/.env` and `ml-service/.env`. A value still in square brackets counts as "not set".
* Restart the backend after editing `.env`. The key is read only by the Node backend (`backend/src/services/gemini.js`), is sent to Google in a request header, and is never logged, returned by an API, or included in the React build.
* `.env` files are in `.gitignore`. Never commit them.

All Gemini features (resume suggestions, company recommendations, interview questions, AI assistant) show a clear error with a **Retry** button if the key is missing or the API call fails. Nothing is faked.

## 2. Architecture

```
React (Vite) ──Axios──► Express API (JWT, MongoDB) ──► Flask ML service ──► sklearn models, Sentence Transformers, FAISS
                              └──► Google Gemini API (backend only)
```
* **MongoDB** - all structured data. Every student record carries the student's id; every query filters by the logged-in user.
* **Flask ML service** - PDF parsing, Random Forest resume score, Logistic Regression placement prediction, embeddings, FAISS index (jobs + resume chunks). Protected by `X-Internal-Key`.
* **RAG** - student record (MongoDB) + retrieved resume chunks and job descriptions (FAISS, with metadata filters) → grounded prompt → Gemini.

## 3. Folder structure
```
PlacementIQ/
├── frontend/          React + Tailwind + Lucide + Recharts
│   └── src/ components/ (ui.jsx design system, InterviewTab.jsx)  pages/ (Dashboard, Profile, Resume, Placement, Skills,
│                      Matching, CompanyAnalysis, Roadmap, Assistant, Alumni, Leaderboard, Settings, Login)
├── backend/
│   ├── server.js
│   ├── .env.example   <-- paste MongoDB URI, JWT secret, internal key and GEMINI key here (as .env)
│   ├── src/config/    env.js (placeholder-aware), db.js
│   ├── src/models/    User, StudentProfile, College, CollegeRecruitmentDrive, Company, Job, ResumeAnalysis, PlacementPrediction,
│   │                  SkillScore, MatchingResult, SkillGapAnalysis, InterviewPrep, Alumni, LeaderboardEntry, Roadmap, ChatMessage
│   ├── src/routes/    auth, colleges, profile, resume, placement, skills, matching, skillGap, roadmap, assistant, interview,
│   │                  alumni, leaderboard, dashboard, admin
│   ├── src/services/  gemini.js, rag.js, collegeAccess.js, jobMatch.js, skillScore.js, skillGap.js, vectorSync.js, mlClient.js ...
│   ├── src/seed/      demoData.js, seedDemo.js (auto at start), importJobs.js, importDrives.js
│   └── tests/         e2e.test.js + PDF fixtures
├── ml-service/        app.py, nlp/ (resume_parser, embedder, vector_store, skills), ml/, training/, models/, tests/, scripts/
├── shared/            skills_catalog.json, roles.json (used by Python and Node)
├── docs/API.md
└── README.md
```

## 4. Installation (Windows, three terminals + MongoDB)

Prerequisites: Node 18+, Python 3.10+, MongoDB running locally (`mongod`) or an Atlas connection string.
For a local MongoDB use `MONGO_URI=mongodb://127.0.0.1:27017/placementiq`.

**Terminal 3 - ML service** (start this first)
```bat
cd PlacementIQ\ml-service
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
:: edit .env -> set INTERNAL_API_KEY (any random text, e.g. mykey123)
python app.py
```
The first start downloads the embedding model (~90 MB). Trained models are included; to retrain see section 9.

**Terminal 1 - Backend**
```bat
cd PlacementIQ\backend
npm install
copy .env.example .env
:: edit .env -> MONGO_URI, JWT_SECRET, ML_SERVICE_API_KEY (same text as INTERNAL_API_KEY), GEMINI_API_KEY, GEMINI_MODEL
npm run dev
```
**Terminal 2 - Frontend**
```bat
cd PlacementIQ\frontend
npm install
npm run dev
```
Open http://localhost:5173, register (college is required) and log in.

**Upgrading from the previous version:** keep your existing `backend/.env`, `ml-service/.env` and `venv`; add `GEMINI_API_KEY` / `GEMINI_MODEL` to `backend/.env` (the old `ANTHROPIC_*` lines can be deleted); run `npm install` again in `frontend/` (new dependency `lucide-react`). Existing accounts keep working - add or confirm your college in **My Profile**.

## 5. Database seeding
The backend **seeds demo data automatically at start-up** (colleges, companies, jobs, recruitment drives, 25 alumni, 24 leaderboard students) and then indexes the jobs in FAISS - you do **not** need to run anything. (Earlier versions needed a manual `npm run seed`; if it had not been run, Company Matching and Alumni looked empty.) Seeding is repeatable: records are upserted by a `seedKey`, nothing is duplicated, old sample data from previous versions is removed, and **verified/imported records are never deleted**. Set `AUTO_SEED=false` to disable. Manual run: `npm run seed`.

## 6. How college-specific company matching works
1. Registration stores the college in `StudentProfile` (`college` + a normalised `collegeKey`; "Govt Engg College, Gandhinagar" and "Government Engineering College Gandhinagar" resolve to the same college, and known colleges are stored under their canonical name).
2. `College` → `CollegeRecruitmentDrive` (college, company, year, drive info, roles, eligibility, source, `verification: demo|verified`) → `Company` → `Job`.
3. `GET /api/matching/companies` returns **only** the companies of the student's college. Using another college's company returns 404 (tested) - for matching, interview prep and the assistant.
4. Clicking a company runs `POST /api/matching/companies/:id/analyze`: loads the company's jobs for that drive → builds the student text from profile + resume → MiniLM embedding → FAISS search **filtered to that company_id** → skill evidence matching (matched / partial / missing) → eligibility checks → ranking `0.5·semantic + 0.4·skill match + 0.1·eligibility` (shown as three separate signals; never a hiring probability).
5. **Eligibility** checks: minimum CGPA, maximum backlogs, graduation year, degree/branch, experience. Each is pass / fail / **unknown**. Missing student data or a company that publishes no criteria gives *unknown*, never "eligible".
6. The company page has four tabs: Overview, Skill Analysis, Personalized Recommendations (rule-based steps + Gemini), Interview Preparation (Gemini + RAG; generate more, regenerate, save, mark practised).

**Honesty about the demo data:** TCS, Wipro, Qualys, Davies, Infosys, Cognizant, Radixweb, Capgemini, Tech Mahindra and HCLTech appear as **demo** records with **demo, generated** job descriptions and demo drives for three demo colleges. They are not records of real placement drives or real postings; the UI labels them "Demo". Replace them with verified data as below.

## 7. Importing verified data (administrator)
* **Job descriptions (CSV):** `cd backend && npm run import:jobs -- jobs.csv` (columns `company,role,description,required_skills,programming_languages,min_cgpa,max_backlogs,experience,location,employment_type`; skills separated by `;`, most important first). Re-running updates rows instead of duplicating. FAISS is rebuilt.
* **College → company drives (CSV):** `npm run import:drives -- drives.csv` (columns `college,company,recruitment_year,drive_info,roles,min_cgpa,max_backlogs,graduation_years,branches,source,verification`; use `verified` only for confirmed drives).
* **Admin API** (no code changes): put your email in `ADMIN_EMAILS` in `backend/.env`, log in, and call with your JWT: `GET/POST /api/admin/drives`, `PUT/DELETE /api/admin/drives/:id`, `POST /api/admin/jobs`, `DELETE /api/admin/jobs/:id` (removes its FAISS vector), `POST /api/admin/reindex`, `GET /api/admin/status`. Example:
  `curl -X POST http://localhost:5000/api/admin/drives -H "Authorization: Bearer <JWT>" -H "Content-Type: application/json" -d "{\"college\":\"My College\",\"company\":\"Acme\",\"recruitmentYear\":2026,\"roles\":[\"Backend Developer\"],\"verification\":\"verified\",\"source\":\"Placement cell notice\"}"`
* Job vectors are always rebuilt from MongoDB after imports/changes, so deleted or edited jobs leave no stale FAISS vectors.

## 8. Other modules (short)
* **Resume Analyzer** - structured parser (`ml-service/nlp/resume_parser.py`): projects/experience are parsed as entries (title, description, technologies, confidence); wrapped lines are joined; internships, certifications and skill lists are never counted as projects; if the section is missing or unclear it says so instead of guessing, and the student can correct the projects (score and skill evidence are recalculated). The Random Forest score is separate from Gemini's written suggestions.
* **Placement Prediction** - Logistic Regression unchanged; the page shows probability, inputs, feature contributions, suggestions, history and a disclaimer (no model details).
* **Leaderboard** - overall = 50% skill score + 30% resume score + 20% CGPA×10 (missing parts left out and weights re-scaled). 24 synthetic demo students + real students who opt in (consent toggle on the page) + you. No emails or private data are exposed. Placement probability is not used.
* **Alumni** - 25 fictional demo profiles in MongoDB; the LinkedIn button opens a LinkedIn *people search* for the name + company (no invented profile URLs); a real `linkedinUrl` opens that exact profile.
* **Removed from the student UI:** Skill Gap and Interview pages (now inside Company Matching), Student Analytics / K-Means views (the `/cluster` ML endpoint is kept for internal use). Old URLs redirect.

## 9. ML models
Placement (Logistic Regression) and resume score (Random Forest) are unchanged. They are trained on **synthetic sample data** (see `ml-service/training/`), so their metrics say nothing about real placements. Retrain with your own data:
```bat
cd ml-service
python -m training.generate_sample_data
python -m training.train_resume_model
python -m training.train_placement_model            :: or: --data your_real_data.csv
```

## 10. Tests
```bat
:: ML service parser tests
cd ml-service && python -m unittest discover -s tests -v
:: end-to-end API tests (MongoDB + ML service + backend running; needs a working GEMINI_API_KEY for the Gemini tests, or set SKIP_GEMINI=1)
cd backend && set API_URL=http://localhost:5000 && npm test
:: frontend production build
cd frontend && npm run build
```

## 11. What has and has not been verified
Verified in my environment (real MongoDB 8, Flask service, Playwright browser): 14 end-to-end API tests, 6 parser unit tests, production build, and a browser run through registration → profile → resume upload → company analysis → recommendations → interview questions → alumni → leaderboard → settings → placement with no app errors.
**Not verified:** (1) the real Gemini API - there was no key, so Gemini calls were tested against a local mock that implements the same request/response format (header auth, JSON mode, error codes); the first real call is yours. (2) Real Sentence-Transformer embeddings in my tests (the sandbox cannot download the model; tests used a lexical stand-in). You already ran the real model in your own screenshots. (3) The `MIN_RELEVANCE=0.25` threshold is untuned.
The demo data is 40 job descriptions (10 companies); the earlier 500+ synthetic jobs were removed because the new workflow is company/college based - import verified data for production.

## 12. Troubleshooting
| Symptom | Fix |
|---|---|
| "Gemini API key is not configured" | paste the key into `backend/.env` (see section 1) and restart the backend |
| "Gemini rejected the API key" / "model not found" | check `GEMINI_API_KEY`; pick a valid `GEMINI_MODEL` from Google AI Studio |
| "Gemini rate limit or quota reached" | wait and click Retry |
| ML service errors / 401 from Flask | start `python app.py`; `ML_SERVICE_API_KEY` must equal `INTERNAL_API_KEY` |
| "No companies configured for your college" | your college name has no drives: pick a listed college in My Profile, or import drives (section 7) |
| Matching says vectors missing | restart the backend with the ML service running (it re-indexes), or `POST /api/admin/reindex` |
| Resume projects look wrong | click **Edit projects** on the Resume page and correct them |
| `MONGO_URI is not set` / `JWT_SECRET is missing` | replace the `[PASTE ...]` placeholders in `backend/.env` |
