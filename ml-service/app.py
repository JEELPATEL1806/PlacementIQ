"""
AI Placement Platform - ML Service
Flask microservice that serves predictions from the trained scikit-learn
models (see training/train_models.py). Run train_models.py at least once
before starting this so saved_models/*.pkl exist.
"""

import os

import joblib
import numpy as np
import pandas as pd
from flask import Flask, request, jsonify
from flask_cors import CORS
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from datetime import datetime

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = os.path.join(BASE_DIR, "saved_models")
PREPROCESS_DIR = os.path.join(BASE_DIR, "preprocessing")

PLACEMENT_FEATURES = [
    "cgpa", "dsa_score", "resume_score", "projects", "certifications",
    "communication_score", "programming_skills", "sql_score",
    "problem_solving", "aptitude_score"
]

RESUME_FEATURES = [
    "resume_length", "technical_skills", "projects", "action_verbs",
    "achievements", "education", "certifications", "github",
    "linkedin", "experience_months"
]

CLUSTER_FEATURES = [
    "cgpa", "resume_score", "projects", "communication_score",
    "dsa_score", "programming_skills"
]

# ============================================================
# LOAD TRAINED MODELS AT STARTUP
# ============================================================
models_loaded = False
try:
    placement_model = joblib.load(os.path.join(MODEL_DIR, "placement_model.pkl"))
    placement_scaler = joblib.load(os.path.join(PREPROCESS_DIR, "placement_scaler.pkl"))
    resume_model = joblib.load(os.path.join(MODEL_DIR, "resume_model.pkl"))
    cluster_model = joblib.load(os.path.join(MODEL_DIR, "cluster_model.pkl"))
    cluster_scaler = joblib.load(os.path.join(PREPROCESS_DIR, "cluster_scaler.pkl"))
    cluster_label_map = joblib.load(os.path.join(PREPROCESS_DIR, "cluster_label_map.pkl"))
    models_loaded = True
    print("All trained models loaded successfully")
except FileNotFoundError as e:
    print(f"⚠️  Could not load models: {e}")
    print("⚠️  Run: python datasets/generate_dataset.py && python training/train_models.py")


def normalize_skill(skill):
    return skill.lower().strip()


# ============================================================
# MODEL 1: PLACEMENT PREDICTION (Logistic Regression)
# ============================================================

def build_placement_feature_vector(student_data, company_data=None):
    """
    Turns the raw student profile (as sent by the Express backend) into
    the 10 features the placement model was trained on. If a company is
    given, skill match against that specific company nudges the
    programming_skills feature a bit since the trained model has no
    notion of "this specific company's tech stack".
    """
    cgpa = float(student_data.get("cgpa", 0))
    dsa_score = float(student_data.get("dsaScore", 50))
    resume_score = float(student_data.get("resumeScore", 50))
    projects = len(student_data.get("projects", []))
    certifications = len(student_data.get("certifications", []))
    communication_score = float(student_data.get("communicationScore", 50))
    sql_score = float(student_data.get("sqlScore", 50))
    problem_solving = float(student_data.get("problemSolving", 50))
    aptitude_score = float(student_data.get("aptitudeScore", 50))

    all_skills = [normalize_skill(s) for s in (
        student_data.get("skills", []) +
        student_data.get("programmingLanguages", []) +
        student_data.get("tools", [])
    )]
    programming_skills = float(student_data.get("programmingSkills", min(100, len(all_skills) * 6)))

    if company_data:
        required = [normalize_skill(s) for s in company_data.get("requiredSkills", [])]
        if required:
            match_rate = skill_match_rate(all_skills, required)
            # blend the generic programming_skills feature with how well
            # this student's skills line up with THIS company's stack
            programming_skills = 0.6 * programming_skills + 0.4 * (match_rate * 100)

    return {
        "cgpa": cgpa, "dsa_score": dsa_score, "resume_score": resume_score,
        "projects": projects, "certifications": certifications,
        "communication_score": communication_score, "programming_skills": programming_skills,
        "sql_score": sql_score, "problem_solving": problem_solving,
        "aptitude_score": aptitude_score
    }


