"""Resume parser unit tests.   Run from ml-service/:   python -m unittest discover -s tests -v"""
import unittest
from nlp.resume_parser import parse_resume

RESUME = """Jeel Patel
github.com/jeelpatel | linkedin.com/in/jeel-patel-123
EDUCATION
Government Engineering College, Gandhinagar
B.E. Computer Engineering 2022 - 2026 CGPA: 8.4
TECHNICAL SKILLS
Languages: Python, C++, SQL, JavaScript
PROJECTS
PlacementIQ - AI Placement Platform | React, Node.js, Flask, FAISS Jan 2026 - Present
(cid:127) Built a placement intelligence platform with resume analysis and semantic company matching using
sentence transformers and FAISS for retrieval
(cid:127) Designed REST APIs and MongoDB schemas
Technologies: Python, scikit-learn, Docker
Sales Forecasting System
Jun 2025 - Jul 2025
(cid:127) Trained regression models with pandas and scikit-learn
(cid:127) Reduced forecasting error by 12% on the test set
Tech Stack: Python, Pandas, Matplotlib
INTERNSHIPS
Data Science Intern - Sample Corp
Jun 2025 - Aug 2025
(cid:127) Cleaned data and wrote SQL queries
CERTIFICATIONS
Machine Learning Specialization - Coursera
Google Cloud Fundamentals
Python for Everybody
Java Programming Masterclass
SQL Bootcamp
Docker Essentials
ACHIEVEMENTS
Winner of college hackathon 2025 among 40 teams"""


class ResumeParserTests(unittest.TestCase):
    def test_exactly_two_projects_wrapped_lines_and_tech_lines(self):
        r = parse_resume(RESUME)
        self.assertEqual([p["title"] for p in r["projects"]], ["PlacementIQ - AI Placement Platform", "Sales Forecasting System"])
        self.assertIn("FAISS for retrieval", r["projects"][0]["description"])       # wrapped line was joined
        self.assertIn("Docker", r["projects"][0]["technologies"])                     # "Technologies:" line attached
        self.assertEqual(r["projects_confidence"], "high")

    def test_internships_and_certifications_are_not_projects(self):
        r = parse_resume(RESUME)
        self.assertEqual(len(r["experience"]), 1)
        self.assertEqual(len(r["certifications"]), 6)
        self.assertFalse(any("Intern" in p["title"] or "Specialization" in p["title"] for p in r["projects"]))

    def test_links_education_achievements(self):
        r = parse_resume(RESUME)
        self.assertEqual(r["links"]["github"], "https://github.com/jeelpatel")
        self.assertEqual(r["links"]["linkedin"], "https://www.linkedin.com/in/jeel-patel-123")
        self.assertEqual(r["education"]["cgpa"], 8.4)
        self.assertEqual(len(r["achievements"]), 1)

    def test_missing_projects_section_is_not_guessed(self):
        r = parse_resume("EDUCATION\nGEC\nSKILLS\nPython, Java\nCERTIFICATIONS\nJava Masterclass")
        self.assertEqual(r["projects"], [])
        self.assertEqual(r["projects_confidence"], "none")
        self.assertIn("No Projects section", r["projects_note"])

    def test_skill_list_in_projects_section_is_not_projects(self):
        r = parse_resume("PROJECTS\nPython\nJava\nHTML\nCSS\nSQL\nGit\nSKILLS\nPython")
        self.assertEqual(r["projects"], [])
        self.assertEqual(r["projects_confidence"], "low")

    def test_paragraph_style_projects(self):
        r = parse_resume("PROJECTS\nLibrary Management System\nA desktop application for managing books and members built using Java and MySQL with login and reports.\nWeather Dashboard\nA web page that shows weather forecasts using a public API with charts built in JavaScript.\nSKILLS\nJava")
        self.assertEqual([p["title"] for p in r["projects"]], ["Library Management System", "Weather Dashboard"])


if __name__ == "__main__":
    unittest.main()
