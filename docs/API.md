# API reference

All routes except `/api/auth/register`, `/api/auth/login`, `/api/colleges` and `/api/health` need `Authorization: Bearer <JWT>`.
Errors: `{ "error": "message" }` (Gemini errors also carry `"code"`: `gemini_not_configured`, `gemini_error`, `gemini_unreachable`, `gemini_empty`, `gemini_bad_format`).

## Express backend (`/api`)
| Method & path | Purpose |
|---|---|
| POST `/auth/register` `{name,email,password,college}` | college required; normalised and stored in the profile |
| POST `/auth/login` · GET `/auth/me` · POST `/auth/change-password` · DELETE `/auth/account` | account (delete removes all data + resume vectors) |
| GET `/colleges?q=` (public) | college suggestions for registration |
| GET/PUT `/profile` | profile (incl. `college`, `leaderboardConsent`); update recalculates the Skill Score |
| POST `/resume/upload` (multipart `resume`, PDF ≤ 5 MB) | parse, structured projects/experience, ML score, vectors |
| GET `/resume/latest` · `/resume/history` · `/resume/:id` | analyses (owner only) |
| PUT `/resume/:id/projects` `{projects:[{title,description,technologies}]}` | student corrects projects; score + skill evidence recalculated |
| POST `/resume/:id/suggestions` | Gemini role-specific suggestions (503/502 with `code` on failure) |
| POST `/placement/predict` · GET `/placement/latest` · `/placement/history` | Logistic Regression prediction |
| GET `/skills/score` · POST `/skills/recalculate` · GET `/skills/history` · `/skills/catalog` | Skill Score |
| GET `/matching/companies` | companies of the student's college (`needsCollege`, `college.configured`) |
| POST `/matching/companies/:companyId/analyze` | FAISS (company-filtered) + skills + eligibility + ranking for every role |
| GET `/matching/companies/:companyId/latest` | previous analysis + saved Gemini advice |
| POST `/matching/companies/:companyId/recommendations` `{jobId}` | Gemini personalised recommendations (RAG) |
| GET `/interview/job/:jobId` · POST `/interview/generate` `{jobId, mode: new\|more}` · GET `/interview` · PATCH `/interview/:id/questions/:qid` `{saved?,practiced?}` | Gemini practice questions for a role of one of your college's companies |
| GET `/skill-gap/latest` · `/skill-gap/history` | read-only history of gap analyses (created by matching) |
| GET `/roadmap/roles` · POST `/roadmap/generate` · GET `/roadmap` · PATCH `/roadmap/topics/:id` | roadmap + progress |
| POST `/assistant/chat` `{message, jobId?}` · GET/DELETE `/assistant/history` | Gemini assistant with RAG |
| GET `/alumni?q&company&branch&year&designation` · `/alumni/filters` · `/alumni/:id` | alumni (`linkedinSearchUrl` always, `linkedinUrl` only if real) |
| GET `/leaderboard?college&branch&year` · PUT `/leaderboard/consent` `{consent}` | ranks, your rank, privacy |
| GET `/dashboard` | aggregation of the student's real records |
| `/admin/*` (ADMIN_EMAILS only) | drives, verified jobs, reindex, status |

## Flask ML service (internal, header `X-Internal-Key`)
`GET /health` · `GET /models/info` · `POST /resume/analyze` · `POST /resume/score` · `POST /placement/predict` · `POST /cluster` (internal) · `POST /embed` · `POST /vectors/upsert|delete|search` (filters accept a list = "one of") · `GET /vectors/stats`

# MongoDB collections
| Collection | Key fields |
|---|---|
| users · studentprofiles | credentials · profile + `college`, `collegeKey`, `leaderboardConsent` |
| colleges | name, key (normalised), aliases, city, isSample |
| collegerecruitmentdrives | college→, company→, recruitmentYear, driveInfo, roles[], eligibility{minCgpa,maxBacklogs,graduationYears,branches}, source, verification (demo/verified) |
| companies · jobs | company; job → company, role, description, requiredSkills, eligibility fields, isSample |
| resumeanalyses | projects[{title,description,technologies,confidence}], projectsConfidence, projectsConfirmed, experience[], achievements, links, geminiFeedback |
| placementpredictions · skillscores | history per student |
| matchingresults · skillgapanalyses | per student + company |
| interviewpreps | student, job, company, questions[{category,difficulty,relatedSkill,answer,saved,practiced}] |
| roadmaps · chatmessages | roadmap + progress · assistant history |
| alumnis | name, college, branch, graduationYear, company, designation, skills, linkedinUrl, isSample |
| leaderboardentries | synthetic demo students (isDemo) |
