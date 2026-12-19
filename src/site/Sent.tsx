import { Arrow } from './Arrow';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

type State = 'sending' | 'delivered' | 'slow' | 'failed' | 'none';
const EVERY = 2500, GIVE_UP = 60_000;

/**
 * After an idea is saved: follows its confirmation email and only says "check your email" once the visitor's mail server has really taken it.
 * `mail` is the email to follow, or null when none went out; the idea is safe either way, and the words never say otherwise.
 */
export default function Sent({ id, name, email, mail, refused = false, blank = false, book = false, back = '', idea = '', again }: { id?: string; name: string; email: string; mail: string | null; /** The mail service said this address can't be right. */ refused?: boolean; /** They only asked for a price and wrote nothing about the idea. */ blank?: boolean; /** The form's button said "Book your free consultation": they asked for a talk, not for a price. */ book?: boolean; /** The day Alex is back, while they are away. The confirmation email says the same. */ back?: string; /** What they wrote, for the one line about the idea on /call. */ idea?: string; again: () => void }) {
  const [state, setState] = useState<State>(mail ? 'sending' : refused ? 'failed' : 'none'), who = name.trim().split(/\s+/)[0];
  useEffect(() => {
    if (!mail) return setState(refused ? 'failed' : 'none');
    setState('sending');
    let off = false, timer = 0;
    const start = Date.now();
    const ask = async () => {
      let now = '';
      try { const r = await fetch('/api/lead/status', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: mail }) }); if (r.ok) now = (await r.json()).status; } catch { /* offline for a moment: ask again */ }
      if (off) return;
      if (now === 'delivered' || now === 'failed') return setState(now);
      if (Date.now() - start > GIVE_UP) return setState('slow');
      timer = window.setTimeout(ask, EVERY);
    };
    timer = window.setTimeout(ask, 1200);
    return () => { off = true; clearTimeout(timer); };
  }, [mail, refused]);
  // The form it replaces is much taller, so without this the page would end up somewhere below. The focus was in that form; it moves to the answer.
  const box = useRef<HTMLDivElement>(null), head = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { const r = box.current!.getBoundingClientRect(); if (r.top < 80 || r.bottom > innerHeight) box.current!.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior }); if (!document.activeElement || document.activeElement === document.body) head.current!.focus({ preventScroll: true }); }, []);
  const when = back ? `on ${back}, when we're back` : 'within 24 hours';
  const TEXT: Record<State, [string, JSX.Element]> = {
    sending: [who ? `Got it, ${who}.` : 'Got it.', blank ? <>We're writing to <b>{email}</b> right now. Just reply with a few words about your idea.</> : <>Your idea is in our inbox. We're sending a copy to <b>{email}</b> right now.</>],
    delivered: ['Check your email.', blank ? <>Our email just arrived at <b>{email}</b>. Reply with a few words about your idea, and we'll {book ? `write back ${when} to find a time for your free consultation` : <>send you a price{back && ` ${when}`}</>}. If it's in spam, please tap <b>Not spam</b>.</> : <>A copy just arrived at <b>{email}</b>. If it's in spam, please tap <b>Not spam</b>, so our answer reaches you too. We'll write back {when}.</>],
    slow: [who ? `Got it, ${who}.` : 'Got it.', <>{blank ? 'Your question' : 'Your idea'} is in our inbox, and we'll write back {when}. Our email to <b>{email}</b> is taking longer than usual, so look in spam too.</>],
    failed: ['One thing to check.', <>{blank ? 'Your question' : 'Your idea'} is saved, but our email to <b>{email}</b> didn't arrive. Is the address right?</>],
    none: [who ? `Got it, ${who}.` : 'Got it.', <>{blank ? 'Your question' : 'Your idea'} is in our inbox. Alex reads every one and will write to <b>{email}</b> {when}.</>],
  };
  const [title, text] = TEXT[state];
  return (
    <div ref={box} className={`sent-note is-${state}`} role="status">
      <svg viewBox="0 0 96 72" aria-hidden><rect x="10" y="14" width="76" height="52" rx="7" /><path className="flap" d="m12 18 36 28 36-28" /><g className="seal"><circle cx="80" cy="18" r="14" /><path d={state === 'failed' ? 'M80 10.500v9M80 24.500v.2' : 'm73.500 18.500 4.500 4.500 8.500-9'} /></g></svg>
      <h2 id={id} ref={head} tabIndex={-1} style={{ outline: 'none' }}>{title}</h2><p key={state}>{text}</p>
      {state === 'failed' && <button type="button" className="cta" onClick={again}>Correct the address<Arrow /></button>}
      {/* After any idea: a time for the consultation is one tap away, with their email and idea already in it (site/call.ts). */}
      {state !== 'failed' && <a className="cta to-call" href="/call" onClick={() => { try { if (!sessionStorage.getItem('gerz.call')) sessionStorage.setItem('gerz.call', JSON.stringify({ email, name, idea: idea.replace(/\s+/g, ' ').trim().slice(0, 300) })); } catch { /* storage is off */ } }}>Pick a time for your consultation<Arrow /></a>}
    </div>
  );
}
