// Keeps the FAISS index (in the ML service) in step with MongoDB
const Job = require('../models/Job');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const ml = require('./mlClient');

const jobText = (j) =>
  `${j.role} at ${j.companyName}. ${j.description} Required skills: ${j.requiredSkills.join(', ')}.`;

async function indexJobs() {
  const jobs = await Job.find();
  await ml.deleteVectors({ doc_type: 'job' }); // drop ALL old job vectors first, so deleted / edited jobs leave nothing stale
  const docs = jobs.map((j) => ({
    doc_id: `job:${j._id}`, text: jobText(j),
    meta: { doc_type: 'job', job_id: String(j._id), company_id: String(j.company), role: j.role, location: j.location },
  }));
  for (let i = 0; i < docs.length; i += 200) await ml.upsertVectors(docs.slice(i, i + 200));
  return docs.length;
}

// Replace ALL old vectors of this student with the chunks of the new resume (no duplicates / outdated vectors)
async function indexResume(analysis) {
  const studentId = String(analysis.student);
  await ml.deleteVectors({ doc_type: 'resume', student_id: studentId });
  const docs = analysis.chunks.map((c, i) => ({
    doc_id: `resume:${studentId}:v${analysis.version}:${i}`, text: c.text,
    meta: { doc_type: 'resume', student_id: studentId, resume_version: analysis.version, section: c.section },
  }));
  if (docs.length) await ml.upsertVectors(docs);
}

// Runs at server start: rebuild whatever is missing from the vector index
async function syncVectors() {
  const stats = await ml.vectorStats();
  const jobCount = await Job.countDocuments();
  if (jobCount && (stats.by_type.job || 0) !== jobCount) console.log(`Indexed ${await indexJobs()} job descriptions into FAISS`);
  const active = await ResumeAnalysis.find({ isActive: true });
  if (active.length && !(stats.by_type.resume > 0)) {
    for (const a of active) await indexResume(a);
    console.log(`Re-indexed ${active.length} resume(s) into FAISS`);
  }
}

const removeJobVectors = (jobId) => ml.deleteVectors({ doc_id: `job:${jobId}` });

module.exports = { removeJobVectors, indexJobs, indexResume, syncVectors, jobText };
