"""PDF text extraction, cleaning, section detection and STRUCTURED resume parsing.

Projects / experience are parsed into entries (title, description, technologies, confidence).
The parser never guesses: if a section cannot be parsed confidently it returns no entries and a note,
so the UI can ask the student to correct it instead of showing invented projects.
"""
import io
import re
import pdfplumber
from nlp.skills import extract_skills, SKILL_CATEGORY

MAX_PAGES = 10
MAX_ENTRIES = 8   # more entries than this almost always means a mis-parse

SECTION_HEADERS = {
    "summary": ["summary", "professional summary", "objective", "career objective", "profile", "about me", "about"],
    "education": ["education", "academic background", "academics", "educational qualification", "educational qualifications", "education details"],
    "skills": ["skills", "technical skills", "key skills", "core competencies", "technologies", "tech stack", "skills and tools", "tools and technologies"],
    "projects": ["projects", "academic projects", "personal projects", "project work", "technical projects", "key projects", "project experience"],
    "experience": ["experience", "work experience", "internships", "internship", "professional experience", "employment", "internship experience", "work history"],
    "certifications": ["certifications", "certificates", "courses", "licenses and certifications", "training", "training and certifications", "certifications and courses", "courses and certifications"],
    "achievements": ["achievements", "awards", "honors", "accomplishments", "extracurricular", "extracurricular activities", "awards and achievements", "achievements and awards", "extra curricular activities"],
}
HEADER_LOOKUP = {h: section for section, names in SECTION_HEADERS.items() for h in names}
BULLETS = ("•", "-", "*", "▪", "–", "·", "●", "○", "■", "◦", "➢", "➤", "✓", "►", "→")
MONTH = r"(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?"
DATE_RANGE = rf"(?:{MONTH}\s*)?\d{{4}}\s*(?:[-–—]|to)\s*(?:(?:{MONTH}\s*)?\d{{4}}|present|ongoing|current)"
DATE_ONLY = re.compile(rf"^\W*{DATE_RANGE}\W*$", re.I)
TRAILING_DATE = re.compile(rf"\s*[\(\[]?\s*{DATE_RANGE}\s*[\)\]]?\s*$", re.I)
TECH_LINE = re.compile(r"^(?:tech(?:nologies)?(?:\s*(?:stack|used))?|tools?(?:\s*used)?|built\s+with|stack|languages?)\s*[:\-–]\s*(.+)$", re.I)


def extract_text(pdf_bytes):
    if not pdf_bytes.startswith(b"%PDF"):
        raise ValueError("File is not a valid PDF")
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        if len(pdf.pages) > MAX_PAGES:
            raise ValueError(f"Resume has more than {MAX_PAGES} pages")
        return "\n".join((page.extract_text() or "") for page in pdf.pages)


def clean_text(text):
    text = re.sub(r"\(cid:\d+\)", "•", text)  # some PDFs expose bullet glyphs as "(cid:127)"
    text = text.replace("\uf0b7", "•").replace("\u00a0", " ")
    text = "".join(ch for ch in text if ch.isprintable() or ch == "\n")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.split("\n")]
    return "\n".join(line for line in lines if line)


def split_sections(text):
    sections = {"header": []}
    current = "header"
    for line in text.split("\n"):
        key = re.sub(r"[^a-z ]", " ", line.lower().replace("&", " and ")).strip()
        key = re.sub(r"\s+", " ", key)
        if len(line) <= 45 and key in HEADER_LOOKUP:
            current = HEADER_LOOKUP[key]
            sections.setdefault(current, [])
        else:
            sections[current].append(line)
    return {name: "\n".join(lines) for name, lines in sections.items() if lines}


# ---------------------------------------------------------------- entry parsing
def _is_bullet(line):
    return line.startswith(BULLETS)


def _strip_bullet(line):
    return line.lstrip("".join(BULLETS) + " ").strip()


def _split_title(raw):
    """'Sales Forecasting | Python, Pandas' -> ('Sales Forecasting', 'Python, Pandas'); dates and links are removed."""
    raw = re.sub(r"https?://\S+|www\.\S+", "", raw).strip(" -–—|")
    raw = TRAILING_DATE.sub("", raw).strip(" -–—|")
    m = re.match(r"^(.*)\s*(?:\||–|—|\s-\s)\s*(.+)$", raw)   # greedy: split at the LAST separator
    if m and extract_skills(m.group(2)):
        return m.group(1).strip(), m.group(2).strip()
    m = re.match(r"^(.*?)\s*\(([^)]*)\)\s*$", raw)
    if m and extract_skills(m.group(2)):
        return m.group(1).strip(), m.group(2).strip()
    return raw, ""


def _titlecase_ratio(text):
    words = [w for w in re.findall(r"[A-Za-z][A-Za-z+#.]*", text)]
    return sum(w[0].isupper() for w in words) / len(words) if words else 0


