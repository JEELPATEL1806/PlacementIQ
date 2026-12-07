import { useEffect, useState } from 'react';
import { Briefcase, Calendar, ExternalLink, GraduationCap, Linkedin, MapPin, Search, Users } from 'lucide-react';
import api, { errorMessage } from '../api';
import { Alert, Avatar, Badge, Button, Card, DemoBadge, Empty, ErrorState, PageHeader, Skeleton, SkillTags, inputClass, useLoad } from '../components/ui.jsx';

export default function Alumni() {
  const filters = useLoad(() => api.get('/alumni/filters'));
  const [f, setF] = useState({ q: '', company: '', branch: '', year: '', designation: '' });
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => { // records load automatically; filters refine them
    const t = setTimeout(() => {
      setError(null);
      api.get('/alumni', { params: { ...f, limit: 60 } }).then((r) => setList(r.data)).catch((e) => setError(errorMessage(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [f]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const opts = filters.data;
  const anyFilter = Object.values(f).some(Boolean);

  return (
    <div className="space-y-6">
      <PageHeader title="Alumni Network" subtitle="See where graduates work, the roles they hold and the skills they list." />
      <Alert tone="warn"><b>Demo profiles.</b> These alumni are fictional demonstration records, not real people or verified employees. LinkedIn buttons open a people search - they do not point to a real person's profile.</Alert>

      <Card>
        <div className="grid gap-3 md:grid-cols-5">
          <div className="relative md:col-span-1"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className={`${inputClass} pl-9`} placeholder="Search by name" value={f.q} onChange={set('q')} /></div>
          <select className={inputClass} value={f.company} onChange={set('company')}><option value="">All companies</option>{opts?.companies.map((c) => <option key={c}>{c}</option>)}</select>
          <select className={inputClass} value={f.branch} onChange={set('branch')}><option value="">All branches</option>{opts?.branches.map((b) => <option key={b}>{b}</option>)}</select>
          <select className={inputClass} value={f.year} onChange={set('year')}><option value="">All graduation years</option>{opts?.years.map((y) => <option key={y}>{y}</option>)}</select>
          <select className={inputClass} value={f.designation} onChange={set('designation')}><option value="">All designations</option>{opts?.designations.map((d) => <option key={d}>{d}</option>)}</select>
        </div>
        {anyFilter && <button className="mt-3 text-sm font-medium text-indigo-600 hover:underline" onClick={() => setF({ q: '', company: '', branch: '', year: '', designation: '' })}>Clear filters</button>}
      </Card>

      {error ? <ErrorState message={error} onRetry={() => setF({ ...f })} /> : !list ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-60" />)}</div>
      ) : list.alumni.length === 0 ? <Empty icon={Users} title="No alumni match these filters" text="Try clearing a filter."><Button variant="secondary" onClick={() => setF({ q: '', company: '', branch: '', year: '', designation: '' })}>Clear filters</Button></Empty> : (
        <>
          <p className="text-sm text-slate-500">Showing {list.alumni.length} of {list.total} alumni</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.alumni.map((a) => (
            <Card key={a._id} hover className="flex flex-col">
              <div className="flex items-start gap-3">
                {a.profileImage ? <img src={a.profileImage} alt="" className="h-12 w-12 rounded-full object-cover" /> : <Avatar name={a.name} size="lg" />}
                <div className="min-w-0 flex-1"><h3 className="truncate font-semibold text-slate-900">{a.name}</h3><p className="truncate text-sm text-slate-500">{a.designation}</p></div>
                {a.isSample && <DemoBadge>Demo Profile</DemoBadge>}
              </div>
              <div className="mt-4 space-y-1.5 text-sm text-slate-600">
                <p className="flex items-center gap-2"><Briefcase size={14} className="text-slate-400" /><b className="font-semibold text-slate-800">{a.company}</b></p>
                <p className="flex items-center gap-2"><GraduationCap size={14} className="text-slate-400" />{a.branch}</p>
                <p className="flex items-center gap-2"><Calendar size={14} className="text-slate-400" />Class of {a.graduationYear}</p>
                {a.location && <p className="flex items-center gap-2"><MapPin size={14} className="text-slate-400" />{a.location}</p>}
              </div>
              <div className="mt-3 flex-1"><SkillTags skills={a.skills} color="indigo" max={5} /></div>
              <a className="mt-4" target="_blank" rel="noreferrer" href={a.linkedinUrl || a.linkedinSearchUrl}>
                <Button variant={a.linkedinUrl ? 'primary' : 'secondary'} className="w-full" icon={a.linkedinUrl ? Linkedin : ExternalLink}>{a.linkedinUrl ? 'View LinkedIn profile' : 'Search on LinkedIn'}</Button></a>
            </Card>))}
          </div>
        </>
      )}
    </div>
  );
}
