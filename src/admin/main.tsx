import React, { useCallback, useEffect, useState, type FormEvent } from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import './admin.css';
import { api, ApiError } from './api';
import Inbox from './Inbox';
import Money from './Money';
import { Assistant, Clients, Visitors } from './Rest';

type Any = any;
const TABS = [['inbox', 'Inbox'], ['clients', 'Clients'], ['visitors', 'Visitors'], ['money', 'Money'], ['assistant', 'Assistant']] as const;

function SignIn({ done }: { done: () => void }) {
  const [email, setEmail] = useState(''), [code, setCode] = useState(''), [asked, setAsked] = useState(false), [fail, setFail] = useState(''), [busy, setBusy] = useState(false);
  const go = async (e: FormEvent) => { e.preventDefault(); setBusy(true); setFail(''); try { if (asked) { await api('sign-in', { code }); done(); } else { const r = await api('sign-in/code', { email }); if (r.code) setCode(r.code); setAsked(true); } } catch (x) { setFail((x as Error).message); } setBusy(false); };
  return (
    <main className="signin"><form onSubmit={go}><h1>gerz.dev</h1>
      {asked ? <><label htmlFor="code">If {email} may sign in here, six digits are on their way</label><input id="code" key="code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} required /><p className="soft">Nothing after a minute? Look in spam.</p></> : <><label htmlFor="email">Your email</label><input id="email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} required /></>}
      {fail && <p className="warn" role="alert">{fail}</p>}
      <button className="go" disabled={busy}>{asked ? 'Sign in' : 'Send me a code'}</button>{asked && <button type="button" className="link" onClick={() => { setAsked(false); setCode(''); setFail(''); }}>Use another email</button>}
    </form></main>
  );
}

function App() {
  const [me, setMe] = useState<Any>(undefined), [tab, setTab] = useState<string>('inbox'), [unread, setUnread] = useState(0), [note, setNote] = useState<Any>(null), [fail, setFail] = useState('');
  const check = useCallback(() => api('admin/me').then((m) => { setMe(m); setFail(''); try { localStorage.setItem('gerz.me', '1'); } catch { /* private mode */ } }, (e) => { if (e instanceof ApiError && e.status === 401) setMe(null); else setFail(e.message); }), []);
  useEffect(() => { check(); }, [check]);
  useEffect(() => { document.title = `${unread ? `(${unread}) ` : ''}Admin · gerz.dev`; }, [unread]);
  useEffect(() => { const on = () => { if (location.hash) setTab('inbox'); }; addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  useEffect(() => { if (!note || note.lessons?.length) return; const t = setTimeout(() => setNote(null), 3000); return () => clearTimeout(t); }, [note]);
  if (me === undefined) return <main className="page"><p className={fail ? 'warn' : 'soft'}>{fail || 'Loading…'}</p></main>;
  if (me === null) return <SignIn done={check} />;
  const answer = async (l: Any, status: string) => { await api(`admin/knowledge/${l.id}`, { status }); setNote((n: Any) => { const rest = n.lessons.filter((x: Any) => x.id !== l.id); return rest.length ? { ...n, lessons: rest } : null; }); };
  return (
    <>
      <nav className="top"><a href="/" className="home">gerz.dev</a><div>{TABS.map(([k, l]) => <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>{l}{k === 'inbox' && unread > 0 && <b>{unread}</b>}</button>)}</div><i aria-hidden /></nav>
      {tab === 'inbox' && <Inbox ready={me} unread={setUnread} say={setNote} />}
      {tab === 'money' && <Money />}{tab === 'clients' && <Clients />}{tab === 'visitors' && <Visitors />}
      {tab === 'assistant' && <Assistant signOut={() => api('admin/sign-out', {}).then(() => setMe(null))} />}
      {note && <div className="toast" role="status"><p>{note.text}{note.lessons?.length ? ' The assistant learned from your edit:' : ''}{note.lessons?.length > 0 && <button className="later" onClick={() => setNote(null)}>Later</button>}</p>{note.lessons?.map((l: Any) => <div key={l.id}><span>{l.text}</span>{l.status === 'proposed' ? <><button onClick={() => answer(l, 'active')}>True</button><button onClick={() => answer(l, 'off')}>Not true</button></> : <><button onClick={() => answer(l, 'active')}>Keep</button><button onClick={() => answer(l, 'off')}>Forget it</button></>}</div>)}</div>}
    </>
  );
}
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
