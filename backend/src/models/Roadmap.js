const mongoose = require('mongoose');

const topicSchema = new mongoose.Schema({
  name: String,
  stage: String,
  skills: [String],
  subtopics: String,
  weeks: Number,
  status: { type: String, enum: ['pending', 'in_progress', 'completed'], default: 'pending' },
  alreadyKnown: Boolean, // the student already shows evidence for all skills of this topic
  priority: { type: String, default: 'normal' }, // 'high' when it closes a gap from the latest skill gap analysis
  completedAt: Date,
});

module.exports = mongoose.model('Roadmap', new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  targetRole: String,
  isActive: { type: Boolean, default: true },
  topics: [topicSchema],
  projects: [String],
  totalWeeks: Number,
  progress: { type: Number, default: 0 }, // % of topics completed (stored learning progress)
}, { timestamps: true }));
