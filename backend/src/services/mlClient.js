// Thin client for the Flask ML service (uses Node's built-in fetch)
const httpError = require('../utils/httpError');

async function call(path, { method = 'POST', json, form, timeout = 60000 } = {}) {
  const headers = {};
  if (process.env.ML_SERVICE_API_KEY) headers['X-Internal-Key'] = process.env.ML_SERVICE_API_KEY;
  let body;
  if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  if (form) body = form;

  let res;
  try {
    res = await fetch((process.env.ML_SERVICE_URL || 'http://localhost:5001') + path,
      { method, headers, body, signal: AbortSignal.timeout(timeout) });
  } catch (err) {
    throw httpError(502, 'ML service is not reachable. Start it with: cd ml-service && python app.py');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw httpError(res.status === 422 || res.status === 400 ? 400 : 502, data.error || 'ML service error');
  return data;
}

module.exports = {
  health: () => call('/health', { method: 'GET', timeout: 5000 }),
  modelInfo: () => call('/models/info', { method: 'GET', timeout: 5000 }),
  analyzeResume(buffer, fileName) {
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: 'application/pdf' }), fileName);
    return call('/resume/analyze', { form });
  },
  scoreResume: (features) => call('/resume/score', { json: { features } }),
  predictPlacement: (features) => call('/placement/predict', { json: features }),
  cluster: (payload) => call('/cluster', { json: payload }),
  upsertVectors: (docs) => call('/vectors/upsert', { json: { docs }, timeout: 300000 }),
  deleteVectors: (filter) => call('/vectors/delete', { json: { filter } }),
  searchVectors: async (query, k, filter) => (await call('/vectors/search', { json: { query, k, filter } })).results,
  vectorStats: () => call('/vectors/stats', { method: 'GET' }),
};
