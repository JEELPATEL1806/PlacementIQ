import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, CheckCircle2, Info, Lightbulb, MessagesSquare, PlayCircle, RefreshCw, Sparkles, Target, XCircle } from 'lucide-react';
import api, { errorMessage } from '../api';
import InterviewTab from '../components/InterviewTab.jsx';
import { AiText, Alert, Avatar, Badge, Button, Card, DemoBadge, Empty, ErrorState, List, Loading, PageHeader, Progress, Ring, Skeleton, SkillTags, Tabs, useLoad, useToast } from '../components/ui.jsx';

const ELIGIBILITY = { eligible: ['green', 'Eligible'], not_eligible: ['red', 'Not eligible'], unknown: ['yellow', 'Unknown'] };
const CHECK_ICON = { pass: <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" />, fail: <XCircle size={16} className="mt-0.5 shrink-0 text-red-600" />, unknown: <Info size={16} className="mt-0.5 shrink-0 text-amber-500" /> };
const priorityColor = { high: 'red', medium: 'yellow', low: 'green' };
const ringColor = (v) => (v >= 70 ? '#059669' : v >= 40 ? '#4f46e5' : '#d97706');

export default function CompanyAnalysis() {
  const { companyId } = useParams();
  const toast = useToast();
  const companies = useLoad(() => api.get('/matching/companies'));
  const latest = useLoad(() => api.get(`/matching/companies/${companyId}/latest`), [companyId]);
  const [results, setResults] = useState(null);
  const [jobId, setJobId] = useState(null);
  const [tab, setTab] = useState('overview');
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState(null);
  const [rec, setRec] = useState({ loading: false, error: null, text: null, role: null });

  useEffect(() => { // show the previous analysis if there is one
    if (latest.data?.results?.length) { setResults(latest.data.results); setJobId((j) => j || latest.data.results[0].jobId); }
  }, [latest.data]);

  const company = companies.data?.companies?.find((c) => c.companyId === companyId);
  const selected = results?.find((r) => r.jobId === jobId);

  const run = async () => {
    setRunning(true); setRunError(null);
    try { const r = await api.post(`/matching/companies/${companyId}/analyze`); setResults(r.data.results); setJobId(r.data.selectedJobId); setRec({ loading: false, error: null, text: null, role: null }); toast.success('Analysis complete'); }
    catch (err) { setRunError(errorMessage(err)); } finally { setRunning(false); }
  };
  const getRecommendations = async () => {
    setRec({ loading: true, error: null, text: null, role: selected.role });
    try { const r = await api.post(`/matching/companies/${companyId}/recommendations`, { jobId: selected.jobId }); setRec({ loading: false, error: null, text: r.data.advice, role: selected.role }); }
    catch (err) { setRec({ loading: false, error: errorMessage(err), text: null, role: selected.role }); }
  };

  if (companies.loading || latest.loading) return <Loading />;
  if (companies.error) return <ErrorState message={companies.error} onRetry={companies.reload} />;
  if (!company) return <Empty icon={Building2} title="Company not found" text="This company is not in your college's recruitment list."><Link to="/matching"><Button>Back to companies</Button></Link></Empty>;

  const savedAdvice = latest.data?.advice && selected && latest.data.advice.jobRole === selected.role ? latest.data.advice.aiAdvice : null;
  const adviceText = rec.role === selected?.role && rec.text ? rec.text : savedAdvice;
  const [eColor, eLabel] = selected ? ELIGIBILITY[selected.eligibility.status] : [];
  const needsRun = <Empty icon={PlayCircle} title="Run the analysis first" text="We compare your profile and resume with this company's job descriptions."><Button icon={PlayCircle} loading={running} onClick={run}>Analyze my fit</Button></Empty>;

  return (
    <div className="space-y-5">
      <Link to="/matching" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft size={15} /> All companies</Link>
      <PageHeader title={company.name} subtitle={`${company.industry || 'Industry not specified'}${company.recruitmentYear ? ` · Recruitment ${company.recruitmentYear}` : ''} · ${companies.data.college.name}`}>
        {company.verification === 'demo' ? <DemoBadge>Demo drive record</DemoBadge> : <Badge color="green">Verified drive</Badge>}
        <Button icon={results ? RefreshCw : PlayCircle} loading={running} onClick={run}>{results ? 'Re-run analysis' : 'Analyze my fit'}</Button>
      </PageHeader>
      {runError && <ErrorState message={runError} onRetry={run} />}
      {company.verification === 'demo' && <Alert tone="warn">This company, its drive information and its job descriptions are <b>demo data</b>, not verified placement records.</Alert>}
      {running && <Card><div className="space-y-2"><Skeleton className="h-5 w-1/3" /><Skeleton className="h-4 w-2/3" /><p className="text-xs text-slate-500">Embedding your profile, searching this company's job descriptions and checking eligibility…</p></div></Card>}

      {results && (
        <div className="flex flex-wrap gap-2">{results.map((r) => (
          <button key={r.jobId} onClick={() => setJobId(r.jobId)} className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${r.jobId === jobId ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'}`}>
            {r.role}<span className={`rounded-full px-1.5 text-xs ${r.jobId === jobId ? 'bg-white/20' : 'bg-slate-100 text-slate-600'}`}>{r.overallScore}%</span></button>))}</div>
      )}

      <Tabs active={tab} onChange={setTab} tabs={[{ key: 'overview', label: 'Overview', icon: Building2 }, { key: 'skills', label: 'Skill Analysis', icon: Target }, { key: 'recs', label: 'Personalized Recommendations', icon: Lightbulb }, { key: 'interview', label: 'Interview Preparation', icon: MessagesSquare }]} />

      {tab === 'overview' && (
        <div className="grid gap-5 lg:grid-cols-5">
          <Card className="lg:col-span-3" title="Company information" icon={Building2}>
            <div className="mb-4 flex items-center gap-3"><Avatar name={company.name} size="lg" square /><div><p className="font-semibold">{company.name}</p><p className="text-sm text-slate-500">{company.industry || 'Industry not specified'}</p></div></div>
            <dl className="space-y-3 text-sm">
              <div><dt className="text-xs font-medium text-slate-500">Available roles</dt><dd className="mt-1.5"><SkillTags skills={company.roles} color="indigo" /></dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Recruitment drive</dt><dd className="mt-1 text-slate-700">{company.driveInfo || 'No drive details configured'}{company.source && <span className="block text-xs text-slate-400">Source: {company.source}</span>}</dd></div>
              <div><dt className="text-xs font-medium text-slate-500">Drive eligibility criteria</dt><dd className="mt-1 text-slate-700">
                {company.eligibility && (company.eligibility.graduationYears?.length || company.eligibility.branches?.length || company.eligibility.minCgpa != null || company.eligibility.maxBacklogs != null)
                  ? [company.eligibility.graduationYears?.length && `Graduation year: ${company.eligibility.graduationYears.join(', ')}`, company.eligibility.branches?.length && `Branches: ${company.eligibility.branches.join(', ')}`, company.eligibility.minCgpa != null && `Min CGPA ${company.eligibility.minCgpa}`, company.eligibility.maxBacklogs != null && `Max backlogs ${company.eligibility.maxBacklogs}`].filter(Boolean).join(' · ')
                  : 'Not specified'}</dd></div>
              {selected && <><div><dt className="text-xs font-medium text-slate-500">Job description - {selected.role}</dt><dd className="mt-1 text-slate-700">{selected.description}</dd></div>
                <div><dt className="text-xs font-medium text-slate-500">Required skills (most important first)</dt><dd className="mt-1.5"><SkillTags skills={selected.requiredSkills} /></dd></div>
                <div className="flex gap-6"><div><dt className="text-xs font-medium text-slate-500">Location</dt><dd className="mt-0.5">{selected.location || 'Not specified'}</dd></div><div><dt className="text-xs font-medium text-slate-500">Experience</dt><dd className="mt-0.5">{selected.experience || 'Not specified'}</dd></div></div></>}
            </dl>
          </Card>
          <div className="space-y-5 lg:col-span-2">
            {!selected ? needsRun : (
              <Card title="Student matching overview" icon={Target} subtitle={`For the ${selected.role} role`}>
                <div className="flex items-center gap-5"><Ring value={selected.overallScore} label="overall" color={ringColor(selected.overallScore)} />
                  <div className="space-y-2 text-sm"><div className="flex justify-between gap-6"><span className="text-slate-500">Text similarity</span><b>{selected.semanticAvailable ? `${Math.round(selected.semanticSimilarity * 100)}%` : '—'}</b></div>
                    <div className="flex justify-between gap-6"><span className="text-slate-500">Skill match</span><b>{selected.skillMatchPercent}%</b></div>
                    <div className="flex items-center justify-between gap-6"><span className="text-slate-500">Eligibility</span><Badge color={eColor}>{eLabel}</Badge></div></div></div>
                <p className="mt-4 text-xs text-slate-500">Overall = 50% text similarity + 40% skill match + 10% eligibility. It ranks roles for you; it is <b>not</b> a probability of being hired.</p>
              </Card>
            )}
            {selected && (
              <Card title="Eligibility check" subtitle="Unknown means the information is missing - it is never assumed to be a pass">
                {selected.eligibility.checks.length ? <ul className="space-y-3">{selected.eligibility.checks.map((c) => (
                  <li key={c.name} className="flex items-start gap-3 text-sm">{CHECK_ICON[c.status]}<div><p className="font-medium">{c.name}</p><p className="text-xs text-slate-500">Required: {c.required} · You: {c.yours ?? 'not provided'}</p></div></li>))}</ul>
                  : <p className="text-sm text-slate-500">{selected.eligibility.note}</p>}
                {selected.eligibility.checks.some((c) => c.status === 'unknown' && c.yours == null) && <p className="mt-3 text-xs text-slate-500">Complete your academic details in <Link className="font-medium text-indigo-600" to="/profile">My Profile</Link> to resolve unknown checks.</p>}
              </Card>
            )}
          </div>
        </div>
      )}

      {tab === 'skills' && (!selected ? needsRun : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-4">{[['Required skills', selected.totalRequired, 'text-slate-900'], ['Matched', selected.matched.length, 'text-emerald-600'], ['Partially matched', selected.partial.length, 'text-amber-600'], ['Missing', selected.missing.length, 'text-red-600']].map(([l, v, c]) => (
            <Card key={l}><p className="text-xs font-medium uppercase tracking-wide text-slate-500">{l}</p><p className={`mt-1 text-3xl font-bold ${c}`}>{v}</p></Card>))}</div>
          <Card title="Skill gap overview" action={<Badge color={priorityColor[selected.priority]}>Priority: {selected.priority}</Badge>}>
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">{[['bg-emerald-500', selected.matched.length], ['bg-amber-400', selected.partial.length], ['bg-red-400', selected.missing.length]].map(([c, n], i) => n > 0 && <div key={i} className={c} style={{ width: `${(n / selected.totalRequired) * 100}%` }} />)}</div>
            <div className="mt-2 flex gap-4 text-xs text-slate-500"><span>● Matched</span><span className="text-amber-500">● Partial</span><span className="text-red-500">● Missing</span></div>
          </Card>
          <div className="grid gap-5 lg:grid-cols-3">
            <Card title="Matched skills" subtitle="Evidence found in your resume, projects or experience"><div className="flex flex-wrap gap-1.5">{selected.matched.map((m) => <Badge key={m.skill} color="green">{m.skill}</Badge>)}{!selected.matched.length && <span className="text-sm text-slate-400">None yet</span>}</div></Card>
            <Card title="Partially matched" subtitle="Related or unproven knowledge"><ul className="space-y-2 text-sm">{selected.partial.map((p) => <li key={p.skill}><Badge color="yellow">{p.skill}</Badge><p className="mt-0.5 text-xs text-slate-500">{p.reason}</p></li>)}{!selected.partial.length && <li className="text-slate-400">None</li>}</ul></Card>
            <Card title="Missing skills" subtitle="Required but not found in your profile"><ul className="space-y-2 text-sm">{selected.missing.map((m) => <li key={m.skill} className="flex items-center gap-2"><Badge color="red">{m.skill}</Badge><Badge color={priorityColor[m.priority]}>{m.priority}</Badge></li>)}{!selected.missing.length && <li className="text-slate-400">None - you cover every listed skill</li>}</ul></Card>
          </div>
        </div>
      ))}

      {tab === 'recs' && (!selected ? needsRun : (
        <div className="grid gap-5 lg:grid-cols-5">
          <Card className="lg:col-span-2" title="Quick next steps" icon={Lightbulb} subtitle="From your actual skill gaps"><List items={selected.nextSteps} empty="You already match every required skill." /></Card>
          <Card className="lg:col-span-3" title="Gemini: personalised recommendations" icon={Sparkles} subtitle={`What to learn, build and practise for ${selected.role} at ${company.name}`}
            action={!rec.loading && <Button size="sm" variant="secondary" onClick={getRecommendations}>{adviceText ? 'Regenerate' : 'Generate recommendations'}</Button>}>
            {rec.loading && <div className="space-y-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-4" /><Skeleton className="h-4 w-5/6" /><Skeleton className="h-4 w-2/3" /><p className="pt-1 text-xs text-slate-400">Gemini is preparing your plan…</p></div>}
            {rec.error && <ErrorState message={rec.error} onRetry={getRecommendations} />}
            {!rec.loading && !rec.error && adviceText && <AiText text={adviceText} />}
            {!rec.loading && !rec.error && !adviceText && <p className="text-sm text-slate-500">Click “Generate recommendations” for a personalised plan based on your resume, profile and this job description.</p>}
          </Card>
        </div>
      ))}

      {tab === 'interview' && (!selected ? needsRun : <InterviewTab job={selected} />)}
    </div>
  );
}
