// Google Gemini API client (generateContent REST endpoint). Used from the BACKEND ONLY.
// The key is read from GEMINI_API_KEY, sent in the x-goog-api-key header (never in a URL), and never logged or returned.
const { env } = require('../config/env');
const httpError = require('../utils/httpError');

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const isGeminiConfigured = () => Boolean(env('GEMINI_API_KEY'));

const QUESTION_CATEGORIES = ['Resume-based', 'Project-based', 'Technical', 'Programming', 'Core CS', 'Company-role-specific', 'Missing-skill', 'HR'];
const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];

// ---------------------------------------------------------------- low level call
async function generate({ system, messages, maxTokens = 4096, json = false, temperature = 0.4 }) {
  const key = env('GEMINI_API_KEY');
  if (!key) {
    throw Object.assign(httpError(503, 'Gemini API key is not configured. Add GEMINI_API_KEY to backend/.env and restart the backend.'), { code: 'gemini_not_configured' });
  }
  const model = env('GEMINI_MODEL', DEFAULT_MODEL);
  const url = env('GEMINI_API_URL') || `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: maxTokens, temperature, ...(json ? { responseMimeType: 'application/json' } : {}) },
      }),
      signal: AbortSignal.timeout(90000),
    });
  } catch (err) {
    throw Object.assign(httpError(502, 'Could not reach the Gemini API. Check your internet connection and try again.'), { code: 'gemini_unreachable' });
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.error?.message || `HTTP ${res.status}`;
    let message = `Gemini API error: ${detail}`;
    if (res.status === 429) message = 'Gemini rate limit or quota reached. Wait a moment and retry.';
    else if (res.status === 404) message = `Gemini model "${model}" was not found. Check GEMINI_MODEL in backend/.env.`;
    else if (res.status === 400 && /api key/i.test(detail)) message = 'Gemini rejected the API key. Check GEMINI_API_KEY in backend/.env.';
    else if (res.status === 403) message = 'Gemini denied the request (403). Check that the API key is valid and the Gemini API is enabled.';
    throw Object.assign(httpError(502, message), { code: 'gemini_error' });
  }
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!text) {
    const why = data.promptFeedback?.blockReason || candidate?.finishReason || 'no content';
    throw Object.assign(httpError(502, `Gemini returned no answer (${why}). Please retry.`), { code: 'gemini_empty' });
  }
  return text;
}

// "[ ... ]" inside a model answer (handles ```json fences and extra text)
function parseJsonArray(text) {
  const cleaned = text.replace(/```json|```/gi, '').trim();
  const start = cleaned.indexOf('['), end = cleaned.lastIndexOf(']');
  if (start === -1 || end === -1) return [];
  try { const parsed = JSON.parse(cleaned.slice(start, end + 1)); return Array.isArray(parsed) ? parsed : []; } catch (err) { return []; }
}

const NO_INVENTING = 'Use ONLY the information given in the context. Never invent projects, experience, qualifications, achievements, numbers or company requirements. If something is not in the context, say it is not available.';

// ---------------------------------------------------------------- 1. resume suggestions
async function resumeSuggestions({ profile, resume, missingSkills }) {
  const projectsUsable = resume.projectsConfidence !== 'low' || resume.projectsConfirmed;
  const resumeData = {
    targetRole: profile.targetRole || 'not specified',
    skillsFound: resume.skills,
    projects: projectsUsable ? (resume.projects || []).map((p) => ({ title: p.title, description: p.description, technologies: p.technologies })) : 'Projects could not be extracted reliably - do not assume any projects',
    experience: (resume.experience || []).map((e) => ({ title: e.title, description: e.description })),
    certifications: resume.certifications, achievements: resume.achievements, education: resume.education, links: resume.links,
    detectedWeaknesses: resume.weaknesses, missingCoreSkillsForTargetRole: missingSkills,
  };
  return generate({
    system: `You are an experienced technical recruiter reviewing a fresher's resume for a specific target role. ${NO_INVENTING} Suggestions for NEW projects or certifications must be clearly framed as things the student could do in future, not as existing achievements.`,
    messages: [{ role: 'user', content: `RESUME DATA (JSON)\n${JSON.stringify(resumeData, null, 1)}\n\nWrite actionable feedback with these headings:\n1. Fit for the target role (2-3 sentences)\n2. Missing skills and weak areas\n3. How to improve the resume (concrete edits)\n4. Better wording for existing project/experience descriptions (rephrase only what is there; do NOT add facts or numbers)\n5. Projects or certifications worth adding (as future suggestions)\nKeep it under 400 words, use short bullet points.` }],
    maxTokens: 4096,
  });
}

