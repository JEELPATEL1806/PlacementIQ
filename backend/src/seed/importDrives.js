// Import college -> company recruitment drives from a CSV.   Run: npm run import:drives -- path/to/drives.csv
// Columns: college,company,recruitment_year,drive_info,roles,min_cgpa,max_backlogs,graduation_years,branches,source,verification
// roles / graduation_years / branches separated by ";". verification = verified | demo (default demo).
// Companies must already exist (import their jobs first) - or they are created as empty verified companies.
require('dotenv').config();
const fs = require('fs');
const connectDB = require('../config/db');
const College = require('../models/College');
const Company = require('../models/Company');
const CollegeRecruitmentDrive = require('../models/CollegeRecruitmentDrive');
const { normalizeCollege, tidyCollege } = require('../utils/college');
const parseCsv = require('./csv');

const list = (v) => (v || '').split(';').map((s) => s.trim()).filter(Boolean);

(async () => {
  const file = process.argv[2];
  if (!file) { console.error('Usage: npm run import:drives -- drives.csv'); process.exit(1); }
  const [header, ...rows] = parseCsv(fs.readFileSync(file, 'utf8'));
  await connectDB();
  let count = 0;
  for (const cells of rows) {
    const r = Object.fromEntries(header.map((h, i) => [h.trim(), (cells[i] || '').trim()]));
    if (!r.college || !r.company) continue;
    const key = normalizeCollege(r.college);
    const college = await College.findOneAndUpdate({ key }, { $setOnInsert: { name: tidyCollege(r.college), key } }, { upsert: true, new: true });
    const company = await Company.findOneAndUpdate({ name: r.company }, { $setOnInsert: { name: r.company, isSample: false } }, { upsert: true, new: true });
    const year = Number(r.recruitment_year) || undefined;
    await CollegeRecruitmentDrive.findOneAndUpdate({ college: college._id, company: company._id, recruitmentYear: year }, { $set: {
      driveInfo: r.drive_info, roles: list(r.roles), source: r.source, verification: r.verification === 'verified' ? 'verified' : 'demo',
      eligibility: { minCgpa: Number(r.min_cgpa) || undefined, maxBacklogs: r.max_backlogs === '' ? undefined : Number(r.max_backlogs),
        graduationYears: list(r.graduation_years).map(Number), branches: list(r.branches) },
    } }, { upsert: true });
    count++;
  }
  console.log(`Imported ${count} drives`);
  process.exit(0);
})();
