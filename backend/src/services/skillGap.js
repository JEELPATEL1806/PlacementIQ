// Compares required skills with the student's evidence.
//   matched  = skill appears in the resume / projects / experience (evidence >= 0.6)
//   partial  = only declared (no proof yet) OR the student has a related skill (e.g. PyTorch for TensorFlow)
//   missing  = nothing found
const { relatedSkills } = require('./catalog');

function analyzeGap(requiredSkills, evidence) {
  const matched = [], partial = [], missing = [];
  requiredSkills.forEach((skill, index) => {
    const own = evidence[skill];
    const importance = index < Math.ceil(requiredSkills.length / 2) ? 'high' : 'medium'; // job lists skills by importance
    if (own && own.level >= 0.6) {
      matched.push({ skill, source: own.source });
    } else if (own) {
      partial.push({ skill, priority: 'medium', reason: 'Declared but not backed by your resume, projects or experience' });
    } else {
      const related = relatedSkills(skill).find((r) => evidence[r]);
      if (related) partial.push({ skill, priority: 'medium', reason: `You have a related skill: ${related}` });
      else missing.push({ skill, priority: importance });
    }
  });

  const ratio = requiredSkills.length ? missing.length / requiredSkills.length : 0;
  const priority = ratio >= 0.5 ? 'high' : ratio >= 0.25 ? 'medium' : 'low';

  const nextSteps = [
    ...missing.filter((m) => m.priority === 'high').slice(0, 3).map((m) => `Learn ${m.skill} first - it is one of the top requirements.`),
    ...partial.slice(0, 2).map((p) => `Build a small project that proves your ${p.skill} knowledge.`),
    ...missing.filter((m) => m.priority !== 'high').slice(0, 2).map((m) => `Add ${m.skill} to your learning plan.`),
  ];
  return { totalRequired: requiredSkills.length, matched, partial, missing, priority, nextSteps };
}

module.exports = { analyzeGap };
