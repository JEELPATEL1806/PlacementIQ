// Manual seeding:  npm run seed   (the backend also does this automatically at start-up)
require('dotenv').config();
const connectDB = require('../config/db');
const { seedDemoData } = require('./seedDemo');
const { indexJobs } = require('../services/vectorSync');

(async () => {
  await connectDB();
  console.log('Seeded demo data:', await seedDemoData());
  try { console.log(`Indexed ${await indexJobs()} job descriptions into FAISS`); }
  catch (err) { console.warn('Could not index jobs in FAISS (is the ML service running?):', err.message, '\nThe backend indexes them automatically when it starts with the ML service running.'); }
  process.exit(0);
})().catch((err) => { console.error(err); process.exit(1); });
