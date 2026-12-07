// Dashboard = read-only summary of the real records of the other modules (no stored or hard-coded numbers)
const router = require('express').Router();
const PlacementPrediction = require('../models/PlacementPrediction');
const MatchingResult = require('../models/MatchingResult');
const Roadmap = require('../models/Roadmap');
const InterviewPrep = require('../models/InterviewPrep');
const asyncHandler = require('../utils/asyncHandler');
const { getLatestResume, getLatestSkillScore, profileCompletion } = require('../services/studentData');
const { studentDrives } = require('../services/collegeAccess');

router.get('/', asyncHandler(async (req, res) => {
  const id = req.userId;
  const { profile, college, drives } = await studentDrives(id);
  const [resume, skillScore, prediction, matching, roadmap, preps] = await Promise.all([
    getLatestResume(id), getLatestSkillScore(id),
    PlacementPrediction.findOne({ student: id }).sort({ createdAt: -1 }),
    MatchingResult.findOne({ student: id }).sort({ createdAt: -1 }).populate('company', 'name'),
    Roadmap.findOne({ student: id, isActive: true }),
    InterviewPrep.find({ student: id }),
  ]);
  const completion = profileCompletion(profile);
  const nextTopic = roadmap?.topics.filter((t) => t.status !== 'completed').sort((a, b) => (b.status === 'in_progress') - (a.status === 'in_progress'))[0];
  const best = matching?.results?.[0];

  const recommendations = [];
  if (!profile.college) recommendations.push({ text: 'Add your college to see the companies that recruit from it', link: '/profile' });
  if (completion < 80) recommendations.push({ text: `Complete your profile (${completion}% done)`, link: '/profile' });
  if (!resume) recommendations.push({ text: 'Upload your resume to get a resume score and extracted skills', link: '/resume' });
  if (!prediction) recommendations.push({ text: 'Run your placement prediction', link: '/placement' });
  if (!matching && drives.length) recommendations.push({ text: 'Analyse a company that recruits from your college', link: '/matching' });
  if (best?.missing.length) recommendations.push({ text: `For ${best.companyName}, close these skill gaps: ${best.missing.slice(0, 3).map((m) => m.skill).join(', ')}`, link: '/matching' });
  if (!roadmap) recommendations.push({ text: 'Generate a personalised learning roadmap', link: '/roadmap' });
  else if (nextTopic) recommendations.push({ text: `Next learning step: ${nextTopic.name}`, link: '/roadmap' });
  if (resume?.recommendations?.length) recommendations.push({ text: resume.recommendations[0], link: '/resume' });

  res.json({
    student: { name: profile.name, college: profile.college, collegeConfigured: Boolean(college), degree: profile.degree, branch: profile.branch, graduationYear: profile.graduationYear, targetRole: profile.targetRole, completion },
    resume: resume && { score: resume.score, version: resume.version, projectCount: resume.projects.length, skillCount: resume.skills.length },
    skillScore: { overall: skillScore.overall },
    prediction: prediction && { prediction: prediction.prediction, probability: prediction.probability },
    companies: { available: drives.length },
    recentAnalysis: matching && best ? { companyId: String(matching.company?._id || ''), companyName: matching.company?.name || best.companyName, role: best.role, overallScore: best.overallScore,
      skillMatchPercent: best.skillMatchPercent, semanticSimilarity: best.semanticSimilarity, eligibility: best.eligibility.status, missing: best.missing.slice(0, 4).map((m) => m.skill), createdAt: matching.createdAt } : null,
    roadmap: roadmap && { targetRole: roadmap.targetRole, progress: roadmap.progress, total: roadmap.topics.length, completed: roadmap.topics.filter((t) => t.status === 'completed').length, next: nextTopic ? nextTopic.name : null },
    interview: { sets: preps.length, questions: preps.reduce((n, p) => n + p.questions.length, 0), practiced: preps.reduce((n, p) => n + p.questions.filter((q) => q.practiced).length, 0) },
    recommendations: recommendations.slice(0, 5),
  });
}));

module.exports = router;
