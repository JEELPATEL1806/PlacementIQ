const mongoose = require('mongoose');

module.exports = mongoose.model('StudentProfile', new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  name: String,
  email: String,
  college: String,
  collegeKey: { type: String, index: true }, // normalised college name, used for college-specific company matching
  university: String,
  degree: String,
  branch: String,
  graduationYear: Number,
  cgpa: Number,
  backlogs: { type: Number, default: 0 },
  academicInfo: String, // e.g. 10th / 12th percentages
  programmingLanguages: [String],
  technicalSkills: [String],
  frameworks: [String],
  projects: [{ title: String, description: String, technologies: [String], link: String }],
  experience: [{ company: String, role: String, type: { type: String, default: 'internship' }, duration: String, description: String }],
  certifications: [{ name: String, issuer: String, year: Number }],
  careerInterests: [String],
  preferredRoles: [String],
  targetRole: String,
  prepStatus: { type: String, enum: ['not_started', 'in_progress', 'interview_ready'], default: 'not_started' },
  prepNotes: String,
  leaderboardConsent: { type: Boolean, default: false }, // show me to other students on the leaderboard
  extractedSkills: [String], // filled automatically from the latest analysed resume
}, { timestamps: true }));
