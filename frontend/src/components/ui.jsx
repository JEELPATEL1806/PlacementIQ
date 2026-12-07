// PlacementIQ design system: small reusable pieces shared by every page
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Inbox, Loader2, RefreshCw, XCircle, X } from 'lucide-react';
import { errorMessage } from '../api';

export const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm placeholder:text-slate-400 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

export const Card = ({ title, subtitle, icon: Icon, action, children, className = '', hover = false }) => (
  <section className={`rounded-2xl border border-slate-200/80 bg-white p-5 shadow-card ${hover ? 'transition duration-200 hover:-translate-y-0.5 hover:shadow-lg' : ''} ${className}`}>
    {(title || action) && (
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {Icon && <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><Icon size={16} /></span>}
          <div><h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>{subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}</div>
        </div>
        {action}
      </div>
    )}
    {children}
  </section>
);

const buttonStyles = {
  primary: 'bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 focus-visible:ring-indigo-500',
  secondary: 'border border-slate-300 bg-white text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:ring-slate-400',
  subtle: 'bg-slate-100 text-slate-700 hover:bg-slate-200 focus-visible:ring-slate-400',
  danger: 'bg-red-600 text-white shadow-sm hover:bg-red-700 focus-visible:ring-red-500',
  ghost: 'text-indigo-600 hover:bg-indigo-50 focus-visible:ring-indigo-500',
};
export const Button = ({ variant = 'primary', size = 'md', icon: Icon, loading, className = '', children, ...props }) => (
  <button disabled={loading || props.disabled}
    className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 ${size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'} ${buttonStyles[variant]} ${className}`} {...props}>
    {loading ? <Loader2 size={15} className="animate-spin" /> : Icon && <Icon size={size === 'sm' ? 14 : 16} />}{children}
  </button>
);

const badgeColors = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-500/10', green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  yellow: 'bg-amber-50 text-amber-800 ring-amber-600/20', red: 'bg-red-50 text-red-700 ring-red-600/15',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-600/15', blue: 'bg-sky-50 text-sky-700 ring-sky-600/15',
};
export const Badge = ({ color = 'slate', children, className = '' }) => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${badgeColors[color]} ${className}`}>{children}</span>
);
export const DemoBadge = ({ children = 'Demo data' }) => <Badge color="yellow">{children}</Badge>;

export const Progress = ({ value = 0, color = 'bg-indigo-600' }) => (
  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
    <div className={`h-full rounded-full transition-all duration-700 ${color}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
  </div>
);

export const Skeleton = ({ className = '' }) => <div className={`animate-pulse rounded-lg bg-slate-200/70 ${className}`} />;
export const Spinner = () => <Loader2 className="animate-spin text-indigo-600" size={28} />;
export const Loading = () => (
  <div className="space-y-5">
    <Skeleton className="h-9 w-64" />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>
    <Skeleton className="h-64" />
  </div>
);

export const Empty = ({ icon: Icon = Inbox, title, text, children }) => (
  <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
    <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500"><Icon size={20} /></span>
    {title && <p className="font-semibold text-slate-800">{title}</p>}
    {text && <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{text}</p>}
    {children && <div className="mt-4 flex justify-center gap-2">{children}</div>}
  </div>
);

export const ErrorState = ({ message, onRetry }) => (
  <Alert tone="error" action={onRetry && <Button size="sm" variant="secondary" icon={RefreshCw} onClick={onRetry}>Retry</Button>}>{message}</Alert>
);

const alertStyles = {
  info: ['border-sky-200 bg-sky-50 text-sky-900', Info], warn: ['border-amber-200 bg-amber-50 text-amber-900', AlertTriangle],
  error: ['border-red-200 bg-red-50 text-red-900', XCircle], success: ['border-emerald-200 bg-emerald-50 text-emerald-900', CheckCircle2],
};
export const Alert = ({ tone = 'info', children, action, className = '' }) => {
  const [style, Icon] = alertStyles[tone];
  return (
    <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${style} ${className}`}>
      <Icon size={17} className="mt-0.5 shrink-0" /><div className="flex-1">{children}</div>{action}
    </div>
  );
};
export const SampleBanner = ({ children }) => <Alert tone="warn">{children}</Alert>;

export const PageHeader = ({ title, subtitle, eyebrow, children }) => (
  <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
    <div>
      {eyebrow && <p className="mb-1 text-xs font-medium uppercase tracking-wide text-indigo-600">{eyebrow}</p>}
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
      {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-500">{subtitle}</p>}
    </div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);

export const Field = ({ label, hint, children }) => (
  <label className="block text-sm">
    <span className="mb-1.5 block font-medium text-slate-700">{label}</span>{children}
    {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
  </label>
);

export const Tabs = ({ tabs, active, onChange }) => (
  <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1 shadow-card">
    {tabs.map(({ key, label, icon: Icon }) => (
      <button key={key} onClick={() => onChange(key)}
        className={`flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${active === key ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}>
        {Icon && <Icon size={15} />}{label}
      </button>
    ))}
  </div>
);

