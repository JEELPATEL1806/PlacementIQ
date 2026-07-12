"""
Trains all 3 ML models used by the placement platform:
1. Logistic Regression      -> placement probability
2. Random Forest Regressor  -> resume score
3. KMeans                   -> student segmentation (Excellent/Good/Average)

Run from the ml-service/ folder:
    python datasets/generate_dataset.py   (only needed once, or to regenerate)
    python training/train_models.py

Saves trained models to saved_models/ and evaluation reports to reports/.
"""

import json
import os

import joblib
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score, precision_score, recall_score, f1_score,
    roc_auc_score, confusion_matrix, mean_absolute_error,
    r2_score, silhouette_score
)
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATASET_DIR = os.path.join(BASE_DIR, "datasets")
MODEL_DIR = os.path.join(BASE_DIR, "saved_models")
REPORT_DIR = os.path.join(BASE_DIR, "reports")
PREPROCESS_DIR = os.path.join(BASE_DIR, "preprocessing")

os.makedirs(MODEL_DIR, exist_ok=True)
os.makedirs(REPORT_DIR, exist_ok=True)
os.makedirs(PREPROCESS_DIR, exist_ok=True)

PLACEMENT_FEATURES = [
    "cgpa", "dsa_score", "resume_score", "projects", "certifications",
    "communication_score", "programming_skills", "sql_score",
    "problem_solving", "aptitude_score"
]

CLUSTER_FEATURES = [
    "cgpa", "resume_score", "projects", "communication_score",
    "dsa_score", "programming_skills"
]

RESUME_FEATURES = [
    "resume_length", "technical_skills", "projects", "action_verbs",
    "achievements", "education", "certifications", "github",
    "linkedin", "experience_months"
]


def train_placement_model(df):
    print("\n=== Training Model 1: Placement Prediction (Logistic Regression) ===")
    X = df[PLACEMENT_FEATURES]
    y = df["placed"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    model = LogisticRegression(max_iter=1000, C=1.0)
    model.fit(X_train_scaled, y_train)

    y_pred = model.predict(X_test_scaled)
    y_proba = model.predict_proba(X_test_scaled)[:, 1]

    metrics = {
        "accuracy": round(accuracy_score(y_test, y_pred), 4),
        "precision": round(precision_score(y_test, y_pred), 4),
        "recall": round(recall_score(y_test, y_pred), 4),
        "f1_score": round(f1_score(y_test, y_pred), 4),
        "roc_auc": round(roc_auc_score(y_test, y_proba), 4),
        "confusion_matrix": confusion_matrix(y_test, y_pred).tolist(),
        "features": PLACEMENT_FEATURES
    }
    print(json.dumps(metrics, indent=2))

    joblib.dump(model, os.path.join(MODEL_DIR, "placement_model.pkl"))
    joblib.dump(scaler, os.path.join(PREPROCESS_DIR, "placement_scaler.pkl"))

    with open(os.path.join(REPORT_DIR, "placement_model_report.json"), "w") as f:
        json.dump(metrics, f, indent=2)

    return metrics


def train_resume_model(df):
    print("\n=== Training Model 2: Resume Scoring (Random Forest Regressor) ===")
    X = df[RESUME_FEATURES]
    y = df["resume_score"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42
    )

    model = RandomForestRegressor(
        n_estimators=100, max_depth=8, min_samples_leaf=4, random_state=42
    )
    model.fit(X_train, y_train)

    y_pred = model.predict(X_test)

    metrics = {
        "mae": round(mean_absolute_error(y_test, y_pred), 3),
        "r2_score": round(r2_score(y_test, y_pred), 4),
        "feature_importances": dict(zip(RESUME_FEATURES, np.round(model.feature_importances_, 4).tolist())),
        "features": RESUME_FEATURES
    }
    print(json.dumps(metrics, indent=2))

    joblib.dump(model, os.path.join(MODEL_DIR, "resume_model.pkl"))

    with open(os.path.join(REPORT_DIR, "resume_model_report.json"), "w") as f:
        json.dump(metrics, f, indent=2)

    return metrics


def train_cluster_model(df):
    print("\n=== Training Model 3: Student Segmentation (KMeans) ===")
    X = df[CLUSTER_FEATURES]

    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    model = KMeans(n_clusters=3, random_state=42, n_init=10)
    labels = model.fit_predict(X_scaled)

    sil_score = silhouette_score(X_scaled, labels)

    # KMeans doesn't know which cluster is "best" - we rank clusters by
    # their average scaled feature value and map them to human labels
    cluster_means = pd.DataFrame(X_scaled, columns=CLUSTER_FEATURES)
    cluster_means["cluster"] = labels
    ranked = cluster_means.groupby("cluster").mean().mean(axis=1).sort_values()
    ordered_clusters = ranked.index.tolist()  # worst -> best
    label_map = {
        ordered_clusters[0]: "Average",
        ordered_clusters[1]: "Good",
        ordered_clusters[2]: "Excellent"
    }

    metrics = {
        "silhouette_score": round(sil_score, 4),
        "cluster_label_map": {str(k): v for k, v in label_map.items()},
        "cluster_sizes": pd.Series(labels).value_counts().to_dict(),
        "features": CLUSTER_FEATURES
    }
    print(json.dumps(metrics, indent=2, default=str))

    joblib.dump(model, os.path.join(MODEL_DIR, "cluster_model.pkl"))
    joblib.dump(scaler, os.path.join(PREPROCESS_DIR, "cluster_scaler.pkl"))
    joblib.dump(label_map, os.path.join(PREPROCESS_DIR, "cluster_label_map.pkl"))

    with open(os.path.join(REPORT_DIR, "cluster_model_report.json"), "w") as f:
        json.dump(metrics, f, indent=2, default=str)

    return metrics


if __name__ == "__main__":
    students_path = os.path.join(DATASET_DIR, "students_dataset.csv")
    resumes_path = os.path.join(DATASET_DIR, "resumes_dataset.csv")

    if not os.path.exists(students_path) or not os.path.exists(resumes_path):
        print("Datasets not found, generating them first...")
        os.system(f'python "{os.path.join(DATASET_DIR, "generate_dataset.py")}"')

    students_df = pd.read_csv(students_path)
    resumes_df = pd.read_csv(resumes_path)

    placement_metrics = train_placement_model(students_df)
    resume_metrics = train_resume_model(resumes_df)
    cluster_metrics = train_cluster_model(students_df)

    print("\n=== All models trained and saved to saved_models/ ===")
