import { forwardRef, useLayoutEffect, useRef, useState, type CSSProperties, type ForwardedRef, type KeyboardEvent, type ReactNode } from 'react';
import { fromPaste, fromPastedText, richPaste, safeHref } from '../shared/markup';
import type { Format } from './Format';
import * as X from './rich';
import './richbox.css';

/**
 * The reply box that shows its formatting as it will look (ALEX-WORDS #138): bold is bold, a list is a list with its numbers, a link is a link, and no
 * star is ever seen. Its value in and out is still the markup of src/shared/markup.ts, so the server, the assistant, "Shorter" and sending are unchanged.
 * The engine is in rich.ts. Typing, autocorrect, dictation and words being composed (Japanese, Android's keyboard) are left to the browser; the box only
 * looks again once a word is done. Enter, Backspace at the start of a line, pasting and the toolbar change the lines and draw them again.
 * Where the browser can't do this, or Alex switched it off, it is the plain text box with marks, as before.
 * The same box writes to a client outside the inbox too (Format.tsx FormatArea: a request's answer, something to try, instructions), and the switch is the same one.
 */
export type BoxEl = HTMLElement & { value: string; setSelectionRange: (a: number, b: number) => void };
type Props = { value: string; onChange: (v: string) => void; format: Format; readOnly?: boolean; placeholder?: string; onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void; rows?: number; 'aria-label'?: string; 'data-saves'?: string;
  /** The plain box grows with its words, as a box in a form does (FormatArea); in the inbox the answer's own room decides. */ grow?: boolean };

const SWITCH = 'gerz.box';
const canRich = () => typeof InputEvent !== 'undefined' && 'getTargetRanges' in InputEvent.prototype && 'isContentEditable' in document.documentElement;
const give = <T,>(r: ForwardedRef<T>, v: T | null) => { if (typeof r === 'function') r(v); else if (r) r.current = v; };

const RichBox = forwardRef<BoxEl, Props>(function RichBox(props, ref) {
  const [rich, setRich] = useState(() => { try { return canRich() && localStorage.getItem(SWITCH) !== 'plain'; } catch { return canRich(); } });
  const choose = (on: boolean) => { try { if (on) localStorage.removeItem(SWITCH); else localStorage.setItem(SWITCH, 'plain'); } catch { /* only for this time then */ } setRich(on); };
  return rich ? <Rich {...props} fwd={ref} plain={() => { props.format.setPreview(false); choose(false); }} /> : <Plain {...props} fwd={ref} rich={canRich() ? () => choose(true) : undefined} />;
});
export default RichBox;

/** The plain text box with marks, as it was before. */
function Plain({ value, onChange, format, onKeyDown, fwd, rich, grow, ...o }: Props & { fwd: ForwardedRef<BoxEl>; rich?: () => void }) {
  const el = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const e = el.current; if (!grow || !e || !format.editing) return;
    const fit = () => { e.style.height = 'auto'; e.style.height = `${e.scrollHeight + 2}px`; }; fit();
    let w = e.clientWidth; const r = new ResizeObserver(() => { if (e.clientWidth !== w) { w = e.clientWidth; fit(); } }); r.observe(e); return () => r.disconnect();
  }, [grow, value, format.editing]);
  return <>
    <textarea {...o} ref={(e) => { el.current = e; give(fwd, e as BoxEl | null); }} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (format.keys(e)) { if (e.key.toLowerCase() === 'k') e.stopPropagation(); } else onKeyDown?.(e); }} onPaste={format.paste} hidden={!format.editing} />
    {format.view(value)}{format.bar}
    {rich && <p className="rb-switch"><button type="button" className="ib-link" onClick={rich}>Show the formatting in the box</button></p>}
  </>;
}

