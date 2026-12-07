const router = require('express').Router();
const Roadmap = require('../models/Roadmap');
const SkillGapAnalysis = require('../models/SkillGapAnalysis');
const StudentProfile = require('../models/StudentProfile');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');
const { buildEvidence } = require('../services/skillEvidence');
const { getLatestResume, refreshSkillScore } = require('../services/studentData');
const { getRole, roleNames } = require('../services/roles');

const progressOf = (roadmap) =>
  roadmap.topics.length ? Math.round((roadmap.topics.filter((t) => t.status === 'completed').length / roadmap.topics.length) * 100) : 0;

// the next logical activity: finish what is in progress, else the first pending topic the student does not already know
function nextTopic(roadmap) {
  const open = roadmap.topics.filter((t) => t.status !== 'completed');
  const t = open.find((x) => x.status === 'in_progress') || open.find((x) => !x.alreadyKnown) || open[0];
  return t ? { id: t._id, name: t.name, stage: t.stage, reason: t.status === 'in_progress' ? 'Finish the topic you started' : t.priority === 'high' ? 'Closes a gap from your skill gap analysis' : 'Next topic in your learning order' } : null;
}

router.get('/roles', (req, res) => res.json({ roles: roleNames }));

router.post('/generate', asyncHandler(async (req, res) => {
  const profile = await StudentProfile.findOne({ user: req.userId });
  const roleName = req.body.targetRole || profile.targetRole;
  const role = getRole(roleName);
  if (!role) throw httpError(400, 'Choose one of the supported target roles');

  const evidence = buildEvidence(profile, await getLatestResume(req.userId));
  const gap = await SkillGapAnalysis.findOne({ student: req.userId }).sort({ createdAt: -1 });
  const gapSkills = new Set(gap ? [...gap.missing, ...gap.partial].map((g) => g.skill) : []);

  const topics = role.topics.map((t) => ({
    ...t, status: 'pending',
    alreadyKnown: t.skills.every((s) => evidence[s] && evidence[s].level >= 0.6),
    priority: t.skills.some((s) => gapSkills.has(s)) ? 'high' : 'normal',
  }));
  // gap skills that no topic teaches get their own short topics
  const covered = new Set(role.topics.flatMap((t) => t.skills));
  [...gapSkills].filter((s) => !covered.has(s)).slice(0, 5).forEach((s) => topics.push({
    name: `Learn ${s}`, stage: 'Skill gap focus', skills: [s], weeks: 1, subtopics: 'fundamentals plus one small hands-on exercise',
    status: 'pending', alreadyKnown: false, priority: 'high',
  }));

  await Roadmap.updateMany({ student: req.userId, isActive: true }, { isActive: false }); // old roadmap is kept but inactive
  const roadmap = await Roadmap.create({
    student: req.userId, targetRole: roleName, topics, projects: role.projects,
    totalWeeks: topics.filter((t) => !t.alreadyKnown).reduce((sum, t) => sum + t.weeks, 0),
  });
  if (profile.targetRole !== roleName) { profile.targetRole = roleName; await profile.save(); await refreshSkillScore(req.userId, 'target role changed'); }
  res.status(201).json({ roadmap, next: nextTopic(roadmap) });
}));

router.get('/', asyncHandler(async (req, res) => {
  const roadmap = await Roadmap.findOne({ student: req.userId, isActive: true });
  res.json({ roadmap, next: roadmap ? nextTopic(roadmap) : null });
}));

router.patch('/topics/:topicId', asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['pending', 'in_progress', 'completed'].includes(status)) throw httpError(400, 'Invalid status');
  const roadmap = await Roadmap.findOne({ student: req.userId, isActive: true });
  const topic = roadmap?.topics.id(req.params.topicId);
  if (!topic) throw httpError(404, 'Topic not found');
  topic.status = status;
  topic.completedAt = status === 'completed' ? new Date() : undefined;
  roadmap.progress = progressOf(roadmap);
  await roadmap.save();
  res.json({ roadmap, next: nextTopic(roadmap) });
}));

module.exports = router;
