import { useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react';
import { PROJECTS } from './projects';

export interface Pointer { x: number; y: number; on: boolean; /** An opened project on a phone: how far its page has scrolled, and where the card with the text covers the world, in pixels of the screen. */ scroll?: number; card?: [left: number, top: number, right: number, bottom: number]; /** Where the middle of the scene is on that screen, 0 to 1. */ mid?: [x: number, y: number] }
export interface SceneProps { pointer: RefObject<Pointer>; active: boolean; open: boolean; running: boolean; /** The details panel shows or is about to, so the left side is taken. */ panel?: boolean; /** A small window elsewhere on the page. */ mini?: boolean; /** Only the background, behind the phone in About. */ bare?: boolean; /** Full screen, with the walk through the whole project showing. */ tour?: boolean; /** "What it does" is open beside the scene. */ demo?: boolean; /** The part of a big project on its devices; the list in the details shares it. */ show?: Show }
export interface Show { at: number; go: (n: number) => void; held: boolean; hold: (on: boolean) => void; ask: { n: number } | null }

/** The layout for phones, upright or sideways. Keep in step with the media query in site.css. */
export const PHONE = '(max-width: 900px), (max-height: 500px)';
/** The pages are also drawn once while the site is built (prerender.ts), where there is no window. Anything that depends on the browser waits for an effect. */
const phone = typeof window === 'undefined' ? { matches: false } : window.matchMedia(PHONE);
export const isPhone = () => phone.matches;
const sizes = new WeakMap<Element, { w: number; h: number }>();
const ro = typeof window === 'undefined' ? null : new ResizeObserver((es) => es.forEach(({ target: t }) => sizes.set(t, { w: (t as HTMLElement).offsetWidth, h: (t as HTMLElement).offsetHeight })));
/** An element's size, kept up to date without asking the browser to lay out the page on every frame. */
export function sizeOf(el: HTMLElement) {
  let s = sizes.get(el);
  if (!s) { s = { w: el.offsetWidth, h: el.offsetHeight }; sizes.set(el, s); ro?.observe(el); }
  return s;
}
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/**
 * The widths of a row of strips as numbers for CSS, which moves them (fit.css): each strip's share of the free space, and whether the others are narrow tabs.
 * `row` goes on the row, `one(i)` on each strip.
 */
export const strips = (shares: number[], tabs: boolean) => {
  const sum = (n: number) => shares.slice(0, n).map((_, i) => `var(--row-g${i})`).join(' + ') || '0';
  return { row: { '--row-tabs': tabs ? 1 : 0, ...Object.fromEntries(shares.map((g, i) => [`--row-g${i}`, g])) } as CSSProperties, one: (i: number) => ({ '--i': i, '--row-count': shares.length, '--row-mine': `var(--row-g${i})`, '--row-before': `(${sum(i)})`, '--row-all': `max(1, ${sum(shares.length)})` }) };
};
/** The room around the edges, --gut in base.css. */
export const gutter = () => Math.max(18, Math.min(innerWidth * 0.03, 44));
/** Where the free space beside the open details begins, in pixels from the left of the screen. Follows --side, --gut and --pw in site.css. */
export const panelEdge = (open: boolean) => {
  const W = innerWidth, clamp = (a: number, v: number, b: number) => Math.max(a, Math.min(b, v)), strip = open ? W : W - (PROJECTS.length - 1) * clamp(58, W * 0.05, 88);
  return (W - strip) / 2 + gutter() + (W > 1920 ? 600 * Math.min(0.5 + W / 3840, Math.max(1, innerHeight / 1080)) : clamp(440, W * 0.34, 600)) + 24;
};
/** Where the middle of something `half` pixels wide belongs while the details are open: the center if it fits, otherwise just beside them. 0 to 1. */
export const beside = (half: number, open: boolean) => Math.min(0.86, Math.max(0.5, (panelEdge(open) + half) / innerWidth));
const waiting: (() => void)[] = [];
const ask = () => { if ('requestIdleCallback' in window) requestIdleCallback(step); else setTimeout(step, 80); };
const step = () => { waiting.shift()?.(); if (waiting.length) ask(); };
/** Runs `fn` in a quiet moment after the page has loaded, one after the other. For work that would otherwise make the first scroll stumble. */
export const inQuiet = (fn: () => void) => { if (waiting.push(fn) === 1) { if (document.readyState === 'complete') ask(); else addEventListener('load', ask, { once: true }); } };

/** Calls `fn` ten times a second while the page scrolls, and once after it stops. Asking for the position in every frame would make the browser lay out the page each time. Returns how to stop. */
export const whileScrolling = (fn: () => void) => {
  let timer = 0;
  const go = () => { timer ||= window.setTimeout(() => { timer = 0; fn(); }, 100); };
  addEventListener('scroll', go, { passive: true });
  return () => { clearTimeout(timer); removeEventListener('scroll', go); };
};
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** How sharp the canvases are drawn. 1, until a device can't keep up: then a step less, and back again if that didn't help, as with a phone that saves its battery and shows 30 frames on purpose. Counted in time, so the slowest device doesn't wait the longest. Once it runs well again it gets two more tries, because a phone is often slow only while the page loads. */
let sharp = typeof navigator !== 'undefined' && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4 ? 0.72 : 1, pace = 16, slow = 0, fine = 0, tries = 0, was = 0, before = 0, settled = false;
/** Several scenes run at once, and each frame counts only for the first. */
let seen = 0;
const watch = (ms: number) => {
  const gap = ms - seen; if (gap <= 0) return; seen = ms;
  if (ms < 2500) return; // While the page loads every phone is slow, and a step would seem to help because the loading ends.
  if (settled || gap > 400) return;
  pace += (gap - pace) * Math.min(0.2, gap / 320);
  slow = pace > 23 ? slow + gap : 0; fine = pace < 18.5 ? fine + gap : 0;
  if (before) { if ((before += gap) < 900) return; if (pace > was * 0.8) { sharp = Math.min(1, sharp / 0.72); settled = true; } before = slow = 0; return; }
  if (slow > 1100 && sharp > 0.6) { was = pace; before = 1; sharp *= 0.72; fine = 0; }
  else if (fine > 4000 && sharp < 1 && tries < 2) { tries++; fine = 0; sharp = Math.min(1, sharp / 0.72); }
};

/** Runs `tick(seconds)` every frame while `running`. With reduced motion it draws single, still frames. */
export function useLoop(tick: (t: number) => void, running: boolean) {
  const fn = useRef(tick);
  fn.current = tick;
  // A layout effect stops in the same moment the scene leaves the page, so no frame runs without it.
  useLayoutEffect(() => {
    if (!running) return;
    if (reducedMotion()) {
      const draw = () => fn.current(8);
      draw();
      const id = window.setInterval(draw, 400);
      return () => clearInterval(id);
    }
    let raf = 0;
    const frame = (ms: number) => { watch(ms); fn.current(ms / 1000); raf = requestAnimationFrame(frame); };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running]);
}

/** How many pixels a canvas gets for each one of the page. On a phone as many as the screen shows, as far as `most` pixels in all allow. A computer's canvases are so large that 1.5 is plenty. */
export const crisp = (w: number, h: number, most: number, top = 3) => Math.min(top, devicePixelRatio, Math.sqrt(most / Math.max(1, w * h))) * sharp;
/** Matches a canvas's pixels to its box and returns its context, with `m` and `u`: the width and height of its scene in the same pixels. They are the canvas's own, except behind an opened project on a phone (`full`), where the canvas fills the screen and the scene is its upper part, or its left half when the phone lies sideways. */
export function fit2d(cv: HTMLCanvasElement) {
  const s = sizeOf(cv), k = isPhone() ? crisp(s.w, s.h, 1.7e6) : crisp(s.w, s.h, 3.4e6, 1.5), w = Math.max(1, Math.round(s.w * k)), h = Math.max(1, Math.round(s.h * k));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  // Safari can know the canvas's size a moment before its parent's. Counting on from 0 there would mean thousands of shapes, so until then the canvas's own counts.
  const p = sizeOf(cv.parentElement!), box = p.w > 1 && p.h > 1 && s.w > 1 && s.h > 1 ? p : s;
  const m = Math.max(1, box.w * w / Math.max(1, s.w)), u = Math.max(1, box.h * h / Math.max(1, s.h));
  return { c: cv.getContext('2d')!, w, h, m, u, full: h > u * 1.05 || w > m * 1.05 };
}
