// Structured comparison of one student against one job: skills + eligibility (kept separate from semantic similarity)
const { analyzeGap } = require('./skillGap');

// "cse" / "computer science" / "Computer Engineering" all count as the same branch family
const BRANCH_FAMILIES = [
  ['computer', 'cse', 'cs', 'ce', 'software'], ['information technology', 'it'], ['electronics', 'ece', 'ec', 'electrical'],
  ['mechanical', 'me'], ['civil'], ['data science', 'artificial intelligence', 'ai', 'machine learning'],
];
function branchFamily(text) {
  const t = ` ${String(text).toLowerCase().replace(/[^a-z ]/g, ' ')} `;
  return BRANCH_FAMILIES.findIndex((family) => family.some((word) => t.includes(` ${word} `) || (word.length > 3 && t.includes(word))));
}

// Every check is pass / fail / unknown. A missing requirement is not checked; missing STUDENT data is "unknown",
// and when a company publishes no criteria at all the result is "unknown" - never silently "eligible".
function checkEligibility(profile, job, drive) {
  const rule = drive?.eligibility || {};
  const minCgpa = job.minCgpa ?? rule.minCgpa;
  const maxBacklogs = job.maxBacklogs ?? rule.maxBacklogs;
  const checks = [];

  if (minCgpa != null) {
    checks.push({ name: 'Minimum CGPA', required: String(minCgpa), yours: profile.cgpa ?? null,
      status: profile.cgpa == null ? 'unknown' : profile.cgpa >= minCgpa ? 'pass' : 'fail' });
  }
  if (maxBacklogs != null) {
    const backlogs = profile.backlogs ?? 0;
    checks.push({ name: 'Maximum backlogs', required: String(maxBacklogs), yours: backlogs, status: backlogs <= maxBacklogs ? 'pass' : 'fail' });
  }
  if (rule.graduationYears?.length) {
    checks.push({ name: 'Graduation year', required: rule.graduationYears.join(' / '), yours: profile.graduationYear ?? null,
      status: !profile.graduationYear ? 'unknown' : rule.graduationYears.includes(profile.graduationYear) ? 'pass' : 'fail' });
  }
  if (rule.branches?.length) {
    const allowed = new Set(rule.branches.map(branchFamily));
    checks.push({ name: 'Degree / branch', required: rule.branches.join(', '), yours: profile.branch || null,
      status: !profile.branch ? 'unknown' : allowed.has(branchFamily(profile.branch)) ? 'pass' : 'fail' });
  }
  const years = String(job.experience || '').match(/(\d+)\s*(?:-\s*\d+\s*)?\+?\s*years?/i);
  if (job.experience) {
    const needsExperience = years && Number(years[1]) > 0;
    checks.push({ name: 'Experience', required: job.experience, yours: `${(profile.experience || []).length} internship/experience entries`,
      status: needsExperience ? 'unknown' : 'pass' }); // fresher roles need none; years of experience cannot be verified from entries
  }

  let status;
  if (!checks.length) status = 'unknown';
  else if (checks.some((c) => c.status === 'fail')) status = 'not_eligible';
  else if (checks.some((c) => c.status === 'unknown')) status = 'unknown';
  else status = 'eligible';
  return { status, checks, note: checks.length ? null : 'No eligibility criteria are configured for this role, so eligibility is unknown.' };
}

// The signals stay separate: semanticSimilarity, skillMatchPercent, eligibility. rankScore only orders the list.
function evaluateJob(job, evidence, profile, semanticSimilarity, drive) {
  const gap = analyzeGap(job.requiredSkills, evidence);
  const eligibility = checkEligibility(profile, job, drive);
  const skillMatchRatio = gap.totalRequired ? (gap.matched.length + 0.5 * gap.partial.length) / gap.totalRequired : 0;
  const sem = Math.max(0, semanticSimilarity ?? 0);
  const eligibilityScore = { eligible: 1, unknown: 0.5, not_eligible: 0 }[eligibility.status];
  const rankScore = 0.5 * sem + 0.4 * skillMatchRatio + 0.1 * eligibilityScore; // NOT a probability of being hired
  return {
    jobId: String(job._id), companyId: String(job.company), companyName: job.companyName, role: job.role, description: job.description,
    location: job.location, requiredSkills: job.requiredSkills, programmingLanguages: job.programmingLanguages, experience: job.experience, isSample: job.isSample,
    matched: gap.matched, partial: gap.partial, missing: gap.missing, priority: gap.priority, nextSteps: gap.nextSteps, totalRequired: gap.totalRequired,
    skillMatchPercent: Math.round(skillMatchRatio * 100),
    semanticSimilarity: Math.round(sem * 1000) / 1000, semanticAvailable: semanticSimilarity != null,
    eligibility, overallScore: Math.round(rankScore * 100),
  };
}

module.exports = { evaluateJob, checkEligibility };
