import { hold } from './hold';

const GOLD = ['.cta', '.gold', '.pick', '.ib-send', '.send [type=submit]'].map((s) => `${s}:not([aria-disabled=true],.rests)`).join() + ',.row.now .see .now';
/**
 * Every six seconds the light runs over the yellow buttons that are on the screen right now (gold.css). In between nothing moves, so the browser has nothing to keep ready:
 * an endless animation costs a picture in every frame and two layers for each button, also far below the screen. The site and the clients' area start it; pages without a script have `.glows`.
 */
export function shine() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const run = () => {
    if (hold.on || document.hidden) return;
    const now = [...document.querySelectorAll<HTMLElement>(GOLD)].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight && !e.closest('[inert]'); });
    now.forEach((e) => { e.dataset.shine = ''; });
    setTimeout(() => now.forEach((e) => { delete e.dataset.shine; }), 2600);
  };
  setTimeout(() => { run(); setInterval(run, 6000); }, 1400);
}
