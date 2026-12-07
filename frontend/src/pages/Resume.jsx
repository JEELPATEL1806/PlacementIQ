import { useRef, useState } from 'react';
import { Award, Briefcase, FileText, FolderGit2, Github, Linkedin, Pencil, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { errorMessage } from '../api';
import { AiText, Alert, Badge, Button, Card, Empty, ErrorState, Field, List, Loading, Modal, PageHeader, Skeleton, SkillTags, Stat, inputClass, useLoad, useToast } from '../components/ui.jsx';

const SECTIONS = ['summary', 'education', 'skills', 'projects', 'experience', 'certifications'];

export default function Resume() {
  const toast = useToast();
  const fileInput = useRef();
  const latest = useLoad(() => api.get('/resume/latest'));
  const history = useLoad(() => api.get('/resume/history'));
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);       // project list being edited
  const [saving, setSaving] = useState(false);
  const [ai, setAi] = useState({ loading: false, error: null, text: null });

  const a = latest.data?.analysis;
  const hist = history.data?.history || [];

  const generateSuggestions = async (id) => {
    setAi({ loading: true, error: null, text: null });
    try { const r = await api.post(`/resume/${id}/suggestions`); setAi({ loading: false, error: null, text: r.data.feedback }); }
    catch (err) { setAi({ loading: false, error: errorMessage(err), text: null }); }
  };

  const upload = async () => {
    if (!file) return toast.error('Choose a PDF resume first');
    if (file.size > 5 * 1024 * 1024) return toast.error('File is larger than 5 MB');
    const form = new FormData(); form.append('resume', file);
    setBusy(true);
    try {
      const res = await api.post('/resume/upload', form);
      toast.success(`Resume analysed. Score: ${res.data.analysis.score}/100`);
      if (res.data.vectorNote) toast.error(res.data.vectorNote);
      setFile(null); fileInput.current.value = '';
      latest.reload(); history.reload();
      generateSuggestions(res.data.analysis._id);
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  const saveProjects = async () => {
    setSaving(true);
    try {
      await api.put(`/resume/${a._id}/projects`, { projects: editing });
      toast.success('Projects updated and score recalculated');
      setEditing(null); latest.reload(); history.reload(); generateSuggestions(a._id);
    } catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };
  const setProject = (i, field, value) => setEditing(editing.map((p, idx) => (idx === i ? { ...p, [field]: value } : p)));

  const uncertain = a && (a.projectsConfidence === 'low' || a.projectsConfidence === 'none') && !a.projectsConfirmed;
  const shownAi = ai.text || (!ai.loading && !ai.error && a?.geminiFeedback);

  return (
    <div className="space-y-6">
      <PageHeader title="Resume Analyzer" subtitle="Upload a text-based PDF. The score comes from an ML model; written suggestions come from Gemini and use only what is in your resume." />
      <Card title="Upload resume" subtitle="PDF only, up to 5 MB. Older versions stay in your history." icon={Upload}>
        <div className="flex flex-wrap items-center gap-3">
          <input ref={fileInput} type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files[0])}
            className="text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-indigo-700 hover:file:bg-indigo-100" />
          <Button onClick={upload} loading={busy} icon={FileText}>Analyse resume</Button>
        </div>
      </Card>

      {latest.loading ? <Loading /> : latest.error ? <ErrorState message={latest.error} onRetry={latest.reload} /> : !a ? <Empty icon={FileText} title="No resume analysed yet" text="Upload your PDF above to get your score, extracted skills and suggestions." /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat icon={FileText} label="Resume score" value={`${a.score}/100`} sub={`ML estimate · version ${a.version} · ${a.fileName}`} />
            <Stat icon={FolderGit2} tone="green" label="Projects found" value={a.projects.length} sub={uncertain ? 'needs your review' : 'matches your resume'} />
            <Stat icon={Sparkles} tone="sky" label="Skills found" value={a.skills.length} sub={`${SECTIONS.filter((s) => a.sectionAnalysis?.[s]?.present).length}/${SECTIONS.length} sections present`} />
          </div>

          <Card title="Projects" icon={FolderGit2} subtitle={`${a.projects.length} project${a.projects.length === 1 ? '' : 's'} identified from the Projects section`}
            action={<Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing(a.projects.length ? a.projects.map((p) => ({ title: p.title, description: p.description, technologies: (p.technologies || []).join(', ') })) : [{ title: '', description: '', technologies: '' }])}>{a.projects.length ? 'Edit projects' : 'Add projects'}</Button>}>
            {uncertain && <Alert tone="warn" className="mb-4">{a.projectsNote || 'Projects could not be extracted confidently.'} Please review or add them manually - Gemini will not assume any projects until you do.</Alert>}
            {!uncertain && a.projectsNote && a.projects.length > 0 && <Alert tone="info" className="mb-4">{a.projectsNote}</Alert>}
            {a.projectsConfirmed && <p className="mb-3 text-xs text-emerald-700">You reviewed and corrected these projects.</p>}
            {a.projects.length ? (
              <div className="space-y-3">{a.projects.map((p, i) => (
                <div key={i} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-slate-900">{p.title}</h3>
                    {p.confidence === 'medium' && <Badge color="yellow">no description found</Badge>}{p.confidence === 'low' && <Badge color="red">uncertain</Badge>}</div>
                  {p.description && <p className="mt-1.5 text-sm text-slate-600">{p.description}</p>}
                  {p.technologies?.length > 0 && <div className="mt-3"><SkillTags skills={p.technologies} color="indigo" /></div>}
                </div>))}</div>
            ) : <p className="text-sm text-slate-500">{a.projectsNote || 'No projects found.'}</p>}
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Strengths" icon={Award}><List items={a.strengths} empty="No strengths detected yet" /></Card>
            <Card title="Weaknesses"><List items={a.weaknesses} empty="No weaknesses detected" /></Card>
            <Card title="Extracted skills"><SkillTags skills={a.skills} color="indigo" /></Card>
            <Card title={`Missing skills for ${a.targetRole || 'your target role'}`}>{a.targetRole ? <SkillTags skills={a.missingSkills} color="red" /> : <p className="text-sm text-slate-500">Set a target role in My Profile to see role-specific missing skills.</p>}</Card>
            <Card title="Internships & experience" icon={Briefcase}>
              {a.experience.length ? <div className="space-y-3">{a.experience.map((e, i) => <div key={i}><p className="text-sm font-medium">{e.title}</p>{e.description && <p className="text-sm text-slate-600">{e.description}</p>}</div>)}</div> : <p className="text-sm text-slate-500">{a.experienceNote || 'None detected'}</p>}
            </Card>
            <Card title="Education, certifications & achievements">
              <div className="space-y-3 text-sm">
                <div><p className="font-medium">Education</p><p className="text-slate-600">{[a.education?.degree, a.education?.institution, a.education?.cgpa && `CGPA ${a.education.cgpa}`].filter(Boolean).join(' · ') || 'Not detected'}</p></div>
                <div><p className="mb-1 font-medium">Certifications</p><List items={a.certifications} empty="None detected" /></div>
                <div><p className="mb-1 font-medium">Achievements</p><List items={a.achievements || []} empty="None detected" /></div>
                <div className="flex flex-wrap gap-2">{a.links?.github && <a href={a.links.github} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary" icon={Github}>GitHub</Button></a>}{a.links?.linkedin && <a href={a.links.linkedin} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary" icon={Linkedin}>LinkedIn</Button></a>}{!a.links?.github && !a.links?.linkedin && <span className="text-slate-400">No GitHub / LinkedIn link found</span>}</div>
              </div>
            </Card>
            <Card title="Improvement recommendations"><List items={a.recommendations} /></Card>
          </div>

          <Card title="Gemini: Role-Specific Resume Suggestions" icon={Sparkles} subtitle="Written by Gemini from your extracted resume and target role. Separate from the ML score."
            action={a && !ai.loading && <Button size="sm" variant="secondary" onClick={() => generateSuggestions(a._id)}>{shownAi ? 'Regenerate' : 'Generate suggestions'}</Button>}>
            {!a.targetRole && <Alert tone="info" className="mb-3">Set a target role in My Profile for more specific suggestions.</Alert>}
            {ai.loading && <div className="space-y-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-5/6" /><Skeleton className="h-4 w-2/3" /><p className="pt-2 text-xs text-slate-400">Gemini is reading your resume…</p></div>}
            {ai.error && <ErrorState message={ai.error} onRetry={() => generateSuggestions(a._id)} />}
            {shownAi && <AiText text={ai.text || a.geminiFeedback} />}
            {!ai.loading && !ai.error && !shownAi && <p className="text-sm text-slate-500">No suggestions generated yet. Click “Generate suggestions”.</p>}
          </Card>
        </>
      )}

      <Card title="Resume history and improvement">
        {hist.length === 0 ? <p className="text-sm text-slate-400">History appears after your first upload.</p> : (<>
          <div className="h-52"><ResponsiveContainer><LineChart data={hist.map((h) => ({ ...h, label: `v${h.version}` }))}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="label" /><YAxis domain={[0, 100]} /><Tooltip /><Line type="monotone" dataKey="score" stroke="#4f46e5" strokeWidth={2.5} dot={{ r: 4 }} /></LineChart></ResponsiveContainer></div>
          <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Version</th><th>File</th><th>Score</th><th>Skills</th><th>Change</th><th>Date</th></tr></thead>
            <tbody>{hist.map((h, i) => { const diff = i ? h.score - hist[i - 1].score : null; return (
              <tr key={h.id} className="border-t border-slate-100"><td className="py-2 font-medium">v{h.version}</td><td>{h.fileName}</td><td>{h.score}</td><td>{h.skillCount}</td>
                <td className={diff > 0 ? 'text-emerald-600' : diff < 0 ? 'text-red-600' : ''}>{diff === null ? '-' : `${diff > 0 ? '+' : ''}${diff.toFixed(1)}`}</td><td>{new Date(h.createdAt).toLocaleDateString()}</td></tr>); })}</tbody></table></div>
        </>)}
      </Card>

      {editing && (
        <Modal wide title="Review your projects" onClose={() => setEditing(null)}>
          <p className="mb-4 text-sm text-slate-500">Only list projects that are really in your resume. These are used for your score, skill evidence and Gemini analysis.</p>
          <div className="space-y-4">{editing.map((p, i) => (
            <div key={i} className="rounded-xl border border-slate-200 p-4">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Project title"><input className={inputClass} value={p.title} onChange={(e) => setProject(i, 'title', e.target.value)} /></Field>
                <Field label="Technologies (comma separated)"><input className={inputClass} value={p.technologies} onChange={(e) => setProject(i, 'technologies', e.target.value)} /></Field>
                <div className="md:col-span-2"><Field label="Description"><textarea rows={3} className={inputClass} value={p.description} onChange={(e) => setProject(i, 'description', e.target.value)} /></Field></div>
              </div>
              <button className="mt-2 flex items-center gap-1 text-sm text-red-600 hover:underline" onClick={() => setEditing(editing.filter((_, idx) => idx !== i))}><Trash2 size={14} /> Remove</button>
            </div>))}</div>
          <div className="mt-4 flex flex-wrap justify-between gap-2">
            <Button variant="secondary" icon={Plus} onClick={() => setEditing([...editing, { title: '', description: '', technologies: '' }])}>Add project</Button>
            <div className="flex gap-2"><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button loading={saving} onClick={saveProjects}>Save projects</Button></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
