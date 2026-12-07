const mongoose = require('mongoose');

module.exports = mongoose.model('Company', new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  industry: String,
  headquarters: String,
  isSample: { type: Boolean, default: true }, // true = demo data, not a real vacancy
  seedKey: String,
}));
