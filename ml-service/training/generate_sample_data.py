"""Creates a SYNTHETIC student dataset (data/placement_students_SYNTHETIC.csv).

!! This is NOT real student data. It exists so the project runs end-to-end without a private dataset.
Labels come from a made-up logistic rule, so accuracy measured on this file says nothing about real placements.
To use real data, make a CSV with the same columns (see ml/schema.py + 'placed') and pass it with --data to
training/train_placement_model.py.

Run:  python -m training.generate_sample_data
"""
import numpy as np
import pandas as pd
from pathlib import Path

rng = np.random.default_rng(42)
N = 1500
ability = rng.normal(0, 1, N)  # hidden "ability" makes the features correlated, like real students

cgpa = np.clip(7.3 + 0.6 * ability + rng.normal(0, 0.6, N), 5.0, 10)
skill_score = np.clip(50 + 14 * ability + rng.normal(0, 10, N), 5, 98)
projects = np.clip(np.round(2 + 0.9 * ability + rng.normal(0, 1, N)), 0, 6)
internships = np.clip(np.round(0.6 + 0.5 * ability + rng.normal(0, 0.7, N)), 0, 3)
certs = np.clip(np.round(1.2 + 0.8 * ability + rng.normal(0, 1, N)), 0, 6)
backlogs = np.clip(rng.poisson(np.maximum(0.1, 0.5 - 0.3 * ability)), 0, 5)
resume_score = np.clip(45 + 0.35 * (skill_score - 50) + 4 * projects + 5 * internships + rng.normal(0, 6, N), 10, 98)

logit = (-0.5 + 1.1 * (cgpa - 7.3) + 0.045 * (skill_score - 50) + 0.25 * projects + 0.5 * internships
         + 0.15 * certs - 0.6 * backlogs)
placed = rng.binomial(1, 1 / (1 + np.exp(-logit)))

df = pd.DataFrame({
    "cgpa": cgpa.round(2), "backlogs": backlogs.astype(int), "num_projects": projects.astype(int),
    "num_internships": internships.astype(int), "num_certifications": certs.astype(int),
    "skill_score": skill_score.round(1), "resume_score": resume_score.round(1), "placed": placed,
})
out = Path(__file__).resolve().parents[1] / "data" / "placement_students_SYNTHETIC.csv"
df.to_csv(out, index=False)
print(f"Wrote {len(df)} synthetic rows to {out} (placed rate = {df.placed.mean():.2f})")
