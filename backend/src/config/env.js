// Reads an environment variable. Values that still look like the "[PASTE ... HERE]" placeholders count as NOT set.
const clean = (v) => (v && !String(v).trim().startsWith('[') ? String(v).trim() : undefined);
module.exports = { env: (name, fallback) => clean(process.env[name]) ?? fallback };
