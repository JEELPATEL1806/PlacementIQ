const mongoose = require('mongoose');

// SYNTHETIC demo students for the leaderboard (real students are read live from their profiles)
module.exports = mongoose.model('LeaderboardEntry', new mongoose.Schema({
  name: String, college: String, collegeKey: String, branch: String, graduationYear: Number,
  cgpa: Number, skillScore: Number, resumeScore: Number,
  isDemo: { type: Boolean, default: true },
  seedKey: { type: String, index: true },
}));
