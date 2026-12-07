// Works out HOW MUCH evidence a student has for each skill. Declared skills are not treated as proof.
const { findSkillsInText, normalizeSkill } = require('./catalog');

// Evidence levels: the stronger the source, the higher the weight
const LEVELS = { declared: 0.4, resume: 0.6, project: 0.8, certification: 0.9, experience: 1.0 };

function buildEvidence(profile, resume) {
  const evidence = {}; // skill -> { level, source }
  const add = (skill, source) => {
    if (!evidence[skill] || evidence[skill].level < LEVELS[source]) evidence[skill] = { level: LEVELS[source], source };
  };

  [...(profile.programmingLanguages || []), ...(profile.technicalSkills || []), ...(profile.frameworks || [])]
    .forEach((name) => { const skill = normalizeSkill(name); if (skill) add(skill, 'declared'); });

  (resume?.skills || []).forEach((skill) => add(skill, 'resume'));

  const asText = (x) => (typeof x === 'string' ? x : [x.title, x.description, (x.technologies || []).join(' ')].join(' '));
  if (resume && (resume.projectsConfidence !== 'low' || resume.projectsConfirmed)) {
    (resume.projects || []).forEach((p) => findSkillsInText(asText(p)).forEach((s) => add(s, 'project')));
  }
  (resume?.experience || []).forEach((e) => findSkillsInText(asText(e)).forEach((s) => add(s, 'experience')));
  (profile.projects || []).forEach((p) =>
    findSkillsInText([p.title, p.description, (p.technologies || []).join(' ')].join(' ')).forEach((s) => add(s, 'project')));
  (profile.experience || []).forEach((e) =>
    findSkillsInText([e.role, e.description].join(' ')).forEach((s) => add(s, 'experience')));
  (profile.certifications || []).forEach((c) =>
    findSkillsInText([c.name, c.issuer].join(' ')).forEach((s) => add(s, 'certification')));

  return evidence;
}

module.exports = { buildEvidence, LEVELS };
