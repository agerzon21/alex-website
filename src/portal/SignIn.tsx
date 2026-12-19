import { useEffect, useRef, useState } from 'react';
import Logo from '../site/Logo';
import { ApiError, call, recall, remember } from './api';
import { Go, Icon } from './ui';

const AGAIN = 30, TEN = 600_000;
/** What an email's button was about, so the page they land on says the same. */
const FOR: Record<string, string> = { checkin: 'Your check-in', proposal: 'Read your proposal', yours: 'See what is ready', changes: 'See your change', messages: 'Read our answer', payments: 'See your payments' };
/** From the Help page of a client's own admin ('#changes/new'): they come to write, not to read. */
const NEW: Record<string, string> = { changes: 'Ask for a change', messages: 'Write to us' };
const heading = () => { const [page = '', id] = location.hash.slice(1).split('/'); return (id === 'new' ? NEW[page] : FOR[page]) ?? 'Sign in'; };
/** Opening the mail app and coming back must not start over: for as long as a code works, this page remembers where the sign-in was. */
const asked = () => { const [to, at] = recall('asked').split('|'); return to && Date.now() - Number(at) < TEN ? to : ''; }, LONG = 12;
/** No password: an email address, then the six digits sent to it. When too many were asked for, the last email has a longer code instead (server/door.ts). The words are the same whether the address is known or not. */
export default function SignIn({ expired, email: known, done }: { expired: boolean; email: string; done: () => Promise<void> }) {
  const [email, setEmail] = useState(() => known || asked() || new URLSearchParams(location.search).get('email') || recall('known').replace(/^[^@]*$/, '')), [sent, setSent] = useState(() => !!asked()), [code, setCode] = useState(''), [long, setLong] = useState(() => recall('asked').endsWith('|long'));
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [wait, setWait] = useState(0), [note, setNote] = useState('');
  const box = useRef<HTMLInputElement>(null), mail = useRef<HTMLInputElement>(null), form = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  useEffect(() => { document.title = 'Sign in · gerz.dev'; }, []);

  const ask = async (again = false) => {
    const to = email.trim();
    if (!/^\S+@\S+\.\S{2,}$/.test(to)) { setErr(to ? 'That address looks incomplete. Is there a typo?' : 'Type your email address first.'); return mail.current?.focus(); }
    setBusy(true); setErr(''); setNote('');
    try {
      const r = await call<{ code?: string; long?: boolean }>('code', { email: to });
      setSent(true); remember('asked', `${to}|${Date.now()}${r.long ? '|long' : ''}`); setLong(!!r.long); setCode(''); setWait(AGAIN); if (again) setNote(r.long ? 'The code in our last email still works. Only if it is older than two hours, a new one is on its way.' : 'We sent a new code.');
      // On Alex's own computer, without email, the server hands the code over.
      if (r.code) { setCode(r.code); if (!r.long) return enter(r.code); }
    } catch (e) { setErr((e as ApiError).message); } finally { setBusy(false); }
  };
  const enter = async (c: string) => {
    if (long ? c.replace(/[^A-Z0-9]/g, '').length !== LONG : c.length < 6) { setErr(long ? `The code has ${LONG} letters and digits.` : 'The code has six digits.'); return box.current?.focus(); }
    setBusy(true); setErr('');
    try { await call('sign-in', { email: email.trim(), code: c }); remember('asked', ''); scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); await done(); } catch (e) { setErr((e as ApiError).status === 401 ? "That code isn't right, or it has run out. Try once more, or get a new one." : (e as ApiError).message); setCode(''); requestAnimationFrame(() => box.current?.focus()); } finally { setBusy(false); }
  };
  useEffect(() => { if (sent) box.current?.focus(); }, [sent, long]);
  // iPhones only bring the cursor above the keyboard, and half of the six boxes stay below its edge. The field and its button move up together, as far as the line above them stays.
  useEffect(() => {
    const v = window.visualViewport; if (!v) return;
    const zoom = v.scale; // Safari's "bigger text" counts as zoom too.
    const show = () => {
      const f = form.current!, top = v.pageTop - scrollY;
      if (innerHeight - v.height * v.scale / zoom < 120 || !f.contains(document.activeElement)) return;
      const by = Math.min(f.querySelector('.go')!.getBoundingClientRect().bottom + 16 - top - v.height, f.querySelector('label')!.getBoundingClientRect().top - 12 - top);
      if (by > 0) scrollBy({ top: by, behavior: 'instant' as ScrollBehavior });
    };
    const t = setTimeout(show, 500);
    v.addEventListener('resize', show);
    return () => { clearTimeout(t); v.removeEventListener('resize', show); };
  }, [sent]);

  return (
    <div className="sign">
      <header className="hello"><a className="logo" href="/" aria-label="gerz.dev"><Logo /></a><p>Your project,<br />all in one place.</p><span>See how it's going, try what's ready, and ask for changes.</span></header>
      <main><div className="in" key={String(sent)} ref={form}>
        {!sent ? <form noValidate onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <h1>{expired ? 'Please sign in again' : heading()}</h1>
          <p>{expired ? 'You were away for a while. Anything you were typing is still here.' : "Type the email address we write to you at. We'll send a code there, so there is no password."}</p>
          <label htmlFor="email">Your email</label>
          <input ref={mail} id="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} placeholder="you@example.com" value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); }} aria-invalid={!!err} aria-describedby="sign-err" autoFocus />
          <p className="err" id="sign-err" role="alert">{err}</p>
          <Go type="submit" busy={busy}>Send me a code</Go>
          <p className="fine">Not a client yet? <a href="/#start">Tell us your idea</a></p>
        </form> : <form noValidate onSubmit={(e) => { e.preventDefault(); enter(code); }}>
          <button type="button" className="back" onClick={() => { remember('asked', ''); setSent(false); setLong(false); setErr(''); setCode(''); }}><Icon n="back" />Use another address</button>
          <h1>Check your email</h1>
          <p id="code-help">{long ? <>If we know <b>{email.trim()}</b>, our last email there has a longer code, with letters. It works once, for two hours.</> : <>If we know <b>{email.trim()}</b>, a code with six digits is on its way there.</>}</p>
          <label htmlFor={long ? 'code-long' : 'code'}>Your code</label>
          {long ? <input ref={box} id="code-long" autoComplete="one-time-code" autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={20} value={code} aria-describedby="code-help code-err" aria-invalid={!!err} readOnly={busy}
            onChange={(e) => { const c = e.target.value.toUpperCase(); setCode(c); setErr(''); if (c.replace(/[^A-Z0-9]/g, '').length === LONG) enter(c); }} /> :
          <div className="code"><input ref={box} id="code" inputMode="numeric" autoComplete="one-time-code" value={code} aria-describedby="code-help code-err" aria-invalid={!!err} readOnly={busy}
            onChange={(e) => { const c = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(c); setErr(''); if (c.length === 6 && c !== code) enter(c); }} />
            <div aria-hidden>{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={i === Math.min(code.length, 5) ? 'on' : ''}>{code[i] ?? ''}</i>)}</div></div>}
          <p className="err" id="code-err" role="alert">{err}</p>
          <Go type="submit" busy={busy}>Sign in</Go>
          <div className="spam"><p><b>Nothing after a minute?</b> Look in your spam folder. And check the address: it has to be the one we write to you at.</p>
            {wait ? <p>You can get a new code in {wait} s.</p> : <button type="button" className="link" onClick={() => ask(true)}>Send a new code</button>}<button type="button" className="link" onClick={() => { setLong(!long); setCode(''); setErr(''); }}>{long ? 'I have six digits' : 'I have a longer code'}</button><p className="ok" role="status">{note}</p></div>
        </form>}
      </div><p className="fine foot">Trouble signing in? Write to <a href="mailto:alex@gerz.dev">alex@gerz.dev</a></p></main>
    </div>
  );
}
