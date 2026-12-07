const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const requireAuth = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');
const ml = require('../services/mlClient');
const { resolveCollegeInput } = require('../services/collegeAccess');
const { tidyCollege } = require('../utils/college');

const signToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email });

router.post('/register', asyncHandler(async (req, res) => {
  const { name, email, password, college } = req.body;
  if (!name || !email || !password) throw httpError(400, 'Name, email and password are required');
  if (!tidyCollege(college) || tidyCollege(college).length < 3) throw httpError(400, 'College name is required');
  if (!/^\S+@\S+\.\S+$/.test(email)) throw httpError(400, 'Enter a valid email');
  if (password.length < 8) throw httpError(400, 'Password must be at least 8 characters');
  if (await User.findOne({ email: email.toLowerCase() })) throw httpError(409, 'This email is already registered');

  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
  await StudentProfile.create({ user: user._id, name, email: user.email, ...(await resolveCollegeInput(college)) });
  res.status(201).json({ token: signToken(user._id), user: publicUser(user) });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: String(req.body.email || '').toLowerCase() });
  // same message for "no user" and "wrong password" so emails cannot be probed
  if (!user || !(await bcrypt.compare(req.body.password || '', user.passwordHash))) throw httpError(401, 'Invalid email or password');
  res.json({ token: signToken(user._id), user: publicUser(user) });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw httpError(401, 'Account no longer exists');
  res.json({ user: publicUser(user) });
}));

router.post('/change-password', requireAuth, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.userId);
  if (!(await bcrypt.compare(currentPassword || '', user.passwordHash))) throw httpError(400, 'Current password is incorrect');
  if (!newPassword || newPassword.length < 8) throw httpError(400, 'New password must be at least 8 characters');
  user.passwordHash = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.json({ message: 'Password updated' });
}));

// Deletes the account and ALL of the student's records (including FAISS vectors)
router.delete('/account', requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!(await bcrypt.compare(req.body.password || '', user.passwordHash))) throw httpError(400, 'Password is incorrect');
  const owned = ['ResumeAnalysis', 'PlacementPrediction', 'SkillScore', 'MatchingResult', 'SkillGapAnalysis', 'Roadmap', 'InterviewPrep', 'ChatMessage'];
  for (const name of owned) await require(`../models/${name}`).deleteMany({ student: req.userId });
  await StudentProfile.deleteOne({ user: req.userId });
  await User.deleteOne({ _id: req.userId });
  await ml.deleteVectors({ doc_type: 'resume', student_id: String(req.userId) }).catch(() => {});
  res.json({ message: 'Account deleted' });
}));

module.exports = router;
