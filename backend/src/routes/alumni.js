const router = require('express').Router();
const Alumni = require('../models/Alumni');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Real profile URL when known; otherwise a LinkedIn PEOPLE SEARCH link (we never invent profile URLs)
const withLinks = (a) => ({ ...a, linkedinSearchUrl: `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${a.name} ${a.company}`)}` });

router.get('/', asyncHandler(async (req, res) => {
  const { q, company, branch, year, designation } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(60, Number(req.query.limit) || 30);
  const filter = {};
  if (q) filter.name = new RegExp(escapeRegex(q), 'i');
  if (company) filter.company = company;
  if (branch) filter.branch = branch;
  if (year) filter.graduationYear = Number(year);
  if (designation) filter.designation = designation;
  const [alumni, total] = await Promise.all([
    Alumni.find(filter).sort({ company: 1, name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Alumni.countDocuments(filter),
  ]);
  res.json({ alumni: alumni.map(withLinks), total, page, pages: Math.ceil(total / limit) });
}));

router.get('/filters', asyncHandler(async (req, res) => {
  const [companies, branches, years, designations] = await Promise.all([Alumni.distinct('company'), Alumni.distinct('branch'), Alumni.distinct('graduationYear'), Alumni.distinct('designation')]);
  res.json({ companies: companies.sort(), branches: branches.filter(Boolean).sort(), years: years.sort((a, b) => b - a), designations: designations.sort() });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const person = await Alumni.findById(req.params.id).lean();
  if (!person) throw httpError(404, 'Alumni profile not found');
  res.json({ alumni: withLinks(person) });
}));

module.exports = router;
