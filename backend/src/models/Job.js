const mongoose = require('mongoose');

module.exports = mongoose.model('Job', new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  companyName: { type: String, index: true },
  role: { type: String, index: true },
  description: String,
  requiredSkills: [String], // listed in order of importance
  programmingLanguages: [String],
  minCgpa: Number,
  maxBacklogs: Number,
  experience: String,
  location: String,
  employmentType: String,
  isSample: { type: Boolean, default: true },
  seedKey: String,
}, { timestamps: true }));
