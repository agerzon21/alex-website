import { useEffect, useRef, useState } from 'react';
import Logo from '../site/Logo';
import { ApiError, call } from './api';
import { Go, Icon } from './ui';

const AGAIN = 30;
/** No password: an email address, then the six digits sent to it. The words are the same whether the address is known or not. */
export default function SignIn({ expired, email: known, done }: { expired: boolean; email: string; done: () => Promise<void> }) {
  const [email, setEmail] = useState(() => known || new URLSearchParams(location.search).get('email') || ''), [sent, setSent] = useState(false), [code, setCode] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [wait, setWait] = useState(0), [note, setNote] = useState('');
  const box = useRef<HTMLInputElement>(null), mail = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  useEffect(() => { document.title = 'Sign in · gerz.dev'; }, []);

  const ask = async (again = false) => {
    const to = email.trim();
    if (!/^\S+@\S+\.\S{2,}$/.test(to)) { setErr(to ? 'That address looks incomplete. Is there a typo?' : 'Type your email address first.'); return mail.current?.focus(); }
    setBusy(true); setErr(''); setNote('');
    try {
      const r = await call<{ code?: string }>('code', { email: to });
      setSent(true); setCode(''); setWait(AGAIN); if (again) setNote('I sent a new code.');
      // On Alex's own computer, without email, the server hands the code over.
      if (r.code) { setCode(r.code); return enter(r.code); }
    } catch (e) { setErr((e as ApiError).message); } finally { setBusy(false); }
  };
  const enter = async (c: string) => {
    if (c.length < 6) { setErr('The code has six digits.'); return box.current?.focus(); }
    setBusy(true); setErr('');
    try { await call('sign-in', { email: email.trim(), code: c }); await done(); } catch (e) { setErr((e as ApiError).status === 401 ? "That code isn't right, or it has run out. Try once more, or get a new one." : (e as ApiError).message); setCode(''); requestAnimationFrame(() => box.current?.focus()); } finally { setBusy(false); }
  };
  useEffect(() => { if (sent) box.current?.focus(); }, [sent]);

  return (
    <div className="sign">
      <header className="hello"><a className="logo" href="/" aria-label="gerz.dev"><Logo /></a><p>Your project,<br />all in one place.</p><span>See how it's going, try what's ready, and ask for changes.</span></header>
      <main><div className="in" key={String(sent)}>
        {!sent ? <form noValidate onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <h1>{expired ? 'Please sign in again' : 'Sign in'}</h1>
          <p>{expired ? 'You were away for a while. Anything you were typing is still here.' : "I'll email you a code. There is no password to remember."}</p>
          <label htmlFor="email">Your email</label>
          <input ref={mail} id="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" spellCheck={false} placeholder="you@example.com" value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); }} aria-invalid={!!err} aria-describedby="sign-err" autoFocus />
          <p className="err" id="sign-err" role="alert">{err}</p>
          <Go type="submit" busy={busy}>Send me a code</Go>
          <p className="fine">Not a client yet? <a href="/#start">Tell me your idea</a></p>
        </form> : <form noValidate onSubmit={(e) => { e.preventDefault(); enter(code); }}>
          <button type="button" className="back" onClick={() => { setSent(false); setErr(''); setCode(''); }}><Icon n="back" />Use another address</button>
          <h1>Check your email</h1>
          <p id="code-help">A six-digit code is on its way to <b>{email.trim()}</b>, if that's the address I know you by.</p>
          <label htmlFor="code">Your code</label>
          <div className="code"><input ref={box} id="code" inputMode="numeric" autoComplete="one-time-code" value={code} aria-describedby="code-help code-err" aria-invalid={!!err} readOnly={busy}
            onChange={(e) => { const c = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(c); setErr(''); if (c.length === 6 && c !== code) enter(c); }} />
            <div aria-hidden>{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} className={i === Math.min(code.length, 5) ? 'on' : ''}>{code[i] ?? ''}</i>)}</div></div>
          <p className="err" id="code-err" role="alert">{err}</p>
          <Go type="submit" busy={busy}>Sign in</Go>
          <div className="spam"><p><b>Nothing there?</b> It can take a minute. Please look in your spam folder too.</p>
            {wait ? <p>You can get a new code in {wait} s.</p> : <button type="button" className="link" onClick={() => ask(true)}>Send a new code</button>}<p className="ok" role="status">{note}</p></div>
        </form>}
      </div><p className="fine foot">Trouble signing in? Write to <a href="mailto:alex@gerz.dev">alex@gerz.dev</a></p></main>
    </div>
  );
}
