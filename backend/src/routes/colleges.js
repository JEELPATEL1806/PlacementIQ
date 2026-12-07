// Public: college name suggestions for the registration form (autocomplete)
const router = require('express').Router();
const College = require('../models/College');
const asyncHandler = require('../utils/asyncHandler');

router.get('/', asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const colleges = await College.find(q ? { name: new RegExp(q, 'i') } : {}).sort({ name: 1 }).limit(10).select('name city isSample');
  res.json({ colleges });
}));

module.exports = router;
