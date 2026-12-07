import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, FileSearch, Sparkles, Target } from 'lucide-react';
import api, { errorMessage } from '../api';
import { useAuth } from '../auth.jsx';
import { Alert, Button, Field, inputClass } from '../components/ui.jsx';

const FEATURES = [[FileSearch, 'Resume intelligence', 'Structured resume analysis with an ML score and Gemini suggestions.'], [Building2, 'College-specific matching', 'See the companies recruiting from your college and how ready you are.'], [Target, 'Interview preparation', 'AI-generated practice questions grounded in your resume and the job.']];

export default function Login() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', college: '' });
  const [colleges, setColleges] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => { // college suggestions for the registration form
    if (mode !== 'register') return;
    const t = setTimeout(() => api.get('/colleges', { params: { q: form.college } }).then((r) => setColleges(r.data.colleges)).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [mode, form.college]);

  const submit = async (e) => {
    e.preventDefault(); setError('');
    if (mode === 'register' && form.college.trim().length < 3) return setError('Please enter your college name');
    setBusy(true);
    try { await (mode === 'login' ? login(form) : register(form)); navigate('/'); }
    catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy-900 p-12 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-indigo-600/20 blur-3xl" />
        <div className="relative flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600"><Sparkles size={20} /></span><span className="text-xl font-bold">PlacementIQ</span></div>
        <div className="relative">
          <h1 className="text-4xl font-bold leading-tight tracking-tight">Know exactly how ready<br />you are for campus placements.</h1>
          <div className="mt-10 space-y-6">{FEATURES.map(([Icon, title, text]) => (
            <div key={title} className="flex gap-4"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-indigo-300"><Icon size={18} /></span>
              <div><p className="font-semibold">{title}</p><p className="text-sm text-slate-400">{text}</p></div></div>
          ))}</div>
        </div>
        <p className="relative text-xs text-slate-500">AI-powered placement and career intelligence for engineering students.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><span className="text-2xl font-bold text-indigo-700">PlacementIQ</span></div>
          <h2 className="text-2xl font-bold text-slate-900">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
          <p className="mb-6 mt-1 text-sm text-slate-500">{mode === 'login' ? 'Log in to continue your placement preparation.' : 'Your college decides which companies you can explore.'}</p>
          <form onSubmit={submit} className="space-y-4">
            {error && <Alert tone="error">{error}</Alert>}
            {mode === 'register' && <Field label="Full name"><input className={inputClass} value={form.name} onChange={set('name')} placeholder="Jeel Patel" required /></Field>}
            <Field label="Email address"><input type="email" className={inputClass} value={form.email} onChange={set('email')} placeholder="student@example.com" required /></Field>
            <Field label="Password" hint={mode === 'register' ? 'At least 8 characters' : undefined}><input type="password" className={inputClass} value={form.password} onChange={set('password')} required minLength={mode === 'register' ? 8 : 1} /></Field>
            {mode === 'register' && (
              <Field label="College name" hint="Pick your college from the list, or type its full name">
                <input className={inputClass} list="college-list" value={form.college} onChange={set('college')} placeholder="Government Engineering College, Gandhinagar" required />
                <datalist id="college-list">{colleges.map((c) => <option key={c.name} value={c.name} />)}</datalist>
              </Field>
            )}
            <Button type="submit" loading={busy} className="w-full">{mode === 'login' ? 'Log in' : 'Create account'}</Button>
          </form>
          <p className="mt-6 text-center text-sm text-slate-500">{mode === 'login' ? 'New to PlacementIQ?' : 'Already registered?'}{' '}
            <button className="font-medium text-indigo-600 hover:underline" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>{mode === 'login' ? 'Create an account' : 'Log in'}</button></p>
        </div>
      </div>
    </div>
  );
}
