// Skill gap analysis now lives inside Company Matching (matching.js). These read-only routes stay for the Dashboard / history.
const router = require('express').Router();
const SkillGapAnalysis = require('../models/SkillGapAnalysis');
const asyncHandler = require('../utils/asyncHandler');

router.get('/latest', asyncHandler(async (req, res) => {
  res.json({ analysis: await SkillGapAnalysis.findOne({ student: req.userId }).sort({ createdAt: -1 }) });
}));

router.get('/history', asyncHandler(async (req, res) => {
  const list = await SkillGapAnalysis.find({ student: req.userId }).sort({ createdAt: -1 }).limit(10);
  res.json({ history: list.map((a) => ({ id: a._id, companyName: a.companyName, jobRole: a.jobRole || a.targetRole, totalRequired: a.totalRequired, matched: a.matched.length, partial: a.partial.length, missing: a.missing.length, priority: a.priority, createdAt: a.createdAt })) });
}));

module.exports = router;