type Snap = { md: string; sel: [number, number] };
const B = <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" /></svg>;
const I = <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="M10 5h8M6 19h8M14.5 5l-5 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
const UL = <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M10 7h10M10 12h10M10 17h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><circle cx="5" cy="7" r="1.4" fill="currentColor" /><circle cx="5" cy="12" r="1.4" fill="currentColor" /><circle cx="5" cy="17" r="1.4" fill="currentColor" /></svg>;
const OL = <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M10 7h10M10 12h10M10 17h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><text x="2.5" y="9" fontSize="7" fontWeight="700" fill="currentColor" fontFamily="system-ui,sans-serif">1</text><text x="2.5" y="14" fontSize="7" fontWeight="700" fill="currentColor" fontFamily="system-ui,sans-serif">2</text><text x="2.5" y="19" fontSize="7" fontWeight="700" fill="currentColor" fontFamily="system-ui,sans-serif">3</text></svg>;
const A = <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
const EYE = <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><circle cx="12" cy="12" r="2.8" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>;
const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const key = (k: string) => `${mac ? '⌘' : 'Ctrl+'}${k}`;
const NONE = { b: false, i: false, a: false, list: '' as '' | 'ol' | 'ul' };

function Rich({ value, onChange, format, readOnly, placeholder, onKeyDown, fwd, plain, rows, 'aria-label': label, 'data-saves': saves }: Props & { fwd: ForwardedRef<BoxEl>; plain: () => void }) {
  const root = useRef<HTMLDivElement>(null), raw = useRef<X.Raw>(new WeakMap()), last = useRef(value), composing = useRef(false), watch = useRef<MutationObserver | null>(null);
  const hist = useRef({ back: [] as Snap[], fwd: [] as Snap[], at: 0, kind: '' });
  const live = useRef({ onChange, readOnly, look: format.look, off: format.off }); live.current = { onChange, readOnly, look: format.look, off: format.off };
  const [state, setState] = useState(NONE), [link, setLink] = useState<{ a: number; b: number; href: string; had: boolean; bad?: boolean } | null>(null);
  // Everything below works on refs only, so the browser's own listeners, attached once, always see the newest.
  const box = () => root.current!;
  const readNow = () => X.read(box(), raw.current);
  const selOf = (R: X.Read): [number, number] | null => {
    const s = getSelection(); if (!s || !s.rangeCount) return null;
    const r = s.getRangeAt(0); if (!box().contains(r.startContainer)) return null;
    return [X.offsetOf(box(), R, r.startContainer, r.startOffset), X.offsetOf(box(), R, r.endContainer, r.endOffset)];
  };
  const setSel = (a: number, b = a) => {
    const R = readNow(), n = X.total(R.lines), [p, q] = X.pointAt(box(), R, Math.min(a, n)), [p2, q2] = a === b ? [p, q] : X.pointAt(box(), R, Math.min(b, n));
    try { getSelection()?.setBaseAndExtent(p, q, p2, q2); } catch { /* a point that went away meanwhile */ }
  };
  const looked = (lines: X.Line[]) => { box().toggleAttribute('data-empty', lines.length === 1 && lines[0].k === 'p' && !X.lenOf(lines[0])); };
  const tell = (md: string) => { if (md === last.current) return; last.current = md; live.current.onChange(md); };
  const quiet = () => { watch.current?.takeRecords(); };
  /** Draws a text anew, from markup. */
  const load = (md: string) => { const lines = X.fromMd(md); X.render(box(), lines, raw.current); quiet(); last.current = md; looked(lines); return lines; };
  const show = () => {
    const s = getSelection(); if (!s || !s.rangeCount || !box().contains(s.anchorNode)) return;
    let f = X.flagsOfNode(box(), s.focusNode, s.focusOffset);
    if (!s.isCollapsed) { const R = readNow(), sel = selOf(R); if (sel) { const rs = X.runsIn(R.lines, sel[0], sel[1]).filter((r) => r.t.trim()); f = { ...f, b: rs.length > 0 && rs.every((r) => r.b), i: rs.length > 0 && rs.every((r) => r.i) }; } }
    setState((o) => (o.b === f.b && o.i === f.i && o.a === f.a && o.list === f.list ? o : f));
  };
  /** Before a change: what stood there, for Undo. Typing within a second counts as one step. */
  const snap = (kind: string, sel: [number, number] | null) => {
    const h = hist.current, now = Date.now();
    if (kind !== 'op' && h.kind === kind && now - h.at < 1000) { h.at = now; return; }
    h.back.push({ md: last.current, sel: sel ?? [0, 0] }); if (h.back.length > 100) h.back.shift(); h.fwd = []; h.kind = kind; h.at = now;
  };
  /** After a change to the lines: drawn again, the cursor put back, the text told. Lines that read otherwise as markup are shown as they will go out. */
  const commit = (lines: X.Line[], a: number, b = a) => {
    const fix = (ls: X.Line[]) => ls.map((l) => (l.md !== undefined || X.alike(l.r, X.truth(l)) ? l : { ...l, r: X.truth(l) }));
    const { lines: items, move } = X.asItems(fix(lines)), L = fix(items);
    X.render(box(), L, raw.current); quiet(); setSel(move(a), move(b)); looked(L); tell(X.toMd(L)); show(); reveal();
  };
  const op = (f: (lines: X.Line[], a: number, b: number) => { lines: X.Line[]; at?: number; sel?: [number, number] } | null) => {
    if (live.current.readOnly || live.current.off) return false;
    const R = readNow(), n = X.total(R.lines), s = selOf(R) ?? [n, n], r = f(R.lines, s[0], s[1]); if (!r) return false;
    snap('op', s); const [a, b] = r.sel ?? [r.at ?? s[0], r.at ?? s[0]]; commit(r.lines, a, b); return true;
  };
  const insert = (md: string) => op((L, a, b) => X.splice(L, a, b, X.fromMd(md)));
  /**
   * After the browser typed: the box looks at itself as markup.ts will read it. "1. " or "- " at the start of a line makes a list, **words** become bold,
   * an address becomes a link once the cursor has left it, and anything the browser made that the box doesn't use is drawn anew. Never while a word is composed.
   */
  const settle = () => {
    if (composing.current) return;
    const el = box(), recs = watch.current?.takeRecords() ?? [], R = readNow(), sel = selOf(R), lines = R.lines.slice();
    const dirty = new Set<Node>(); let all = !recs.length;
    for (const r of recs) { let n: Node | null = r.target; while (n && n !== el && !/^(P|LI)$/.test((n as Element).tagName ?? '')) n = n.parentNode; if (!n || n === el) all = true; else dirty.add(n); }
    const [ci, cc] = sel ? X.pos(lines, sel[1]) : [-1, 0], [ai, ac] = sel ? X.pos(lines, sel[0]) : [-1, 0];
    const cols = new Map<number, (c: number) => number>(); let changed = false, closed = false;
    // A line nobody touched is already what goes out; with a big paste in the box, looking at all of them again would cost a moment for every word.
    const kept = X.untouched(lines);
    lines.forEach((l, i) => {
      if ((kept[i] && i !== ci) || (!all && i !== ci && !(R.blocks[i] && dirty.has(R.blocks[i]!)) && R.blocks[i])) return;
      let cur = l, shift = 0;
      const t = X.textOf(l.r), typed = i === ci ? X.typedList(t) : null, read = l.k === 'p' ? t.match(X.OL) ?? t.match(X.UL) : null;
      if (typed && (l.k === 'p' || i === ci) && cc >= typed.n) { cur = { k: typed.k, s: typed.s, r: X.norm(X.cut(l.r, typed.n)) }; shift = typed.n; }
      else if (read) { const m = X.typedList(t); if (m) { cur = { k: m.k, s: m.s, r: X.norm(X.cut(l.r, m.n)) }; shift = m.n; } }
      const tr = X.truth(cur);
      if (!X.alike(cur.r, tr, false)) {
        const from = cur.r; cols.set(i, (c) => X.follow(from, Math.max(0, c - shift), tr));
        // "**" or "*" just typed to close a mark: what comes next is not bold any more.
        if (i === ci && sel && sel[0] === sel[1]) { const was = X.flagsAt(from, cc - shift), now = X.flagsAt(tr, X.follow(from, cc - shift, tr)); closed = (!!now.b && !was.b) || (!!now.i && !was.i); }
        cur = { ...cur, r: tr };
      }
      else if (!X.alike(cur.r, tr, true)) {
        // An address being typed stays as it is until the cursor leaves it.
        const near = (rs: X.Run[]) => { let at = 0; for (const r of rs) { const e = at + r.t.length; if (r.u && cc - shift >= at && cc - shift <= e) return true; at = e; } return false; };
        if (i !== ci || (!near(cur.r) && !near(tr))) { cur = { ...cur, r: tr }; if (shift) cols.set(i, (c) => Math.max(0, c - shift)); }
        else if (shift) cols.set(i, (c) => Math.max(0, c - shift));
      } else if (shift) cols.set(i, (c) => Math.max(0, c - shift));
      if (cur !== l) { lines[i] = cur; changed = true; }
    });
    if (changed || !X.tidy(el)) {
      const at = (li: number, c: number) => X.starts(lines)[li] + Math.min((cols.get(li) ?? ((x: number) => x))(c), X.lenOf(lines[li]));
      const want: [number, number] | null = sel ? [at(ai, ac), at(ci, cc)] : null;
      X.render(el, lines, raw.current); quiet();
      // The cursor is put back, unless it still stands in a line where it was (Safari leaves it between the lines when its line was drawn anew).
      if (want) { const R2 = readNow(), now = selOf(R2), f = getSelection()?.focusNode, inLine = f && (f.nodeType === 3 ? f.parentElement : (f as Element))?.closest('p,li'); if (!now || now[0] !== want[0] || now[1] !== want[1] || !inLine || !el.contains(inLine)) setSel(want[0], want[1]); }
      if (closed) outside();
    }
    looked(lines); tell(X.toMd(lines)); show(); reveal();
  };
  /** The cursor steps out of the bold or italic words it stands at the end of, behind a letter nobody sees, so the next letters are plain. */
  const outside = () => {
    const g = getSelection(), f = g?.focusNode; if (!g || !f || f.nodeType !== 3 || g.focusOffset !== (f as Text).data.length) return;
    let top: Node | null = null; for (let x = f.parentNode; x && x !== box() && /^(STRONG|EM|B|I)$/.test((x as Element).tagName); x = x.parentNode) top = x;
    if (!top) return;
    let t = top.nextSibling; if (t && t.nodeType === 3) (t as Text).insertData(0, '\u200b'); else { t = document.createTextNode('\u200b'); top.parentNode!.insertBefore(t, top.nextSibling); }
    g.setBaseAndExtent(t, 1, t, 1); quiet();
  };
  /**
   * The cursor in view: inside the box, and in the answer (or the sheet) that scrolls around it, between the toolbar on top and the bar with Send (or Save) at the bottom,
   * which both stay where they are. Browsers only know the edges of the scrolling part, so on a phone the cursor could end up behind one of them.
   */
  const reveal = () => requestAnimationFrame(() => {
    const el = root.current, s = getSelection(); if (!el || document.activeElement !== el || !s || !s.rangeCount || !s.isCollapsed) return;
    const at = () => { const r = s.getRangeAt(0).getBoundingClientRect(); if (r.height) return r; const n = s.focusNode, e = n && (n.nodeType === 1 ? (n as Element) : n.parentElement); return e ? e.getBoundingClientRect() : null; };
    let r = at(); if (!r) return; const own = el.getBoundingClientRect();
    if (r.bottom > own.bottom) el.scrollTop += r.bottom - own.bottom + 4; else if (r.top < own.top) el.scrollTop -= own.top - r.top + 4;
    let outer = el.parentElement; while (outer && !(/(auto|scroll)/.test(getComputedStyle(outer).overflowY) && outer.scrollHeight > outer.clientHeight)) outer = outer.parentElement;
    // No box around it scrolls: the page does (a request's answer on a phone), and what is in sight is what the keyboard leaves, above Send, which stays there (admin.css).
    if (!(r = at())) return; const vv = window.visualViewport;
    const o = outer ? outer.getBoundingClientRect() : { top: vv ? vv.offsetTop : 0, bottom: vv ? vv.offsetTop + vv.height : innerHeight }, bar = el.parentElement?.querySelector('.rb-bar')?.getBoundingClientRect();
    const foot = (outer ? outer.querySelector(':scope > .ib-bar, :scope .form > footer') : el.closest('.second.write')?.querySelector(':scope > .actions'))?.getBoundingClientRect();
    const top = Math.max(o.top, bar && bar.bottom > o.top ? bar.bottom : o.top), bottom = Math.min(o.bottom, foot && foot.top < o.bottom ? foot.top : o.bottom);
    const by = r.bottom > bottom - 4 ? r.bottom - bottom + 8 : r.top < top + 2 ? -(top - r.top + 8) : 0;
    if (by) { if (outer) outer.scrollTop += by; else scrollBy(0, by); }
  });
  const undo = (back: boolean) => {
    const h = hist.current, s = (back ? h.back : h.fwd).pop(); if (!s) return;
    const R = readNow(); (back ? h.fwd : h.back).push({ md: last.current, sel: selOf(R) ?? [0, 0] }); h.kind = '';
    const md = s.md; load(md); setSel(s.sel[0], s.sel[1]); live.current.onChange(md); show();
  };
  /** Bold or italic: on what is selected, or on what is typed next. */
  const mark = (flag: 'b' | 'i') => {
    if (live.current.look === 'plain' || live.current.readOnly || live.current.off) return;
    const R = readNow(), s = selOf(R); if (!s) return;
    if (s[0] !== s[1]) { op((L, a, b) => ({ lines: X.toggle(L, a, b, flag), sel: [a, b] })); return; }
    const g = getSelection()!, f = X.flagsOfNode(box(), g.focusNode, g.focusOffset), [li, col] = X.pos(R.lines, s[0]), l = R.lines[li];
    const want: X.Run = { t: '​' }; if (flag === 'b' ? !f.b : f.b) want.b = true; if (flag === 'i' ? !f.i : f.i) want.i = true;
    const lines = R.lines.slice(); lines[li] = { ...l, r: [...X.cut(l.r, 0, col), want, ...X.cut(l.r, col)] };
    X.render(box(), lines, raw.current); quiet();
    const block = readNow().blocks[li], w = block && document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let t = w?.nextNode() as Text | null; t; t = w!.nextNode() as Text | null) { const k = t.data.indexOf('​'); if (k >= 0) { getSelection()?.setBaseAndExtent(t, k + 1, t, k + 1); break; } }
    setState((o) => ({ ...o, [flag]: !o[flag] }));
  };
  const listOp = (k: 'ol' | 'ul') => op((L, a, b) => ({ lines: X.list(L, a, b, k), sel: [a, b] }));
  const openLink = () => {
    if (live.current.readOnly || live.current.off) return;
    const R = readNow(), n = X.total(R.lines), s = selOf(R) ?? [n, n], on = X.linkAt(R.lines, s[0]);
    if (on && s[0] === s[1]) { setLink({ ...on, had: true }); return; }
    const words = X.textOf(X.runsIn(R.lines, s[0], s[1])).trim();
    if (words && /^https:\/\//i.test(words) && safeHref(words)) return; // An address written out links by itself.
    setLink({ a: s[0], b: s[1], href: '', had: false });
  };
  const closeLink = (sel?: [number, number]) => { const l = link; setLink(null); requestAnimationFrame(() => { box().focus({ preventScroll: true }); if (sel ?? l) setSel(...(sel ?? [l!.a, l!.b])); }); };
  const putLink = (remove = false) => {
    if (!link) return;
    let h = link.href.trim();
    if (!remove) { if (/^[^\s@/:]+@[^\s@]+\.[^\s@]+$/.test(h)) h = `mailto:${h}`; else if (!/^[a-z]+:/i.test(h)) h = `https://${h}`; }
    const ok = remove ? '' : safeHref(h); if (!remove && !ok) { setLink({ ...link, bad: true }); return; }
    const { a, b } = link; setLink(null); box().focus({ preventScroll: true });
    if (a === b && !remove) { const show = ok!.startsWith('mailto:') ? ok!.slice(7) : ok!; op((L) => X.splice(L, a, b, [{ k: 'p', r: [ok!.startsWith('mailto:') ? { t: show, a: ok! } : { t: show, u: true }] }])); return; }
    op((L) => ({ lines: X.mapRange(L, a, b, (r) => ({ ...r, a: remove ? undefined : ok!, u: undefined })), sel: [b, b] }));
  };

  useLayoutEffect(() => {
    const el = box() as unknown as BoxEl;
    load(last.current);
    Object.defineProperty(el, 'value', { configurable: true, get: () => last.current });
    // As on a text box: a place in the markup. Only the start, the end and the line are kept; the box has no marks to stand between.
    el.setSelectionRange = (a: number, b: number) => {
      const R = readNow(), md = last.current, at = (x: number) => { if (x <= 0) return 0; if (x >= md.length) return X.total(R.lines); const line = Math.min(md.slice(0, x).split('\n').length - 1, R.lines.length - 1); return X.starts(R.lines)[line]; };
      setSel(at(a), at(b));
    };
    give(fwd, el);
    const mo = new MutationObserver(() => {}); mo.observe(el, { childList: true, subtree: true, characterData: true, attributes: true }); watch.current = mo;
    const before = (e: InputEvent) => {
      const t = e.inputType, no = () => { if (e.cancelable) e.preventDefault(); return e.cancelable; };
      if (live.current.readOnly || live.current.off) { if (!composing.current) no(); return; }
      if (t === 'historyUndo' || t === 'historyRedo') { no(); undo(t === 'historyUndo'); return; }
      if (t.startsWith('format')) { no(); if (t === 'formatBold') mark('b'); else if (t === 'formatItalic') mark('i'); return; }
      const R = readNow(), s = selOf(R);
      if (composing.current || e.isComposing || !s) { snap('in', s); return; }
      // `many`: across lines, or all of it (in a box of one item too), which the lines handle themselves.
      const [a, b] = s, [la, ca] = X.pos(R.lines, a), [lb] = X.pos(R.lines, b), many = la !== lb || (a === 0 && b > a && b === X.total(R.lines));
      if (t === 'insertParagraph' || t === 'insertLineBreak') { if (no()) op((L) => X.enter(L, a, b)); return; }
      if (/^insertFrom(Paste|Drop|Yank|PasteAsQuotation)$/.test(t)) { if (no()) insert(fromTransfer(e.dataTransfer)); return; }
      if (t === 'deleteByDrag') { no(); return; }
      if (t === 'insertText' || t === 'insertReplacementText') {
        const data = e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
        if (/\n/.test(data)) { if (no()) insert(data); return; }
        if (many) { if (no()) op((L) => X.splice(L, a, b, [{ k: 'p', r: [{ t: data, ...X.flagsAt(L[la].r, ca), a: undefined, u: undefined }] }])); return; }
        snap('in', s); return;
      }
      if (t.startsWith('delete')) {
        if (many) { if (no()) op((L) => X.splice(L, a, b, [])); return; }
        if (a === b && /Backward/.test(t) && ca === 0) { if (no()) op((L) => X.backAtStart(L, la)); return; }
        if (a === b && /Forward/.test(t) && ca === X.lenOf(R.lines[la])) { if (no()) op((L) => X.joinNext(L, la)); return; }
        snap('out', s); return;
      }
      snap('in', s);
    };
    const input = (e: Event) => {
      if (composing.current || (e as InputEvent).isComposing) { const R = readNow(); looked(R.lines); tell(X.toMd(R.lines)); reveal(); return; }
      if (live.current.readOnly || live.current.off) { const was = last.current; load(was); return; }
      settle();
    };
    const start = () => { composing.current = true; };
    const end = () => { composing.current = false; setTimeout(() => { if (!composing.current && root.current) settle(); }, 0); };
    const paste = (e: ClipboardEvent) => { e.preventDefault(); if (!live.current.readOnly && !live.current.off) insert(fromTransfer(e.clipboardData)); };
    const drop = (e: DragEvent) => {
      e.preventDefault(); if (live.current.readOnly || live.current.off) return;
      const doc = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null; caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
      const r = doc.caretRangeFromPoint?.(e.clientX, e.clientY), p = !r ? doc.caretPositionFromPoint?.(e.clientX, e.clientY) : null;
      if (r) getSelection()?.setBaseAndExtent(r.startContainer, r.startOffset, r.startContainer, r.startOffset); else if (p) getSelection()?.setBaseAndExtent(p.offsetNode, p.offset, p.offsetNode, p.offset);
      insert(fromTransfer(e.dataTransfer));
    };
    const drag = (e: DragEvent) => e.preventDefault();
    const moved = () => show();
    // What is left above the keyboard: very little on a phone on its side (richbox.css).
    const vv = window.visualViewport, short = () => el.parentElement?.toggleAttribute('data-short', !!vv && vv.height < 300); short(); vv?.addEventListener('resize', short);
    el.addEventListener('beforeinput', before); el.addEventListener('input', input); el.addEventListener('compositionstart', start); el.addEventListener('compositionend', end);
    el.addEventListener('paste', paste); el.addEventListener('drop', drop); el.addEventListener('dragstart', drag); document.addEventListener('selectionchange', moved);
    return () => {
      mo.disconnect(); give(fwd, null); vv?.removeEventListener('resize', short);
      el.removeEventListener('beforeinput', before); el.removeEventListener('input', input); el.removeEventListener('compositionstart', start); el.removeEventListener('compositionend', end);
      el.removeEventListener('paste', paste); el.removeEventListener('drop', drop); el.removeEventListener('dragstart', drag); document.removeEventListener('selectionchange', moved);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A new text from outside (a draft of the assistant, Undo above the box, another tab): drawn anew, and only then. The cursor stays where it was.
  useLayoutEffect(() => {
    if (value === last.current) return;
    const el = box(), here = document.activeElement === el ? selOf(readNow()) : null;
    load(value); hist.current = { back: [], fwd: [], at: 0, kind: '' };
    if (here) setSel(here[0], here[1]);
    show();
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const mod = (e.metaKey || e.ctrlKey) && !e.altKey, k = e.key.toLowerCase();
    if (mod && !e.shiftKey && (k === 'b' || k === 'i')) { e.preventDefault(); mark(k); return; }
    // Cmd+K is also the admin's Search (main.tsx), which would open over the link's address and take its keys: in the box it is the link only.
    if (mod && !e.shiftKey && k === 'k') { e.preventDefault(); e.stopPropagation(); openLink(); return; }
    if (mod && (k === 'z' || (k === 'y' && !e.shiftKey))) { e.preventDefault(); undo(k === 'z' && !e.shiftKey); return; }
    onKeyDown?.(e);
  };
  const off = format.off || !!readOnly, plainLook = format.look === 'plain';
  const tool = (label: string, icon: ReactNode, on: boolean, f: () => void, hint = '') => <button type="button" className="fm-tool" aria-label={label} aria-pressed={on} title={hint ? `${label} (${hint})` : label} disabled={off} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={f}>{icon}</button>;
  const where = format.look === 'chat' ? 'on WhatsApp' : plainLook ? 'on Instagram' : 'in the email';
  // `--rows`: the lines a box in a form shows before anything is written (richbox.css).
  return <div className="rb" style={rows ? { '--rows': rows } as CSSProperties : undefined}>
    <div className="fm-bar rb-bar" role="toolbar" aria-label="Formatting">
      {!plainLook && tool('Bold', B, state.b, () => mark('b'), key('B'))}{!plainLook && tool('Italic', I, state.i, () => mark('i'), key('I'))}
      {tool('Bulleted list', UL, state.list === 'ul', () => listOp('ul'))}{tool('Numbered list', OL, state.list === 'ol', () => listOp('ol'))}{tool('Link', A, state.a || !!link, openLink, key('K'))}
      <button type="button" className="rb-see" aria-pressed={format.preview} aria-label={`How it looks ${where}`} title={`How it looks ${where}`} onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => format.setPreview(!format.preview)}>{EYE}<span aria-hidden>How it looks</span></button>
    </div>
    {link && <div className="rb-link" role="group" aria-label="Link">
      <input autoFocus type="url" inputMode="url" autoCapitalize="off" spellCheck={false} value={link.href} placeholder="https://" aria-label="Link address" onChange={(e) => setLink({ ...link, href: e.target.value, bad: false })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); putLink(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeLink(); } }} />
      <button type="button" className="rb-ok" onClick={() => putLink()}>{link.had ? 'Save' : 'Add link'}</button>
      {link.had && <button type="button" onClick={() => putLink(true)}>Remove</button>}
      <button type="button" onClick={() => closeLink()}>Cancel</button>
      {link.bad && <p className="rb-bad" role="alert">Only https:// addresses and email addresses can be links.</p>}
    </div>}
    <div ref={root} className="rb-edit" onKeyUp={(e) => { if (/^(Arrow|Page|Home|End)/.test(e.key)) reveal(); }} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={label} aria-readonly={readOnly || undefined} aria-placeholder={placeholder} data-placeholder={placeholder} data-saves={saves} spellCheck autoCapitalize="sentences" onKeyDown={keys} />
    {format.view(value)}
    {format.preview && <p className="rb-switch"><button type="button" className="ib-link" onClick={plain}>Write with marks instead</button></p>}
  </div>;
}

/** What a paste or a drop brings, as markup: lists keep their numbers, bold and links stay, nothing else comes in. */
function fromTransfer(d: DataTransfer | null): string {
  const html = d?.getData('text/html') ?? '', text = d?.getData('text/plain') ?? '';
  const made = html && richPaste(html) ? fromPaste(html) : fromPastedText(text);
  return made.trim() ? made : text;
}
