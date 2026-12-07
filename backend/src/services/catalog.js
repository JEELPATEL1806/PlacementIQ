// Skill catalog helpers (same catalog file as the Python service, so both sides agree on skill names)
const catalog = require('../../../shared/skills_catalog.json');

const AMBIGUOUS = new Set(catalog.ambiguous);
const skillCategory = {};   // skill -> category key
const aliasToSkill = {};    // lower-case name or alias -> canonical skill
const patterns = {};        // skill -> RegExp

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const term = (t) => `(?<![A-Za-z0-9+#.])${escape(t)}(?![A-Za-z0-9+#])`;

for (const [cat, info] of Object.entries(catalog.categories)) {
  for (const [skill, aliases] of Object.entries(info.skills)) {
    skillCategory[skill] = cat;
    aliasToSkill[skill] = skill;
    aliases.forEach((a) => { if (!aliasToSkill[a]) aliasToSkill[a] = skill; });
    const terms = [...aliases, ...(AMBIGUOUS.has(skill) ? [] : [skill])];
    patterns[skill] = terms.length ? new RegExp(terms.map(term).join('|'), 'i') : null;
  }
}
// "C" / "R" only count when written as a capital letter in a list like "C, C++, Python"
const ambiguousPatterns = {};
AMBIGUOUS.forEach((s) => { ambiguousPatterns[s] = new RegExp(`(?:^|(?<=[,;/|•·:(\\s]))${s.toUpperCase()}(?=\\s*(?:[,;/|•·)]|$))`, 'm'); });

function findSkillsInText(text = '') {
  return Object.keys(patterns).filter((skill) =>
    (patterns[skill] && patterns[skill].test(text)) || (AMBIGUOUS.has(skill) && ambiguousPatterns[skill].test(text)));
}

// "React.js" -> "react", "JS" -> "javascript"; returns null if the skill is not in the catalog
function normalizeSkill(name = '') {
  const key = String(name).toLowerCase().trim();
  return aliasToSkill[key] || aliasToSkill[key.replace(/\(.*?\)/g, '').trim()] || null;
}

// Skills from the same family (e.g. tensorflow / pytorch) count as "related"
function relatedSkills(skill) {
  return catalog.families.filter((f) => f.includes(skill)).flat().filter((s) => s !== skill);
}

module.exports = {
  catalog, skillCategory, findSkillsInText, normalizeSkill, relatedSkills,
  categoryLabels: Object.fromEntries(Object.entries(catalog.categories).map(([k, v]) => [k, v.label])),
  skillsByCategory: Object.fromEntries(Object.entries(catalog.categories).map(([k, v]) => [k, Object.keys(v.skills)])),
};
