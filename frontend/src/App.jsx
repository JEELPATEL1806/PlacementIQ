import { useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Building2, ChevronRight, FileText, Gauge, LayoutDashboard, LogOut, Menu, Route as RouteIcon, Settings as SettingsIcon, Sparkles, TrendingUp, Trophy, UserRound, Users, X } from 'lucide-react';
import { useAuth } from './auth.jsx';
import { Avatar, Loading } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Profile from './pages/Profile.jsx';
import Resume from './pages/Resume.jsx';
import Placement from './pages/Placement.jsx';
import Skills from './pages/Skills.jsx';
import Matching from './pages/Matching.jsx';
import CompanyAnalysis from './pages/CompanyAnalysis.jsx';
import Roadmap from './pages/Roadmap.jsx';
import Assistant from './pages/Assistant.jsx';
import Alumni from './pages/Alumni.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Settings from './pages/Settings.jsx';

const NAV = [
  ['/', 'Dashboard', LayoutDashboard], ['/profile', 'My Profile', UserRound], ['/resume', 'Resume Analyzer', FileText],
  ['/placement', 'Placement Prediction', TrendingUp], ['/skills', 'Skill Score', Gauge], ['/matching', 'Company Matching', Building2],
  ['/roadmap', 'Learning Roadmap', RouteIcon], ['/assistant', 'AI Career Assistant', Sparkles], ['/alumni', 'Alumni Network', Users],
  ['/leaderboard', 'Leaderboard', Trophy], ['/settings', 'Settings', SettingsIcon],
];

function Breadcrumbs() {
  const { pathname } = useLocation();
  const current = NAV.filter(([to]) => to !== '/').find(([to]) => pathname.startsWith(to)) || NAV[0];
  const inCompany = pathname.startsWith('/matching/');
  return (
    <nav className="hidden items-center gap-1.5 text-sm text-slate-500 md:flex">
      <Link to="/" className="hover:text-slate-800">PlacementIQ</Link><ChevronRight size={14} />
      {inCompany ? <><Link to="/matching" className="hover:text-slate-800">Company Matching</Link><ChevronRight size={14} /><span className="font-medium text-slate-800">Company analysis</span></>
        : <span className="font-medium text-slate-800">{current[1]}</span>}
    </nav>
  );
}

function Layout({ children }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const sidebar = (
    <aside className="flex h-full w-64 flex-col bg-navy-900 text-slate-300">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white"><Sparkles size={18} /></span>
        <div><p className="font-bold leading-tight text-white">PlacementIQ</p><p className="text-[11px] text-slate-400">Career Intelligence</p></div>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
        {NAV.map(([to, label, Icon]) => (
          <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}
            className={({ isActive }) => `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-indigo-600/15 text-white ring-1 ring-inset ring-indigo-400/20' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
            {({ isActive }) => <><Icon size={17} className={isActive ? 'text-indigo-300' : 'text-slate-500 group-hover:text-slate-300'} />{label}</>}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3"><Avatar name={user.name} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-white">{user.name}</p><p className="truncate text-xs text-slate-400">{user.email}</p></div>
          <button onClick={logout} title="Log out" className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"><LogOut size={16} /></button></div>
      </div>
    </aside>
  );
  return (
    <div className="min-h-screen">
      <div className="fixed inset-y-0 left-0 z-30 hidden md:block">{sidebar}</div>
      {open && <div className="fixed inset-0 z-40 md:hidden"><div className="absolute inset-0 bg-slate-900/60" onClick={() => setOpen(false)} /><div className="relative h-full w-64">{sidebar}
        <button onClick={() => setOpen(false)} className="absolute right-[-44px] top-3 rounded-lg bg-white p-2 shadow"><X size={18} /></button></div></div>}
      <div className="md:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur md:px-8">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 hover:bg-slate-100 md:hidden"><Menu size={20} /></button>
          <span className="font-bold text-slate-900 md:hidden">PlacementIQ</span><Breadcrumbs />
        </header>
        <main className="mx-auto max-w-6xl p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8"><Loading /></div>;
  if (!user) return <Routes><Route path="/login" element={<Login />} /><Route path="*" element={<Navigate to="/login" />} /></Routes>;
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/resume" element={<Resume />} />
        <Route path="/placement" element={<Placement />} />
        <Route path="/skills" element={<Skills />} />
        <Route path="/matching" element={<Matching />} />
        <Route path="/matching/:companyId" element={<CompanyAnalysis />} />
        <Route path="/roadmap" element={<Roadmap />} />
        <Route path="/assistant" element={<Assistant />} />
        <Route path="/alumni" element={<Alumni />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/settings" element={<Settings />} />
        {/* old URLs now live inside other modules */}
        <Route path="/skill-gap" element={<Navigate to="/matching" replace />} />
        <Route path="/interview" element={<Navigate to="/matching" replace />} />
        <Route path="/analytics" element={<Navigate to="/leaderboard" replace />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