// ---------------------------------------------------------------- 2. company recommendations
async function companyRecommendations({ contextText, job, gap }) {
  return generate({
    system: `You are a placement mentor. ${NO_INVENTING} Any company requirement you mention must come from the job description in the context.`,
    messages: [{ role: 'user', content: `CONTEXT\n${contextText}\n\nSKILL GAP FOR ${job.role.toUpperCase()} AT ${job.companyName.toUpperCase()}\nMatched: ${gap.matched.map((m) => m.skill).join(', ') || 'none'}\nPartially matched: ${gap.partial.map((m) => `${m.skill} (${m.reason})`).join('; ') || 'none'}\nMissing: ${gap.missing.map((m) => m.skill).join(', ') || 'none'}\n\nWrite personalised recommendations with these headings:\n1. What to learn (priority order, and why)\n2. What to improve in your profile/resume\n3. Technologies to practise\n4. Projects to build (specific ideas that would prove the missing skills)\n5. How to prepare for this role (a short 2-4 week plan)\nKeep it under 350 words, short bullet points.` }],
    maxTokens: 4096,
  });
}

// ---------------------------------------------------------------- 3. interview questions
async function interviewQuestions({ contextText, job, gap, count = 12, existing = [] }) {
  const text = await generate({
    system: `You write PRACTICE interview questions for a student preparing for one specific company and role. ${NO_INVENTING} These are AI-generated practice questions, not real questions asked by the company. Answers must be short, correct and useful as a model answer.`,
    messages: [{ role: 'user', content: `CONTEXT\n${contextText}\n\nMatched skills: ${gap.matched.map((m) => m.skill).join(', ') || 'none'}\nMissing skills: ${gap.missing.map((m) => m.skill).join(', ') || 'none'}\n${existing.length ? `\nALREADY GENERATED (do not repeat):\n- ${existing.join('\n- ')}\n` : ''}\nWrite ${count} practice questions. Spread them over these categories: ${QUESTION_CATEGORIES.join(', ')}. Resume-based and project-based questions must refer to the student's REAL resume/projects in the context. Missing-skill questions must test the missing skills. Return ONLY a JSON array; each item: {"question": string, "category": one of the categories, "difficulty": "Easy"|"Medium"|"Hard", "answer": string (suggested answer, 2-5 sentences), "relatedSkill": string}.` }],
    maxTokens: 8192, json: true, temperature: 0.7,
  });
  const questions = parseJsonArray(text).filter((q) => q && q.question && q.answer).map((q) => ({
    question: String(q.question).trim(), answer: String(q.answer).trim(),
    category: QUESTION_CATEGORIES.includes(q.category) ? q.category : 'Technical',
    difficulty: DIFFICULTIES.includes(q.difficulty) ? q.difficulty : 'Medium',
    relatedSkill: q.relatedSkill ? String(q.relatedSkill).trim() : '',
  }));
  if (!questions.length) throw Object.assign(httpError(502, 'Gemini returned an answer that could not be read as questions. Please retry.'), { code: 'gemini_bad_format' });
  return questions;
}

// plain chat (AI Career Assistant)
const chat = (options) => generate({ ...options, maxTokens: 4096 });

module.exports = { isGeminiConfigured, resumeSuggestions, companyRecommendations, interviewQuestions, chat, QUESTION_CATEGORIES };
