// Which colleges / drives / companies a student may see - the basis of college-specific company matching
const College = require('../models/College');
const CollegeRecruitmentDrive = require('../models/CollegeRecruitmentDrive');
const StudentProfile = require('../models/StudentProfile');
const Job = require('../models/Job');
const httpError = require('../utils/httpError');
const { normalizeCollege, tidyCollege } = require('../utils/college');

// old accounts may have a college but no collegeKey yet - derive it on the fly
async function findCollege(profile) {
  const key = profile.collegeKey || normalizeCollege(profile.college);
  if (!key) return null;
  return College.findOne({ $or: [{ key }, { aliases: key }] });
}

// Typed college name -> { college, collegeKey }. Known colleges are stored with their canonical name (no spelling variants).
async function resolveCollegeInput(name) {
  const typed = tidyCollege(name);
  const key = normalizeCollege(typed);
  const known = key ? await College.findOne({ $or: [{ key }, { aliases: key }] }) : null;
  return known ? { college: known.name, collegeKey: known.key } : { college: typed, collegeKey: key };
}

// The student's drives (college -> company), newest first
async function studentDrives(userId) {
  const profile = await StudentProfile.findOne({ user: userId });
  const college = await findCollege(profile);
  const drives = college ? await CollegeRecruitmentDrive.find({ college: college._id }).populate('company').sort({ recruitmentYear: -1 }) : [];
  return { profile, college, drives: drives.filter((d) => d.company) };
}

// A student may only use a company that has a drive at THEIR college
async function requireDrive(userId, companyId) {
  const ctx = await studentDrives(userId);
  const drive = ctx.drives.find((d) => String(d.company._id) === String(companyId));
  if (!drive) throw httpError(404, 'This company is not part of your college\'s recruitment list');
  return { ...ctx, drive };
}

// Jobs of the company that are available in the drive (drive.roles empty = all roles)
const driveJobs = (drive) => Job.find({ company: drive.company._id, ...(drive.roles?.length ? { role: { $in: drive.roles } } : {}) }).lean();

async function requireJob(userId, jobId) {
  const job = await Job.findById(jobId).lean();
  if (!job) throw httpError(404, 'Job not found');
  const ctx = await requireDrive(userId, job.company);
  if (ctx.drive.roles?.length && !ctx.drive.roles.includes(job.role)) throw httpError(404, 'This role is not part of your college\'s drive');
  return { ...ctx, job };
}

module.exports = { resolveCollegeInput, studentDrives, requireDrive, requireJob, driveJobs, findCollege };