def _looks_like_heading(line, nxt):
    """A heading is short, starts with a capital, has no sentence ending, and is followed by a bullet / tech line /
    date line / long description line."""
    if len(line) > 100 or line[0].islower() or line.endswith((".", ";", ",")):
        return False
    next_ok = bool(nxt) and (_is_bullet(nxt) or TECH_LINE.match(_strip_bullet(nxt)) or DATE_ONLY.match(nxt) or len(nxt) > 60)
    return next_ok and (_titlecase_ratio(line) >= 0.5 or any(s in line for s in ("|", " – ", " — ")))


def parse_entries(section_text):
    """Return (entries, note). entries = [{title, description, technologies, confidence}]."""
    lines = [l for l in section_text.split("\n") if l.strip()]
    entries, cur, last = [], None, None   # last = kind of the previous line: heading / bullet / text / tech / date

    def new_entry(raw_title):
        title, tech = _split_title(raw_title)
        return {"title": title, "tech_text": tech, "bullets": [], "raw_title": raw_title}

    for i, line in enumerate(lines):
        nxt = lines[i + 1] if i + 1 < len(lines) else ""
        body = _strip_bullet(line)
        tech = TECH_LINE.match(body)
        if tech and cur:                                   # "Technologies: Python, Flask" belongs to the current entry
            cur["tech_text"] += ", " + tech.group(1); last = "tech"; continue
        if DATE_ONLY.match(line) and cur:                  # a date line is never a new entry
            last = "date"; continue
        if _is_bullet(line):
            if cur is None:
                cur = new_entry(""); entries.append(cur)  # orphan bullet: entry without title (will be dropped)
            cur["bullets"].append(body); last = "bullet"; continue

        # a plain text line: wrapped continuation, new heading, or description?
        prev = cur["bullets"][-1] if cur and cur["bullets"] else ""
        unfinished = bool(prev) and not prev.endswith((".", ";", "!", "?", ":"))
        has_separator = any(s in line for s in ("|", " – ", " — "))
        continuation = (last in ("bullet", "text") and unfinished and not has_separator
                        and (line[0].islower() or len(prev) >= 80))
        if continuation:
            cur["bullets"][-1] = prev + " " + line
            continue
        if _looks_like_heading(line, nxt):
            cur = new_entry(line); entries.append(cur); last = "heading"
        elif cur is not None:
            cur["bullets"].append(line); last = "text"
        # else: a loose line before any heading - ignored, never guessed as an entry

    result = []
    for e in entries:
        if not e["title"] or len(e["title"]) < 3:
            continue
        description = " ".join(e["bullets"]).strip()
        tokens = [t.strip(" .") for t in re.split(r"[,;/|]", e["tech_text"]) if t.strip(" .")][:12]
        skills = extract_skills(" ".join([e["raw_title"], e["tech_text"], description]))
        technologies = list(dict.fromkeys(tokens + [s for s in skills if s.lower() not in {t.lower() for t in tokens}]))
        if len(e["title"]) > 100 or e["title"].endswith(".") or (extract_skills(e["title"]) and len(e["title"].split()) <= 2):
            confidence = "low"
        elif description or e["tech_text"]:
            confidence = "high"
        else:
            confidence = "medium"
        result.append({"title": e["title"], "description": description, "technologies": technologies, "confidence": confidence})

    if not result:
        return [], "This section was found but its entries could not be identified confidently. Please add them manually."
    if len(result) > MAX_ENTRIES:
        return result, f"{len(result)} entries were detected, which is unusually many. Please review them."
    if any(r["confidence"] == "low" for r in result):
        return result, "Some entries are uncertain. Please review them."
    return result, None


# ---------------------------------------------------------------- other fields
def parse_education(section_text, full_text):
    lines = section_text.split("\n") if section_text else []
    cgpa = re.search(r"(?:cgpa|gpa)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)", full_text, re.I) or re.search(r"(\d\.\d{1,2})\s*/\s*10", section_text)
    degree = re.search(r"\b(b\.?\s?tech|b\.?\s?e\b\.?|bachelor[a-z ]*|m\.?\s?tech|m\.?\s?e\b\.?|master[a-z ]*|mca|bca|b\.?\s?sc|m\.?\s?sc|diploma|mba)\b", section_text, re.I)
    institution = next((l for l in lines if re.search(r"college|university|institute|school|academy", l, re.I)), None)
    return {
        "lines": lines[:6], "degree": degree.group(0).strip() if degree else None,
        "institution": institution, "cgpa": float(cgpa.group(1)) if cgpa else None,
        "years": sorted(set(re.findall(r"\b(?:19|20)\d{2}\b", section_text)))[:4],
        "percentages": re.findall(r"(\d{2}(?:\.\d+)?)\s*%", section_text)[:3],
    }


def parse_links(text):
    github = re.search(r"(?:https?://)?(?:www\.)?github\.com/([\w.-]+)", text, re.I)
    linkedin = re.search(r"(?:https?://)?(?:www\.)?linkedin\.com/in/([\w%-]+)", text, re.I)
    urls = set(re.findall(r"https?://[^\s)]+", text, re.I))
    other = sorted(u for u in urls if "github.com/" + (github.group(1).lower() if github else "~") + "/" not in u.lower()
                   and not re.search(r"linkedin\.com/in/|github\.com/[\w.-]+/?$", u, re.I))
    return {"github": f"https://github.com/{github.group(1)}" if github else None,
            "linkedin": f"https://www.linkedin.com/in/{linkedin.group(1)}" if linkedin else None, "other": other[:5]}


