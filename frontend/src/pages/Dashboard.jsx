import { Link } from 'react-router-dom';
import { ArrowRight, Building2, FileText, Gauge, GraduationCap, Lightbulb, Route as RouteIcon, Target, TrendingUp, UserRound } from 'lucide-react';
import api from '../api';
import { Badge, Button, Card, Empty, ErrorState, Loading, PageHeader, Progress, SkillTags, Stat, useLoad } from '../components/ui.jsx';

const eligibility = { eligible: ['green', 'Eligible'], not_eligible: ['red', 'Not eligible'], unknown: ['yellow', 'Unknown'] };

export default function Dashboard() {
  const { data, loading, error, reload } = useLoad(() => api.get('/dashboard'));
  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const { student, resume, skillScore, prediction, companies, recentAnalysis, roadmap, interview, recommendations } = data;
  const [eColor, eLabel] = recentAnalysis ? eligibility[recentAnalysis.eligibility] : [];

  return (
    <div className="space-y-6">
      <PageHeader title={`Welcome back, ${student.name.split(' ')[0]}`} subtitle="Here is where your placement preparation stands today.">
        <Link to="/resume"><Button variant="secondary" icon={FileText}>Resume Analyzer</Button></Link>
        <Link to="/matching"><Button icon={Building2}>Company Matching</Button></Link>
      </PageHeader>

      <Card>
        <div className="grid gap-5 md:grid-cols-4">
          <div className="flex items-start gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><GraduationCap size={18} /></span>
            <div><p className="text-xs text-slate-500">College</p><p className="font-semibold leading-snug">{student.college || <Link className="text-indigo-600" to="/profile">Add your college</Link>}</p>
              <p className="text-xs text-slate-500">{[student.degree, student.branch, student.graduationYear].filter(Boolean).join(' · ') || 'Complete your academic details'}</p></div></div>
          <div className="flex items-start gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><Target size={18} /></span>
            <div><p className="text-xs text-slate-500">Target role</p><p className="font-semibold">{student.targetRole || <Link className="text-indigo-600" to="/profile">Set a target role</Link>}</p></div></div>
          <div className="md:col-span-2"><div className="mb-1.5 flex justify-between text-xs"><span className="text-slate-500">Profile completion</span><span className="font-semibold">{student.completion}%</span></div><Progress value={student.completion} color={student.completion >= 80 ? 'bg-emerald-500' : 'bg-indigo-600'} />
            {student.completion < 80 && <p className="mt-2 text-xs text-slate-500">A complete profile gives more accurate scores and matches. <Link to="/profile" className="font-medium text-indigo-600">Finish profile</Link></p>}</div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={FileText} label="Resume score" value={resume ? resume.score : '—'} sub={resume ? `${resume.projectCount} projects · ${resume.skillCount} skills found` : 'Upload your resume'} />
        <Stat icon={Gauge} tone="green" label="Skill score" value={skillScore.overall} sub="out of 100" />
        <Stat icon={TrendingUp} tone="amber" label="Placement estimate" value={prediction ? `${Math.round(prediction.probability * 100)}%` : '—'} sub={prediction ? 'estimate, not a guarantee' : 'Run the prediction'} />
        <Stat icon={RouteIcon} tone="sky" label="Roadmap progress" value={roadmap ? `${roadmap.progress}%` : '—'} sub={roadmap ? `${roadmap.completed}/${roadmap.total} topics done` : 'Generate a roadmap'} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3" title="Company matching" icon={Building2} action={<Link to="/matching" className="flex items-center gap-1 text-sm font-medium text-indigo-600">Open <ArrowRight size={14} /></Link>}>
          {!student.college ? <Empty title="Add your college first" text="Company matching shows the companies that recruit from your college."><Link to="/profile"><Button size="sm">Update profile</Button></Link></Empty>
            : recentAnalysis ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs text-slate-500">Most recent company analysis</p><p className="text-lg font-semibold">{recentAnalysis.companyName} <span className="text-sm font-normal text-slate-500">· {recentAnalysis.role}</span></p></div>
                  <Badge color={eColor}>{eLabel}</Badge></div>
                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  {[['Overall match', `${recentAnalysis.overallScore}%`], ['Skill match', `${recentAnalysis.skillMatchPercent}%`], ['Text similarity', `${Math.round(recentAnalysis.semanticSimilarity * 100)}%`]].map(([l, v]) => <div key={l} className="rounded-xl bg-slate-50 p-3"><p className="text-xl font-bold text-slate-900">{v}</p><p className="text-xs text-slate-500">{l}</p></div>)}
                </div>
                {recentAnalysis.missing.length > 0 && <div className="mt-4"><p className="mb-1.5 text-xs font-medium text-slate-500">Top missing skills</p><SkillTags skills={recentAnalysis.missing} color="red" /></div>}
                <Link to={`/matching/${recentAnalysis.companyId}`}><Button variant="secondary" size="sm" className="mt-4">Continue this analysis</Button></Link>
              </div>
            ) : <Empty icon={Building2} title={`${companies.available} compan${companies.available === 1 ? 'y' : 'ies'} recruit from your college`} text={companies.available ? 'Pick a company to see your skill match, eligibility and interview preparation.' : 'No recruitment drives are configured for your college yet.'}>
              {companies.available > 0 && <Link to="/matching"><Button size="sm">Explore companies</Button></Link>}</Empty>}
        </Card>
        <Card className="lg:col-span-2" title="Recommended next steps" icon={Lightbulb}>
          {recommendations.length ? <ul className="space-y-2">{recommendations.map((r, i) => (
            <li key={i}><Link to={r.link} className="group flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-sm transition hover:border-indigo-200 hover:bg-indigo-50/50"><span>{r.text}</span><ArrowRight size={15} className="mt-0.5 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" /></Link></li>))}</ul>
            : <p className="text-sm text-slate-500">You are all caught up. Great work!</p>}
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Learning roadmap" icon={RouteIcon}>
          {roadmap ? <div className="space-y-3"><div className="flex justify-between text-sm"><span className="font-medium">{roadmap.targetRole}</span><span className="text-slate-500">{roadmap.progress}%</span></div><Progress value={roadmap.progress} color="bg-emerald-500" />
            {roadmap.next && <p className="text-sm text-slate-600">Next step: <b>{roadmap.next}</b></p>}</div>
            : <Empty icon={RouteIcon} text="No roadmap yet."><Link to="/roadmap"><Button size="sm">Generate roadmap</Button></Link></Empty>}
        </Card>
        <Card title="Interview preparation" icon={UserRound}>
          {interview.sets ? <div className="space-y-3"><p className="text-sm text-slate-600">{interview.sets} question set(s) · {interview.practiced}/{interview.questions} practised</p><Progress value={(interview.practiced / Math.max(1, interview.questions)) * 100} color="bg-emerald-500" /></div>
            : <Empty icon={UserRound} text="Open a company analysis and generate practice questions for a role."><Link to="/matching"><Button size="sm" variant="secondary">Choose a company</Button></Link></Empty>}
        </Card>
      </div>
    </div>
  );
}
