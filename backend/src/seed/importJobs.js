// Import VERIFIED job descriptions from a CSV.   Run: npm run import:jobs -- path/to/jobs.csv
// Columns: company,role,description,required_skills,programming_languages,min_cgpa,max_backlogs,experience,location,employment_type
// required_skills / programming_languages: separated by ";" (most important skill first).
// Re-running updates existing rows (same company + role) instead of duplicating them. FAISS is rebuilt afterwards.
require('dotenv').config();
const fs = require('fs');
const connectDB = require('../config/db');
const Company = require('../models/Company');
const Job = require('../models/Job');
const { normalizeSkill } = require('../services/catalog');
const { indexJobs } = require('../services/vectorSync');
const parseCsv = require('./csv');

(async () => {
  const file = process.argv[2];
  if (!file) { console.error('Usage: npm run import:jobs -- jobs.csv'); process.exit(1); }
  const [header, ...rows] = parseCsv(fs.readFileSync(file, 'utf8'));
  await connectDB();
  let count = 0;
  for (const cells of rows) {
    const r = Object.fromEntries(header.map((h, i) => [h.trim(), (cells[i] || '').trim()]));
    if (!r.company || !r.role || !r.description) continue;
    const company = await Company.findOneAndUpdate({ name: r.company }, { $set: { name: r.company, isSample: false }, $unset: { seedKey: 1 } }, { upsert: true, new: true });
    await Job.findOneAndUpdate({ company: company._id, role: r.role }, { $set: {
      company: company._id, companyName: r.company, role: r.role, description: r.description,
      requiredSkills: (r.required_skills || '').split(';').map(normalizeSkill).filter(Boolean), // only skills known to the catalog
      programmingLanguages: (r.programming_languages || '').split(';').map(normalizeSkill).filter(Boolean),
      minCgpa: Number(r.min_cgpa) || undefined, maxBacklogs: r.max_backlogs === '' ? undefined : Number(r.max_backlogs),
      experience: r.experience, location: r.location, employmentType: r.employment_type, isSample: false,
    }, $unset: { seedKey: 1 } }, { upsert: true });
    count++;
  }
  console.log(`Imported ${count} verified jobs`);
  try { console.log(`Re-indexed ${await indexJobs()} jobs in FAISS`); } catch (e) { console.warn('FAISS indexing skipped:', e.message); }
  process.exit(0);
})();
