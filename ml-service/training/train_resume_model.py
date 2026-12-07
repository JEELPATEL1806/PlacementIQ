"""Trains the Random Forest Regressor that estimates a resume score (0-100).

Methodology (be aware of the limits):
  * There is no public labelled resume-quality dataset bundled with this project.
  * So the TARGET here is a documented rubric (rubric_score below) applied to synthetic feature rows + noise.
    The forest learns to reproduce that rubric from resume features; it does NOT learn recruiter opinions.
  * To improve it, replace the synthetic rows with real resumes labelled by recruiters/mentors (same features).

Run:  python -m training.train_resume_model
"""
import json
import joblib
import numpy as np
import pandas as pd
from pathlib import Path
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from ml.schema import RESUME_FEATURES

MODELS = Path(__file__).resolve().parents[1] / "models"


def rubric_score(f):
    """Rubric, max 100 points. Each part is capped so no single feature dominates."""
    wc = f["word_count"]
    length_ok = 1.0 if 250 <= wc <= 800 else max(0.0, 1 - (250 - wc if wc < 250 else wc - 800) / 250)
    return (min(f["num_skills"], 15) / 15 * 25 + min(f["num_skill_categories"], 5) / 5 * 10
            + min(f["num_projects"], 4) / 4 * 20 + min(f["num_experience_entries"], 2) / 2 * 10
            + min(f["num_certifications"], 3) / 3 * 7 + f["has_summary"] * 3 + f["has_education"] * 5
            + min(f["num_links"], 2) / 2 * 4 + min(f["num_quantified_achievements"], 5) / 5 * 8
            + length_ok * 5 + min(f["num_sections"], 6) / 6 * 3)


def make_rows(n, rng):
    rows = []
    for _ in range(n):
        q = rng.uniform(0, 1)  # hidden resume quality
        skills = int(np.clip(round(3 + 14 * q + rng.normal(0, 3)), 0, 30))
        projects = int(np.clip(round(0.5 + 4 * q + rng.normal(0, 1)), 0, 8))
        exp = int(np.clip(round(2.5 * q * rng.random() + rng.normal(0, 0.3)), 0, 5))
        certs = int(np.clip(round(3 * q * rng.random() * 1.5 + rng.normal(0, 0.5)), 0, 8))
        summary, edu, skills_sec = int(rng.random() < 0.3 + 0.5 * q), int(rng.random() < 0.92), int(skills > 0 and rng.random() < 0.9)
        rows.append({
            "word_count": int(np.clip(rng.normal(250 + 400 * q, 120), 60, 1500)),
            "num_sections": int(edu + summary + skills_sec + (projects > 0) + (exp > 0) + (certs > 0) + (rng.random() < 0.3)),
            "num_skills": skills,
            "num_skill_categories": int(np.clip(round(skills / 3.5 + rng.normal(0, 0.7)), 0 if skills == 0 else 1, 6)),
            "num_projects": projects, "num_experience_entries": exp, "num_certifications": certs,
            "has_summary": summary, "has_education": edu, "has_skills_section": skills_sec,
            "num_links": int(np.clip(round(2 * q + rng.normal(0, 0.8)), 0, 5)),
            "num_quantified_achievements": int(np.clip(round(6 * q + rng.normal(0, 1.5)), 0, 15)),
        })
    return pd.DataFrame(rows)


if __name__ == "__main__":
    rng = np.random.default_rng(42)
    X = make_rows(3000, rng)
    y = np.clip(X.apply(rubric_score, axis=1) + rng.normal(0, 3, len(X)), 0, 100)
    X_train, X_test, y_train, y_test = train_test_split(X[RESUME_FEATURES], y, test_size=0.2, random_state=42)

    model = RandomForestRegressor(n_estimators=200, min_samples_leaf=3, random_state=42, n_jobs=-1)
    model.fit(X_train, y_train)
    pred = model.predict(X_test)
    metrics = {"model": "RandomForestRegressor", "data_source": "SYNTHETIC rows labelled by a rubric (not real resumes)",
               "n_train": len(X_train), "n_test": len(X_test), "r2": round(r2_score(y_test, pred), 4),
               "mae_points": round(mean_absolute_error(y_test, pred), 3), "features": RESUME_FEATURES}
    MODELS.mkdir(exist_ok=True)
    joblib.dump({"model": model, "features": RESUME_FEATURES}, MODELS / "resume_model.joblib")
    (MODELS / "resume_metrics.json").write_text(json.dumps(metrics, indent=2))
    print(json.dumps(metrics, indent=2))
