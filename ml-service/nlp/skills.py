"""Skill extraction from free text using the shared skills catalog."""
import json
import os
import re
from pathlib import Path

SHARED_DIR = Path(os.environ.get("SHARED_DIR", Path(__file__).resolve().parents[2] / "shared"))
CATALOG = json.loads((SHARED_DIR / "skills_catalog.json").read_text(encoding="utf-8"))

AMBIGUOUS = set(CATALOG["ambiguous"])          # single-letter skills such as "c" and "r"
SKILL_CATEGORY = {}                            # skill -> category key
_PATTERNS = {}                                 # skill -> compiled regex


def _term(term):
    # the term must not be glued to other letters/symbols (so "java" does not match "javascript")
    return r"(?<![A-Za-z0-9+#.])" + re.escape(term) + r"(?![A-Za-z0-9+#])"


for _cat, _info in CATALOG["categories"].items():
    for _skill, _aliases in _info["skills"].items():
        SKILL_CATEGORY[_skill] = _cat
        terms = list(_aliases) + ([] if _skill in AMBIGUOUS else [_skill])
        _PATTERNS[_skill] = re.compile("|".join(_term(t) for t in terms), re.I) if terms else None

# "C" / "R" are only counted when written as a capital letter inside a list such as "C, C++, Python"
_AMBIGUOUS_PATTERNS = {
    s: re.compile(r"(?:^|(?<=[,;/|•·:(\s]))" + s.upper() + r"(?=\s*(?:[,;/|•·)]|$))", re.M) for s in AMBIGUOUS
}


def extract_skills(text):
    """Return the catalog skills found in the text (canonical names, catalog order)."""
    found = []
    for skill, pattern in _PATTERNS.items():
        hit = bool(pattern and pattern.search(text))
        if not hit and skill in AMBIGUOUS:
            hit = bool(_AMBIGUOUS_PATTERNS[skill].search(text))
        if hit:
            found.append(skill)
    return found
