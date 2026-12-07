// Helpers that load and combine one student's data (used by many routes)
const StudentProfile = require('../models/StudentProfile');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const SkillScore = require('../models/SkillScore');
const { buildEvidence } = require('./skillEvidence');
const { calculateSkillScore } = require('./skillScore');
const { getRole } = require('./roles');

const getLatestResume = (userId) => ResumeAnalysis.findOne({ student: userId, isActive: true }).sort({ version: -1 });

const COMPLETION_FIELDS = [
  (p) => p.name, (p) => p.college, (p) => p.degree, (p) => p.branch, (p) => p.graduationYear,
  (p) => p.cgpa != null, (p) => p.programmingLanguages?.length, (p) => p.technicalSkills?.length,
  (p) => p.projects?.length, (p) => p.experience?.length, (p) => p.certifications?.length,
  (p) => p.careerInterests?.length || p.preferredRoles?.length, (p) => p.targetRole,
];
const profileCompletion = (profile) =>
  Math.round((COMPLETION_FIELDS.filter((check) => check(profile)).length / COMPLETION_FIELDS.length) * 100);

// Recalculate and store a new Skill Score (called after profile edits and resume uploads)
async function refreshSkillScore(userId, trigger) {
  const profile = await StudentProfile.findOne({ user: userId });
  const resume = await getLatestResume(userId);
  const evidence = buildEvidence(profile, resume);
  const role = getRole(profile.targetRole);
  const result = calculateSkillScore(profile, evidence, role ? role.coreSkills : []);
  return SkillScore.create({ student: userId, trigger, ...result });
}

async function getLatestSkillScore(userId) {
  return (await SkillScore.findOne({ student: userId }).sort({ createdAt: -1 })) || refreshSkillScore(userId, 'first calculation');
}

// Short text describing the student, used as the semantic search query
function studentQueryText(profile, resume) {
  const skills = [...new Set([...(resume?.skills || []), ...(profile.programmingLanguages || []), ...(profile.technicalSkills || []), ...(profile.frameworks || [])])];
  return [
    profile.targetRole && `Target role: ${profile.targetRole}.`,
    skills.length && `Skills: ${skills.join(', ')}.`,
    (profile.projects || []).length && `Projects: ${profile.projects.map((p) => `${p.title} ${p.description || ''}`).join('. ')}`,
    (resume?.projects || []).length && (resume.projectsConfidence !== 'low' || resume.projectsConfirmed) && `Resume projects: ${resume.projects.map((p) => (typeof p === 'string' ? p : `${p.title} ${p.description || ''}`)).join('. ')}`,
    (profile.experience || []).length && `Experience: ${profile.experience.map((e) => `${e.role} ${e.description || ''}`).join('. ')}`,
    profile.degree && `${profile.degree} ${profile.branch || ''}.`,
  ].filter(Boolean).join(' ');
}

module.exports = { getLatestResume, profileCompletion, refreshSkillScore, getLatestSkillScore, studentQueryText };
