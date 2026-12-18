import { hold } from './hold';

/** The badge: the logo's g on the dark of the icon (public/icon.svg), with the seven colors. */
const G = '<svg viewBox="0 0 100 100" width="46" height="46" aria-hidden="true"><circle cx="50" cy="50" r="48.5" fill="#0b0e17" stroke="#fff" stroke-opacity=".28" stroke-width="3"/><g transform="translate(50 50) scale(.86) translate(-47 -52.5)"><g transform="translate(-11 0)" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="46" cy="42" r="18"/><path d="M64 24v43c0 11-8 18-18 18-7 0-13-3-16-8"/></g>'
  + [['#f39a1d', 20, 10.83], ['#6f9a3e', 30.58, 10.83], ['#5a50d0', 41.16, 7.15], ['#12909d', 48.06, 7.15], ['#8a5cf6', 54.96, 3.93], ['#58b82c', 58.64, 3.93], ['#1b84dd', 62.32, 3.93]].map(([c, y, h]) => `<rect x="71" y="${y}" width="6" height="${h}" fill="${c}"/>`).join('') + '</g></svg>';
/** How far the finger goes before letting go loads the page again. */
const POINT = 120;
/** A little resistance: the badge follows the finger less and less, and stops below the header. */
const band = (d: number) => 220 * (1 - Math.exp(-1.4 * d / 220)), REST = band(POINT);

/**
 * Pulled down at the very top of the page, the g comes down and turns; let go past the point, it spins and the page loads again (touch screens only).
 * Nothing else changes: the page doesn't move, and anything that scrolls or drags by itself, an open project or card, a field with the keyboard, zoom and selected text keep the browser's ways.
 * Words in a field are never lost: then the g comes, but it doesn't load. Chrome's own pull stays away (overscroll-behavior); Safari's gives way where ours runs, because the page takes the finger (preventDefault).
 * A page can say more (the admin, src/admin/unsaved.ts): which words are not saved yet, which uploads are still on their way, and how to tell. Then it says why it didn't load,
 * a second pull right after loads all the same, and while something uploads the g keeps turning and the page loads once it is done.
 */
