// Writes the demo jobs to ml-service/data/jobs_sample.json (no database needed) - used by the FAISS benchmark script.
const fs = require('fs');
const path = require('path');
const { generateJobs } = require('./demoData');

const jobs = generateJobs();
const out = path.join(__dirname, '../../../ml-service/data/jobs_sample.json');
fs.writeFileSync(out, JSON.stringify(jobs, null, 1));
console.log(`Wrote ${jobs.length} demo jobs to ${out}`);
