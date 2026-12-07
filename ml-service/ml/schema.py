"""Feature schemas used by BOTH training scripts and the API (so preprocessing is identical)."""

# Placement model inputs and the valid range for each one
PLACEMENT_FEATURES = {
    "cgpa": (0, 10),
    "backlogs": (0, 20),
    "num_projects": (0, 30),
    "num_internships": (0, 10),
    "num_certifications": (0, 30),
    "skill_score": (0, 100),
}

# K-Means segmentation inputs (the placement label is NOT used here)
CLUSTER_FEATURES = ["cgpa", "skill_score", "num_projects", "num_internships", "num_certifications", "resume_score"]

# Resume scoring model inputs (all computed from the parsed resume)
RESUME_FEATURES = [
    "word_count", "num_sections", "num_skills", "num_skill_categories", "num_projects",
    "num_experience_entries", "num_certifications", "has_summary", "has_education",
    "has_skills_section", "num_links", "num_quantified_achievements",
]
