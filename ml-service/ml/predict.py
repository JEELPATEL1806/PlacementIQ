"""Loads the trained models and runs predictions / clustering."""
import json
import joblib
import numpy as np
import pandas as pd
from pathlib import Path
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler
from ml.schema import PLACEMENT_FEATURES, CLUSTER_FEATURES, RESUME_FEATURES

ROOT = Path(__file__).resolve().parents[1]
_cache = {}


def _load(name):
    if name not in _cache:
        path = ROOT / "models" / name
        if not path.exists():
            raise FileNotFoundError(f"{name} not found. Train it first (see README: 'Train the models').")
        _cache[name] = joblib.load(path)
    return _cache[name]


def model_info():
    info = {}
    for key in ["resume", "placement"]:
        f = ROOT / "models" / f"{key}_metrics.json"
        info[key] = json.loads(f.read_text()) if f.exists() else None
    return info


def score_resume(features):
    bundle = _load("resume_model.joblib")
    row = pd.DataFrame([{k: float(features.get(k, 0)) for k in bundle["features"]}])
    return float(np.clip(bundle["model"].predict(row)[0], 0, 100))


def predict_placement(data):
    """Validate inputs, scale them exactly like in training, return label + probability + contributing factors."""
    values = {}
    for name, (low, high) in PLACEMENT_FEATURES.items():
        if name not in data or data[name] is None:
            raise ValueError(f"Missing input: {name}")
        value = float(data[name])
        if not low <= value <= high:
            raise ValueError(f"{name} must be between {low} and {high}")
        values[name] = value
    bundle = _load("placement_model.joblib")
    pipe = bundle["pipeline"]
    row = pd.DataFrame([values])[bundle["features"]]
    probability = float(pipe.predict_proba(row)[0][1])
    # contribution of each feature = coefficient * standardised value (positive pushes towards "placed")
    scaled = pipe.named_steps["scaler"].transform(row)[0]
    coefs = pipe.named_steps["clf"].coef_[0]
    factors = sorted(({"feature": f, "value": values[f], "impact": round(float(c * s), 3)}
                      for f, c, s in zip(bundle["features"], coefs, scaled)), key=lambda x: x["impact"])
    return {"prediction": "likely_placed" if probability >= 0.5 else "less_likely_placed",
            "probability": round(probability, 4), "factors": factors}


def _elbow_k(inertias, ks):
    """Elbow = the point farthest from the straight line joining the first and last inertia values."""
    x = (np.array(ks) - ks[0]) / (ks[-1] - ks[0])
    y = (np.array(inertias) - min(inertias)) / (max(inertias) - min(inertias))
    return ks[int(np.argmax(np.abs(y - (1 - x))))]  # line from (0,1) to (1,0)


def cluster_students(rows, student=None, min_rows=10):
    """K-Means on CLUSTER_FEATURES. Falls back to the sample cohort when there are too few real students."""
    source = "platform students"
    if len(rows) < min_rows:
        rows = pd.read_csv(ROOT / "data" / "placement_students_SYNTHETIC.csv")[CLUSTER_FEATURES].to_dict("records")
        source = "SYNTHETIC sample cohort (fewer than %d real students on the platform)" % min_rows
    df = pd.DataFrame(rows)[CLUSTER_FEATURES]
    df = df.apply(pd.to_numeric, errors="coerce").fillna(df.median(numeric_only=True))  # missing values -> median
    scaler = StandardScaler()
    X = scaler.fit_transform(df)

    ks = list(range(2, min(8, len(df) - 1) + 1))
    inertias = [float(KMeans(n_clusters=k, n_init=10, random_state=42).fit(X).inertia_) for k in ks]
    best_k = _elbow_k(inertias, ks) if len(ks) > 2 else ks[0]
    km = KMeans(n_clusters=best_k, n_init=10, random_state=42).fit(X)

    # describe each cluster by how its centre differs from the overall average (in standard deviations)
    clusters = []
    for c in range(best_k):
        members = df[km.labels_ == c]
        z = km.cluster_centers_[c]
        high = [f for f, v in zip(CLUSTER_FEATURES, z) if v > 0.5]
        low = [f for f, v in zip(CLUSTER_FEATURES, z) if v < -0.5]
        clusters.append({
            "cluster": c, "size": int(len(members)),
            "averages": {f: round(float(members[f].mean()), 2) for f in CLUSTER_FEATURES},
            "above_average": high, "below_average": low,
            "summary": ("Above average in " + ", ".join(high) if high else "Near average overall")
                       + ("; below average in " + ", ".join(low) if low else ""),
        })

    pca = PCA(n_components=2, random_state=42).fit(X)
    coords = pca.transform(X)
    step = max(1, len(df) // 400)  # at most ~400 points are sent to the chart
    points = [{"x": round(float(coords[i][0]), 3), "y": round(float(coords[i][1]), 3), "cluster": int(km.labels_[i])}
              for i in range(0, len(df), step)]

    result = {"data_source": source, "n_rows": len(df), "features": CLUSTER_FEATURES, "k": best_k,
              "elbow": [{"k": k, "inertia": round(i, 2)} for k, i in zip(ks, inertias)],
              "silhouette": round(float(silhouette_score(X, km.labels_)), 3), "clusters": clusters, "points": points,
              "student": None}
    if student:
        s = pd.DataFrame([{f: float(student.get(f) or df[f].median()) for f in CLUSTER_FEATURES}])
        s_scaled = scaler.transform(s)
        sx = pca.transform(s_scaled)[0]
        result["student"] = {"cluster": int(km.predict(s_scaled)[0]), "x": round(float(sx[0]), 3), "y": round(float(sx[1]), 3)}
    return result
