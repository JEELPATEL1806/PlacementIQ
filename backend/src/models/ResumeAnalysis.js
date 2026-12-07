const mongoose = require('mongoose');

module.exports = mongoose.model('ResumeAnalysis', new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  version: Number,
  isActive: { type: Boolean, default: true },
  fileName: String,
  score: Number, // from the Random Forest model
  skills: [String],
  sectionAnalysis: mongoose.Schema.Types.Mixed,
  education: mongoose.Schema.Types.Mixed,
  projects: [mongoose.Schema.Types.Mixed],   // [{ title, description, technologies, confidence }]
  projectsConfidence: String,                // high | low | none | manual
  projectsNote: String,
  projectsConfirmed: { type: Boolean, default: false }, // student reviewed / corrected the projects
  experience: [mongoose.Schema.Types.Mixed],
  experienceNote: String,
  achievements: [String],
  links: mongoose.Schema.Types.Mixed,
  certifications: [String],
  features: mongoose.Schema.Types.Mixed,
  strengths: [String],
  weaknesses: [String],
  recommendations: [String],
  missingSkills: [String],
  targetRole: String,
  geminiFeedback: String, // written by Gemini on request (kept separate from the ML score)
  geminiFeedbackAt: Date,
  chunks: [{ section: String, text: String }],
  extractedText: String,
}, { timestamps: true }));