export const Modal = ({ title, onClose, children, wide }) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" onClick={onClose}>
    <div className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-md'}`} onClick={(e) => e.stopPropagation()}>
      <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold">{title}</h2>
        <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={18} /></button></div>
      {children}
    </div>
  </div>
);

export const Stat = ({ label, value, sub, icon: Icon, tone = 'indigo' }) => {
  const tones = { indigo: 'bg-indigo-50 text-indigo-600', green: 'bg-emerald-50 text-emerald-600', amber: 'bg-amber-50 text-amber-600', sky: 'bg-sky-50 text-sky-600' };
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
      <div className="flex items-center justify-between"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        {Icon && <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tones[tone]}`}><Icon size={16} /></span>}</div>
      <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
};

// circular score (0-100)
export const Ring = ({ value = 0, size = 116, label, color = '#4f46e5' }) => {
  const r = (size - 14) / 2, c = 2 * Math.PI * r;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#e2e8f0" strokeWidth="9" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth="9" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, value) / 100)} style={{ transition: 'stroke-dashoffset .8s' }} />
      </svg>
      <div className="absolute text-center"><p className="text-2xl font-bold text-slate-900">{Math.round(value)}</p>{label && <p className="text-[10px] uppercase tracking-wide text-slate-500">{label}</p>}</div>
    </div>
  );
};

const AVATAR_COLORS = ['bg-indigo-100 text-indigo-700', 'bg-emerald-100 text-emerald-700', 'bg-amber-100 text-amber-800', 'bg-sky-100 text-sky-700', 'bg-rose-100 text-rose-700', 'bg-violet-100 text-violet-700'];
export const initialsOf = (name = '') => name.replace(/\(.*\)/, '').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';
export const Avatar = ({ name, size = 'md', square = false }) => {
  const color = AVATAR_COLORS[[...name].reduce((s, ch) => s + ch.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return <span className={`flex shrink-0 items-center justify-center font-semibold ${square ? 'rounded-xl' : 'rounded-full'} ${size === 'lg' ? 'h-12 w-12 text-base' : 'h-10 w-10 text-sm'} ${color}`}>{initialsOf(name)}</span>;
};

export const SkillTags = ({ skills = [], color = 'slate', max }) => {
  const shown = max ? skills.slice(0, max) : skills;
  return skills.length ? <div className="flex flex-wrap gap-1.5">{shown.map((s) => <Badge key={s} color={color}>{s}</Badge>)}{max && skills.length > max && <Badge>+{skills.length - max}</Badge>}</div> : <span className="text-sm text-slate-400">None</span>;
};

export const List = ({ items = [], empty = 'Nothing to show' }) =>
  items.length ? <ul className="space-y-1.5 text-sm text-slate-700">{items.map((t, i) => <li key={i} className="flex gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />{t}</li>)}</ul> : <p className="text-sm text-slate-400">{empty}</p>;

// renders AI text (headings, bullets, **bold**) without dangerouslySetInnerHTML
const inline = (text) => text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));
export const AiText = ({ text }) => (
  <div className="space-y-1.5 text-sm leading-relaxed text-slate-700">
    {text.split('\n').filter((l) => l.trim()).map((line, i) => {
      const bullet = line.match(/^\s*[-*•]\s+(.*)/);
      const heading = line.match(/^#{1,4}\s+(.*)/) || line.match(/^\s*(\d+\.\s+.*)$/) && !line.match(/^\s*\d+\.\s+.{90,}/) && line.match(/^\s*(\d+\.\s+.*)$/);
      if (bullet) return <p key={i} className="flex gap-2 pl-1"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" /><span>{inline(bullet[1])}</span></p>;
      if (heading) return <p key={i} className="mt-3 font-semibold text-slate-900">{inline(heading[1].replace(/\*\*/g, ''))}</p>;
      return <p key={i}>{inline(line)}</p>;
    })}
  </div>
);

// ----- toasts -----
const ToastContext = createContext(null);
export const useToast = () => useContext(ToastContext);
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, type) => {
    const id = Math.random();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  const toast = { success: (m) => push(m, 'success'), error: (m) => push(m, 'error') };
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="fixed right-4 top-4 z-50 space-y-2">
        {toasts.map((t) => (
          <div key={t.id} className={`flex max-w-sm items-start gap-2 rounded-xl px-4 py-3 text-sm text-white shadow-lg ${t.type === 'error' ? 'bg-red-600' : 'bg-emerald-600'}`}>
            {t.type === 'error' ? <XCircle size={17} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={17} className="mt-0.5 shrink-0" />}{t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// const { data, loading, error, reload } = useLoad(() => api.get('/x'))
export function useLoad(fetcher, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const load = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }));
    fetcher().then((r) => setState({ data: r.data, loading: false, error: null }))
      .catch((e) => setState({ data: null, loading: false, error: errorMessage(e) }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(load, [load]);
  return { ...state, reload: load };
}
