const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const User = require('../models/User');
const mlClient = require('../utils/mlClient');
const { companiesDatabase } = require('../data/database');

// Calls the Flask ML service to get a real placement probability
// (trained Logistic Regression, see ml-service/training/train_models.py)
// for one student-company pair, then attaches the company's static info
// (package, roles, selection process etc) so the frontend doesn't have
// to make a second request.
const getPlacementPrediction = async (student, company) => {
  const mlFeatures = student.getMLFeatures();
  const studentSkills = [...student.skills, ...student.programmingLanguages, ...student.tools];

  const [predictionRes, gapRes] = await Promise.all([
    mlClient.post('/predict/placement', { student: mlFeatures, company }),
    mlClient.post('/skills/gap', {
      studentSkills,
      requiredSkills: company.requiredSkills,
      preferredSkills: company.preferredSkills
    })
  ]);

  const data = predictionRes.data;
  const gap = gapRes.data;

  return {
    companyId: company.id,
    companyName: company.name,
    package: company.package,
    roles: company.roles,
    matchPercentage: data.matchPercentage,
    selectionProbability: data.selectionProbability,
    matchedRequired: gap.matchedRequired,
    matchedPreferred: gap.matchedPreferred,
    missingRequired: gap.missingRequired,
    missingPreferred: gap.missingPreferred,
    strengthAreas: gap.matchedRequired.length > 0 ? gap.matchedRequired.slice(0, 3) : ['General Programming'],
    cgpaMet: student.cgpa >= company.minCGPA,
    type: company.type
  };
};

// Get all placement predictions (one ML call per company)
router.get('/predict', auth, async (req, res) => {
  try {
    const student = await User.findById(req.user._id);

    if (!student.profileCompleted) {
      return res.status(400).json({ message: 'Please complete your profile first' });
    }

    const predictions = await Promise.all(
      companiesDatabase.map(company => getPlacementPrediction(student, company))
    );
    predictions.sort((a, b) => b.selectionProbability - a.selectionProbability);

    res.json({ predictions, totalCompanies: predictions.length });
  } catch (err) {
    if (err.code === 'ECONNREFUSED') {
      return res.status(503).json({ message: 'ML service is not running. Start ml-service/app.py' });
    }
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

// Get skill gap for specific company using the TF-IDF + cosine similarity
// model in the ML service (Model 4)
router.get('/skill-gap/:companyId', auth, async (req, res) => {
  try {
    const student = await User.findById(req.user._id);
    const company = companiesDatabase.find(c => c.id === parseInt(req.params.companyId));

    if (!company) return res.status(404).json({ message: 'Company not found' });

    const analysis = await getPlacementPrediction(student, company);

    const potentialIncrease = analysis.missingRequired.length > 0
      ? Math.min(30, analysis.missingRequired.length * 8)
      : 0;

    const { data: recs } = await mlClient.post('/recommend/skills', {
      missingSkills: analysis.missingRequired.slice(0, 3)
    });

    res.json({
      ...analysis,
      company: {
        name: company.name,
        description: company.description,
        selectionProcess: company.selectionProcess,
        minCGPA: company.minCGPA
      },
      potentialProbabilityAfterImprovement: Math.min(95, analysis.selectionProbability + potentialIncrease),
      recommendations: recs.recommendations.map(r => ({
        skill: r.skill,
        priority: r.priority,
        estimatedTime: `${r.estimatedWeeks} weeks`,
        resources: r.resources
      }))
    });
  } catch (err) {
    if (err.code === 'ECONNREFUSED') {
      return res.status(503).json({ message: 'ML service is not running. Start ml-service/app.py' });
    }
    res.status(500).json({ message: 'Server error', error: err.message });
  }
});

module.exports = router;
