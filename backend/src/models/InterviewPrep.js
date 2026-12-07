const mongoose = require('mongoose');

module.exports = mongoose.model('InterviewPrep', new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company' },
  companyName: String,
  role: String,
  source: String, // 'gemini'
  note: String,
  questions: [{ category: String, question: String, answer: String, difficulty: String, relatedSkill: String, saved: { type: Boolean, default: false }, practiced: { type: Boolean, default: false } }],
}, { timestamps: true }));
