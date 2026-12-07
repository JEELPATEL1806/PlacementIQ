const router = require('express').Router();
const StudentProfile = require('../models/StudentProfile');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');
const { profileCompletion, refreshSkillScore } = require('../services/studentData');
const { roleNames } = require('../services/roles');
const { resolveCollegeInput } = require('../services/collegeAccess');
const { tidyCollege } = require('../utils/college');

const textFields = ['name', 'university', 'degree', 'branch', 'academicInfo', 'prepNotes'];
const listFields = ['programmingLanguages', 'technicalSkills', 'frameworks', 'careerInterests', 'preferredRoles'];
const cleanList = (list) => (Array.isArray(list) ? list.map((s) => String(s).trim()).filter(Boolean) : []);
const withCompletion = (profile) => ({ ...profile.toObject(), completion: profileCompletion(profile) });

router.get('/', asyncHandler(async (req, res) => {
  const profile = await StudentProfile.findOne({ user: req.userId });
  if (!profile) throw httpError(404, 'Profile not found');
  res.json({ profile: withCompletion(profile), roles: roleNames });
}));

router.put('/', asyncHandler(async (req, res) => {
  const body = req.body;
  const profile = await StudentProfile.findOne({ user: req.userId });
  if (!profile) throw httpError(404, 'Profile not found');

  if (body.college !== undefined) {
    if (tidyCollege(body.college).length < 3) throw httpError(400, 'College name is required');
    Object.assign(profile, await resolveCollegeInput(body.college)); // canonical name + normalised key
  }
  if (typeof body.leaderboardConsent === 'boolean') profile.leaderboardConsent = body.leaderboardConsent;
  textFields.forEach((f) => { if (body[f] !== undefined) profile[f] = String(body[f]).trim(); });
  listFields.forEach((f) => { if (body[f] !== undefined) profile[f] = cleanList(body[f]); });

  if (body.cgpa !== undefined && body.cgpa !== '' && body.cgpa !== null) {
    const cgpa = Number(body.cgpa);
    if (Number.isNaN(cgpa) || cgpa < 0 || cgpa > 10) throw httpError(400, 'CGPA must be between 0 and 10');
    profile.cgpa = cgpa;
  }
  if (body.backlogs !== undefined) {
    const backlogs = Number(body.backlogs);
    if (Number.isNaN(backlogs) || backlogs < 0) throw httpError(400, 'Backlogs must be 0 or more');
    profile.backlogs = backlogs;
  }
  if (body.graduationYear !== undefined && body.graduationYear !== '') {
    const year = Number(body.graduationYear);
    if (Number.isNaN(year) || year < 1990 || year > 2100) throw httpError(400, 'Enter a valid graduation year');
    profile.graduationYear = year;
  }
  if (body.targetRole !== undefined) {
    if (body.targetRole && !roleNames.includes(body.targetRole)) throw httpError(400, 'Unsupported target role');
    profile.targetRole = body.targetRole;
  }
  if (body.prepStatus && ['not_started', 'in_progress', 'interview_ready'].includes(body.prepStatus)) profile.prepStatus = body.prepStatus;

  if (Array.isArray(body.projects)) {
    profile.projects = body.projects.filter((p) => p.title && p.title.trim())
      .map((p) => ({ title: p.title.trim(), description: p.description || '', technologies: cleanList(p.technologies), link: p.link || '' }));
  }
  if (Array.isArray(body.experience)) {
    profile.experience = body.experience.filter((e) => e.role && e.role.trim())
      .map((e) => ({ company: e.company || '', role: e.role.trim(), type: e.type || 'internship', duration: e.duration || '', description: e.description || '' }));
  }
  if (Array.isArray(body.certifications)) {
    profile.certifications = body.certifications.filter((c) => c.name && c.name.trim())
      .map((c) => ({ name: c.name.trim(), issuer: c.issuer || '', year: Number(c.year) || undefined }));
  }

  await profile.save();
  const score = await refreshSkillScore(req.userId, 'profile updated'); // automatic recalculation
  res.json({ profile: withCompletion(profile), skillScore: score.overall });
}));

module.exports = router;
