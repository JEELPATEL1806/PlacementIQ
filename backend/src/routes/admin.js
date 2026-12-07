// Administrator API (users listed in ADMIN_EMAILS). Lets an admin manage college -> company drives and verified jobs
// without touching the source code. Every write keeps FAISS in step with MongoDB.
const router = require('express').Router();
const College = require('../models/College');
const Company = require('../models/Company');
const Job = require('../models/Job');
const CollegeRecruitmentDrive = require('../models/CollegeRecruitmentDrive');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');
const ml = require('../services/mlClient');
const { normalizeSkill } = require('../services/catalog');
const { normalizeCollege, tidyCollege } = require('../utils/college');
const { indexJobs, removeJobVectors } = require('../services/vectorSync');
const { isGeminiConfigured } = require('../services/gemini');
const mongoose = require('mongoose');

router.get('/status', asyncHandler(async (req, res) => {
  let mlService = { reachable: false };
  try { mlService = { reachable: true, ...(await ml.health()), models: await ml.modelInfo() }; } catch (err) { mlService.error = err.message; }
  res.json({ mongo: mongoose.connection.readyState === 1, geminiConfigured: isGeminiConfigured(), mlService });
}));

router.get('/drives', asyncHandler(async (req, res) => {
  res.json({ drives: await CollegeRecruitmentDrive.find().populate('college', 'name').populate('company', 'name').lean() });
}));

// body: { college, company, recruitmentYear, driveInfo, roles[], eligibility{minCgpa,maxBacklogs,graduationYears[],branches[]}, source, verification }
router.post('/drives', asyncHandler(async (req, res) => {
  const b = req.body;
  if (!b.college || !b.company) throw httpError(400, 'college and company are required');
  const key = normalizeCollege(b.college);
  const college = await College.findOneAndUpdate({ key }, { $setOnInsert: { name: tidyCollege(b.college), key } }, { upsert: true, new: true });
  const company = await Company.findOneAndUpdate({ name: b.company }, { $setOnInsert: { name: b.company, isSample: false } }, { upsert: true, new: true });
  const drive = await CollegeRecruitmentDrive.findOneAndUpdate({ college: college._id, company: company._id, recruitmentYear: b.recruitmentYear }, { $set: {
    driveInfo: b.driveInfo, roles: b.roles || [], eligibility: b.eligibility || {}, source: b.source, verification: b.verification === 'verified' ? 'verified' : 'demo',
  } }, { upsert: true, new: true });
  res.status(201).json({ drive });
}));

router.put('/drives/:id', asyncHandler(async (req, res) => {
  const allowed = ['recruitmentYear', 'driveInfo', 'roles', 'eligibility', 'source', 'verification'];
  const update = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
  const drive = await CollegeRecruitmentDrive.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
  if (!drive) throw httpError(404, 'Drive not found');
  res.json({ drive });
}));

router.delete('/drives/:id', asyncHandler(async (req, res) => {
  if (!(await CollegeRecruitmentDrive.findByIdAndDelete(req.params.id))) throw httpError(404, 'Drive not found');
  res.json({ message: 'Drive removed' });
}));

// body: { company, role, description, requiredSkills[], programmingLanguages[], minCgpa, maxBacklogs, experience, location }
router.post('/jobs', asyncHandler(async (req, res) => {
  const b = req.body;
  if (!b.company || !b.role || !b.description) throw httpError(400, 'company, role and description are required');
  const company = await Company.findOneAndUpdate({ name: b.company }, { $setOnInsert: { name: b.company, isSample: false } }, { upsert: true, new: true });
  const job = await Job.findOneAndUpdate({ company: company._id, role: b.role }, { $set: {
    company: company._id, companyName: company.name, role: b.role, description: b.description, isSample: false,
    requiredSkills: (b.requiredSkills || []).map(normalizeSkill).filter(Boolean), programmingLanguages: (b.programmingLanguages || []).map(normalizeSkill).filter(Boolean),
    minCgpa: b.minCgpa, maxBacklogs: b.maxBacklogs, experience: b.experience, location: b.location, employmentType: b.employmentType,
  }, $unset: { seedKey: 1 } }, { upsert: true, new: true });
  await indexJobs(); // rebuild FAISS job vectors
  res.status(201).json({ job });
}));

router.delete('/jobs/:id', asyncHandler(async (req, res) => {
  if (!(await Job.findByIdAndDelete(req.params.id))) throw httpError(404, 'Job not found');
  await removeJobVectors(req.params.id); // no stale vector left behind
  res.json({ message: 'Job removed' });
}));

router.post('/reindex', asyncHandler(async (req, res) => res.json({ indexed: await indexJobs() })));

module.exports = router;
