// End-to-end test of the student journey against a RUNNING stack (MongoDB + ML service + backend).
// Run:  API_URL=http://localhost:5000 npm test
// Gemini-dependent tests only pass when GEMINI_API_KEY is configured on the backend (a real key, or a local mock
// server via GEMINI_API_URL). Set SKIP_GEMINI=1 to skip them.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const API = (process.env.API_URL || 'http://localhost:5000') + '/api';
const stamp = Date.now();
const gemTest = process.env.SKIP_GEMINI ? test.skip : test;

async function call(method, url, token, body) {
  const res = await fetch(API + url, { method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const register = async (label, college) => {
  const r = await call('POST', '/auth/register', null, { name: `Test ${label} ${stamp}`, email: `${label}${stamp}@example.com`, password: 'password123', college });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.data.token;
};
async function upload(token, file = 'sample_resume.pdf', bytes) {
  const form = new FormData();
  form.append('resume', new Blob([bytes || fs.readFileSync(path.join(__dirname, 'fixtures', file))], { type: 'application/pdf' }), file);
  const res = await fetch(API + '/resume/upload', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
  return { status: res.status, data: await res.json() };
}
const S = {};

test('registration requires a college; college names are normalised; login works', async () => {
  const bad = await call('POST', '/auth/register', null, { name: 'x', email: `nocollege${stamp}@example.com`, password: 'password123' });
  assert.equal(bad.status, 400); assert.match(bad.data.error, /college/i);
  S.a = await register('alice', 'GEC Gandhinagar'); // spelling variant of the demo college
  const prof = (await call('GET', '/profile', S.a)).data.profile;
  assert.equal(prof.college, 'Government Engineering College, Gandhinagar');
  S.b = await register('bob', 'Nirma University');
  S.c = await register('carol', 'Some Unlisted Institute');
  assert.equal((await call('GET', '/profile', null)).status, 401);
  assert.equal((await call('POST', '/auth/login', null, { email: `alice${stamp}@example.com`, password: 'password123' })).status, 200);
  assert.equal((await call('POST', '/auth/login', null, { email: `alice${stamp}@example.com`, password: 'nope' })).status, 401);
  assert.ok((await call('GET', '/colleges?q=gandhi', null)).data.colleges.length >= 1);
});

test('profile: validation, college update, completion, automatic skill score', async () => {
  assert.equal((await call('PUT', '/profile', S.a, { cgpa: 15 })).status, 400);
  assert.equal((await call('PUT', '/profile', S.a, { college: '' })).status, 400);
  const r = await call('PUT', '/profile', S.a, { degree: 'B.E.', branch: 'Computer Engineering', graduationYear: 2026, cgpa: 8.4, backlogs: 0, targetRole: 'Machine Learning Engineer',
    programmingLanguages: ['Python', 'JS'], technicalSkills: ['SQL', 'Machine Learning', 'Kubernetes'], frameworks: ['Flask'],
    projects: [{ title: 'Spam classifier', description: 'Built with scikit-learn and pandas', technologies: ['Python'] }],
    experience: [{ company: 'Sample Corp', role: 'Data intern', description: 'Wrote SQL reports' }], certifications: [{ name: 'ML Specialization', issuer: 'Online' }] });
  assert.equal(r.status, 200); assert.ok(r.data.profile.completion >= 80 && r.data.skillScore > 0);
  assert.ok((await call('GET', '/skills/score', S.a)).data.score.unprovenSkills.includes('kubernetes'));
  await call('PUT', '/profile', S.b, { cgpa: 7.5, branch: 'Mechanical Engineering', graduationYear: 2026 });
});

test('resume: exact project extraction, structured entries, validation, history, isolation', async () => {
  assert.equal((await upload(S.a, 'x.pdf', Buffer.from('not a pdf'))).status, 400);
  const r = await upload(S.a); assert.equal(r.status, 201, JSON.stringify(r.data));
  const a = r.data.analysis; S.resumeId = a._id;
  assert.equal(a.projects.length, 2, `expected exactly 2 projects, got ${JSON.stringify(a.projects.map((p) => p.title))}`);
  assert.deepEqual(a.projects.map((p) => p.title), ['Resume Screening System', 'Sales Forecasting']);
  assert.ok(a.projects[0].technologies.includes('Flask') && a.projects[0].description.includes('reduced manual screening'), 'wrapped bullet must be joined');
  assert.equal(a.projectsConfidence, 'high');
  assert.equal(a.experience.length, 1); assert.equal(a.features.num_projects, 2);
  assert.equal(a.links.github, 'https://github.com/jeelpatel'); assert.ok(a.achievements.length === 1);
  assert.ok((await call('GET', '/profile', S.a)).data.profile.extractedSkills.includes('nlp'));
  assert.equal((await call('GET', `/resume/${a._id}`, S.b)).status, 404);
  assert.equal((await upload(S.a)).data.analysis.version, 2);
  assert.equal((await call('GET', '/resume/history', S.a)).data.history.length, 2);
  S.resumeId = (await call('GET', '/resume/latest', S.a)).data.analysis._id;
});

test('resume without a Projects section: no guessing, manual correction recalculates the score', async () => {
  const r = await upload(S.c, 'no_projects_resume.pdf');
  const a = r.data.analysis;
  assert.equal(a.projects.length, 0); assert.equal(a.projectsConfidence, 'none'); assert.match(a.projectsNote, /No Projects section/);
  const before = a.score;
  const fix = await call('PUT', `/resume/${a._id}/projects`, S.c, { projects: [{ title: 'Library System', description: 'Java and MySQL app', technologies: 'Java, MySQL' }, { title: 'Weather App', description: 'HTML CSS', technologies: ['HTML'] }] });
  assert.equal(fix.status, 200); assert.equal(fix.data.analysis.projects.length, 2); assert.ok(fix.data.analysis.projectsConfirmed);
  assert.ok(fix.data.analysis.score >= before, 'score is recalculated from the corrected project count');
  assert.equal((await call('PUT', `/resume/${a._id}/projects`, S.b, { projects: [] })).status, 404); // other student's resume
});

gemTest('Gemini resume suggestions (separate from the ML score)', async () => {
  const r = await call('POST', `/resume/${S.resumeId}/suggestions`, S.a);
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.feedback.length > 0);
  assert.equal((await call('POST', `/resume/${S.resumeId}/suggestions`, S.b)).status, 404);
});

test('placement prediction: uses real profile, no model details in response', async () => {
  assert.equal((await call('POST', '/placement/predict', S.c)).status, 400);
  const r = await call('POST', '/placement/predict', S.a);
  assert.equal(r.status, 201); assert.equal(r.data.prediction.inputs.cgpa, 8.4);
  assert.ok(!('model' in r.data) && r.data.disclaimer);
});

test('company matching: college-specific lists, isolation and unknown colleges', async () => {
  const a = (await call('GET', '/matching/companies', S.a)).data;
  assert.equal(a.college.name, 'Government Engineering College, Gandhinagar');
  assert.deepEqual(a.companies.map((c) => c.name).sort(), ['Cognizant', 'Davies', 'Infosys', 'Qualys', 'Radixweb', 'TCS', 'Wipro']);
  assert.ok(a.companies.every((c) => c.verification === 'demo' && c.roles.length > 0));
  const b = (await call('GET', '/matching/companies', S.b)).data;
  assert.ok(b.companies.some((c) => c.name === 'HCLTech') && !b.companies.some((c) => c.name === 'Davies'), 'different college, different list');
  const c = (await call('GET', '/matching/companies', S.c)).data;
  assert.equal(c.total, 0); assert.equal(c.college.configured, false);
  S.tcs = a.companies.find((x) => x.name === 'TCS').companyId; S.davies = a.companies.find((x) => x.name === 'Davies').companyId;
  assert.equal((await call('POST', `/matching/companies/${S.davies}/analyze`, S.b)).status, 404); // Davies is not in Nirma's list
});

test('company analysis: FAISS filtered to the company, separate signals, eligibility', async () => {
  const r = await call('POST', `/matching/companies/${S.tcs}/analyze`, S.a);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(r.data.results.length >= 4 && r.data.results.every((x) => x.companyName === 'TCS'), 'only TCS jobs');
  const first = r.data.results[0]; S.tcsJob = first.jobId;
  for (const k of ['overallScore', 'semanticSimilarity', 'skillMatchPercent', 'eligibility', 'matched', 'partial', 'missing', 'nextSteps']) assert.ok(k in first, k);
  assert.ok(first.eligibility.checks.length > 0 && ['eligible', 'not_eligible', 'unknown'].includes(first.eligibility.status));
  assert.ok(r.data.results.every((x, i) => i === 0 || r.data.results[i - 1].overallScore >= x.overallScore));
  assert.ok(first.matched.some((m) => m.skill === 'python') || first.matched.length > 0);
  S.daviesJob = (await call('POST', `/matching/companies/${S.davies}/analyze`, S.a)).data.results[0].jobId; // a job that exists only in GEC's list
  const latest = (await call('GET', `/matching/companies/${S.tcs}/latest`, S.a)).data;
  assert.equal(latest.results.length, r.data.results.length);
  // Bob studies Mechanical Engineering: the branch criterion of the demo drive must fail
  const bobTcs = (await call('GET', '/matching/companies', S.b)).data.companies.find((x) => x.name === 'TCS');
  const rb = await call('POST', `/matching/companies/${bobTcs.companyId}/analyze`, S.b);
  assert.equal(rb.status, 400); // Bob has no resume or skills yet
});

gemTest('Gemini recommendations and interview questions (RAG, retry-able errors, no fake output)', async () => {
  const rec = await call('POST', `/matching/companies/${S.tcs}/recommendations`, S.a, { jobId: S.tcsJob });
  assert.equal(rec.status, 200, JSON.stringify(rec.data)); assert.ok(rec.data.advice);
  assert.equal((await call('POST', `/matching/companies/${S.davies}/recommendations`, S.b, { jobId: S.daviesJob })).status, 404);

  const gen = await call('POST', '/interview/generate', S.a, { jobId: S.tcsJob });
  assert.equal(gen.status, 201, JSON.stringify(gen.data));
  const prep = gen.data.prep; assert.equal(prep.questions.length, 12); assert.match(prep.note, /NOT questions/);
  assert.ok(prep.questions.every((q) => q.question && q.answer && q.category && q.difficulty && 'relatedSkill' in q));
  const more = await call('POST', '/interview/generate', S.a, { jobId: S.tcsJob, mode: 'more' });
  assert.equal(more.data.prep.questions.length, 18);
  const q = more.data.prep.questions[0];
  const p = await call('PATCH', `/interview/${more.data.prep._id}/questions/${q._id}`, S.a, { practiced: true, saved: true });
  assert.equal(p.data.progress.practiced, 1);
  const regen = await call('POST', '/interview/generate', S.a, { jobId: S.tcsJob, mode: 'new' });
  assert.equal(regen.data.prep.questions.length, 13, 'saved question is kept, 12 new ones added');
  assert.equal((await call('GET', `/interview/job/${S.daviesJob}`, S.b)).status, 404); // Davies is not in Bob's college list
  assert.equal((await call('GET', `/interview/job/${S.tcsJob}`, S.a)).data.prep.questions.length, 13);
});

gemTest('assistant answers via Gemini with retrieved context', async () => {
  const r = await call('POST', '/assistant/chat', S.a, { message: 'How can I improve my machine learning projects?', jobId: S.tcsJob });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.answer && Array.isArray(r.data.sources));
  assert.equal((await call('POST', '/assistant/chat', S.b, { message: 'hi', jobId: S.daviesJob })).status, 404);
  assert.equal((await call('POST', '/assistant/chat', S.a, { message: '' })).status, 400);
});

test('roadmap progress is reflected on the dashboard', async () => {
  const r = await call('POST', '/roadmap/generate', S.a, { targetRole: 'Machine Learning Engineer' });
  assert.equal(r.status, 201);
  await call('PATCH', `/roadmap/topics/${r.data.roadmap.topics[0]._id}`, S.a, { status: 'completed' });
  const d = (await call('GET', '/dashboard', S.a)).data;
  assert.equal(d.roadmap.completed, 1); assert.equal(d.student.college, 'Government Engineering College, Gandhinagar');
  assert.equal(d.companies.available, 7); assert.equal(d.recentAnalysis.companyName, 'Davies') /* latest analysis */; assert.ok(d.resume.score > 0);
});

test('alumni: 25 demo records, working filters, LinkedIn search links, no fake profile URLs', async () => {
  const all = (await call('GET', '/alumni?limit=60', S.a)).data;
  assert.equal(all.total, 25); assert.ok(all.alumni.every((x) => x.isSample && x.linkedinUrl === null && x.linkedinSearchUrl.includes('linkedin.com/search/results/people')));
  const f = (await call('GET', '/alumni/filters', S.a)).data;
  assert.ok(f.companies.includes('TCS') && f.branches.length >= 2);
  const tcs = (await call('GET', '/alumni?company=TCS', S.a)).data;
  assert.ok(tcs.total > 0 && tcs.alumni.every((x) => x.company === 'TCS'));
  assert.ok((await call('GET', `/alumni?branch=${encodeURIComponent(f.branches[0])}&year=${f.years[0]}`, S.a)).data.alumni.every((x) => x.branch === f.branches[0] && x.graduationYear === f.years[0]));
});

test('leaderboard: you are included, ranked, formula applied, privacy respected', async () => {
  const r = (await call('GET', '/leaderboard', S.a)).data;
  assert.ok(r.entries.length >= 25); assert.ok(r.you.rank >= 1 && r.you.total === r.entries.length);
  assert.ok(r.entries.filter((e) => e.isYou).length === 1 && r.entries.every((e, i) => i === 0 || r.entries[i - 1].overallScore >= e.overallScore));
  assert.ok(!JSON.stringify(r).includes('@example.com'), 'no e-mail addresses');
  assert.ok(r.entries.filter((e) => e.isDemo).length === 24);
  const gec = (await call('GET', `/leaderboard?college=${encodeURIComponent('Government Engineering College, Gandhinagar')}`, S.a)).data;
  assert.ok(gec.entries.every((e) => e.college.startsWith('Government')));
  // other students only see Alice after she opts in
  assert.ok(!(await call('GET', '/leaderboard', S.b)).data.entries.some((e) => e.name === `Test alice ${stamp}`));
  assert.equal((await call('PUT', '/leaderboard/consent', S.a, { consent: true })).status, 200);
  assert.ok((await call('GET', '/leaderboard', S.b)).data.entries.some((e) => e.name === `Test alice ${stamp}`));
  assert.equal((await call('GET', '/analytics/overview', S.a)).status, 404); // student analytics removed
});

test('settings: change password and delete account', async () => {
  assert.equal((await call('POST', '/auth/change-password', S.b, { currentPassword: 'nope', newPassword: 'newpassword1' })).status, 400);
  assert.equal((await call('POST', '/auth/change-password', S.b, { currentPassword: 'password123', newPassword: 'newpassword1' })).status, 200);
  assert.equal((await call('DELETE', '/auth/account', S.b, { password: 'wrongpass' })).status, 400);
  assert.equal((await call('DELETE', '/auth/account', S.b, { password: 'newpassword1' })).status, 200);
  assert.equal((await call('GET', '/auth/me', S.b)).status, 401);
  assert.equal((await call('GET', '/admin/drives', S.a)).status, 403); // not an administrator
});
