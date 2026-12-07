const mongoose = require('mongoose');

module.exports = mongoose.model('SkillGapAnalysis', new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company' },
  targetRole: String,
  companyName: String,
  jobRole: String,
  totalRequired: Number,
  matched: [mongoose.Schema.Types.Mixed],
  partial: [mongoose.Schema.Types.Mixed],
  missing: [mongoose.Schema.Types.Mixed],
  priority: String,
  nextSteps: [String],
  roadmapLinks: [mongoose.Schema.Types.Mixed],
  aiAdvice: String,
  aiAdviceNote: String,
}, { timestamps: true }));
