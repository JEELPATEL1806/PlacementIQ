const router = require('express').Router();
const PlacementPrediction = require('../models/PlacementPrediction');
const StudentProfile = require('../models/StudentProfile');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');
const ml = require('../services/mlClient');
const { refreshSkillScore, getLatestSkillScore } = require('../services/studentData');

const ADVICE = {
  cgpa: 'Academic score is the biggest lever - focus on upcoming semester results.',
  backlogs: 'Clear pending backlogs; many recruiters require zero backlogs.',
  num_projects: 'Add more substantial projects to your profile and resume.',
  num_internships: 'Gain internship or real-world experience (even freelance or open-source).',
  num_certifications: 'Complete and list relevant certifications.',
  skill_score: 'Raise your Skill Score - see the Skill Score and Roadmap pages.',
};

router.post('/predict', asyncHandler(async (req, res) => {
  const profile = await StudentProfile.findOne({ user: req.userId });
  if (profile.cgpa == null) throw httpError(400, 'Add your CGPA in My Profile before running the prediction');
  const skill = await getLatestSkillScore(req.userId);

  // inputs come from the student's real profile - same schema the model was trained on
  const inputs = {
    cgpa: profile.cgpa, backlogs: profile.backlogs || 0, num_projects: profile.projects.length,
    num_internships: profile.experience.length, num_certifications: profile.certifications.length, skill_score: skill.overall,
  };
  const result = await ml.predictPlacement(inputs);
  const suggestions = result.factors.slice(0, 3).map((f) => ADVICE[f.feature]); // 3 weakest contributors

  const saved = await PlacementPrediction.create({ student: req.userId, inputs, prediction: result.prediction, probability: result.probability, factors: result.factors, suggestions });
  res.status(201).json({
    prediction: saved,
    disclaimer: 'This is a statistical estimate from a Logistic Regression model, not a guarantee of placement.',
  });
}));

router.get('/latest', asyncHandler(async (req, res) => {
  res.json({ prediction: await PlacementPrediction.findOne({ student: req.userId }).sort({ createdAt: -1 }) });
}));

router.get('/history', asyncHandler(async (req, res) => {
  res.json({ history: await PlacementPrediction.find({ student: req.userId }).sort({ createdAt: 1 }).select('probability prediction inputs createdAt') });
}));

module.exports = router;
