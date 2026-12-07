const mongoose = require('mongoose');

module.exports = mongoose.model('Alumni', new mongoose.Schema({
  name: { type: String, required: true, index: true },
  profileImage: String,
  graduationYear: { type: Number, index: true },
  college: String,
  branch: String,
  seedKey: String,
  company: { type: String, index: true },
  designation: String,
  skills: [String],
  location: String,
  linkedinUrl: String,
  isSample: { type: Boolean, default: true }, // true = fictional demo record
}));
