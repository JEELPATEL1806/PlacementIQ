const mongoose = require('mongoose');

module.exports = mongoose.model('College', new mongoose.Schema({
  name: { type: String, required: true },
  key: { type: String, required: true, unique: true },   // normalised name (see utils/college.js)
  aliases: [String],                                      // other normalised spellings
  city: String,
  isSample: { type: Boolean, default: false },
  seedKey: String,
}, { timestamps: true }));
