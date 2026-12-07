// College-specific company matching:  student -> college -> recruitment drives -> companies -> jobs
const router = require('express').Router();
const Job = require('../models/Job');
const MatchingResult = require('../models/MatchingResult');
const SkillGapAnalysis = require('../models/SkillGapAnalysis');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');
const ml = require('../services/mlClient');
const gemini = require('../services/gemini');
const { buildEvidence } = require('../services/skillEvidence');
const { evaluateJob } = require('../services/jobMatch');
const { analyzeGap } = require('../services/skillGap');
const { getLatestResume, studentQueryText } = require('../services/studentData');
const { studentDrives, requireDrive, driveJobs } = require('../services/collegeAccess');
const { indexJobs } = require('../services/vectorSync');
const { buildContext } = require('../services/rag');

const NOTE = 'Text similarity (embeddings), structured skill match and eligibility are separate signals. The overall score only ranks roles - it is NOT a probability of being hired.';

// STEP 0: which companies recruit from the student's college?
router.get('/companies', asyncHandler(async (req, res) => {
  const { profile, college, drives } = await studentDrives(req.userId);
  if (!profile.college) return res.json({ needsCollege: true, companies: [], total: 0 });
  const companies = await Promise.all(drives.map(async (d) => {
    const jobs = await driveJobs(d);
    return {
      companyId: String(d.company._id), name: d.company.name, industry: d.company.industry, isSampleCompany: d.company.isSample,
      recruitmentYear: d.recruitmentYear, driveInfo: d.driveInfo, verification: d.verification, source: d.source,
      roles: [...new Set(jobs.map((j) => j.role))], jobCount: jobs.length, eligibility: d.eligibility,
    };
  }));
  res.json({ college: { name: college?.name || profile.college, configured: Boolean(college), isSample: college?.isSample ?? false }, companies, total: companies.length });
}));

// STEPS 1-7: retrieve the company's jobs, embed the student, FAISS search (company filter), skill match, eligibility, ranking
router.post('/companies/:companyId/analyze', asyncHandler(async (req, res) => {
  const { profile, college, drive } = await requireDrive(req.userId, req.params.companyId);
  const jobs = await driveJobs(drive);
  if (!jobs.length) throw httpError(404, 'No job descriptions are configured for this company yet');

  const resume = await getLatestResume(req.userId);
  if (!resume && !profile.technicalSkills.length && !profile.programmingLanguages.length) throw httpError(400, 'Upload a resume or add skills to your profile first');
  const evidence = buildEvidence(profile, resume);
  const query = studentQueryText(profile, resume);

  // FAISS search restricted (metadata filter) to THIS company's job vectors
  const search = () => ml.searchVectors(query, jobs.length + 5, { doc_type: 'job', company_id: String(req.params.companyId) });
  let hits = await search();
  if (!hits.length) { await indexJobs(); hits = await search(); } // self-heal: vectors missing -> rebuild once
  const semantic = Object.fromEntries(hits.filter((h) => h.meta.company_id === String(req.params.companyId)).map((h) => [h.meta.job_id, h.score]));

  const results = jobs.map((job) => evaluateJob(job, evidence, profile, semantic[String(job._id)], drive))
    .sort((a, b) => b.overallScore - a.overallScore);
  const best = results[0];

  await MatchingResult.create({ student: req.userId, company: drive.company._id, college: college.name, resumeVersion: resume?.version, results });
  // the best role's gap is also stored so the Dashboard / Roadmap can use it
  await SkillGapAnalysis.create({ student: req.userId, job: best.jobId, company: drive.company._id, companyName: best.companyName, jobRole: best.role,
    totalRequired: best.totalRequired, matched: best.matched, partial: best.partial, missing: best.missing, priority: best.priority, nextSteps: best.nextSteps });

  res.json({ results, selectedJobId: best.jobId, usedResume: Boolean(resume), note: NOTE });
}));

router.get('/companies/:companyId/latest', asyncHandler(async (req, res) => {
  await requireDrive(req.userId, req.params.companyId);
  const matching = await MatchingResult.findOne({ student: req.userId, company: req.params.companyId }).sort({ createdAt: -1 });
  const advice = await SkillGapAnalysis.findOne({ student: req.userId, company: req.params.companyId, aiAdvice: { $ne: null } }).sort({ createdAt: -1 }).select('jobRole aiAdvice createdAt job');
  res.json({ results: matching?.results || null, analyzedAt: matching?.createdAt || null, advice, note: NOTE });
}));

// STEP 8: personalised recommendations written by Gemini (RAG context: student + this job + retrieved chunks)
router.post('/companies/:companyId/recommendations', asyncHandler(async (req, res) => {
  const { profile, drive } = await requireDrive(req.userId, req.params.companyId);
  const job = await Job.findOne({ _id: req.body.jobId, company: req.params.companyId }).lean();
  if (!job) throw httpError(404, 'Choose one of this company\'s roles');
  const resume = await getLatestResume(req.userId);
  const gap = analyzeGap(job.requiredSkills, buildEvidence(profile, resume));

  const ctx = await buildContext({ userId: req.userId, query: `${job.role} ${[...gap.missing, ...gap.partial].map((g) => g.skill).join(' ')}`, jobId: job._id, drive });
  const advice = await gemini.companyRecommendations({ contextText: ctx.contextText, job, gap });
  await SkillGapAnalysis.create({ student: req.userId, job: job._id, company: job.company, companyName: job.companyName, jobRole: job.role,
    totalRequired: gap.totalRequired, matched: gap.matched, partial: gap.partial, missing: gap.missing, priority: gap.priority, nextSteps: gap.nextSteps, aiAdvice: advice });
  res.json({ advice, jobRole: job.role, sources: ctx.sources });
}));

module.exports = router;
