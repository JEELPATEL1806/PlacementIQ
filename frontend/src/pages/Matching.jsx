import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, CalendarDays, GraduationCap, Search } from 'lucide-react';
import api from '../api';
import { Alert, Avatar, Badge, Button, Card, DemoBadge, Empty, ErrorState, PageHeader, Skeleton, inputClass, useLoad } from '../components/ui.jsx';

export default function Matching() {
  const { data, loading, error, reload } = useLoad(() => api.get('/matching/companies'));
  const [q, setQ] = useState('');

  const companies = (data?.companies || []).filter((c) => c.name.toLowerCase().includes(q.toLowerCase()) || c.roles.some((r) => r.toLowerCase().includes(q.toLowerCase())));
  const anyDemo = (data?.companies || []).some((c) => c.verification === 'demo');

  return (
    <div className="space-y-6">
      <PageHeader title="Company Matching" subtitle="Explore companies recruiting from your college and analyze your placement readiness." />

      {loading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-56" />)}</div>
        : error ? <ErrorState message={error} onRetry={reload} />
        : data.needsCollege ? (
          <Empty icon={GraduationCap} title="Add your college to get started" text="Company Matching is based on your college. Add it in My Profile and the companies recruiting from it will appear here."><Link to="/profile"><Button>Go to My Profile</Button></Link></Empty>
        ) : (
          <>
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><GraduationCap size={20} /></span>
                  <div><p className="text-xs text-slate-500">Your college</p><p className="font-semibold">{data.college.name}</p></div></div>
                <div className="flex items-center gap-6"><div><p className="text-xs text-slate-500">Available companies</p><p className="text-2xl font-bold">{data.total}</p></div>
                  <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className={`${inputClass} w-64 pl-9`} placeholder="Search company or role" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
              </div>
            </Card>

            {anyDemo && <Alert tone="warn"><b>Demo data.</b> The company list, drive details and job descriptions below are illustrative and are not verified placement records. An administrator can replace them with verified data (see the README).</Alert>}

            {!data.college.configured || data.total === 0 ? (
              <Empty icon={Building2} title="No companies configured for your college yet" text={`There are no recruitment drives configured for "${data.college.name}". Ask your placement cell or administrator to add them - no code change is needed. If you typed your college differently, you can update it in My Profile.`}><Link to="/profile"><Button variant="secondary">Check my college</Button></Link></Empty>
            ) : companies.length === 0 ? <Empty title="No company matches your search" /> : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {companies.map((c) => (
                  <Card key={c.companyId} hover className="flex flex-col">
                    <div className="flex items-start gap-3"><Avatar name={c.name} size="lg" square />
                      <div className="min-w-0 flex-1"><h3 className="truncate text-base font-semibold text-slate-900">{c.name}</h3><p className="text-sm text-slate-500">{c.industry || 'Industry not specified'}</p></div>
                      {c.verification === 'demo' ? <DemoBadge>Demo</DemoBadge> : <Badge color="green">Verified</Badge>}</div>
                    <div className="mt-4 space-y-3 text-sm">
                      {c.recruitmentYear && <p className="flex items-center gap-2 text-slate-600"><CalendarDays size={14} className="text-slate-400" />Recruitment year {c.recruitmentYear}</p>}
                      <div><p className="mb-1.5 text-xs font-medium text-slate-500">Available roles ({c.roles.length})</p>
                        <div className="flex flex-wrap gap-1.5">{c.roles.slice(0, 3).map((r) => <Badge key={r} color="indigo">{r}</Badge>)}{c.roles.length > 3 && <Badge>+{c.roles.length - 3} more</Badge>}</div></div>
                      {c.driveInfo && <p className="line-clamp-2 text-xs text-slate-500">{c.driveInfo}</p>}
                    </div>
                    <Link to={`/matching/${c.companyId}`} className="mt-5"><Button className="w-full" icon={ArrowRight}>Analyze company</Button></Link>
                  </Card>
                ))}
              </div>
            )}
          </>
        )}
    </div>
  );
}
