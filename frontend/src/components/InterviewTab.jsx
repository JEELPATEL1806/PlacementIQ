// Company-specific interview preparation (questions come from Gemini via the backend RAG pipeline)
import { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck, CheckCircle2, Eye, EyeOff, Plus, RefreshCw, Sparkles } from 'lucide-react';
import api, { errorMessage } from '../api';
import { Alert, Badge, Button, Card, Empty, ErrorState, Progress, Skeleton, useToast } from './ui.jsx';

const difficultyColor = { Easy: 'green', Medium: 'yellow', Hard: 'red' };

export default function InterviewTab({ job }) {
  const toast = useToast();
  const [state, setState] = useState({ loading: true, prep: null, progress: null });
  const [gen, setGen] = useState({ loading: false, mode: null, error: null });
  const [open, setOpen] = useState({});
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    setState({ loading: true, prep: null, progress: null }); setGen({ loading: false, mode: null, error: null }); setFilter('all'); setOpen({});
    api.get(`/interview/job/${job.jobId}`).then((r) => setState({ loading: false, prep: r.data.prep, progress: r.data.progress }))
      .catch((e) => setState({ loading: false, prep: null, progress: null, error: errorMessage(e) }));
  }, [job.jobId]);

  const generate = async (mode) => {
    if (mode === 'new' && state.prep && !window.confirm('Regenerate the question set? Questions you saved are kept; the others are replaced.')) return;
    setGen({ loading: true, mode, error: null });
    try {
      const r = await api.post('/interview/generate', { jobId: job.jobId, mode });
      setState({ loading: false, prep: r.data.prep, progress: r.data.progress });
      setGen({ loading: false, mode: null, error: null });
      toast.success(mode === 'more' ? `${r.data.added} new questions added` : 'Practice questions generated');
    } catch (err) { setGen({ loading: false, mode, error: errorMessage(err) }); }
  };
  const mark = async (q, change) => {
    try { const r = await api.patch(`/interview/${state.prep._id}/questions/${q._id}`, change); setState({ loading: false, prep: r.data.prep, progress: r.data.progress }); }
    catch (err) { toast.error(errorMessage(err)); }
  };

  const prep = state.prep;
  const categories = prep ? [...new Set(prep.questions.map((q) => q.category))] : [];
  const shown = prep ? prep.questions.filter((q) => (filter === 'all' ? true : filter === 'saved' ? q.saved : q.category === filter)) : [];

  return (
    <div className="space-y-5">
      <Alert tone="info">AI-generated <b>practice</b> questions for <b>{job.role}</b> at <b>{job.companyName}</b>, based on your resume, your skill gaps and this job description. They are <b>not</b> questions actually asked by the company.</Alert>

      {gen.error && <ErrorState message={gen.error} onRetry={() => generate(gen.mode)} />}
      {state.error && <ErrorState message={state.error} />}

      {state.loading ? <Skeleton className="h-40" /> : gen.loading && !prep ? (
        <Card><div className="space-y-3"><Skeleton className="h-5 w-1/3" /><Skeleton className="h-16" /><Skeleton className="h-16" /><p className="text-sm text-slate-500">Gemini is writing your practice questions… this can take 10-20 seconds.</p></div></Card>
      ) : !prep ? (
        <Empty icon={Sparkles} title="No practice questions yet" text="Generate about 12 questions covering your resume, projects, technical topics, core CS, missing skills and HR."><Button icon={Sparkles} loading={gen.loading} onClick={() => generate('new')}>Generate practice questions</Button></Empty>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-48 flex-1"><div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">Preparation progress</span><span className="text-slate-500">{state.progress.practiced}/{state.progress.total} practised · {state.progress.saved} saved</span></div>
                <Progress value={(state.progress.practiced / Math.max(1, state.progress.total)) * 100} color="bg-emerald-500" /></div>
              <div className="flex gap-2"><Button variant="secondary" icon={Plus} loading={gen.loading && gen.mode === 'more'} onClick={() => generate('more')}>Generate more</Button>
                <Button variant="secondary" icon={RefreshCw} loading={gen.loading && gen.mode === 'new'} onClick={() => generate('new')}>Regenerate set</Button></div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">{['all', 'saved', ...categories].map((c) => (
              <button key={c} onClick={() => setFilter(c)} className={`rounded-full border px-3 py-1 text-xs font-medium capitalize transition ${filter === c ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{c}</button>))}</div>
          </Card>
          {shown.length === 0 && <Empty text="No questions in this filter." />}
          <div className="space-y-3">{shown.map((q) => (
            <Card key={q._id} className={q.practiced ? 'border-emerald-200 bg-emerald-50/30' : ''}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-2 flex flex-wrap gap-1.5"><Badge color="indigo">{q.category}</Badge><Badge color={difficultyColor[q.difficulty] || 'slate'}>{q.difficulty}</Badge>{q.relatedSkill && <Badge>{q.relatedSkill}</Badge>}</div>
                  <p className="font-medium text-slate-900">{q.question}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant={q.saved ? 'primary' : 'secondary'} icon={q.saved ? BookmarkCheck : Bookmark} onClick={() => mark(q, { saved: !q.saved })}>{q.saved ? 'Saved' : 'Save'}</Button>
                  <Button size="sm" variant={q.practiced ? 'primary' : 'secondary'} icon={CheckCircle2} onClick={() => mark(q, { practiced: !q.practiced })}>{q.practiced ? 'Practised' : 'Mark practised'}</Button>
                </div>
              </div>
              <button className="mt-3 flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline" onClick={() => setOpen({ ...open, [q._id]: !open[q._id] })}>{open[q._id] ? <EyeOff size={15} /> : <Eye size={15} />}{open[q._id] ? 'Hide' : 'Show'} suggested answer</button>
              {open[q._id] && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{q.answer}</p>}
            </Card>))}</div>
        </>
      )}
    </div>
  );
}
