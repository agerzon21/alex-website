import { hold } from './hold';

/** The badge: the logo's g on the dark of the icon (public/icon.svg), with the seven colors. */
const G = '<svg viewBox="0 0 100 100" width="46" height="46" aria-hidden="true"><circle cx="50" cy="50" r="48.5" fill="#0b0e17" stroke="#fff" stroke-opacity=".28" stroke-width="3"/><g transform="translate(50 50) scale(.86) translate(-47 -52.5)"><g transform="translate(-11 0)" fill="none" stroke="#fff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="46" cy="42" r="18"/><path d="M64 24v43c0 11-8 18-18 18-7 0-13-3-16-8"/></g>'
  + [['#f39a1d', 20, 10.83], ['#6f9a3e', 30.58, 10.83], ['#5a50d0', 41.16, 7.15], ['#12909d', 48.06, 7.15], ['#8a5cf6', 54.96, 3.93], ['#58b82c', 58.64, 3.93], ['#1b84dd', 62.32, 3.93]].map(([c, y, h]) => `<rect x="71" y="${y}" width="6" height="${h}" fill="${c}"/>`).join('') + '</g></svg>';
/** How far the finger goes before letting go loads the page again. */
const POINT = 120;
/** A little resistance: the badge follows the finger less and less, and stops below the header. */
const band = (d: number) => 220 * (1 - Math.exp(-1.4 * d / 220)), REST = band(POINT);
/** The page itself, like Mail: it follows the finger with more and more resistance, never further than FAR; at the point it has come about 70 px. While it loads it rests HELD px lower. */
const FAR = 180, rubber = (d: number) => FAR * (1 - Math.exp(-0.75 * d / FAR)), HELD = 56, RING = 26, ARC = Math.PI * 2 * 10;
const EASE = 'cubic-bezier(.2,.8,.2,1)';

/** What a pull shows: it follows the finger, turns while the page loads, or goes back. */
interface Look { follow(d: number): void; spin(d: number): void; back(): void; gone(): void }

/**
 * Pulled down at the very top of the page, something comes down; let go past the point, it turns and the page loads again (touch screens only).
 * Without `page` that is the g alone, over a page that stays. With `page` (the Home Screen app of the admin) the page itself comes down, a ring turns in the gap above it,
 * and while it loads the page rests a little lower; let go before the point, it only goes back. Only transforms move, and only while a finger or the way back needs them.
 * Anything that scrolls or drags by itself, an open sheet or window, a field with the keyboard, zoom and selected text keep the browser's ways.
 * Words in a field are never lost: then it comes, but it doesn't load. Chrome's own pull stays away (overscroll-behavior); Safari's gives way where ours runs, because the page takes the finger (preventDefault).
 * A page can say more (the admin, src/admin/unsaved.ts): which words are not saved yet, which uploads are still on their way, and how to tell. Then it says why it didn't load,
 * a second pull right after loads all the same, and while something uploads it keeps turning and the page loads once it is done.
 */
export interface Pull {
  /** Words that a reload would lose. Without it, any field with words in it. */
  unsaved?: () => boolean;
  /** Null when nothing uploads; otherwise it settles once everything did, true when all of it arrived. */
  uploads?: () => Promise<boolean> | null;
  /** A short note for whoever pulled. */
  say?: (text: string) => void;
  /** What comes down with the finger: the header and the page, in their order from the top, never anything fixed (a tab bar, notes). Nothing: no pull right now. Without it the g comes alone. */
  page?: () => HTMLElement[];
}
const TYPED = "Not reloaded: something you typed isn't saved yet. Pull again to reload anyway.", AGAIN = 10_000;

