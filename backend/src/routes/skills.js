const router = require('express').Router();
const SkillScore = require('../models/SkillScore');
const asyncHandler = require('../utils/asyncHandler');
const { refreshSkillScore, getLatestSkillScore } = require('../services/studentData');
const { skillsByCategory, categoryLabels } = require('../services/catalog');
const { WEIGHTS, TARGETS } = require('../services/skillScore');

router.get('/score', asyncHandler(async (req, res) => {
  res.json({ score: await getLatestSkillScore(req.userId), formula: { weights: WEIGHTS, targets: TARGETS } });
}));

router.post('/recalculate', asyncHandler(async (req, res) => {
  res.json({ score: await refreshSkillScore(req.userId, 'manual recalculation'), formula: { weights: WEIGHTS, targets: TARGETS } });
}));

router.get('/history', asyncHandler(async (req, res) => {
  res.json({ history: await SkillScore.find({ student: req.userId }).sort({ createdAt: 1 }).select('overall trigger createdAt') });
}));

// skill names for autocomplete in the profile form
router.get('/catalog', (req, res) => res.json({ categories: skillsByCategory, labels: categoryLabels }));

module.exports = router;