def predict_placement_probability(student_data, company_data):
    feature_dict = build_placement_feature_vector(student_data, company_data)
    X = pd.DataFrame([feature_dict])[PLACEMENT_FEATURES]
    X_scaled = placement_scaler.transform(X)
    probability = placement_model.predict_proba(X_scaled)[0][1]
    probability_pct = round(min(95, max(5, probability * 100)))

    all_skills = [normalize_skill(s) for s in (
        student_data.get("skills", []) +
        student_data.get("programmingLanguages", []) +
        student_data.get("tools", [])
    )]
    required_skills = [normalize_skill(s) for s in company_data.get("requiredSkills", [])]
    preferred_skills = [normalize_skill(s) for s in company_data.get("preferredSkills", [])]

    req_match = skill_match_rate(all_skills, required_skills)
    pref_match = skill_match_rate(all_skills, preferred_skills) if preferred_skills else 0
    match_pct = round(req_match * 70 + pref_match * 30)

    return {
        "selectionProbability": probability_pct,
        "matchPercentage": match_pct,
        "featureBreakdown": {
            "requiredSkillMatch": round(req_match * 100),
            "preferredSkillMatch": round(pref_match * 100),
            "cgpaMet": student_data.get("cgpa", 0) >= company_data.get("minCGPA", 6.0)
        }
    }


# ============================================================
# MODEL 4: SKILL GAP ANALYSIS (TF-IDF + Cosine Similarity)
# ============================================================

def cosine_skill_similarity(skill_a, skill_b):
    """Character n-gram TF-IDF + cosine similarity between two skill
    strings, so close variants like 'js'/'javascript' or 'node'/'node.js'
    still score a reasonable similarity without a hand-written synonym
    dictionary."""
    try:
        vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 3))
        tfidf = vectorizer.fit_transform([skill_a, skill_b])
        return cosine_similarity(tfidf[0:1], tfidf[1:2])[0][0]
    except ValueError:
        return 0.0


def skill_match_rate(student_skills, required_skills):
    if not required_skills:
        return 1.0
    if not student_skills:
        return 0.0

    matched = 0
    for req in required_skills:
        if any(s == req or req in s or s in req or cosine_skill_similarity(req, s) > 0.35 for s in student_skills):
            matched += 1
    return matched / len(required_skills)


def tfidf_skill_gap(student_skills, required_skills, preferred_skills):
    student_norm = [normalize_skill(s) for s in student_skills]

    def analyze(skill_list):
        matched, missing = [], []
        for skill in skill_list:
            norm = normalize_skill(skill)
            direct_hit = any(norm == s or norm in s or s in norm for s in student_norm)
            best_sim = max((cosine_skill_similarity(norm, s) for s in student_norm), default=0.0)
            if direct_hit or best_sim > 0.35:
                matched.append(skill)
            else:
                missing.append(skill)
        return matched, missing

    matched_required, missing_required = analyze(required_skills)
    matched_preferred, missing_preferred = analyze(preferred_skills)

    return {
        "matchedRequired": matched_required,
        "missingRequired": missing_required,
        "matchedPreferred": matched_preferred,
        "missingPreferred": missing_preferred,
        "requiredMatchRate": len(matched_required) / len(required_skills) if required_skills else 1.0
    }


# ============================================================
# MODEL 2: RESUME SCORING (Random Forest Regressor)
# ============================================================

RESUME_ACTION_VERBS = ['developed', 'built', 'created', 'designed', 'implemented', 'led', 'managed',
    'improved', 'optimized', 'deployed', 'architected', 'engineered', 'collaborated', 'delivered']
RESUME_ACHIEVEMENT_PATTERN = [r'\d+%', r'\d+x', r'\d+\+', r'\d+ users', r'\d+ months', r'\d+ years']
RESUME_TECH_KEYWORDS = ['python', 'java', 'javascript', 'react', 'node', 'sql', 'docker', 'aws',
    'git', 'api', 'mongodb', 'html', 'css', 'typescript', 'c++', 'machine learning']


def extract_resume_features(text):
    import re
    lower_text = text.lower()
    word_count = len(text.split())

    technical_skills = sum(1 for k in RESUME_TECH_KEYWORDS if k in lower_text)
    action_verbs = sum(1 for v in RESUME_ACTION_VERBS if v in lower_text)
    achievements = sum(len(re.findall(p, lower_text)) for p in RESUME_ACHIEVEMENT_PATTERN)
    projects_mentioned = lower_text.count('project')
    certifications_mentioned = sum(1 for w in ['certified', 'certification', 'certificate'] if w in lower_text)
    github = 1 if 'github' in lower_text else 0
    linkedin = 1 if 'linkedin' in lower_text else 0

    has_degree_words = any(w in lower_text for w in ['b.tech', 'bachelor', 'b.e', 'computer engineering', 'university', 'college'])
    education_level = 2 if has_degree_words else 1
    if 'cgpa' in lower_text or 'gpa' in lower_text:
        education_level = 3

    experience_months = 0
    intern_matches = re.findall(r'(\d+)\s*(month|months)', lower_text)
    if intern_matches:
        experience_months = sum(int(m[0]) for m in intern_matches)

    return {
        "resume_length": word_count, "technical_skills": min(technical_skills, 20),
        "projects": min(projects_mentioned, 8), "action_verbs": min(action_verbs, 25),
        "achievements": min(achievements, 10), "education": education_level,
        "certifications": min(certifications_mentioned, 6), "github": github,
        "linkedin": linkedin, "experience_months": min(experience_months, 24)
    }


