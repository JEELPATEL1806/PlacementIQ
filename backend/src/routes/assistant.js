const router = require('express').Router();
const ChatMessage = require('../models/ChatMessage');
const asyncHandler = require('../utils/asyncHandler');
const httpError = require('../utils/httpError');
const gemini = require('../services/gemini');
const { buildContext, SYSTEM_PROMPT } = require('../services/rag');
const { requireJob } = require('../services/collegeAccess');

router.post('/chat', asyncHandler(async (req, res) => {
  const message = String(req.body.message || '').trim();
  if (!message) throw httpError(400, 'Type a question first');
  if (message.length > 2000) throw httpError(400, 'Question is too long (max 2000 characters)');

  const selected = req.body.jobId ? await requireJob(req.userId, req.body.jobId) : null; // only jobs of the student's own college
  // RAG: retrieve resume/job chunks (FAISS) + structured data (MongoDB)
  const ctx = await buildContext({ userId: req.userId, query: message, jobId: selected?.job._id, drive: selected?.drive });

  const recent = await ChatMessage.find({ student: req.userId }).sort({ createdAt: -1 }).limit(6);
  const history = recent.reverse().map((m) => ({ role: m.role, content: m.content }));
  while (history.length && history[0].role !== 'user') history.shift();

  const answer = await gemini.chat({ // throws a clear error if the key is missing or the API fails
    system: SYSTEM_PROMPT,
    messages: [...history, { role: 'user', content: `CONTEXT\n${ctx.contextText}\n\nSTUDENT QUESTION\n${message}` }],
  });
  await ChatMessage.create([
    { student: req.userId, role: 'user', content: message },
    { student: req.userId, role: 'assistant', content: answer, sources: ctx.sources },
  ], { ordered: true });
  res.json({ answer, sources: ctx.sources });
}));

router.get('/history', asyncHandler(async (req, res) => {
  res.json({ messages: await ChatMessage.find({ student: req.userId }).sort({ createdAt: 1 }).limit(100) });
}));

router.delete('/history', asyncHandler(async (req, res) => {
  await ChatMessage.deleteMany({ student: req.userId });
  res.json({ message: 'Chat history cleared' });
}));

module.exports = router;