/** The g badge, coming down over a page that stays. */
function badgeLook(calm: () => boolean): Look {
  let badge: HTMLElement | null = null, turning: Animation | null = null;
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
  return {
    follow(d) { const y = band(d); draw(y, d * 1.6, calm() ? Math.min(1, d / POINT) : Math.min(1, Math.max(0, (y - 14) / 40))); },
    spin(d) {
      draw(REST, d * 1.6, 1, `transform .2s ${EASE}`);
      if (!calm()) turning = badge!.firstElementChild!.animate([{ transform: `rotate(${d * 1.6}deg)` }, { transform: `rotate(${d * 1.6 + 360}deg)` }], { duration: 650, iterations: Infinity });
    },
    back() {
      turning?.cancel(); turning = null;
      if (!badge) return;
      badge.style.transition = `transform .3s ${EASE},opacity .3s`;
      if (!calm()) badge.style.transform = 'translate3d(0,0,0) scale(.7)';
      badge.style.opacity = '0';
    },
    gone() { turning?.cancel(); turning = null; badge?.remove(); badge = null; },
  };
}

/** No color at all. */
const clear = (c: string) => !c || c === 'transparent' || /^rgba\(.*,\s*0\)$/.test(c);

/** The page comes down with the finger, and a ring turns in the gap above it, in the color of the page's top. */
function pageLook(which: () => HTMLElement[], calm: () => boolean): Look {
  let moved: HTMLElement[] = [], gap: HTMLElement | null = null, ring: HTMLElement | null = null, arc: SVGCircleElement | null = null, turning: Animation | null = null, rest = 0, frame = 0, want = 0;
  /** Everything is measured once, when a pull begins: where the page's top is and its colors. Then only transforms change. */
  const begin = () => {
    clearTimeout(rest); rest = 0;
    if (moved.length) return;
    moved = which().filter((e) => e.isConnected && e.getClientRects().length);
    if (!moved.length) return;
    const first = moved[0], top = Math.max(0, first.getBoundingClientRect().top), s = getComputedStyle(first);
    const bg = [s.backgroundColor, getComputedStyle(document.body).backgroundColor, getComputedStyle(document.documentElement).backgroundColor].find((c) => !clear(c)) ?? '#fff';
    if (!gap) {
      gap = document.createElement('div'); ring = document.createElement('div');
      gap.className = 'pullgap'; ring.className = 'pullring';
      for (const e of [gap, ring]) e.setAttribute('aria-hidden', 'true');
      gap.style.cssText = `position:fixed;z-index:7;left:0;right:0;height:${FAR + 40}px;pointer-events:none`;
      ring.style.cssText = `position:fixed;z-index:7;left:50%;width:${RING}px;height:${RING}px;margin-left:${-RING / 2}px;pointer-events:none;forced-color-adjust:none`;
      ring.innerHTML = `<svg viewBox="0 0 26 26" width="${RING}" height="${RING}"><circle cx="13" cy="13" r="10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="${ARC}" transform="rotate(-90 13 13)"/></svg>`;
      arc = ring.querySelector('circle');
      document.body.append(gap, ring);
    }
    // The gap reaches one pixel into the header, so no seam shows between the two.
    gap.style.top = `${top - FAR - 39}px`; gap.style.background = bg;
    ring!.style.top = `${top}px`; ring!.style.color = s.color;
    for (const e of [...moved, gap, ring!]) { e.style.transition = ''; e.style.willChange = 'transform'; e.style.visibility = ''; }
  };
  /** The page `y` px lower; the ring in the middle of the gap, drawn as far as the pull has come. */
  const put = (y: number, ease = '') => {
    y = Math.round(y * devicePixelRatio) / devicePixelRatio; // Whole pixels of the screen: sharp words, and the gap meets the header.
    for (const e of moved) { e.style.transition = ease; e.style.transform = `translate3d(0,${y}px,0)`; }
    if (!gap || !ring || !arc) return;
    gap.style.transition = ease; gap.style.transform = `translate3d(0,${y}px,0)`;
    ring.style.transition = ease && `${ease},opacity .2s`; ring.style.transform = `translate3d(0,${Math.max(0, y / 2 - RING / 2)}px,0)`;
    const part = Math.min(1, y / rubber(POINT));
    ring.style.opacity = String(Math.min(1, Math.max(0, (y - 12) / 30)));
    arc.style.strokeDashoffset = String(ARC * (1 - part * 0.86));
    arc.style.opacity = part < 1 ? '.6' : '1';
  };
  const ease = () => (calm() ? '' : `transform .34s ${EASE}`);
  return {
    follow(d) {
      begin(); want = rubber(d);
      // At most once a frame, whatever the finger says in between.
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; put(want); });
    },
    spin() {
      cancelAnimationFrame(frame); frame = 0; begin();
      put(HELD, ease());
      if (!arc || !ring) return;
      arc.style.strokeDashoffset = String(ARC * 0.25); arc.style.opacity = '1';
      // With less motion the ring stands still, closed.
      if (calm()) arc.style.strokeDashoffset = '0';
      else turning = ring.firstElementChild!.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 800, iterations: Infinity });
    },
    back() {
      cancelAnimationFrame(frame); frame = 0;
      turning?.cancel(); turning = null;
      if (!moved.length) return;
      put(0, ease()); ring!.style.opacity = '0';
      // Once back, nothing is left on the page: a transform would hold anything fixed inside it.
      const done = () => { rest = 0; for (const e of moved) { e.style.transform = e.style.transition = e.style.willChange = ''; } moved = []; for (const e of [gap!, ring!]) { e.style.visibility = 'hidden'; e.style.willChange = ''; } };
      if (calm()) done(); else rest = window.setTimeout(done, 360);
    },
    gone() { cancelAnimationFrame(frame); frame = 0; turning?.cancel(); turning = null; clearTimeout(rest); rest = 0; for (const e of moved) e.style.transform = e.style.transition = e.style.willChange = ''; moved = []; gap?.remove(); ring?.remove(); gap = ring = null; arc = null; },
  };
}

