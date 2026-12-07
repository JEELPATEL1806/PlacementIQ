require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const connectDB = require('./src/config/db');
const requireAuth = require('./src/middleware/auth');
const errorHandler = require('./src/middleware/errorHandler');
const { seedDemoData } = require('./src/seed/seedDemo');
const requireAdmin = require('./src/middleware/admin');
const { env } = require('./src/config/env');
const { syncVectors } = require('./src/services/vectorSync');

if (!env('JWT_SECRET')) {
  console.error('JWT_SECRET is missing. Copy .env.example to .env and replace the [PASTE ...] placeholder.');
  process.exit(1);
}

const app = express();
app.use(helmet());
app.use(cors({ origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(',') }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// public
app.use('/api/auth', require('./src/routes/auth'));
app.use('/api/colleges', require('./src/routes/colleges'));

// everything below needs a valid JWT; each route only reads/writes the logged-in student's records
app.use('/api', requireAuth);
app.use('/api/profile', require('./src/routes/profile'));
app.use('/api/resume', require('./src/routes/resume'));
app.use('/api/placement', require('./src/routes/placement'));
app.use('/api/skills', require('./src/routes/skills'));
app.use('/api/matching', require('./src/routes/matching'));
app.use('/api/skill-gap', require('./src/routes/skillGap'));
app.use('/api/roadmap', require('./src/routes/roadmap'));
app.use('/api/assistant', require('./src/routes/assistant'));
app.use('/api/interview', require('./src/routes/interview'));
app.use('/api/alumni', require('./src/routes/alumni'));
app.use('/api/dashboard', require('./src/routes/dashboard'));
app.use('/api/leaderboard', require('./src/routes/leaderboard'));
app.use('/api/admin', requireAdmin, require('./src/routes/admin'));

app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
connectDB().then(async () => {
  app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
  if (env('AUTO_SEED', 'true') !== 'false') {
    try { console.log('Demo data ready:', await seedDemoData()); } catch (err) { console.warn('Demo seeding failed:', err.message); }
  }
  syncVectors().catch((err) => console.warn('Vector sync skipped (is the ML service running?):', err.message));
}).catch((err) => {
  console.error('MongoDB connection failed:', err.message);
  process.exit(1);
});
