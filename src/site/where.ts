import { inState, isState } from '../shared/states';

/**
 * A few lines name the visitor's US state (src/shared/states.ts). Each is drawn with its usual words, for everybody and for Google, and carries the other
 * version in `data-where`, with `{in}` where the state goes. After the page is up it asks the server once (server/where.ts). With a state, each line changes
 * only while it is below the screen, so nothing that is being read moves. Without one, or when anything fails, nothing changes.
 */
let asked: Promise<string | null> | undefined;
const ask = () => asked ??= fetch('/api/where', { credentials: 'omit', cache: 'no-store' })
  .then((r) => (r.ok ? r.json() : null)).then((j) => (isState(j?.state) ? j.state as string : null)).catch(() => null);

/** Only a line of plain words: its own text changes, so React keeps the node it drew. */
const swap = (el: HTMLElement, words: string) => { const t = el.firstChild; if (t && t === el.lastChild && t.nodeType === Node.TEXT_NODE) t.nodeValue = words; };

export function where(root: ParentNode = document) {
  try {
    const spots = [...root.querySelectorAll<HTMLElement>('[data-where]')];
    if (!spots.length || typeof IntersectionObserver === 'undefined') return;
    ask().then((state) => {
      if (!state) return;
      const io = new IntersectionObserver((es) => es.forEach((e) => {
        // Below the screen: the change can't push anything that is in view.
        if (e.isIntersecting || e.boundingClientRect.top < (e.rootBounds?.bottom ?? innerHeight)) return;
        const el = e.target as HTMLElement; io.unobserve(el); swap(el, inState(el.dataset.where!, state));
      }));
      spots.forEach((el) => io.observe(el));
    });
  } catch { /* the usual words stay */ }
}
