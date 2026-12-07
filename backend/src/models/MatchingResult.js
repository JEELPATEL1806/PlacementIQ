const mongoose = require('mongoose');

module.exports = mongoose.model('MatchingResult', new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', index: true },
  college: String,
  resumeVersion: Number,
  filters: mongoose.Schema.Types.Mixed,
  results: [mongoose.Schema.Types.Mixed],
}, { timestamps: true }));
