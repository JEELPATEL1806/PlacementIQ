const mongoose = require('mongoose');

module.exports = mongoose.model('ChatMessage', new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  role: { type: String, enum: ['user', 'assistant'] },
  content: String,
  sources: [mongoose.Schema.Types.Mixed], // retrieved chunks used for the answer
  fallback: Boolean,
}, { timestamps: true }));
