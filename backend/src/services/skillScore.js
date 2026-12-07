/*
 Skill Score (0-100) - documented formula
 ----------------------------------------
 1. Every catalog skill the student has gets an evidence weight (see skillEvidence.js):
      declared only 0.4 | in resume 0.6 | used in a project 0.8 | certification 0.9 | work experience 1.0
 2. Category score = min(100, sum of weights of the skills found in that category / TARGET * 100)
    TARGET = how many well-evidenced skills count as "full marks" in that category.
 3. "Practical experience" = 50% projects (4 = full) + 30% internships/experience (2 = full) + 20% certifications (3 = full).
 4. Overall = weighted average of the categories using WEIGHTS below (they add up to 100).
*/
const { catalog, skillCategory, categoryLabels } = require('./catalog');

const WEIGHTS = { programming: 20, core_cs: 15, ml_ai: 15, web: 15, database: 10, tools: 5, practical: 20 };
const TARGETS = { programming: 4, core_cs: 5, ml_ai: 6, web: 5, database: 3, tools: 4 };
const round1 = (n) => Math.round(n * 10) / 10;

function calculateSkillScore(profile, evidence, roleCoreSkills = []) {
  const categories = [];
  for (const key of Object.keys(TARGETS)) {
    const skills = Object.keys(evidence).filter((s) => skillCategory[s] === key);
    const sum = skills.reduce((total, s) => total + evidence[s].level, 0);
    categories.push({
      key, label: categoryLabels[key], weight: WEIGHTS[key],
      score: round1(Math.min(100, (sum / TARGETS[key]) * 100)),
      supportedSkills: skills.filter((s) => evidence[s].level >= 0.6),
      declaredOnlySkills: skills.filter((s) => evidence[s].level < 0.6),
    });
  }
  const projects = (profile.projects || []).length;
  const experience = (profile.experience || []).length;
  const certs = (profile.certifications || []).length;
  categories.push({
    key: 'practical', label: 'Practical Project Experience', weight: WEIGHTS.practical,
    score: round1(100 * (0.5 * Math.min(projects, 4) / 4 + 0.3 * Math.min(experience, 2) / 2 + 0.2 * Math.min(certs, 3) / 3)),
    supportedSkills: [], declaredOnlySkills: [],
    detail: { projects, experience, certifications: certs },
  });

  const overall = round1(categories.reduce((t, c) => t + (c.score * c.weight) / 100, 0));
  const strongSkills = Object.keys(evidence).filter((s) => evidence[s].level >= 0.8);
  const unprovenSkills = Object.keys(evidence).filter((s) => evidence[s].level < 0.6);

  // recommended: core skills of the target role that the student does not have yet,
  // otherwise the first catalog skills of the weakest technical categories
  let recommendedSkills = roleCoreSkills.filter((s) => !evidence[s]).slice(0, 6);
  const weakest = [...categories].filter((c) => c.key !== 'practical').sort((a, b) => a.score - b.score).slice(0, 2);
  if (!recommendedSkills.length) {
    recommendedSkills = weakest.flatMap((c) => Object.keys(catalog.categories[c.key].skills).filter((s) => !evidence[s]).slice(0, 2));
  }

  const suggestions = [];
  weakest.forEach((c) => suggestions.push(`Strengthen "${c.label}" (score ${c.score}/100): build a small project that uses it.`));
  if (unprovenSkills.length) suggestions.push(`${unprovenSkills.length} skill(s) are only declared (${unprovenSkills.slice(0, 4).join(', ')}). Use them in a project or mention them in your resume to prove them.`);
  if (projects < 3) suggestions.push('Add more projects - practical experience carries 20% of the score.');
  if (!experience) suggestions.push('Add an internship, freelance task, or open-source contribution.');
  if (!certs) suggestions.push('Complete and list a relevant certification or course.');

  return { overall, categories, strongSkills, unprovenSkills, recommendedSkills, suggestions };
}

module.exports = { calculateSkillScore, WEIGHTS, TARGETS };
