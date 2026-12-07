const mongoose = require('mongoose');

// "Company X recruits from college Y in year Z" - editable by an administrator, no code change needed
const schema = new mongoose.Schema({
  college: { type: mongoose.Schema.Types.ObjectId, ref: 'College', required: true, index: true },
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  recruitmentYear: Number,
  driveInfo: String,
  roles: [String],                                        // job role titles available in this drive (empty = all roles of the company)
  eligibility: {
    minCgpa: Number, maxBacklogs: Number,
    graduationYears: [Number], branches: [String],
  },
  source: String,                                         // where the information came from
  verification: { type: String, enum: ['demo', 'verified'], default: 'demo' },
  seedKey: String,
}, { timestamps: true });
schema.index({ college: 1, company: 1, recruitmentYear: 1 }, { unique: true });

module.exports = mongoose.model('CollegeRecruitmentDrive', schema);
