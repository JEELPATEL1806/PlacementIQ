// Normalises college names so "Govt. Engg College, Gandhinagar" and "Government Engineering College Gandhinagar" match.
const ABBREVIATIONS = { govt: 'government', gov: 'government', engg: 'engineering', eng: 'engineering', univ: 'university', inst: 'institute', tech: 'technology', clg: 'college' };
const IGNORED = new Set(['the', 'of']);

function normalizeCollege(name) {
  return String(name || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/).filter(Boolean).map((w) => ABBREVIATIONS[w] || w).filter((w) => !IGNORED.has(w)).join(' ');
}
const tidyCollege = (name) => String(name || '').trim().replace(/\s+/g, ' ');

module.exports = { normalizeCollege, tidyCollege };
