// Company-specific interview preparation. Questions come ONLY from the Gemini API (RAG context); if the call
// fails the API returns an error - nothing is faked - and the student can retry.
const router = require('express').Router();
const InterviewPrep = require('../models/InterviewPrep');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');
const gemini = require('../services/gemini');
const { buildEvidence } = require('../services/skillEvidence');
const { analyzeGap } = require('../services/skillGap');
const { getLatestResume } = require('../services/studentData');
const { buildContext } = require('../services/rag');
const { requireJob } = require('../services/collegeAccess');

const NOTE = 'AI-generated practice questions (Gemini). They are NOT questions actually asked by this company.';
const summary = (p) => ({ id: p._id, companyName: p.companyName, role: p.role, source: p.source, createdAt: p.createdAt,
  total: p.questions.length, practiced: p.questions.filter((q) => q.practiced).length, saved: p.questions.filter((q) => q.saved).length });

// existing question set for one role (or null)
router.get('/job/:jobId', asyncHandler(async (req, res) => {
  const { job } = await requireJob(req.userId, req.params.jobId);
  const prep = await InterviewPrep.findOne({ student: req.userId, job: job._id });
  res.json({ prep, progress: prep ? summary(prep) : null, geminiConfigured: gemini.isGeminiConfigured() });
}));

// mode "new" = (re)generate the set (saved questions are kept) | mode "more" = add more questions to the existing set
router.post('/generate', asyncHandler(async (req, res) => {
  const { jobId, mode = 'new' } = req.body;
  const { profile, job, drive } = await requireJob(req.userId, jobId);
  const gap = analyzeGap(job.requiredSkills, buildEvidence(profile, await getLatestResume(req.userId)));
  const existing = await InterviewPrep.findOne({ student: req.userId, job: job._id });
  const keepQuestions = mode === 'more' ? existing?.questions || [] : (existing?.questions || []).filter((q) => q.saved);

  const ctx = await buildContext({ userId: req.userId, query: `${job.role} projects experience ${job.requiredSkills.join(' ')}`, jobId: job._id, drive });
  const generated = await gemini.interviewQuestions({
    contextText: ctx.contextText, job, gap, count: mode === 'more' ? 6 : 12, existing: keepQuestions.map((q) => q.question),
  }); // throws (502/503) when Gemini fails - nothing is saved

  const known = new Set(keepQuestions.map((q) => q.question.toLowerCase()));
  const fresh = generated.filter((q) => !known.has(q.question.toLowerCase()));
  const questions = [...keepQuestions.map((q) => q.toObject()), ...fresh];

  await InterviewPrep.deleteMany({ student: req.userId, job: job._id });
  const prep = await InterviewPrep.create({ student: req.userId, job: job._id, company: job.company, companyName: job.companyName, role: job.role, source: 'gemini', note: NOTE, questions });
  res.status(201).json({ prep, progress: summary(prep), added: fresh.length });
}));

router.get('/', asyncHandler(async (req, res) => {
  res.json({ preps: (await InterviewPrep.find({ student: req.userId }).sort({ createdAt: -1 })).map(summary) });
}));

router.patch('/:id/questions/:qid', asyncHandler(async (req, res) => {
  const prep = await InterviewPrep.findOne({ _id: req.params.id, student: req.userId });
  const question = prep?.questions.id(req.params.qid);
  if (!question) throw httpError(404, 'Question not found');
  if (typeof req.body.saved === 'boolean') question.saved = req.body.saved;
  if (typeof req.body.practiced === 'boolean') question.practiced = req.body.practiced;
  await prep.save();
  res.json({ prep, progress: summary(prep) });
}));

module.exports = router;
