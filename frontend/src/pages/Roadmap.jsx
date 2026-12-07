import { useState } from 'react';
import api, { errorMessage } from '../api';
import { Badge, Button, Card, Empty, Loading, PageHeader, Progress, inputClass, useLoad, useToast } from '../components/ui.jsx';

const STATUS = [['pending', 'Pending'], ['in_progress', 'In progress'], ['completed', 'Done']];
const statusColor = { pending: 'slate', in_progress: 'blue', completed: 'green' };

export default function Roadmap() {
  const toast = useToast();
  const roles = useLoad(() => api.get('/roadmap/roles'));
  const current = useLoad(() => api.get('/roadmap'));
  const profile = useLoad(() => api.get('/profile'));
  const [role, setRole] = useState('');
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState(null); // updated roadmap after a status change

  const roadmap = state?.roadmap || current.data?.roadmap;
  const next = state ? state.next : current.data?.next;
  const chosenRole = role || roadmap?.targetRole || profile.data?.profile.targetRole || '';

  const generate = async () => {
    if (!chosenRole) return toast.error('Choose a target role');
    setBusy(true);
    try { const r = await api.post('/roadmap/generate', { targetRole: chosenRole }); setState(r.data); toast.success('Roadmap generated'); }
    catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };
  const setStatus = async (topicId, status) => {
    try { const r = await api.patch(`/roadmap/topics/${topicId}`, { status }); setState(r.data); }
    catch (err) { toast.error(errorMessage(err)); }
  };

  if (roles.loading || current.loading) return <Loading />;
  // group topics by stage, keeping the learning order
  const stages = [];
  (roadmap?.topics || []).forEach((t) => {
    let stage = stages.find((s) => s.name === t.stage);
    if (!stage) { stage = { name: t.stage, topics: [] }; stages.push(stage); }
    stage.topics.push(t);
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Learning Roadmap" subtitle="An ordered plan for your target role. Topics where you already show evidence are flagged so you can skim them." />
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-60"><label className="mb-1 block text-sm font-medium">Target career role</label>
            <select className={inputClass} value={chosenRole} onChange={(e) => setRole(e.target.value)}><option value="">Select a role</option>{roles.data.roles.map((r) => <option key={r}>{r}</option>)}</select></div>
          <Button onClick={generate} loading={busy}>{roadmap ? 'Regenerate roadmap' : 'Generate roadmap'}</Button>
        </div>
        {roadmap && <p className="mt-2 text-xs text-slate-500">Regenerating creates a new plan (your old progress is kept in the database but the new plan starts at 0%).</p>}
      </Card>

      {!roadmap ? <Empty text="No roadmap yet. Pick a role and generate one." /> : (
        <>
          <Card title={`${roadmap.targetRole} - ${roadmap.progress}% complete`}>
            <Progress value={roadmap.progress} color="bg-emerald-500" />
            <p className="mt-2 text-sm text-slate-500">{roadmap.topics.filter((t) => t.status === 'completed').length} of {roadmap.topics.length} topics done - about {roadmap.totalWeeks} weeks of study for topics you do not already know</p>
            {next && <p className="mt-3 rounded-lg bg-indigo-50 p-3 text-sm">Next recommended step: <b>{next.name}</b> <span className="text-slate-500">({next.stage}) - {next.reason}</span></p>}
            {!next && <p className="mt-3 rounded-lg bg-green-50 p-3 text-sm">All topics completed. Build the end-to-end projects below.</p>}
          </Card>

          {stages.map((stage) => (
            <Card key={stage.name} title={stage.name}>
              <div className="space-y-3">{stage.topics.map((t) => (
                <div key={t._id} className={`rounded-lg border p-3 ${t.status === 'completed' ? 'border-green-200 bg-green-50' : 'border-slate-200'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div><b>{t.name}</b> <Badge color={statusColor[t.status]}>{t.status.replace('_', ' ')}</Badge> {t.priority === 'high' && <Badge color="red">closes a skill gap</Badge>} {t.alreadyKnown && <Badge color="indigo">you already show these skills</Badge>}</div>
                    <span className="text-xs text-slate-500">about {t.weeks} week(s)</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">Subtopics: {t.subtopics}</p>
                  <p className="text-sm text-slate-600">Practical assignment: build one small exercise that uses {t.skills.join(', ')}.</p>
                  <p className="text-xs"><a className="text-indigo-600 hover:underline" target="_blank" rel="noreferrer" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(t.name + ' tutorial for beginners')}`}>Find video tutorials</a> - <a className="text-indigo-600 hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/search?q=${encodeURIComponent(t.name + ' documentation')}`}>Search documentation</a></p>
                  <div className="mt-2 flex gap-2">{STATUS.map(([value, label]) => <button key={value} onClick={() => setStatus(t._id, value)} className={`rounded-lg border px-3 py-1 text-xs ${t.status === value ? 'border-indigo-600 bg-indigo-600 text-white' : 'hover:bg-slate-50'}`}>{label}</button>)}</div>
                </div>
              ))}</div>
            </Card>
          ))}
          <Card title="Recommended projects"><ul className="list-disc space-y-1 pl-5 text-sm">{roadmap.projects.map((p) => <li key={p}>{p}</li>)}</ul></Card>
        </>
      )}
    </div>
  );
}