def merge_lines(section_text, limit=15):
    """One item per line, wrapped (lower-case) continuation lines are joined to the previous item."""
    items = []
    for line in [l for l in section_text.split("\n") if l.strip()]:
        body = _strip_bullet(line)
        if items and body[:1].islower() and not _is_bullet(line):
            items[-1] += " " + body
        elif len(body) >= 3:
            items.append(body)
    return items[:limit]


def chunk_text(text, size=120, overlap=20):
    words = text.split()
    step = size - overlap
    return [" ".join(words[i:i + size]) for i in range(0, len(words), step)] if words else []


def parse_resume(raw_text):
    text = clean_text(raw_text)
    sections = split_sections(text)
    skills = extract_skills(text)

    projects, projects_note = [], None
    if "projects" in sections:
        projects, projects_note = parse_entries(sections["projects"])
        projects_confidence = "low" if (not projects or projects_note) else "high"
    else:
        projects_confidence = "none"
        projects_note = "No Projects section was found in this resume."

    experience, experience_note = ([], "No Experience / Internship section was found.")
    if "experience" in sections:
        experience, experience_note = parse_entries(sections["experience"])

    certifications = merge_lines(sections.get("certifications", ""))
    achievements = merge_lines(sections.get("achievements", ""))
    links = parse_links(text)
    education = parse_education(sections.get("education", ""), text)

    features = {
        "word_count": len(text.split()),
        "num_sections": len([s for s in sections if s != "header"]),
        "num_skills": len(skills),
        "num_skill_categories": len({SKILL_CATEGORY[s] for s in skills}),
        "num_projects": len(projects),
        "num_experience_entries": len(experience),
        "num_certifications": len(certifications),
        "has_summary": int("summary" in sections),
        "has_education": int("education" in sections),
        "has_skills_section": int("skills" in sections),
        "num_links": int(bool(links["github"])) + int(bool(links["linkedin"])) + len(links["other"]),
        "num_quantified_achievements": len(re.findall(
            r"(?<![\w.])\d[\d,.]*\s?(?:%|percent\b|x\b|k\b|\+|users\b|students\b|records\b|requests\b|ms\b)", text, re.I)),
    }
    section_analysis = {n: {"present": bool(sections.get(n)), "word_count": len(sections.get(n, "").split())}
                        for n in ["summary", "education", "skills", "projects", "experience", "certifications"]}
    chunks = [{"section": n, "text": p} for n, body in sections.items() for p in chunk_text(body)]

    return {
        "text": text, "sections": sections, "skills": skills, "education": education,
        "projects": projects, "projects_confidence": projects_confidence, "projects_note": projects_note,
        "experience": experience, "experience_note": experience_note if not experience else None,
        "certifications": certifications, "achievements": achievements, "links": links,
        "section_analysis": section_analysis, "features": features, "chunks": chunks,
    }


def build_feedback(parsed):
    """Rule-based strengths / weaknesses (Gemini's written advice is generated separately, on request)."""
    f, strengths, weaknesses, tips = parsed["features"], [], [], []

    def check(ok, good, bad, tip):
        if ok:
            strengths.append(good)
        else:
            weaknesses.append(bad)
            tips.append(tip)

    check(f["num_skills"] >= 10, f"{f['num_skills']} recognised technical skills listed", f"Only {f['num_skills']} recognised technical skills found",
          "Add a clear Technical Skills section grouped by category (languages, frameworks, databases, tools).")
    check(f["num_projects"] >= 2, f"{f['num_projects']} projects described", f"{f['num_projects']} project(s) detected",
          "Add 2-3 projects with a short description, the tech stack used, and your specific contribution.")
    check(f["num_experience_entries"] >= 1, "Internship / experience entry present", "No internship or experience entry detected",
          "Add internships, freelance work, open-source contributions or hackathons.")
    check(f["num_certifications"] >= 1, "Certifications listed", "No certifications detected", "Add relevant certifications or completed online courses.")
    check(f["num_quantified_achievements"] >= 3, "Achievements are quantified with numbers", "Few or no quantified achievements",
          "Quantify real impact where you can, e.g. 'reduced API latency by 30%' - only if it is true.")
    check(f["has_summary"], "Has a professional summary", "No summary/objective section", "Add a 2-3 line professional summary stating your target role and strongest skills.")
    check(f["num_links"] >= 1, "Contains profile/project links", "No GitHub / LinkedIn / project links found", "Add your GitHub and LinkedIn links so recruiters can verify your work.")
    check(200 <= f["word_count"] <= 900, "Resume length is reasonable", "Resume is too short" if f["word_count"] < 200 else "Resume is very long",
          "Aim for one page (about 300-600 words) for a fresher resume.")
    return {"strengths": strengths, "weaknesses": weaknesses, "recommendations": tips}
