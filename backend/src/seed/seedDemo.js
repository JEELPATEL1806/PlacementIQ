// Idempotent demo seeding: safe to run on every start. It never deletes verified / imported data.
const College = require('../models/College');
const Company = require('../models/Company');
const Job = require('../models/Job');
const CollegeRecruitmentDrive = require('../models/CollegeRecruitmentDrive');
const Alumni = require('../models/Alumni');
const LeaderboardEntry = require('../models/LeaderboardEntry');
const demo = require('./demoData');

const upsertBySeedKey = (Model, doc) => Model.updateOne({ seedKey: doc.seedKey }, { $set: doc }, { upsert: true });

async function seedDemoData() {
  // 1. remove demo records from OLD versions of PlacementIQ (sample data without a seedKey); verified data is untouched
  const legacy = { isSample: true, seedKey: { $exists: false } };
  await Job.deleteMany(legacy); await Company.deleteMany(legacy); await Alumni.deleteMany(legacy);

  for (const college of demo.COLLEGES) await upsertBySeedKey(College, college);
  for (const company of demo.generateCompanies()) await upsertBySeedKey(Company, company);

  const companyByName = Object.fromEntries((await Company.find({ name: { $in: demo.generateCompanies().map((c) => c.name) } })).map((c) => [c.name, c]));
  for (const job of demo.generateJobs()) await upsertBySeedKey(Job, { ...job, company: companyByName[job.companyName]._id });

  const collegeByKey = Object.fromEntries((await College.find()).map((c) => [c.key, c]));
  for (const { collegeKey, companyName, ...drive } of demo.generateDrives()) {
    const college = collegeByKey[collegeKey];
    // $setOnInsert: if an administrator edited a demo drive, a re-seed does not overwrite their changes
    await CollegeRecruitmentDrive.updateOne({ seedKey: drive.seedKey },
      { $setOnInsert: { ...drive, college: college._id, company: companyByName[companyName]._id } }, { upsert: true });
  }
  for (const a of demo.generateAlumni()) await upsertBySeedKey(Alumni, a);
  for (const e of demo.generateLeaderboard()) await upsertBySeedKey(LeaderboardEntry, e);

  return {
    colleges: await College.countDocuments(), companies: await Company.countDocuments(), jobs: await Job.countDocuments(),
    drives: await CollegeRecruitmentDrive.countDocuments(), alumni: await Alumni.countDocuments(), leaderboard: await LeaderboardEntry.countDocuments(),
  };
}

module.exports = { seedDemoData };
