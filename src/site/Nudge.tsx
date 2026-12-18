import { useEffect, useRef, useState } from 'react';
import Quick from './Quick';
import { dropDraft, hasDraft } from './send';

const SLOT = 'gerz.card', KEY = 'gerz.n', DAY = 86_400_000;
const rest = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; } };
/** Not again for this many days. */
const quiet = (days: number) => { try { localStorage.setItem(KEY, String(Date.now() + days * DAY)); } catch { /* storage is off */ } };

/**
 * A small card in the corner for people who look around but don't write: once, never over the page, never in the way of leaving.
 * It comes when the mouse leaves towards the tabs, or when a visitor has been here for a while and then stops moving.
 * It stays away from anyone who has a project open, has started the form or has the form in view. If they come to the form later, it makes room, unless they are writing in it.
 * In automated browsers it only shows with ?nudge in the address.
 */
export default function Nudge({ busy }: { busy: boolean }) {
  const [show, setShow] = useState(false), [sent, setSent] = useState(false), [near, setNear] = useState(false);
  const off = useRef(busy), over = useRef(false), card = useRef<HTMLElement>(null);
  off.current = busy;
  const forms = useRef(new Set<Element>());
  useEffect(() => {
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting) forms.current.add(e.target); else forms.current.delete(e.target); });
      setNear(forms.current.size > 0 && !card.current?.contains(document.activeElement));
    }, { threshold: 0.15 });
    document.querySelectorAll('#start, .quick').forEach((f) => io.observe(f));
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const asked = new URLSearchParams(location.search).has('nudge'), fast = asked ? 0.1 : 1;
    if (navigator.webdriver && !asked) return;
    // They had begun to write in it before the page was loaded again.
    if (hasDraft(SLOT)) { over.current = true; return setShow(true); }
    if (rest() > Date.now() && !asked) return;
    const coarse = matchMedia('(pointer: coarse)').matches;
    let here = 0, still = 0;
    const free = () => !over.current && !off.current && !forms.current.size && !document.hidden && !(document.getElementById('idea') as HTMLTextAreaElement | null)?.value && !document.querySelector('.quick .sent-note') && ![...document.querySelectorAll<HTMLInputElement>('.quick input')].some((i) => i.value) && !document.activeElement?.matches('input, textarea');
    const come = () => { if (!free()) return; over.current = true; quiet(7); setShow(true); };
    const moved = () => { still = 0; };
    const left = (e: MouseEvent) => { if (!e.relatedTarget && e.clientY <= 0 && here >= 20 * fast) come(); };
    const tick = setInterval(() => { if (document.hidden) return; here++; still++; if (here >= (coarse ? 45 : 60) * fast && still >= (coarse ? 7 : 12) * fast) come(); }, 1000);
    const kinds = ['pointermove', 'pointerdown', 'scroll', 'keydown', 'wheel', 'touchmove'];
    kinds.forEach((k) => addEventListener(k, moved, { passive: true })); document.addEventListener('mouseout', left);
    return () => { clearInterval(tick); kinds.forEach((k) => removeEventListener(k, moved)); document.removeEventListener('mouseout', left); };
  }, []);
  const close = () => { quiet(sent ? 365 : 30); dropDraft(SLOT); setShow(false); };
  useEffect(() => {
    if (!show) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !off.current) { quiet(30); dropDraft(SLOT); setShow(false); } };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [show]);
  if (!show) return null;
  return (
    <aside ref={card} className="nudge" hidden={busy || near} aria-labelledby="nudge-h">
      <button className="nudge-x" onClick={close} aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden><path d="m6 6 12 12M18 6 6 18" /></svg></button>
      <Quick id="nudge-h" slot={SLOT} example="An online shop for my bakery" small={<>One answer, no newsletter. <a href="/privacy">Privacy</a></>} onSent={() => { quiet(365); setSent(true); }}>
        <h2 id="nudge-h">What would yours cost?</h2>
        <p>Tell us in a few words. We'll write back with a price, or a question or two. The consultation is free.</p>
      </Quick>
    </aside>
  );
}
