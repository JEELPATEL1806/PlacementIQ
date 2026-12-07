const router = require('express').Router();
const upload = require('../middleware/upload');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const StudentProfile = require('../models/StudentProfile');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');
const ml = require('../services/mlClient');
const gemini = require('../services/gemini');
const { getRole } = require('../services/roles');
const { refreshSkillScore, getLatestResume } = require('../services/studentData');
const { indexResume } = require('../services/vectorSync');

// Old analyses stored projects as plain strings - show them as entries; never send the full text / chunks to the browser
const asEntry = (x) => (typeof x === 'string' ? { title: x, description: '', technologies: [], confidence: 'legacy' } : x);
function toClient(a) {
  const o = a.toObject ? a.toObject() : a;
  delete o.extractedText; delete o.chunks;
  o.projects = (o.projects || []).map(asEntry);
  o.experience = (o.experience || []).map(asEntry);
  return o;
}

router.post('/upload', (req, res, next) => upload(req, res, (err) => (err ? next(err) : next())), asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'Please choose a PDF file');
  if (!req.file.buffer.subarray(0, 4).equals(Buffer.from('%PDF'))) throw httpError(400, 'This file is not a valid PDF');

  const profile = await StudentProfile.findOne({ user: req.userId });
  const parsed = await ml.analyzeResume(req.file.buffer, req.file.originalname); // extraction + parsing + Random Forest score

  const role = getRole(profile.targetRole);
  const missingSkills = role ? role.coreSkills.filter((s) => !parsed.skills.includes(s)) : [];

  const version = ((await ResumeAnalysis.findOne({ student: req.userId }).sort({ version: -1 }))?.version || 0) + 1;
  await ResumeAnalysis.updateMany({ student: req.userId }, { isActive: false });
  const analysis = await ResumeAnalysis.create({
    student: req.userId, version, isActive: true, fileName: req.file.originalname, score: parsed.score,
    skills: parsed.skills, sectionAnalysis: parsed.section_analysis, education: parsed.education,
    projects: parsed.projects, projectsConfidence: parsed.projects_confidence, projectsNote: parsed.projects_note,
    experience: parsed.experience, experienceNote: parsed.experience_note, certifications: parsed.certifications,
    achievements: parsed.achievements, links: parsed.links, features: parsed.features,
    strengths: parsed.feedback.strengths, weaknesses: parsed.feedback.weaknesses, recommendations: parsed.feedback.recommendations,
    missingSkills, targetRole: profile.targetRole, chunks: parsed.chunks, extractedText: parsed.text,
  });

  let vectorNote = null; // replace old vectors with the new resume's vectors
  try { await indexResume(analysis); } catch (err) { vectorNote = `Resume saved, but vector indexing failed: ${err.message}`; }

  profile.extractedSkills = parsed.skills;
  await profile.save();
  const skillScore = await refreshSkillScore(req.userId, `resume v${version} uploaded`);
  res.status(201).json({ analysis: toClient(analysis), skillScore: skillScore.overall, vectorNote });
}));

// Gemini role-specific suggestions - generated on request, so loading / error / retry are handled by the UI
router.post('/:id/suggestions', asyncHandler(async (req, res) => {
  const analysis = await ResumeAnalysis.findOne({ _id: req.params.id, student: req.userId });
  if (!analysis) throw httpError(404, 'Resume analysis not found');
  const profile = await StudentProfile.findOne({ user: req.userId });
  const role = getRole(profile.targetRole);
  const data = toClient(analysis);
  const missingSkills = role ? role.coreSkills.filter((s) => !data.skills.includes(s)) : [];
  data.projectsConfidence = analysis.projectsConfidence; data.projectsConfirmed = analysis.projectsConfirmed;

  const feedback = await gemini.resumeSuggestions({ profile, resume: data, missingSkills });
  analysis.geminiFeedback = feedback; analysis.geminiFeedbackAt = new Date();
  await analysis.save();
  res.json({ feedback, generatedAt: analysis.geminiFeedbackAt });
}));

// Student corrects the extracted projects; the score and skill evidence are recalculated from the corrected list
router.put('/:id/projects', asyncHandler(async (req, res) => {
  const analysis = await ResumeAnalysis.findOne({ _id: req.params.id, student: req.userId });
  if (!analysis) throw httpError(404, 'Resume analysis not found');
  const list = req.body.projects;
  if (!Array.isArray(list) || list.length > 12) throw httpError(400, 'Send a list of at most 12 projects');
  const projects = list.map((p) => ({
    title: String(p.title || '').trim().slice(0, 120), description: String(p.description || '').trim().slice(0, 2000),
    technologies: (Array.isArray(p.technologies) ? p.technologies : String(p.technologies || '').split(',')).map((t) => String(t).trim()).filter(Boolean).slice(0, 15),
    confidence: 'manual',
  })).filter((p) => p.title);

  const features = { ...analysis.features, num_projects: projects.length };
  const rescored = await ml.scoreResume(features);
  analysis.projects = projects; analysis.projectsConfidence = 'manual'; analysis.projectsNote = null; analysis.projectsConfirmed = true;
  analysis.features = features; analysis.score = rescored.score;
  analysis.strengths = rescored.feedback.strengths; analysis.weaknesses = rescored.feedback.weaknesses; analysis.recommendations = rescored.feedback.recommendations;
  analysis.geminiFeedback = null; // old suggestions were based on the old project list
  analysis.markModified('features');
  await analysis.save();
  if (analysis.isActive) await refreshSkillScore(req.userId, 'resume projects corrected');
  res.json({ analysis: toClient(analysis) });
}));

router.get('/latest', asyncHandler(async (req, res) => {
  const latest = await getLatestResume(req.userId);
  res.json({ analysis: latest ? toClient(latest) : null });
}));

router.get('/history', asyncHandler(async (req, res) => {
  const list = await ResumeAnalysis.find({ student: req.userId }).sort({ version: 1 }).select('version score fileName skills weaknesses createdAt');
  res.json({ history: list.map((a) => ({ id: a._id, version: a.version, score: a.score, fileName: a.fileName, skillCount: a.skills.length, weaknessCount: a.weaknesses.length, createdAt: a.createdAt })) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const a = await ResumeAnalysis.findOne({ _id: req.params.id, student: req.userId }); // student filter = no access to other users' data
  if (!a) throw httpError(404, 'Resume analysis not found');
  res.json({ analysis: toClient(a) });
}));

module.exports = router;
