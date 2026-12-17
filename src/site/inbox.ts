import { hold, holdName } from './hold';

type Step = 'in' | 'write' | 'ready' | 'sent' | 'done';
/** How long each part takes, in milliseconds. The motion itself is in inbox.css. */
const LAST: Record<Step, number> = { in: 3000, write: 2900, ready: 1900, sent: 1250, done: 9000 };

/**
 * Plays the inbox in OneInbox.tsx: the messages arrive, the assistant writes, "Send" is pressed, until all are answered. Then from the start.
 * Whoever taps a message or "Send" becomes the owner: from then on nothing is sent until they press it. With the mouse or the Tab key on the card it waits for them too.
 * It only runs while it is on the screen. With the pause button or reduced motion it stands still, and still does what is tapped. Returns how to stop it.
 */
export function live(root: HTMLElement) {
  const one = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!, all = (s: string) => [...root.querySelectorAll<HTMLElement>(s)];
  const rows = all('li'), texts = all('.ib-text p:not(.ib-done)'), card = one('.ib-card'), send = one('.ib-send'), pause = one('.ib-pause'), count = one('.ib-count'), said = one('[role=status]'), names = rows.map((r) => r.querySelector('b')!.textContent);
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), off = new AbortController(), on = { signal: off.signal };
  let step: Step = 'ready', at = 0, begun = false, seen = false, enough = false, mine = false, over = false, focus = false, near = false, asked = false, timer = 0, left = 0, since = 0;

  const still = () => calm.matches || hold.on, runs = () => seen && begun && (asked || !still());
  /** The time left in this step stands still together with the motion. */
  const tick = () => {
    if (timer) { clearTimeout(timer); timer = 0; left -= performance.now() - since; }
    root.classList.toggle('ib-rest', !runs());
    root.classList.toggle('ib-auto', !mine && !near);
    if (!runs() || ((step === 'ready' || step === 'done') && (mine || near))) return;
    since = performance.now(); timer = window.setTimeout(() => { timer = 0; next(); }, Math.max(0, left));
  };
  const go = (to: Step, n = at) => {
    clearTimeout(timer); timer = 0; at = n; step = to; left = calm.matches && to === 'sent' ? 700 : LAST[to]; root.dataset.step = to;
    if (to === 'in') rows.forEach((r) => r.removeAttribute('data-done')); else if (to === 'write') rows[n].removeAttribute('data-done'); else if (to === 'sent') rows[n].setAttribute('data-done', '');
    [rows, texts].forEach((l) => l.forEach((e, i) => e.toggleAttribute('data-on', i === n && to !== 'in' && to !== 'done')));
    const open = rows.filter((r) => !r.hasAttribute('data-done')).length;
    count.textContent = open ? `${open} new` : 'All answered';
    send.setAttribute('aria-disabled', String(to !== 'ready')); send.setAttribute('aria-label', `Send the answer to ${names[n]}`);
    // Asked for while everything else stands still: it goes on until there is something to press again.
    if (to === 'ready' || to === 'done') asked = false;
    tick();
  };
  const write = (n: number) => go(calm.matches ? 'ready' : 'write', n);
  const next = () => {
    if (step === 'in') return write(0);
    if (step === 'write') return go('ready');
    if (step === 'ready') return go('sent');
    if (step === 'done') return go('in', 0);
    const rest = [1, 2].map((k) => (at + k) % rows.length).find((i) => !rows[i].hasAttribute('data-done'));
    if (rest === undefined) go('done'); else write(rest);
  };

  rows.forEach((r, i) => r.firstElementChild!.addEventListener('click', () => { mine = asked = begun = true; write(i); }, on));
  send.addEventListener('click', () => { if (step !== 'ready') return; mine = asked = begun = true; said.textContent = `Sent to ${names[at]}.`; go('sent'); }, on);
  one('.ib-again').addEventListener('click', () => { mine = false; asked = begun = true; go(calm.matches ? 'ready' : 'in', 0); if (calm.matches) rows.forEach((r) => r.removeAttribute('data-done')); }, on);
  const here = () => { const now = over || focus; if (now === near) return; near = now; if (step === 'ready' || step === 'done') left = LAST[step]; tick(); };
  for (const k of ['pointerenter', 'pointerleave'] as const) card.addEventListener(k, (e) => { over = k === 'pointerenter' && e.pointerType === 'mouse'; here(); }, on);
  for (const k of ['focusin', 'focusout'] as const) card.addEventListener(k, (e) => { focus = k === 'focusin' && (e.target as Element).matches(':focus-visible'); here(); }, on);
  pause.addEventListener('click', () => hold.turn(), on);
  // A third of the card has to show, or half a screen of it, before the first message comes. Until then the inbox waits empty, unless nothing may move.
  const start = () => { if (!begun && !still()) { begun = enough; if (begun || step !== 'in') return go('in', 0); } tick(); };
  const quiet = hold.listen(() => { pause.setAttribute('aria-label', holdName(hold.on)); if (hold.on) asked = false; start(); });
  pause.setAttribute('aria-label', holdName(hold.on));
  const io = new IntersectionObserver((es) => {
    const e = es[es.length - 1]; seen = e.isIntersecting; enough = e.intersectionRatio > 0.3 || e.intersectionRect.height > innerHeight / 2;
    if (!seen) mine = false;
    start();
  }, { threshold: [0, 0.1, 0.2, 0.31] });
  io.observe(card);
  return () => { off.abort(); quiet(); io.disconnect(); clearTimeout(timer); };
}
