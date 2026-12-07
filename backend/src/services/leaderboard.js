/*
 Leaderboard score (0-100) - documented formula
   skill score  : already 0-100, weight 50%
   resume score : already 0-100, weight 30%
   CGPA         : CGPA x 10  -> 0-100, weight 20%
 If a component is not available for a student (e.g. no resume yet) it is left out and the remaining weights are
 re-scaled to add up to 100%, so nothing is invented. Placement probability is NOT used.
*/
const WEIGHTS = { skill: 0.5, resume: 0.3, cgpa: 0.2 };
const round1 = (n) => Math.round(n * 10) / 10;

function overallScore({ skillScore, resumeScore, cgpa }) {
  const parts = [];
  if (skillScore != null) parts.push([skillScore, WEIGHTS.skill]);
  if (resumeScore != null) parts.push([resumeScore, WEIGHTS.resume]);
  if (cgpa != null) parts.push([cgpa * 10, WEIGHTS.cgpa]);
  const totalWeight = parts.reduce((t, [, w]) => t + w, 0);
  return totalWeight ? round1(parts.reduce((t, [v, w]) => t + v * w, 0) / totalWeight) : 0;
}

module.exports = { overallScore, WEIGHTS };
