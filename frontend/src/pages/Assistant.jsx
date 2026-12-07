import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Send, Sparkles, Trash2 } from 'lucide-react';
import api, { errorMessage } from '../api';
import { AiText, Badge, Button, Card, ErrorState, PageHeader, inputClass } from '../components/ui.jsx';

const QUICK = ['How can I improve my resume?', 'Explain my skill gaps and what to learn first', 'Which of my projects should I highlight in interviews?', 'Give me a 4 week plan to become more placement ready'];

export default function Assistant() {
  const [params] = useSearchParams();
  const jobId = params.get('jobId');
  const label = params.get('label');
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [lastQuestion, setLastQuestion] = useState('');
  const bottom = useRef();

  useEffect(() => { api.get('/assistant/history').then((r) => setMessages(r.data.messages)).catch(() => {}); }, []);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, busy, error]);

  const send = async (question) => {
    const message = (question ?? text).trim();
    if (!message || busy) return;
    setText(''); setError(null); setBusy(true); setLastQuestion(message);
    setMessages((m) => [...m, { role: 'user', content: message }]);
    try {
      const r = await api.post('/assistant/chat', { message, jobId: jobId || undefined });
      setMessages((m) => [...m, { role: 'assistant', content: r.data.answer, sources: r.data.sources }]);
    } catch (err) { setError(errorMessage(err)); setMessages((m) => m.slice(0, -1)); } finally { setBusy(false); }
  };
  const clear = async () => { await api.delete('/assistant/history'); setMessages([]); setError(null); };

  return (
    <div className="space-y-4">
      <PageHeader title="AI Career Assistant" subtitle="Powered by Gemini. Answers use your profile, resume excerpts and job descriptions retrieved from your college's companies.">
        <Button variant="secondary" icon={Trash2} onClick={clear}>Clear chat</Button>
      </PageHeader>
      {label && <Badge color="indigo">Company context: {label}</Badge>}
      <Card className="flex h-[62vh] flex-col !p-0">
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.length === 0 && (
            <div className="py-6 text-center"><span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"><Sparkles size={22} /></span>
              <p className="font-semibold">How can I help with your placements?</p><p className="mb-4 text-sm text-slate-500">Ask about your resume, skills, learning plan or interviews.</p>
              <div className="flex flex-wrap justify-center gap-2">{QUICK.map((q) => <button key={q} onClick={() => send(q)} className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-sm text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50">{q}</button>)}</div></div>)}
          {messages.map((m, i) => (
            <div key={i} className={m.role === 'user' ? 'flex justify-end' : ''}>
              <div className={`max-w-[88%] rounded-2xl px-4 py-2.5 ${m.role === 'user' ? 'bg-indigo-600 text-sm text-white' : 'border border-slate-200 bg-slate-50'}`}>
                {m.role === 'user' ? m.content : <AiText text={m.content} />}
                {m.sources?.length > 0 && <p className="mt-2 border-t border-slate-200 pt-2 text-xs text-slate-400">Context used: {m.sources.map((s) => s.label).join(' · ')}</p>}
              </div>
            </div>))}
          {busy && <p className="text-sm text-slate-400">Gemini is thinking…</p>}
          {error && <ErrorState message={error} onRetry={() => send(lastQuestion)} />}
          <div ref={bottom} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2 border-t border-slate-200 p-3">
          <input className={inputClass} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask your career question…" maxLength={2000} />
          <Button type="submit" icon={Send} loading={busy}>Send</Button>
        </form>
      </Card>
    </div>
  );
}
