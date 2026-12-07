const router = require('express').Router();
const StudentProfile = require('../models/StudentProfile');
const SkillScore = require('../models/SkillScore');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const LeaderboardEntry = require('../models/LeaderboardEntry');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');
const { overallScore, WEIGHTS } = require('../services/leaderboard');
const { getLatestSkillScore } = require('../services/studentData');

// Who is on the board: demo (synthetic) students + real students who opted in + the logged-in student (always, for their own view).
// Never exposed: email, passwords, profile details beyond name / college / branch / scores.
router.get('/', asyncHandler(async (req, res) => {
  const { college, branch, year } = req.query;
  const me = await StudentProfile.findOne({ user: req.userId });
  await getLatestSkillScore(req.userId); // makes sure the logged-in student has a skill score
  const others = await StudentProfile.find({ leaderboardConsent: true, user: { $ne: req.userId } });
  const real = [me, ...others];
  const ids = real.map((p) => p.user);

  const skillRows = await SkillScore.aggregate([{ $match: { student: { $in: ids } } }, { $sort: { createdAt: -1 } }, { $group: { _id: '$student', overall: { $first: '$overall' } } }]);
  const skillById = Object.fromEntries(skillRows.map((r) => [String(r._id), r.overall]));
  const resumeById = Object.fromEntries((await ResumeAnalysis.find({ student: { $in: ids }, isActive: true }).select('student score')).map((r) => [String(r.student), r.score]));

  const demo = (await LeaderboardEntry.find().lean()).map((d) => ({ name: d.name, college: d.college, branch: d.branch, graduationYear: d.graduationYear, cgpa: d.cgpa, skillScore: d.skillScore, resumeScore: d.resumeScore, isDemo: true, isYou: false }));
  const realEntries = real.map((p) => ({ name: p.name, college: p.college || '-', branch: p.branch || '-', graduationYear: p.graduationYear || null, cgpa: p.cgpa ?? null,
    skillScore: skillById[String(p.user)] ?? null, resumeScore: resumeById[String(p.user)] ?? null, isDemo: false, isYou: String(p.user) === String(req.userId) }));
  const everyone = [...demo, ...realEntries];

  const filters = {
    colleges: [...new Set(everyone.map((e) => e.college))].sort(), branches: [...new Set(everyone.map((e) => e.branch))].sort(),
    years: [...new Set(everyone.map((e) => e.graduationYear).filter(Boolean))].sort(),
  };
  const shown = everyone.filter((e) => (!college || e.college === college) && (!branch || e.branch === branch) && (!year || e.graduationYear === Number(year)))
    .map((e) => ({ ...e, overallScore: overallScore(e) }))
    .sort((a, b) => b.overallScore - a.overallScore || a.name.localeCompare(b.name))
    .map((e, i) => ({ ...e, rank: i + 1 }));
  const you = shown.find((e) => e.isYou);

  res.json({
    entries: shown, filters, consent: me.leaderboardConsent,
    you: you ? { rank: you.rank, total: shown.length, overallScore: you.overallScore } : null,
    formula: { skillScore: WEIGHTS.skill, resumeScore: WEIGHTS.resume, cgpa: WEIGHTS.cgpa },
  });
}));

router.put('/consent', asyncHandler(async (req, res) => {
  if (typeof req.body.consent !== 'boolean') throw httpError(400, 'consent must be true or false');
  await StudentProfile.updateOne({ user: req.userId }, { leaderboardConsent: req.body.consent });
  res.json({ consent: req.body.consent });
}));

module.exports = router;
