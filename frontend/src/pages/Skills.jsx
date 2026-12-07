import { useState } from 'react';
import { CartesianGrid, Line, LineChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { errorMessage } from '../api';
import { Badge, Button, Card, List, Loading, PageHeader, Progress, SkillTags, Stat, useLoad, useToast } from '../components/ui.jsx';

export default function Skills() {
  const toast = useToast();
  const { data, loading, reload } = useLoad(() => api.get('/skills/score'));
  const history = useLoad(() => api.get('/skills/history'));
  const [busy, setBusy] = useState(false);

  const recalc = async () => {
    setBusy(true);
    try { await api.post('/skills/recalculate'); reload(); history.reload(); toast.success('Skill score recalculated'); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  if (loading) return <Loading />;
  const s = data.score;

  return (
    <div className="space-y-6">
      <PageHeader title="Skill Score" subtitle="Declared skills count less than skills proven by projects, certifications or experience. It recalculates automatically when you edit your profile or upload a resume.">
        <Button variant="secondary" onClick={recalc} loading={busy}>Recalculate</Button>
      </PageHeader>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Overall skill score" value={`${s.overall}/100`} sub={`last calculated: ${s.trigger}`} />
        <Stat label="Strong skills" value={s.strongSkills.length} sub="backed by project / experience / certification" color="text-emerald-600" />
        <Stat label="Declared only" value={s.unprovenSkills.length} sub="not yet proven" color="text-amber-600" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Category-wise performance"><div className="h-72"><ResponsiveContainer><RadarChart data={s.categories}><PolarGrid /><PolarAngleAxis dataKey="label" tick={{ fontSize: 10 }} /><PolarRadiusAxis domain={[0, 100]} /><Radar dataKey="score" stroke="#6366f1" fill="#6366f1" fillOpacity={0.4} /><Tooltip /></RadarChart></ResponsiveContainer></div></Card>
        <Card title="Categories in detail">
          <div className="space-y-3">{s.categories.map((c) => (
            <div key={c.key}><div className="flex justify-between text-sm"><span>{c.label} <span className="text-xs text-slate-400">(weight {c.weight}%)</span></span><b>{c.score}</b></div><Progress value={c.score} color={c.score >= 70 ? 'bg-emerald-500' : c.score >= 40 ? 'bg-indigo-500' : 'bg-red-400'} />
              {c.detail && <p className="text-xs text-slate-500">{c.detail.projects} projects, {c.detail.experience} experience, {c.detail.certifications} certifications</p>}</div>
          ))}</div>
        </Card>
        <Card title="Strong skills"><SkillTags skills={s.strongSkills} color="green" /></Card>
        <Card title="Declared but unproven skills"><SkillTags skills={s.unprovenSkills} color="yellow" /><p className="mt-2 text-xs text-slate-500">Use these in a project or show them in your resume to prove them.</p></Card>
        <Card title="Recommended skills"><SkillTags skills={s.recommendedSkills} color="indigo" /></Card>
        <Card title="Improvement suggestions"><List items={s.suggestions} /></Card>
      </div>
      <Card title="Score history">
        {history.data?.history.length ? <div className="h-52"><ResponsiveContainer><LineChart data={history.data.history.map((h) => ({ date: new Date(h.createdAt).toLocaleDateString(), score: h.overall }))}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" /><YAxis domain={[0, 100]} /><Tooltip /><Line dataKey="score" stroke="#10b981" strokeWidth={2} /></LineChart></ResponsiveContainer></div> : <p className="text-sm text-slate-400">No history yet.</p>}
      </Card>
      <Card title="How the score is calculated">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
          <li>Each skill gets an evidence weight: declared only 0.4, found in resume 0.6, used in a project 0.8, certification 0.9, work experience 1.0.</li>
          <li>Category score = sum of weights of your skills in that category / target count x 100 (max 100). Targets: {Object.entries(data.formula.targets).map(([k, v]) => `${k}: ${v}`).join(', ')}.</li>
          <li>Practical experience = 50% projects (4 = full) + 30% experience (2 = full) + 20% certifications (3 = full).</li>
          <li>Overall = weighted average with weights: {Object.entries(data.formula.weights).map(([k, v]) => `${k} ${v}`).join(', ')}.</li>
        </ol>
      </Card>
    </div>
  );
}
