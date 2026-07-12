# PlacementIQ – AI Placement & Career Intelligence Platform

A MERN + Machine Learning web app that helps engineering students prepare for
campus placements — placement probability prediction, resume scoring, skill
gap analysis, company recommendations, student segmentation, learning
roadmaps, DSA/aptitude practice, a leaderboard, an alumni network and a
chatbot.

## Architecture

```
React (client)  ──HTTP──►  Express (server)  ──HTTP──►  Flask ML service
   :3000                       :5000                        :5001
                                  │
                                  ▼
                              MongoDB
```

The React frontend never talks to the ML service directly. It calls the
Express API, and Express calls Flask over HTTP (via `axios`, see
`server/utils/mlClient.js`) whenever a prediction is needed, then reshapes
the response for the frontend.

## Folder Structure

```
PlacementIQ/
├── client/                     React + Tailwind frontend
│   └── src/
│       ├── pages/              Dashboard, Placement, Resume, Roadmap, etc.
│       ├── components/common/  Layout, sidebar, nav
│       └── context/            Auth + theme context
├── server/                      Express + MongoDB backend
│   ├── routes/                 One router per feature
│   ├── models/User.js          Student schema + ML feature helpers
│   └── utils/mlClient.js       axios client for the Flask service
└── ml-service/                  Flask + scikit-learn microservice
    ├── datasets/                generate_dataset.py + generated CSVs
    ├── training/train_models.py Trains & evaluates all 3 models
    ├── saved_models/            placement_model.pkl, resume_model.pkl, cluster_model.pkl
    ├── preprocessing/           Saved StandardScalers + cluster label map
    ├── reports/                 Accuracy/F1/ROC-AUC/silhouette score reports
    └── app.py                   Loads the .pkl files and serves predictions
```

## Features

| Feature | Where |
|---|---|
| Placement Probability Prediction | Placement Predictor page |
| Resume Score Analysis | Resume Optimizer page |
| Skill Gap Analysis | Placement Predictor → click a company |
| Company Recommendation | Placement Predictor (ranked list) |
| Student Clustering (Excellent/Good/Average) | Dashboard badge |
| Learning Roadmaps | Roadmap page |
| DSA / Aptitude / SQL / Python / Java practice | Learning page |
| AI Career Dashboard | Dashboard |
| Alumni Network | Alumni page |
| Chatbot | Chatbot page |
| Leaderboard | Leaderboard page |

> Note: the earlier "Internship Recommendation" feature has been removed
> from the app (page, route, nav link and backend endpoint all deleted).
> Internships a student has *done* are still tracked on the Profile page
> as experience data, since that's a real ML input feature.

## Machine Learning Models

All three models are trained offline with scikit-learn and loaded into
Flask with `joblib.load()` — nothing is calculated with hand-written
formulas anymore.

### 1. Placement Prediction — Logistic Regression
- **Input features:** CGPA, DSA score, Resume score, Projects, Certifications,
  Communication score, Programming skills, SQL score, Problem solving,
  Aptitude score
- **Output:** `model.predict_proba()` → selection probability
- File: `saved_models/placement_model.pkl` (+ `preprocessing/placement_scaler.pkl`)

### 2. Resume Scoring — Random Forest Regressor
- **Input features:** Resume length, Technical skills, Projects, Action verbs,
  Achievements, Education, Certifications, GitHub, LinkedIn, Experience
- **Output:** `model.predict()` → 0–100 resume score
- File: `saved_models/resume_model.pkl`

### 3. Student Segmentation — KMeans
- **Features:** CGPA, Resume score, Projects, Communication, DSA, Programming skills
- **Output clusters:** Excellent / Good / Average (labelled after training by
  ranking cluster centroids)
- File: `saved_models/cluster_model.pkl` (+ `preprocessing/cluster_scaler.pkl`, `cluster_label_map.pkl`)

### 4. Skill Gap Analysis — TF-IDF + Cosine Similarity
Character n-gram TF-IDF vectors + cosine similarity replace the old
substring/keyword matching, so skills like "js" and "javascript" still
match without a hardcoded synonym table. Implemented directly in `app.py`
(no separate saved model needed since it's unsupervised at request time).

### 5. Company Recommendation
Combines the trained placement probability (Model 1) with the TF-IDF skill
match (Model 4), resume score, CGPA and cluster to rank companies for each
student — see `server/routes/placement.js`.

### Where the extra features come from
`DSA score`, `SQL score`, `Aptitude score` and `Programming skills` are
derived from the student's practice test history (Learning page). If a
student hasn't attempted a topic yet, a sensible default/estimate is used.
`Communication score` and `Problem solving` are self-rated 1–10 sliders on
the Profile page (scaled to 0–100) since we don't have an objective way to
measure those yet.

## Model Evaluation

Run `training/train_models.py` to regenerate these — current numbers are
saved in `ml-service/reports/`:

- **Placement model:** Accuracy ~0.70, Precision ~0.64, Recall ~0.48,
  F1 ~0.55, ROC-AUC ~0.75, confusion matrix included
- **Resume model:** MAE ~5.3, R² ~0.39, feature importances included
- **Cluster model:** Silhouette score ~0.11, cluster sizes included

(These are trained on synthetic data — see the Dataset section — so treat
them as "realistic enough to demo", not production-grade benchmarks.)

## Dataset

We didn't have access to real placement records from our college TPO, so
`ml-service/datasets/generate_dataset.py` generates a synthetic dataset of
4,000 student records and 3,200 resume records with realistic distributions
and a noisy (not hardcoded) relationship between features and outcomes, so
the models actually have to learn the pattern instead of memorizing a
formula.

## Installation

```bash
git clone <your-repo-url>
cd PlacementIQ
npm run install:all        # installs client + server node_modules
```

For the ML service:

```bash
cd ml-service
python -m venv venv
source venv/bin/activate    # venv\Scripts\activate on Windows
pip install -r requirements.txt
```

Copy `server/.env.example` to `server/.env` and fill in your own MongoDB URI
and JWT secret (a working `.env` is already included for local testing, but
swap in your own credentials before deploying anywhere).

## Training the Models

The trained `.pkl` files are already included in `saved_models/` and
`preprocessing/`, so you can skip this and run the app directly. To
retrain (e.g. after changing the dataset or feature list):

```bash
cd ml-service
python datasets/generate_dataset.py   # regenerate datasets/*.csv
python training/train_models.py       # trains + saves all 3 models + reports
```

## Running the Project

You need all three services running at once, in separate terminals:

```bash
# Terminal 1 - ML service (port 5001)
cd ml-service && python app.py

# Terminal 2 - Express API (port 5000)
cd server && npm start

# Terminal 3 - React app (port 3000)
cd client && npm start
```

Or from the root folder: `npm run install:all` then run each `npm run
start:*` script in its own terminal (see root `package.json`).

Visit `http://localhost:3000`, register a student account, complete your
profile, and the Placement Predictor / Resume Optimizer / Dashboard will
start calling the real trained models.

## Future Scope

- Replace synthetic training data with real placement records once
  available from the TPO office
- Add a proper communication/problem-solving assessment instead of
  self-rated sliders
- Retrain periodically as more students use the platform (online learning)
- Add SHAP/feature-importance explanations to the placement prediction UI
