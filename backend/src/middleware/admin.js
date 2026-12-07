// Admin = a registered user whose email is listed in ADMIN_EMAILS (comma separated) in backend/.env
const User = require('../models/User');
const { env } = require('../config/env');

module.exports = async (req, res, next) => {
  const admins = (env('ADMIN_EMAILS', '') || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  const user = await User.findById(req.userId).catch(() => null);
  if (!user || !admins.includes(user.email)) return res.status(403).json({ error: 'Administrator access required' });
  next();
};
