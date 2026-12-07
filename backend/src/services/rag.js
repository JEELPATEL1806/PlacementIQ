// Retrieval-Augmented Generation helpers: retrieve context (FAISS + MongoDB) -> build a grounded prompt for Gemini
const ml = require('./mlClient');
const Job = require('../models/Job');
const SkillGapAnalysis = require('../models/SkillGapAnalysis');
const Roadmap = require('../models/Roadmap');
const { getLatestSkillScore, getLatestResume } = require('./studentData');
const { studentDrives } = require('./collegeAccess');
const { env } = require('../config/env');

const SYSTEM_PROMPT = `You are PlacementIQ's career assistant for college students.
Rules:
- Answer ONLY from the CONTEXT (student record, resume excerpts, job descriptions).
- If the context does not contain what is needed, say so plainly and suggest what the student could add (for example upload a resume).
- Never invent company requirements, interview questions asked by a real company, salaries, hiring statistics or student achievements.
- Job descriptions marked [DEMO] are illustrative, not official postings - say so if asked about a company's real requirements.
- Interview questions you write are practice questions, not verified questions from any company.
- Do not guarantee placement or job offers. Be concrete, friendly and concise.`;

// 1) semantic retrieval from FAISS with metadata filters and a relevance threshold
async function retrieve({ userId, query, companyId, k = 4 }) {
  const minScore = Number(env('MIN_RELEVANCE', '0.25'));
  const resumeHits = (await ml.searchVectors(query, k, { doc_type: 'resume', student_id: String(userId) })).filter((h) => h.score >= minScore);

  // company chosen -> ONLY that company's job vectors; otherwise only companies of the student's own college
  let companyFilter = companyId ? String(companyId) : null;
  if (!companyFilter) {
    const { drives } = await studentDrives(userId);
    companyFilter = drives.map((d) => String(d.company._id));
  }
  const jobHits = !companyFilter.length ? [] :
    (await ml.searchVectors(query, 3, { doc_type: 'job', company_id: companyFilter })).filter((h) => h.score >= minScore);
  return { resumeHits, jobHits };
}

// 2) structured data from MongoDB
async function studentContext(userId) {
  const { profile, college } = await studentDrives(userId);
  const resume = await getLatestResume(userId);
  const score = await getLatestSkillScore(userId);
  const gap = await SkillGapAnalysis.findOne({ student: userId }).sort({ createdAt: -1 });
  const roadmap = await Roadmap.findOne({ student: userId, isActive: true });
  const usableProjects = resume && (resume.projectsConfidence !== 'low' || resume.projectsConfirmed) ? resume.projects : [];
  const lines = [
    `Name: ${profile.name}. College: ${profile.college || 'not set'}. Degree: ${profile.degree || '?'} ${profile.branch || ''}, graduation ${profile.graduationYear || '?'}, CGPA ${profile.cgpa ?? '?'}, backlogs ${profile.backlogs ?? 0}.`,
    `Target role: ${profile.targetRole || 'not set'}.`,
    `Declared skills: ${[...profile.programmingLanguages, ...profile.technicalSkills, ...profile.frameworks].join(', ') || 'none'}.`,
    `Profile projects: ${profile.projects.map((p) => `${p.title} (${p.technologies.join(', ')}): ${p.description || ''}`).join(' | ') || 'none'}.`,
    `Profile experience: ${profile.experience.map((e) => `${e.role} at ${e.company}: ${e.description || ''}`).join(' | ') || 'none'}.`,
    `Certifications: ${profile.certifications.map((c) => c.name).join('; ') || 'none'}.`,
    `Skill score: ${score.overall}/100. Strong (evidenced) skills: ${score.strongSkills.join(', ') || 'none'}. Declared-only skills: ${score.unprovenSkills.join(', ') || 'none'}.`,
  ];
  if (resume) {
    lines.push(`Latest resume (ML score ${resume.score}/100). Skills in resume: ${resume.skills.join(', ') || 'none'}.`);
    lines.push(`Resume projects: ${usableProjects.map((p) => `${p.title}: ${p.description || ''} [${(p.technologies || []).join(', ')}]`).join(' | ') || 'none extracted'}.`);
    lines.push(`Resume experience: ${(resume.experience || []).map((e) => `${e.title}: ${e.description || ''}`).join(' | ') || 'none extracted'}.`);
    if (resume.achievements?.length) lines.push(`Resume achievements: ${resume.achievements.join('; ')}.`);
  } else lines.push('No resume uploaded yet.');
  if (gap) lines.push(`Latest skill gap (${gap.jobRole || gap.targetRole}${gap.companyName ? ' at ' + gap.companyName : ''}): missing ${gap.missing.map((m) => m.skill).join(', ') || 'none'}; partial ${gap.partial.map((m) => m.skill).join(', ') || 'none'}.`);
  if (roadmap) lines.push(`Learning roadmap for ${roadmap.targetRole}: ${roadmap.progress}% complete.`);
  return { text: lines.join('\n'), profile, college, resume, score };
}

function jobContext(job, drive) {
  const rule = drive?.eligibility || {};
  return [
    `Job: ${job.role} at ${job.companyName} (${job.location || 'location not specified'}). ${job.isSample ? '[DEMO job description - not an official posting]' : '[verified job description]'}`,
    `Required skills (most important first): ${job.requiredSkills.join(', ')}. Experience: ${job.experience || 'not specified'}.`,
    `Eligibility: min CGPA ${job.minCgpa ?? rule.minCgpa ?? 'not specified'}, max backlogs ${job.maxBacklogs ?? rule.maxBacklogs ?? 'not specified'}, graduation years ${(rule.graduationYears || []).join('/') || 'not specified'}, branches ${(rule.branches || []).join(', ') || 'not specified'}.`,
    drive ? `Recruitment drive at the student's college: year ${drive.recruitmentYear || 'n/a'}, ${drive.driveInfo || 'no details'} (${drive.verification}).` : '',
    `Description: ${job.description}`,
  ].filter(Boolean).join('\n');
}

// 3) assemble everything into one context block
async function buildContext({ userId, query, jobId, drive }) {
  const job = jobId ? await Job.findById(jobId).lean() : null;
  const [student, hits] = await Promise.all([studentContext(userId), retrieve({ userId, query, companyId: job?.company })]);
  const parts = ['## Student record\n' + student.text];
  if (job) parts.push('## Selected job\n' + jobContext(job, drive));
  if (hits.resumeHits.length) parts.push('## Relevant resume excerpts (retrieved)\n' + hits.resumeHits.map((h) => `[${h.meta.section}] ${h.text}`).join('\n'));
  if (hits.jobHits.length) parts.push(`## ${job ? 'Other job descriptions of the same company' : 'Relevant job descriptions at your college\'s companies'} (retrieved)\n` + hits.jobHits.filter((h) => !job || h.meta.job_id !== String(job._id)).map((h) => h.text).join('\n'));
  const sources = [
    ...hits.resumeHits.map((h) => ({ type: 'resume', label: `Resume - ${h.meta.section}`, score: Math.round(h.score * 100) / 100 })),
    ...hits.jobHits.map((h) => ({ type: 'job', label: h.text.split('.')[0], score: Math.round(h.score * 100) / 100 })),
    ...(job ? [{ type: 'job', label: `${job.role} at ${job.companyName}` }] : []),
  ];
  return { contextText: parts.join('\n\n'), sources, student, job };
}

module.exports = { SYSTEM_PROMPT, buildContext, studentContext, jobContext };
