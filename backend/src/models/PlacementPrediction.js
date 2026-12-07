const mongoose = require('mongoose');

module.exports = mongoose.model('PlacementPrediction', new mongoose.Schema({
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  inputs: mongoose.Schema.Types.Mixed,
  prediction: String,
  probability: Number,
  factors: [mongoose.Schema.Types.Mixed],
  suggestions: [String],
}, { timestamps: true }));
