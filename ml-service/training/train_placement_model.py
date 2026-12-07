"""Trains the Logistic Regression placement model.

Run (synthetic sample data):  python -m training.generate_sample_data && python -m training.train_placement_model
Run (your own data):          python -m training.train_placement_model --data path/to/real.csv
The CSV must contain the columns in ml/schema.py PLACEMENT_FEATURES plus a 0/1 column named 'placed'.

Leakage control: the train/test split happens FIRST; the scaler is fitted inside a Pipeline on training data only.
(If you add SMOTE, put it in an imblearn Pipeline so it is applied to the training folds only.)
"""
import argparse
import json
import joblib
import pandas as pd
from pathlib import Path
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from ml.schema import PLACEMENT_FEATURES

ROOT = Path(__file__).resolve().parents[1]
FEATURES = list(PLACEMENT_FEATURES)

parser = argparse.ArgumentParser()
parser.add_argument("--data", default=str(ROOT / "data" / "placement_students_SYNTHETIC.csv"))
args = parser.parse_args()

df = pd.read_csv(args.data).dropna(subset=FEATURES + ["placed"])
X_train, X_test, y_train, y_test = train_test_split(df[FEATURES], df["placed"], test_size=0.2, random_state=42, stratify=df["placed"])

pipeline = Pipeline([("scaler", StandardScaler()), ("clf", LogisticRegression(max_iter=1000))])
pipeline.fit(X_train, y_train)
pred, proba = pipeline.predict(X_test), pipeline.predict_proba(X_test)[:, 1]

is_synthetic = "SYNTHETIC" in Path(args.data).name
metrics = {
    "model": "LogisticRegression", "data_file": Path(args.data).name,
    "data_source": "SYNTHETIC sample data - metrics are NOT evidence about real placements" if is_synthetic else "user supplied dataset",
    "n_records": len(df), "n_train": len(X_train), "n_test": len(X_test), "target": "placed (0/1)", "features": FEATURES,
    "accuracy": round(accuracy_score(y_test, pred), 4), "f1": round(f1_score(y_test, pred), 4),
    "precision": round(precision_score(y_test, pred), 4), "recall": round(recall_score(y_test, pred), 4),
    "roc_auc": round(roc_auc_score(y_test, proba), 4),
}
(ROOT / "models").mkdir(exist_ok=True)
joblib.dump({"pipeline": pipeline, "features": FEATURES}, ROOT / "models" / "placement_model.joblib")
(ROOT / "models" / "placement_metrics.json").write_text(json.dumps(metrics, indent=2))
print(json.dumps(metrics, indent=2))
