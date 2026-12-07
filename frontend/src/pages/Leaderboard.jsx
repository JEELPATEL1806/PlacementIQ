import { useState } from 'react';
import { Crown, Medal, ShieldCheck, Trophy } from 'lucide-react';
import api, { errorMessage } from '../api';
import { Alert, Avatar, Badge, Button, Card, DemoBadge, Empty, ErrorState, Loading, PageHeader, inputClass, useLoad, useToast } from '../components/ui.jsx';

const podium = [
  { icon: Crown, row: 'bg-amber-50/70', chip: 'bg-amber-400 text-white' },
  { icon: Medal, row: 'bg-slate-50', chip: 'bg-slate-400 text-white' },
  { icon: Medal, row: 'bg-orange-50/60', chip: 'bg-orange-400 text-white' },
];

export default function Leaderboard() {
  const toast = useToast();
  const [f, setF] = useState({ college: '', branch: '', year: '' });
  const { data, loading, error, reload } = useLoad(() => api.get('/leaderboard', { params: f }), [f.college, f.branch, f.year]);
  const [saving, setSaving] = useState(false);

  const toggleConsent = async () => {
    setSaving(true);
    try { await api.put('/leaderboard/consent', { consent: !data.consent }); toast.success(!data.consent ? 'Other students can now see you on the leaderboard' : 'You are hidden from other students'); reload(); }
    catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  const { entries, you, filters, consent, formula } = data;

  return (
    <div className="space-y-6">
      <PageHeader title="Leaderboard" subtitle="Compare your placement preparation with other students." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-center gap-4"><span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white"><Trophy size={26} /></span>
            <div>{you ? <><p className="text-xs font-medium uppercase tracking-wide text-slate-500">Your rank</p><p className="text-3xl font-bold tracking-tight text-slate-900">#{you.rank} <span className="text-base font-medium text-slate-500">out of {you.total} students</span></p>
              <p className="text-sm text-slate-500">Overall score {you.overallScore}/100</p></> : <p className="text-sm text-slate-600">You are not part of the current filter - clear a filter to see your rank.</p>}</div></div>
        </Card>
        <Card title="Privacy" icon={ShieldCheck}>
          <p className="text-sm text-slate-600">{consent ? 'Other students can see your name, college, branch and scores.' : 'Only you can see your row. Other students cannot see you.'} Email addresses are never shown.</p>
          <Button className="mt-3" size="sm" variant={consent ? 'secondary' : 'primary'} loading={saving} onClick={toggleConsent}>{consent ? 'Hide me from others' : 'Show me to other students'}</Button>
        </Card>
      </div>

      <Alert tone="info">Rows marked <b>Demo</b> are <b>synthetic demonstration students</b>, not real people. Real students appear only after they opt in.</Alert>

      <Card>
        <div className="grid gap-3 md:grid-cols-3">
          <select className={inputClass} value={f.college} onChange={set('college')}><option value="">All colleges</option>{filters.colleges.map((c) => <option key={c}>{c}</option>)}</select>
          <select className={inputClass} value={f.branch} onChange={set('branch')}><option value="">All branches</option>{filters.branches.map((b) => <option key={b}>{b}</option>)}</select>
          <select className={inputClass} value={f.year} onChange={set('year')}><option value="">All graduation years</option>{filters.years.map((y) => <option key={y}>{y}</option>)}</select>
        </div>
      </Card>

      {entries.length === 0 ? <Empty icon={Trophy} title="No students match these filters" /> : (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">Rank</th><th>Student</th><th>Branch</th><th className="text-right">CGPA</th><th className="text-right">Skill score</th><th className="text-right">Resume score</th><th className="px-4 text-right">Overall</th></tr></thead>
            <tbody>{entries.map((e) => {
              const top = e.rank <= 3 ? podium[e.rank - 1] : null;
              return (
                <tr key={`${e.rank}-${e.name}`} className={`border-b border-slate-100 transition ${e.isYou ? 'bg-indigo-50 ring-2 ring-inset ring-indigo-400/50' : top ? top.row : 'hover:bg-slate-50'}`}>
                  <td className="px-4 py-3">{top ? <span className={`inline-flex h-8 w-8 items-center justify-center rounded-full ${top.chip}`}><top.icon size={15} /></span> : <span className="pl-2 font-semibold text-slate-600">{e.rank}</span>}</td>
                  <td><div className="flex items-center gap-3"><Avatar name={e.name} /><div><p className="font-medium text-slate-900">{e.name} {e.isYou && <Badge color="indigo">You</Badge>} {e.isDemo && <DemoBadge>Demo</DemoBadge>}</p><p className="text-xs text-slate-500">{e.college}{e.graduationYear ? ` · ${e.graduationYear}` : ''}</p></div></div></td>
                  <td className="text-slate-600">{e.branch}</td>
                  <td className="text-right tabular-nums">{e.cgpa != null ? e.cgpa : '—'}</td>
                  <td className="text-right tabular-nums">{e.skillScore != null ? e.skillScore : '—'}</td>
                  <td className="text-right tabular-nums">{e.resumeScore != null ? e.resumeScore : '—'}</td>
                  <td className="px-4 text-right"><span className="text-base font-bold tabular-nums text-slate-900">{e.overallScore}</span></td>
                </tr>);
            })}</tbody></table></div>
        </Card>
      )}

      <Card title="How the overall score is calculated">
        <p className="text-sm text-slate-600">Every part is put on a 0-100 scale: skill score ({Math.round(formula.skillScore * 100)}%), resume score ({Math.round(formula.resumeScore * 100)}%) and CGPA × 10 ({Math.round(formula.cgpa * 100)}%). If a part is not available for a student (for example no resume yet) it is left out and the remaining weights are re-scaled, so nothing is invented. Placement probability is not used.</p>
      </Card>
    </div>
  );
}