export interface Pull {
  /** Words that a reload would lose. Without it, any field with words in it. */
  unsaved?: () => boolean;
  /** Null when nothing uploads; otherwise it settles once everything did, true when all of it arrived. */
  uploads?: () => Promise<boolean> | null;
  /** A short note for whoever pulled. */
  say?: (text: string) => void;
}
const TYPED = "Not reloaded: something you typed isn't saved yet. Pull again to reload anyway.", AGAIN = 10_000;
export function pull(ask: Pull = {}) {
  if (!navigator.maxTouchPoints) return;
  const less = matchMedia('(prefers-reduced-motion: reduce)'), calm = () => hold.on || less.matches;
  let at: { x: number; y: number; t: number; on: boolean; words: boolean; d: number } | null = null, badge: HTMLElement | null = null, going = false, armed = false, tall = 0, wide = 0, told = -Infinity, turning: Animation | null = null;
  /** The keyboard is open: the visible part is much shorter than the page's window, or than it has been at this width. A field focused by the page alone (the sign-in) may have none yet. */
  const keys = () => {
    const v = window.visualViewport;
    if (!v) return true;
    if (v.width !== wide) { wide = v.width; tall = 0; }
    tall = Math.max(tall, v.height);
    return v.height < Math.max(tall, innerHeight) - 120;
  };

  /** Somewhere a finger already means something else. */
  const busy = (el: Element | null) => {
    if (document.querySelector('[aria-modal=true],dialog[open]') || (window.visualViewport?.scale ?? 1) > 1.01 || !getSelection()?.isCollapsed) return true;
    try { if (document.querySelector(':popover-open')) return true; } catch { /* older browsers have no popovers */ }
    const f = document.activeElement;
    if (keys() && f instanceof HTMLElement && f.matches('input,textarea,select,[contenteditable]')) return true;
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      if (e.matches('[data-held],.log-chart,.drag,[contenteditable]')) return true;
      if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return true;
    }
    return false;
  };
  const typed = ask.unsaved ?? (() => [...document.querySelectorAll<HTMLInputElement>('textarea,input')].some((f) => !f.disabled && !f.readOnly && /^(text|textarea|email|tel|search|url|number)$/.test(f.type) && f.value.trim() !== ''));
  const draw = (y: number, turn: number, o: number, ease = '') => {
    if (!badge) {
      badge = document.createElement('div');
      badge.setAttribute('aria-hidden', 'true');
      badge.style.cssText = 'position:fixed;z-index:2147483647;left:50%;top:calc(env(safe-area-inset-top) - 54px);width:46px;height:46px;margin-left:-23px;border-radius:50%;box-shadow:0 6px 18px rgba(4,6,14,.35);pointer-events:none;forced-color-adjust:none;will-change:transform,opacity';
      badge.innerHTML = G;
      document.body.append(badge);
    }
    // With less motion it only fades in, in its place.
    const c = calm();
    badge.style.transition = ease;
    badge.style.transform = `translate3d(0,${c ? REST : y}px,0) scale(${c ? 1 : 0.7 + 0.3 * Math.min(1, y / REST)})`;
    badge.style.opacity = String(o);
    badge.firstElementChild!.setAttribute('style', c ? '' : `transform:rotate(${turn}deg)`);
  };
  const back = () => {
    if (!badge) return;
    badge.style.transition = 'transform .3s cubic-bezier(.2,.8,.2,1),opacity .3s';
    if (!calm()) badge.style.transform = 'translate3d(0,0,0) scale(.7)';
    badge.style.opacity = '0';
  };
  const spin = (turn: number) => {
    going = true;
    draw(REST, turn, 1, 'transform .2s cubic-bezier(.2,.8,.2,1)');
    if (!calm()) turning = badge!.firstElementChild!.animate([{ transform: `rotate(${turn}deg)` }, { transform: `rotate(${turn + 360}deg)` }], { duration: 650, iterations: Infinity });
  };
  const go = (turn: number) => { spin(turn); setTimeout(() => location.reload(), calm() ? 200 : 600); };
  /** Let go past the point. Words not saved: a note, and the next pull loads anyway. An upload: the g turns until it is done, then the page loads, unless it failed (its note stays) or words came meanwhile. */
  const pulled = (turn: number, words: boolean, now: number) => {
    const sure = !!ask.say && now - told < AGAIN;
    if (words && !sure) { if (ask.say) { told = now; ask.say(TYPED); } back(); return; }
    const wait = ask.uploads?.();
    if (!wait) { go(turn); return; }
    spin(turn); ask.say?.('Still uploading. It reloads once that is done.');
    wait.then((fine) => {
      if (fine && (sure || !typed())) { location.reload(); return; }
      turning?.cancel(); turning = null; going = false; back();
      if (fine) { told = performance.now(); ask.say?.(TYPED); }
    });
  };

  addEventListener('touchstart', (e) => {
    at = null;
    const t = e.touches[0];
    // Near the sides the phone goes back and forward.
    if (going || e.touches.length > 1 || Math.abs(scrollY) > 0.5 || t.clientX < 24 || t.clientX > innerWidth - 24 || busy(e.target as Element)) return;
    at = { x: t.clientX, y: t.clientY, t: e.timeStamp, on: false, words: false, d: 0 };
  }, { passive: true });
  /** Only a page at its very top waits for this answer; everywhere else scrolling never asks. */
  const move = (e: TouchEvent) => {
    if (!at) return;
    const t = e.touches[0], dx = t.clientX - at.x, dy = t.clientY - at.y;
    if (e.touches.length > 1) { at = null; back(); return; }
    if (!at.on) {
      // Down first, more than sideways, not after a long press (that selects text), and before the browser has begun anything of its own.
      if (dy <= Math.abs(dx) || e.timeStamp - at.t > 500 || !e.cancelable) { at = null; return; }
      at.on = true; at.words = typed();
    }
    if (e.cancelable) e.preventDefault();
    at.d = Math.max(0, dy);
    const y = band(at.d);
    draw(y, at.d * 1.6, calm() ? Math.min(1, at.d / POINT) : Math.min(1, Math.max(0, (y - 14) / 40)));
  };
  const end = () => {
    const a = at; at = null;
    if (!a?.on) return;
    if (a.d < POINT) back(); else if (ask.say || ask.uploads) pulled(a.d * 1.6, a.words || typed(), performance.now()); else if (!a.words) go(a.d * 1.6); else back();
  };
  addEventListener('touchend', end, { passive: true });
  addEventListener('touchcancel', () => { at = null; back(); }, { passive: true });
  const arm = () => {
    const top = scrollY < 1;
    if (top === armed) return;
    armed = top;
    if (top) addEventListener('touchmove', move, { passive: false }); else removeEventListener('touchmove', move);
  };
  // Only once the page has settled: until then the first swipe never waits for a busy page, and the browser's own pull is there.
  const begin = () => setTimeout(() => { keys(); document.documentElement.style.overscrollBehaviorY = 'contain'; addEventListener('scroll', arm, { passive: true }); arm(); }, 600);
  if (document.readyState === 'complete') begin(); else addEventListener('load', begin, { once: true });
  // Back to a page kept in memory: nothing hangs at the top.
  addEventListener('pageshow', (e) => { if (e.persisted && badge) { going = false; badge.remove(); badge = null; } });
}
