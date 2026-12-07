import { useEffect, useState } from 'react';
import api, { errorMessage } from '../api';
import { Alert, Button, Card, Field, Loading, PageHeader, Progress, inputClass, useLoad, useToast } from '../components/ui.jsx';

const listFields = [['programmingLanguages', 'Programming languages'], ['technicalSkills', 'Technical skills'], ['frameworks', 'Frameworks & technologies'], ['careerInterests', 'Career interests'], ['preferredRoles', 'Preferred job roles']];
const toText = (list) => (list || []).join(', ');
const toList = (text) => text.split(',').map((s) => s.trim()).filter(Boolean);

export default function Profile() {
  const toast = useToast();
  const { data, loading } = useLoad(() => api.get('/profile'));
  const [form, setForm] = useState(null);
  const [completion, setCompletion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [colleges, setColleges] = useState([]);

  useEffect(() => { // college suggestions
    const t = setTimeout(() => api.get('/colleges', { params: { q: form?.college || '' } }).then((r) => setColleges(r.data.colleges)).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [form?.college]);

  useEffect(() => {
    if (!data) return;
    const p = data.profile;
    setCompletion(p.completion);
    setForm({
      ...p,
      ...Object.fromEntries(listFields.map(([k]) => [k, toText(p[k])])),
      projects: p.projects.map((x) => ({ ...x, technologies: toText(x.technologies) })),
    });
  }, [data]);

  if (loading || !form) return <Loading />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  // helpers to edit the rows of projects / experience / certifications
  const setRow = (key, i, field, value) => setForm({ ...form, [key]: form[key].map((row, idx) => (idx === i ? { ...row, [field]: value } : row)) });
  const addRow = (key, empty) => setForm({ ...form, [key]: [...form[key], empty] });
  const removeRow = (key, i) => setForm({ ...form, [key]: form[key].filter((_, idx) => idx !== i) });

  const save = async () => {
    setSaving(true);
    try {
      const body = { ...form, ...Object.fromEntries(listFields.map(([k]) => [k, toList(form[k])])), projects: form.projects.map((p) => ({ ...p, technologies: toList(p.technologies) })) };
      const res = await api.put('/profile', body);
      setCompletion(res.data.profile.completion);
      toast.success(`Profile saved. Skill score recalculated: ${res.data.skillScore}/100`);
    } catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="My Profile" subtitle="Every module uses this information. Skills you declare are not treated as proof until a project, resume or experience supports them.">
        <Button onClick={save} loading={saving}>Save profile</Button>
      </PageHeader>
      <Card><p className="mb-1 text-sm">Profile completion: <b>{completion}%</b></p><Progress value={completion} /></Card>

      <Card title="Personal and academic details">
        {!form.college && <Alert tone="warn" className="mb-4">Add your college to see the companies that recruit from it in Company Matching.</Alert>}
        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-3"><Field label="College name (required)" hint="Pick from the list or type the full name - spelling variants are matched automatically">
            <input className={inputClass} list="college-list" value={form.college ?? ''} onChange={set('college')} placeholder="Government Engineering College, Gandhinagar" />
            <datalist id="college-list">{colleges.map((c) => <option key={c.name} value={c.name} />)}</datalist></Field></div>
          {[['name', 'Name'], ['university', 'University'], ['degree', 'Degree (e.g. B.Tech)'], ['branch', 'Branch'], ['graduationYear', 'Graduation year'], ['cgpa', 'CGPA (0-10)'], ['backlogs', 'Active backlogs'], ['academicInfo', 'Other academic info (10th/12th %)']].map(([k, label]) => (
            <Field key={k} label={label}><input className={inputClass} value={form[k] ?? ''} onChange={set(k)} type={['graduationYear', 'cgpa', 'backlogs'].includes(k) ? 'number' : 'text'} step="0.01" /></Field>
          ))}
        </div>
      </Card>

      <Card title="Skills" >
        <div className="grid gap-4 md:grid-cols-2">{listFields.map(([k, label]) => <Field key={k} label={label} hint="Separate with commas"><input className={inputClass} value={form[k]} onChange={set(k)} /></Field>)}</div>
        {form.extractedSkills?.length > 0 && <p className="mt-3 text-xs text-slate-500">Skills extracted from your latest resume: {form.extractedSkills.join(', ')}</p>}
      </Card>

      <Card title="Projects" action={<Button variant="secondary" onClick={() => addRow('projects', { title: '', description: '', technologies: '', link: '' })}>Add project</Button>}>
        {form.projects.length === 0 && <p className="text-sm text-slate-400">No projects yet. Projects are the strongest evidence of your skills.</p>}
        {form.projects.map((p, i) => (
          <div key={i} className="mb-4 grid gap-3 rounded-lg border border-slate-200 p-3 md:grid-cols-2">
            <Field label="Title"><input className={inputClass} value={p.title} onChange={(e) => setRow('projects', i, 'title', e.target.value)} /></Field>
            <Field label="Technologies (comma separated)"><input className={inputClass} value={p.technologies} onChange={(e) => setRow('projects', i, 'technologies', e.target.value)} /></Field>
            <div className="md:col-span-2"><Field label="Description"><textarea rows={2} className={inputClass} value={p.description} onChange={(e) => setRow('projects', i, 'description', e.target.value)} /></Field></div>
            <button className="text-left text-sm text-red-600" onClick={() => removeRow('projects', i)}>Remove</button>
          </div>
        ))}
      </Card>

      <Card title="Internships and experience" action={<Button variant="secondary" onClick={() => addRow('experience', { company: '', role: '', type: 'internship', duration: '', description: '' })}>Add experience</Button>}>
        {form.experience.map((x, i) => (
          <div key={i} className="mb-4 grid gap-3 rounded-lg border border-slate-200 p-3 md:grid-cols-3">
            <Field label="Role"><input className={inputClass} value={x.role} onChange={(e) => setRow('experience', i, 'role', e.target.value)} /></Field>
            <Field label="Company"><input className={inputClass} value={x.company} onChange={(e) => setRow('experience', i, 'company', e.target.value)} /></Field>
            <Field label="Duration"><input className={inputClass} value={x.duration} onChange={(e) => setRow('experience', i, 'duration', e.target.value)} /></Field>
            <div className="md:col-span-3"><Field label="What you did (mention tools used)"><textarea rows={2} className={inputClass} value={x.description} onChange={(e) => setRow('experience', i, 'description', e.target.value)} /></Field></div>
            <button className="text-left text-sm text-red-600" onClick={() => removeRow('experience', i)}>Remove</button>
          </div>
        ))}
        {form.experience.length === 0 && <p className="text-sm text-slate-400">No experience added.</p>}
      </Card>

      <Card title="Certifications" action={<Button variant="secondary" onClick={() => addRow('certifications', { name: '', issuer: '', year: '' })}>Add certification</Button>}>
        {form.certifications.map((c, i) => (
          <div key={i} className="mb-3 grid items-end gap-3 md:grid-cols-4">
            <Field label="Name"><input className={inputClass} value={c.name} onChange={(e) => setRow('certifications', i, 'name', e.target.value)} /></Field>
            <Field label="Issuer"><input className={inputClass} value={c.issuer} onChange={(e) => setRow('certifications', i, 'issuer', e.target.value)} /></Field>
            <Field label="Year"><input className={inputClass} type="number" value={c.year || ''} onChange={(e) => setRow('certifications', i, 'year', e.target.value)} /></Field>
            <button className="pb-2 text-left text-sm text-red-600" onClick={() => removeRow('certifications', i)}>Remove</button>
          </div>
        ))}
        {form.certifications.length === 0 && <p className="text-sm text-slate-400">No certifications added.</p>}
      </Card>

      <Card title="Career goals and preparation">
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Target career role"><select className={inputClass} value={form.targetRole || ''} onChange={set('targetRole')}><option value="">Select a role</option>{data.roles.map((r) => <option key={r}>{r}</option>)}</select></Field>
          <Field label="Placement preparation status"><select className={inputClass} value={form.prepStatus} onChange={set('prepStatus')}><option value="not_started">Not started</option><option value="in_progress">In progress</option><option value="interview_ready">Interview ready</option></select></Field>
          <Field label="Preparation notes"><input className={inputClass} value={form.prepNotes || ''} onChange={set('prepNotes')} /></Field>
        </div>
      </Card>
      <Button onClick={save} loading={saving}>Save profile</Button>
    </div>
  );
}
