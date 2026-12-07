const mongoose = require('mongoose');

const { env } = require('./env');

module.exports = async function connectDB() {
  const uri = env('MONGO_URI');
  if (!uri) throw new Error('MONGO_URI is not set - paste your MongoDB connection string into backend/.env');
  await mongoose.connect(uri);
  console.log('MongoDB connected');
};