def ml_score_resume(text):
    feature_dict = extract_resume_features(text)
    X = pd.DataFrame([feature_dict])[RESUME_FEATURES]
    predicted_score = resume_model.predict(X)[0]
    total = int(np.clip(round(predicted_score), 5, 98))

    return {
        "total_score": total,
        "grade": 'A+' if total >= 85 else 'A' if total >= 75 else 'B+' if total >= 65 else 'B' if total >= 55 else 'C'
    }


# ============================================================
# MODEL 3: STUDENT SEGMENTATION (KMeans)
# ============================================================

def predict_cluster(student_data):
    cgpa = float(student_data.get("cgpa", 0))
    resume_score = float(student_data.get("resumeScore", 50))
    projects = len(student_data.get("projects", []))
    communication_score = float(student_data.get("communicationScore", 50))
    dsa_score = float(student_data.get("dsaScore", 50))
    programming_skills = float(student_data.get("programmingSkills", 50))

    feature_dict = {
        "cgpa": cgpa, "resume_score": resume_score, "projects": projects,
        "communication_score": communication_score, "dsa_score": dsa_score,
        "programming_skills": programming_skills
    }
    X = pd.DataFrame([feature_dict])[CLUSTER_FEATURES]
    X_scaled = cluster_scaler.transform(X)
    cluster_id = cluster_model.predict(X_scaled)[0]
    return cluster_label_map.get(cluster_id, "Good")


# ============================================================
# API ENDPOINTS
# ============================================================

@app.route('/health', methods=['GET'])
def health():
    return jsonify({
        'status': 'ok',
        'service': 'ML Service',
        'modelsLoaded': models_loaded,
        'timestamp': datetime.now().isoformat()
    })


@app.route('/predict/placement', methods=['POST'])
def predict_placement():
    data = request.get_json()
    student = data.get('student', {})
    company = data.get('company', {})

    if not student or not company:
        return jsonify({'error': 'student and company data required'}), 400
    if not models_loaded:
        return jsonify({'error': 'ML models not trained yet. Run train_models.py'}), 503

    result = predict_placement_probability(student, company)
    return jsonify(result)


@app.route('/predict/bulk', methods=['POST'])
def predict_bulk():
    data = request.get_json()
    student = data.get('student', {})
    companies = data.get('companies', [])

    if not models_loaded:
        return jsonify({'error': 'ML models not trained yet. Run train_models.py'}), 503

    results = []
    for company in companies:
        pred = predict_placement_probability(student, company)
        results.append({**pred, 'companyId': company.get('id'), 'companyName': company.get('name')})

    results.sort(key=lambda x: x['selectionProbability'], reverse=True)
    return jsonify({'predictions': results})


@app.route('/score/resume', methods=['POST'])
def score_resume():
    data = request.get_json()
    text = data.get('text', '')

    if not text:
        return jsonify({'error': 'Resume text required'}), 400
    if not models_loaded:
        return jsonify({'error': 'ML models not trained yet. Run train_models.py'}), 503

    result = ml_score_resume(text)
    return jsonify(result)


@app.route('/skills/gap', methods=['POST'])
def skill_gap():
    data = request.get_json()
    student_skills = data.get('studentSkills', [])
    required_skills = data.get('requiredSkills', [])
    preferred_skills = data.get('preferredSkills', [])

    result = tfidf_skill_gap(student_skills, required_skills, preferred_skills)
    return jsonify(result)


@app.route('/cluster/predict', methods=['POST'])
def cluster_predict():
    data = request.get_json()
    student = data.get('student', {})

    if not models_loaded:
        return jsonify({'error': 'ML models not trained yet. Run train_models.py'}), 503

    cluster_label = predict_cluster(student)
    return jsonify({'cluster': cluster_label})


@app.route('/recommend/skills', methods=['POST'])
def recommend_skills():
    data = request.get_json()
    missing_skills = data.get('missingSkills', [])

    recommendations = []
    for skill in missing_skills[:5]:
        recommendations.append({
            'skill': skill,
            'priority': 'High' if len(recommendations) < 2 else 'Medium',
            'estimatedWeeks': int(np.random.randint(2, 6)),
            'resources': [
                f'YouTube: {skill} Tutorial for Beginners',
                f'Coursera: {skill} Professional Certificate',
                f'{skill} Official Documentation',
                f'LeetCode: {skill} Practice Problems'
            ]
        })

    return jsonify({'recommendations': recommendations})


if __name__ == '__main__':
    print("🤖 ML Service starting on port 5001...")
    app.run(host='0.0.0.0', port=5001, debug=True)
