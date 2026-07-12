"""
Generates synthetic datasets used to train the placement, resume and
clustering models. We didn't have access to real placement records from
our college TPO, so this creates a realistic-looking dataset based on
rough rules of thumb (higher CGPA + DSA + projects = higher chance of
getting placed etc.) plus random noise so it isn't just a formula.

Run this once before running training/train_models.py:
    python datasets/generate_dataset.py
"""

import numpy as np
import pandas as pd

np.random.seed(42)

N_STUDENTS = 4000
N_RESUMES = 3200

COMPANIES = [
    "TCS", "Infosys", "Wipro", "Accenture", "Cognizant", "Google",
    "Microsoft", "Amazon", "Deloitte", "L&T Technology Services",
    "Jio Platforms", "Zydus Lifesciences", "Not Placed"
]


def generate_student_dataset():
    cgpa = np.clip(np.random.normal(7.2, 1.1, N_STUDENTS), 4.0, 10.0)
    dsa_score = np.clip(np.random.normal(58, 20, N_STUDENTS), 0, 100)
    resume_score = np.clip(np.random.normal(60, 18, N_STUDENTS), 5, 100)
    projects = np.clip(np.random.poisson(2.3, N_STUDENTS), 0, 8)
    certifications = np.clip(np.random.poisson(1.5, N_STUDENTS), 0, 6)
    communication_score = np.clip(np.random.normal(62, 17, N_STUDENTS), 0, 100)
    programming_skills = np.clip(np.random.normal(60, 19, N_STUDENTS), 0, 100)
    sql_score = np.clip(np.random.normal(55, 20, N_STUDENTS), 0, 100)
    problem_solving = np.clip(0.5 * dsa_score + 0.5 * np.random.normal(55, 18, N_STUDENTS), 0, 100)
    aptitude_score = np.clip(np.random.normal(58, 18, N_STUDENTS), 0, 100)

    # weighted score that drives the probability of placement, plus noise
    # so the model has to actually learn the relationship instead of us
    # hardcoding a formula in the Flask service.
    linear_combo = (
        0.22 * (cgpa / 10 * 100) +
        0.18 * dsa_score +
        0.12 * resume_score +
        0.06 * (projects / 8 * 100) +
        0.04 * (certifications / 6 * 100) +
        0.10 * communication_score +
        0.12 * programming_skills +
        0.06 * sql_score +
        0.06 * problem_solving +
        0.04 * aptitude_score
    )
    noise = np.random.normal(0, 5, N_STUDENTS)
    score = linear_combo + noise

    # convert score to a placement probability with a logistic curve,
    # then sample the actual placed/not-placed outcome from it
    prob = 1 / (1 + np.exp(-(score - 62) / 5))
    placed = np.random.binomial(1, prob)

    selected_company = []
    for p, c in zip(placed, cgpa):
        if p == 0:
            selected_company.append("Not Placed")
        elif c >= 8.0:
            selected_company.append(np.random.choice(["Google", "Microsoft", "Amazon"], p=[0.4, 0.35, 0.25]))
        elif c >= 7.0:
            selected_company.append(np.random.choice(["Jio Platforms", "Deloitte", "Zydus Lifesciences", "L&T Technology Services"]))
        else:
            selected_company.append(np.random.choice(["TCS", "Infosys", "Wipro", "Accenture", "Cognizant"]))

    df = pd.DataFrame({
        "cgpa": np.round(cgpa, 2),
        "dsa_score": np.round(dsa_score, 1),
        "resume_score": np.round(resume_score, 1),
        "projects": projects,
        "certifications": certifications,
        "communication_score": np.round(communication_score, 1),
        "programming_skills": np.round(programming_skills, 1),
        "sql_score": np.round(sql_score, 1),
        "problem_solving": np.round(problem_solving, 1),
        "aptitude_score": np.round(aptitude_score, 1),
        "placed": placed,
        "selected_company": selected_company
    })
    return df


def generate_resume_dataset():
    resume_length = np.clip(np.random.normal(500, 150, N_RESUMES), 150, 1200)  # word count
    technical_skills = np.clip(np.random.poisson(6, N_RESUMES), 0, 20)
    projects = np.clip(np.random.poisson(2.2, N_RESUMES), 0, 8)
    action_verbs = np.clip(np.random.poisson(7, N_RESUMES), 0, 25)
    achievements = np.clip(np.random.poisson(2, N_RESUMES), 0, 10)
    education = np.random.choice([1, 2, 3], N_RESUMES, p=[0.15, 0.55, 0.30])  # 1=basic 2=good 3=strong
    certifications = np.clip(np.random.poisson(1.4, N_RESUMES), 0, 6)
    github = np.random.binomial(1, 0.55, N_RESUMES)
    linkedin = np.random.binomial(1, 0.65, N_RESUMES)
    experience_months = np.clip(np.random.exponential(3, N_RESUMES), 0, 24)

    ideal_length_bonus = 100 - np.abs(resume_length - 550) / 6.5

    score = (
        0.20 * np.clip(ideal_length_bonus, 0, 100) +
        0.18 * np.clip(technical_skills / 20 * 100, 0, 100) +
        0.14 * np.clip(projects / 8 * 100, 0, 100) +
        0.12 * np.clip(action_verbs / 25 * 100, 0, 100) +
        0.10 * np.clip(achievements / 10 * 100, 0, 100) +
        0.08 * (education / 3 * 100) +
        0.06 * np.clip(certifications / 6 * 100, 0, 100) +
        0.06 * (github * 100) +
        0.03 * (linkedin * 100) +
        0.03 * np.clip(experience_months / 24 * 100, 0, 100)
    )
    score = np.clip(score + np.random.normal(0, 6, N_RESUMES), 5, 100)

    df = pd.DataFrame({
        "resume_length": np.round(resume_length).astype(int),
        "technical_skills": technical_skills,
        "projects": projects,
        "action_verbs": action_verbs,
        "achievements": achievements,
        "education": education,
        "certifications": certifications,
        "github": github,
        "linkedin": linkedin,
        "experience_months": np.round(experience_months, 1),
        "resume_score": np.round(score, 1)
    })
    return df


if __name__ == "__main__":
    students_df = generate_student_dataset()
    students_df.to_csv("datasets/students_dataset.csv", index=False)
    print(f"Saved datasets/students_dataset.csv ({len(students_df)} rows)")
    print(f"Placement rate: {students_df['placed'].mean() * 100:.1f}%")

    resumes_df = generate_resume_dataset()
    resumes_df.to_csv("datasets/resumes_dataset.csv", index=False)
    print(f"Saved datasets/resumes_dataset.csv ({len(resumes_df)} rows)")
