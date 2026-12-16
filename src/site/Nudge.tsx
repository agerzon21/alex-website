import { useEffect, useRef, useState, type FormEvent } from 'react';
import { EMAIL } from './projects';
import Sent from './Sent';
import { typing, visitId } from './track';

const KEY = 'gerz.n', DAY = 86_400_000;
const rest = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; } };
/** Not again for this many days. */
const quiet = (days: number) => { try { localStorage.setItem(KEY, String(Date.now() + days * DAY)); } catch { /* storage is off */ } };

/**
 * A small card in the corner for people who look around but don't write: once, never over the page, never in the way of leaving.
 * It comes when the mouse leaves towards the tabs, or when a visitor has been here for a while and then stops moving.
 * It stays away from anyone who has a project open, has started the form or has the form in view.
 * In automated browsers it only shows with ?nudge in the address.
 */
export default function Nudge({ busy }: { busy: boolean }) {
  const [show, setShow] = useState(false), [idea, setIdea] = useState(''), [email, setEmail] = useState(''), [trap, setTrap] = useState(''), [state, setState] = useState<'' | 'busy' | 'done'>(''), [fail, setFail] = useState(false), [mail, setMail] = useState<string | null>(null), [refused, setRefused] = useState(false);
  const off = useRef(busy), opened = useRef(Date.now()), over = useRef(false);
  off.current = busy;
  useEffect(() => {
    const asked = new URLSearchParams(location.search).has('nudge'), fast = asked ? 0.1 : 1;
    if ((navigator.webdriver && !asked) || (rest() > Date.now() && !asked)) return;
    const coarse = matchMedia('(pointer: coarse)').matches;
    let here = 0, still = 0, formSeen = false;
    const form = document.getElementById('start'), io = new IntersectionObserver((es) => { formSeen = es[es.length - 1].isIntersecting; }, { threshold: 0.15 });
    if (form) io.observe(form);
    const free = () => !over.current && !off.current && !formSeen && !document.hidden && !(document.getElementById('idea') as HTMLTextAreaElement | null)?.value && !document.activeElement?.matches('input, textarea');
    const come = () => { if (!free()) return; over.current = true; quiet(7); setShow(true); };
    const moved = () => { still = 0; };
    const left = (e: MouseEvent) => { if (!e.relatedTarget && e.clientY <= 0 && here >= 20 * fast) come(); };
    const tick = setInterval(() => { if (document.hidden) return; here++; still++; if (here >= (coarse ? 45 : 60) * fast && still >= (coarse ? 7 : 12) * fast) come(); }, 1000);
    const kinds = ['pointermove', 'pointerdown', 'scroll', 'keydown', 'wheel', 'touchmove'];
    kinds.forEach((k) => addEventListener(k, moved, { passive: true })); document.addEventListener('mouseout', left);
    return () => { clearInterval(tick); io.disconnect(); kinds.forEach((k) => removeEventListener(k, moved)); document.removeEventListener('mouseout', left); };
  }, []);
  const close = () => { quiet(state === 'done' ? 365 : 30); setShow(false); };
  useEffect(() => {
    if (!show) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { quiet(30); setShow(false); } };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [show]);
  const send = async (e: FormEvent) => {
    e.preventDefault(); if (state === 'busy') return; setState('busy'); setFail(false);
    try {
      const r = await fetch('/api/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: email.split('@')[0], email, idea: idea.trim(), source: 'card', website: trap, took: Date.now() - opened.current, visit: visitId() }) });
      if (!r.ok) throw new Error();
      const got = await r.json().catch(() => ({})); setMail(got.mail ?? null); setRefused(!!got.refused); setState('done'); quiet(365);
    } catch { setState(''); setFail(true); }
  };
  if (!show || busy) return null;
  return (
    <aside className="nudge" aria-labelledby="nudge-h">
      <button className="nudge-x" onClick={close} aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden><path d="m6 6 12 12M18 6 6 18" /></svg></button>
      {state === 'done' ? <Sent id="nudge-h" name="" email={email} mail={mail} refused={refused} blank={!idea.trim()} again={() => { setState(''); setMail(null); }} /> : <form onSubmit={send} onFocus={typing}>
        <h2 id="nudge-h">What would yours cost?</h2>
        <p>Tell me in a few words. I'll write back with a price, or a question or two. It's free.</p>
        <input aria-label="Your idea in a few words, optional" placeholder="An online shop for my bakery" value={idea} onChange={(e) => setIdea(e.target.value)} maxLength={500} />
        <input type="email" aria-label="Your email" placeholder="Your email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} />
        <input className="trap" tabIndex={-1} autoComplete="off" aria-hidden value={trap} onChange={(e) => setTrap(e.target.value)} name="website" />
        <button className="cta" type="submit" disabled={state === 'busy'}>{state === 'busy' ? 'Sending' : 'Ask for my price'}<svg viewBox="0 0 24 24" aria-hidden><path d="M4 12h15M13 6l6 6-6 6" /></svg></button>
        {fail ? <small role="alert">That didn't go through. <a href={`mailto:${EMAIL}?subject=${encodeURIComponent('What would my idea cost?')}&body=${encodeURIComponent(idea)}`}>Send it as an email instead</a>.</small> : <small>One answer, no newsletter. <a href="/privacy">Privacy</a></small>}
      </form>}
    </aside>
  );
}
