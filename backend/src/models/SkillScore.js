const mongoose = require('mongoose');

module.exports = mongoose.model('SkillScore', new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  overall: Number,
  categories: [mongoose.Schema.Types.Mixed],
  strongSkills: [String],
  unprovenSkills: [String],
  recommendedSkills: [String],
  suggestions: [String],
  trigger: String, // what caused the recalculation (profile update, resume upload, manual)
}, { timestamps: true }));
