// Small wrapper around axios for talking to the Flask ML service.
// Keeping this in one place so every route calls the ML service the
// same way instead of copy-pasting axios.post everywhere.
const axios = require('axios');

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:5001';

const mlClient = axios.create({
  baseURL: ML_SERVICE_URL,
  timeout: 8000
});

module.exports = mlClient;
