import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { errorMessage } from '../api';
import { Badge, Button, Card, Empty, List, Loading, PageHeader, Progress, useLoad, useToast } from '../components/ui.jsx';

const NAMES = { cgpa: 'CGPA', backlogs: 'Backlogs', num_projects: 'Projects', num_internships: 'Internships / experience', num_certifications: 'Certifications', skill_score: 'Skill score' };

export default function Placement() {
  const toast = useToast();
  const latest = useLoad(() => api.get('/placement/latest'));
  const history = useLoad(() => api.get('/placement/history'));
  const [extra, setExtra] = useState(null); // model info + disclaimer from the last run
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const res = await api.post('/placement/predict');
      setExtra({ model: res.data.model, disclaimer: res.data.disclaimer });
      latest.reload(); history.reload();
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  const p = latest.data?.prediction;
  return (
    <div className="space-y-6">
      <PageHeader title="Placement Prediction" subtitle="Logistic Regression on your real profile data. It is an estimate, never a guarantee.">
        <Button onClick={run} loading={busy}>{p ? 'Run again' : 'Predict my placement'}</Button>
      </PageHeader>
      {latest.loading ? <Loading /> : !p ? <Empty text="No prediction yet. Make sure your CGPA is filled in your profile, then run the prediction." /> : (
        <>
          <Card title="Result">
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <Badge color={p.prediction === 'likely_placed' ? 'green' : 'yellow'}>{p.prediction === 'likely_placed' ? 'Likely to be placed' : 'Less likely to be placed (right now)'}</Badge>
                <p className="mt-3 text-4xl font-bold text-indigo-600">{Math.round(p.probability * 100)}%</p>
                <p className="mb-2 text-xs text-slate-500">model probability (Logistic Regression)</p><Progress value={p.probability * 100} />
                <p className="mt-3 text-xs text-slate-500">{extra?.disclaimer || 'This is a statistical estimate, not a guarantee of placement.'}</p>
              </div>
              <div><p className="mb-1 text-sm font-medium">Inputs used (from your profile)</p>
                <table className="w-full text-sm"><tbody>{Object.entries(p.inputs).map(([k, v]) => <tr key={k} className="border-t"><td className="py-1">{NAMES[k]}</td><td className="text-right font-medium">{v}</td></tr>)}</tbody></table></div>
            </div>
          </Card>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="What drives this prediction">
              <div className="h-60"><ResponsiveContainer><BarChart data={[...p.factors].reverse().map((f) => ({ name: NAMES[f.feature], impact: f.impact }))} layout="vertical" margin={{ left: 60 }}>
                <CartesianGrid strokeDasharray="3 3" /><XAxis type="number" /><YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} /><Tooltip />
                <Bar dataKey="impact">{[...p.factors].reverse().map((f, i) => <Cell key={i} fill={f.impact >= 0 ? '#10b981' : '#ef4444'} />)}</Bar></BarChart></ResponsiveContainer></div>
              <p className="text-xs text-slate-500">Green pushes towards "placed", red pulls away (coefficient x standardised value).</p>
            </Card>
            <Card title="Areas to improve"><List items={p.suggestions} /></Card>
          </div>
        </>
      )}
      {history.data?.history.length > 1 && (
        <Card title="Prediction history"><div className="h-48"><ResponsiveContainer><LineChart data={history.data.history.map((h, i) => ({ run: `#${i + 1}`, probability: Math.round(h.probability * 100) }))}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="run" /><YAxis domain={[0, 100]} /><Tooltip /><Line dataKey="probability" stroke="#6366f1" strokeWidth={2} /></LineChart></ResponsiveContainer></div></Card>
      )}
    </div>
  );
}