export function pull(ask: Pull = {}) {
  if (!navigator.maxTouchPoints) return;
  const less = matchMedia('(prefers-reduced-motion: reduce)'), calm = () => hold.on || less.matches;
  const look = ask.page ? pageLook(ask.page, calm) : badgeLook(calm);
  let at: { x: number; y: number; t: number; on: boolean; words: boolean; d: number } | null = null, going = false, armed = false, tall = 0, wide = 0, told = -Infinity;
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
    // A page that moves says when there is nothing to move: something of its own covers it.
    if (ask.page && !ask.page().some((e) => e.getClientRects().length)) return true;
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
  const back = () => { going = false; look.back(); };
  const go = (d: number) => { going = true; look.spin(d); setTimeout(() => location.reload(), calm() ? 200 : 600); };
  /** Let go past the point. Words not saved: a note, and the next pull loads anyway. An upload: it turns until that is done, then the page loads, unless it failed (its note stays) or words came meanwhile. */
  const pulled = (d: number, words: boolean, now: number) => {
    const sure = !!ask.say && now - told < AGAIN;
    if (words && !sure) { if (ask.say) { told = now; ask.say(TYPED); } back(); return; }
    const wait = ask.uploads?.();
    if (!wait) { go(d); return; }
    going = true; look.spin(d); ask.say?.('Still uploading. It reloads once that is done.');
    wait.then((fine) => {
      if (fine && (sure || !typed())) { location.reload(); return; }
      back();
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
    look.follow(at.d);
  };
  const end = () => {
    const a = at; at = null;
    if (!a?.on) return;
    if (a.d < POINT) back(); else if (ask.say || ask.uploads) pulled(a.d, a.words || typed(), performance.now()); else if (!a.words) go(a.d); else back();
  };
  addEventListener('touchend', end, { passive: true });
  addEventListener('touchcancel', () => { if (at?.on) back(); at = null; }, { passive: true });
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
  addEventListener('pageshow', (e) => { if (e.persisted) { going = false; look.gone(); } });
}
