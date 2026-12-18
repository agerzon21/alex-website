/**
 * The engine of the formatted reply box (RichBox.tsx): the same light formatting as src/shared/markup.ts, shown as it looks instead of as marks.
 * The box holds lines. A line is a paragraph line or a list item, with runs of words that are bold, italic or a link. Its text is the same markup as
 * the plain box (**bold**, *italic*, "1. ", "- ", [words](https://...)), and a line nobody touched keeps its letters exactly as they came in.
 * Nothing here ever reads HTML as HTML: the box is built from these lines with createElement and text nodes, and read back by a walker that knows
 * p, br, strong, em, ol, ul, li and a, and takes only the words of anything else.
 */
import { inline, safeHref, type Inline } from '../shared/markup';

export type Run = { t: string; b?: boolean; i?: boolean; /** A link with its own words. */ a?: string; /** An address written out, which links by itself. */ u?: boolean };
export type Kind = 'p' | 'ol' | 'ul';
/** `s`: the number a numbered list starts with, on its first line. `md` and `sig`: the line's own markup as it came, and what it looked like then. */
export type Line = { k: Kind; s?: number; r: Run[]; md?: string; sig?: string };
export type Raw = WeakMap<Element, { md: string; sig?: string }>;

const ZW = /​/g, HOLD = '', MARK = '';
export const OL = /^ {0,3}(\d{1,3})[.)][ \t]+(?=\S)/, UL = /^ {0,3}[-*•][ \t]+(?=\S)/;
/** As typed: "1. " or "- " at the start, also before anything else is written. */
const TYPED_OL = /^ {0,3}(\d{1,3})[.)][ \t]/, TYPED_UL = /^ {0,3}[-*•][ \t]/;
/** As much as an email holds (markup.ts). */
const LONGEST = 20_000;
/** A bare address, as markup.ts finds it. */
const BARE = /\bhttps?:\/\/[^\s<>"]{0,2000}[^\s<>"'’”.,;:!?)\]*_]/g;

/* ---------- Runs ---------- */
const same = (x: Run, y: Run) => !!x.b === !!y.b && !!x.i === !!y.i && x.a === y.a && !!x.u === !!y.u;
const run = (t: string, f: Omit<Run, 't'>): Run => { const r: Run = { t }; if (f.b) r.b = true; if (f.i) r.i = true; if (f.a) r.a = f.a; if (f.u) r.u = true; return r; };
/** Empty runs out, neighbours that look alike together. */
export function norm(rs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of rs) { if (!r.t) continue; const l = out[out.length - 1]; if (l && same(l, r)) out[out.length - 1] = { ...l, t: l.t + r.t }; else out.push({ ...r }); }
  return out;
}
export const textOf = (rs: Run[]) => rs.map((r) => r.t).join('');
export const lenOf = (l: Line) => l.r.reduce((n, r) => n + r.t.length, 0);
/** The runs between two places in a line. */
export function cut(rs: Run[], from: number, to = Infinity): Run[] {
  const out: Run[] = []; let at = 0;
  for (const r of rs) { const e = at + r.t.length, a = Math.max(from, at), b = Math.min(to, e); if (b > a) out.push({ ...r, t: r.t.slice(a - at, b - at) }); at = e; }
  return out;
}
/** What the letter before a place looks like (or the first one, at the start). */
export function flagsAt(rs: Run[], col: number): Omit<Run, 't'> {
  let at = 0; for (const r of rs) { if (col <= at + r.t.length && (col > at || at === 0)) return { b: r.b, i: r.i, a: r.a, u: r.u }; at += r.t.length; }
  const l = rs[rs.length - 1]; return l ? { b: l.b, i: l.i, a: l.a, u: l.u } : {};
}
/** Addresses that are written out link by themselves; only the box shows them as links while they are typed. */
function linkify(rs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of rs) {
    if (r.a) { out.push(r); continue; }
    let at = 0; BARE.lastIndex = 0;
    for (let m = BARE.exec(r.t); m; m = BARE.exec(r.t)) { if (!safeHref(m[0])) continue; out.push({ ...r, t: r.t.slice(at, m.index), u: false }, { ...r, t: m[0], u: true }); at = m.index + m[0].length; }
    out.push({ ...r, t: r.t.slice(at), u: false });
  }
  return norm(out.map((r) => (r.u ? r : run(r.t, { b: r.b, i: r.i, a: r.a }))));
}
function flat(l: Inline[], f: Omit<Run, 't'>, out: Run[]): Run[] {
  for (const x of l) {
    if (typeof x === 'string') out.push(run(x.split(HOLD).join(''), f));
    else if ('b' in x) flat(x.b, { ...f, b: true }, out);
    else if ('i' in x) flat(x.i, { ...f, i: true }, out);
    else flat(x.c, { ...f, a: x.a }, out);
  }
  return out;
}
/**
 * The words of one line with their formatting, as markup.ts reads them. A written-out address stays the letters it was typed with (markup.ts shortens
 * it for the email), so typing one never moves the cursor. Where markup.ts's pieces can't be found again in the line, the address is held apart
 * while the marks are read, and found again afterwards, as before.
 */
export function runsOf(s: string): Run[] {
  // The email keeps the first 20,000 letters (markup.ts), and a line longer than that is read as plain words: a huge paste stays quick.
  if (s.length > LONGEST || stars(s)) return s ? [{ t: s }] : [];
  // A line is read many times over while a change settles (written out, read again, compared): the last few readings are kept, as copies.
  let r = recent.get(s);
  if (!r) { r = asRead(s) ?? held(s); recent.set(s, r); if (recent.size > 24) recent.delete(recent.keys().next().value!); }
  return r.map((x) => ({ ...x }));
}
const recent = new Map<string, Run[]>();
/**
 * 600 stars in a row or more: markup.ts looks up to 600 letters ahead from each of them for a closing mark, and such a line never reads the same way
 * twice, so every letter typed would cost seconds (Safari most). Nobody writes that; the box shows it as plain words.
 */
function stars(s: string) { for (let i = 0, n = 0; i < s.length; i++) { if (s.charCodeAt(i) !== 42) n = 0; else if (++n >= 600) return true; } return false; }
/**
 * markup.ts's own reading, with each address in the letters it was typed with: its pieces are found again in the line, mark by mark. An address
 * runs on as far as markup.ts lets it (stars right after it are part of it there, so they are here too). Null if a piece is not where it should be.
 */
function asRead(s: string): Run[] | null {
  const out: Run[] = []; let at = 0;
  const walk = (l: Inline[], f: Omit<Run, 't'>): boolean => {
    for (const x of l) {
      if (typeof x === 'string') { if (!s.startsWith(x, at)) return false; out.push(run(x, f)); at += x.length; continue; }
      if ('b' in x || 'i' in x) {
        const m = 'b' in x ? '**' : s[at] === '_' ? '_' : '*';
        if (!s.startsWith(m, at)) return false; at += m.length;
        if (!walk('b' in x ? x.b : x.i, { ...f, ...('b' in x ? { b: true } : { i: true }) }) || !s.startsWith(m, at)) return false; at += m.length; continue;
      }
      if (s[at] === '[') { at++; if (!walk(x.c, { ...f, a: x.a, u: undefined }) || !s.startsWith('](', at)) return false; const e = s.indexOf(')', at); if (e < 0) return false; at = e + 1; continue; }
      // A written-out address: "https://", its shortened words, and the "/" markup.ts took off the end.
      const short = typeof x.c[0] === 'string' ? x.c[0] : '', n = 8 + short.length;
      if (x.c.length !== 1 || !/^https:\/\//i.test(s.slice(at, at + 8)) || s.slice(at + 8, at + n) !== short) return false;
      const len = n + (s[at + n] === '/' ? 1 : 0); out.push(run(s.slice(at, at + len), { ...f, u: true })); at += len;
    }
    return true;
  };
  return walk(inline(s), {}) && at === s.length ? norm(out) : null;
}
function held(s: string): Run[] {
  const held = s.replace(/https:\/\//gi, (m, at: number) => (s.slice(Math.max(0, at - 2), at) === '](' ? m : `${m.slice(0, 6)}${HOLD}${m.slice(6)}`));
  return linkify(norm(flat(inline(held), {}, [])));
}

/* ---------- From markup, and back ---------- */
/** The lines of a text, one for each line typed, blank ones too, exactly as the plain box showed them. */
export function fromMd(text: string): Line[] {
  const lines: Line[] = []; let seen = 0;
  for (const l of String(text ?? '').replace(/\r\n?/g, '\n').replace(/[-]/g, '').split('\n')) {
    // Past what an email holds, the lines are only words: nothing of them goes out, and a huge paste stays quick.
    const o = l.match(OL), u = !o && l.match(UL), last = lines[lines.length - 1], words = seen > LONGEST ? (x: string) => (x ? [{ t: x }] : []) : runsOf; seen += l.length + 1;
    if (o) lines.push({ k: 'ol', s: Number(o[1]), r: words(l.slice(o[0].length)), md: l });
    else if (u) lines.push({ k: 'ul', r: words(l.slice(u[0].length)), md: l });
    // An indented line goes on with the item above it, as in markup.ts. The runs are joined once at the end, so many such lines cost little.
    else if (last && last.k !== 'p' && /^\s{2,}\S/.test(l)) { last.r.push({ t: ' ' }, ...words(l.trim())); last.md += `\n${l}`; }
    else lines.push({ k: 'p', r: words(l), md: l });
  }
  for (const l of lines) l.r = norm(l.r);
  if (!lines.length) lines.push({ k: 'p', r: [] });
  stamp(lines);
  return lines;
}
/** Where each line stands in its list: the first of a numbered list carries the number it starts with. */
function places(lines: Line[]): { first: boolean; start: number; n: number }[] {
  let k: Kind = 'p', start = 1, n = 0;
  return lines.map((l) => {
    if (l.k === 'p') { k = 'p'; return { first: false, start: 0, n: 0 }; }
    const first = l.k !== k; if (first) { k = l.k; start = l.k === 'ol' ? l.s ?? 1 : 0; n = 0; }
    return { first, start, n: n++ };
  });
}
const sigOf = (l: Line, first: boolean, start: number) => `${l.k}|${first ? start : ''}|${l.r.map((r) => `${r.b ? 1 : 0}${r.i ? 1 : 0}${r.a ?? ''}\u0001${r.t}`).join('\u0002')}`;
function stamp(lines: Line[]) { places(lines).forEach((p, i) => { if (lines[i].md !== undefined) lines[i].sig = sigOf(lines[i], p.first, p.start); }); }
/** Which lines nobody touched since they came as markup: they go out as their own letters, and are shown as markup.ts reads them already. */
export const untouched = (lines: Line[]) => { const at = places(lines); return lines.map((l, i) => l.md !== undefined && l.sig === sigOf(l, at[i].first, at[i].start)); };

const edges = (s: string) => s.match(/^(\s*)([^]*?)(\s*)$/)!;
const wrap = (m: string, s: string) => { const x = edges(s); return x[2] ? `${x[1]}${m}${x[2]}${m}${x[3]}` : s; };
/** Italic only works between words in markup.ts: a star next to a letter, a number or another star is no mark. Where it can't work, it is left out. */
function italics(rs: Run[], before: string, after: string): string {
  let out = '';
  for (let i = 0; i < rs.length;) {
    const on = !!rs[i].i; let j = i; while (j < rs.length && !!rs[j].i === on) j++;
    const t = textOf(rs.slice(i, j)), x = edges(t);
    if (!on || !x[2]) { out += t; i = j; continue; }
    const b = x[1] ? x[1].slice(-1) : out ? out.slice(-1) : before.slice(-1), a = x[3] ? ' ' : j < rs.length ? rs[j].t[0] : after;
    const fits = !/[*\p{L}\p{N}\\]/u.test(b) && !/[*\p{L}\p{N}]/u.test(a ?? '') && !/^\*/.test(x[2]) && !/[*\\]$/.test(x[2]);
    out += fits ? `${x[1]}*${x[2]}*${x[3]}` : t; i = j;
  }
  return out;
}
function marks(rs: Run[], before: string, after: string, italic: boolean): string {
  let out = '';
  for (let i = 0; i < rs.length;) {
    const on = !!rs[i].b; let j = i; while (j < rs.length && !!rs[j].b === on) j++;
    const seg = rs.slice(i, j), next = j < rs.length ? '*' : after;
    const inner = italic ? (on ? italics(seg, '', '') : italics(seg, out ? out.slice(-1) : before.slice(-1), next)) : textOf(seg);
    out += on ? wrap('**', inner) : inner; i = j;
  }
  return out;
}
function body(rs: Run[], italic: boolean, bold: boolean): string {
  let out = '';
  for (let i = 0; i < rs.length;) {
    const a = rs[i].a; let j = i; while (j < rs.length && rs[j].a === a) j++;
    const seg = bold ? rs.slice(i, j) : rs.slice(i, j).map((r) => ({ ...r, b: false })), after = j < rs.length ? (rs[j].a ? '[' : rs[j].t[0]) : '';
    if (!a) out += marks(seg, out.slice(-1), after, italic);
    else {
      const x = edges(marks(seg, '', '', italic).replace(/[[\]]/g, '')), href = a.replace(/\(/g, '%28').replace(/\)/g, '%29');
      out += x[2] && x[2].length <= 300 ? `${x[1]}[${x[2]}](${href})${x[3]}` : `${x[0]} ${href}`;
    }
    i = j;
  }
  return out;
}
const looks = (rs: Run[]) => rs.map((r) => r.t.replace(/\s/g, ' ')).join('');
/** One line's words as markup. Where markup.ts would read the marks otherwise (a rare clash of stars), less formatting goes out rather than stray stars. */
export function inlineMd(rs: Run[]): string {
  const want = looks(rs);
  for (const [italic, bold] of [[true, true], [false, true], [false, false]] as const) { const s = body(rs, italic, bold); if (looks(runsOf(s)) === want) return s; }
  return textOf(rs);
}
/** The whole text, as the plain box held it. A line that wasn't touched goes out with its own letters. */
export function toMd(lines: Line[]): string {
  const at = places(lines);
  return lines.map((l, i) => {
    const p = at[i];
    if (l.md !== undefined && l.sig === sigOf(l, p.first, p.start)) return l.md;
    let s = inlineMd(l.r);
    // An item with no words yet: "2. " alone would go out as the letters "2.", so it goes out as nothing.
    if (l.k !== 'p' && !s.trim()) return '';
    if (l.k === 'ol') return `${p.start + p.n}. ${s}`;
    if (l.k === 'ul') return `- ${s}`;
    // A paragraph line must not read as an item, or as the rest of the item above it.
    if (i > 0 && lines[i - 1].k !== 'p' && /^\s{2,}\S/.test(s)) s = s.trimStart();
    return s;
  }).join('\n');
}

/** Whether two lines look the same. Bold or italic on a space is nothing anybody sees; which letters link is. */
export function alike(x: Run[], y: Run[], links = true): boolean {
  const flat = (rs: Run[]) => rs.flatMap((r) => [...r.t].map((c) => `${c}${/\s/.test(c) ? '' : `${r.b ? 'b' : ''}${r.i ? 'i' : ''}`}|${r.a ?? ''}|${links && r.u ? 'u' : ''}`));
  const a = flat(x), b = flat(y); return a.length === b.length && a.every((c, i) => c === b[i]);
}
/**
 * What a line typed into the box really says, as markup.ts reads it. Read once, a line can still say something else when it is written out again
 * (a link whose words began with "[" loses it, and then its link), so it is read until it says the same twice: what is shown is what goes out.
 */
export const truth = (l: Line) => { let r = runsOf(inlineMd(l.r)); for (let k = 0; k < 4; k++) { const again = runsOf(inlineMd(r)); if (alike(again, r)) return again; r = again; } return runsOf(textOf(r)); };
/** Where a place in a line moves when the line is read again: a mark is put there and looked for. */
export function follow(rs: Run[], col: number, to: Run[]): number {
  const marked = [...cut(rs, 0, col), { t: MARK }, ...cut(rs, col)].map((r) => (r.t === MARK ? { ...flagsAt(rs, col), t: MARK } : r));
  const t = textOf(runsOf(inlineMd(norm(marked)))), at = t.indexOf(MARK);
  return at < 0 ? Math.min(col, textOf(to).length) : Math.min(at, textOf(to).length);
}
/**
 * A paragraph line that goes out starting with "1. " or "- " is an item in the email (Enter before "1. ", Backspace at the start of an item "2. x",
 * a list switched off), so it is one in the box too. `move`: where a place in the text goes once those letters are gone.
 */
export function asItems(lines: Line[]): { lines: Line[]; move: (off: number) => number } {
  const gone: [number, number][] = [], s = starts(lines);
  const out = lines.map((l, i): Line => {
    if (l.k !== 'p' || l.md !== undefined) return l;
    const md = inlineMd(l.r), o = md.match(OL), m = o ?? md.match(UL); if (!m) return l;
    gone.push([s[i], m[0].length]);
    return o ? { k: 'ol', s: Number(o[1]), r: norm(cut(l.r, m[0].length)) } : { k: 'ul', r: norm(cut(l.r, m[0].length)) };
  });
  const move = (off: number) => { let d = 0; for (const [at, n] of gone) d += off >= at + n ? n : off > at ? off - at : 0; return off - d; };
  return { lines: out, move };
}
/** "1. " or "- " typed at the start of a line. */
export const typedList = (t: string): { k: 'ol' | 'ul'; s?: number; n: number } | null => {
  const o = t.match(TYPED_OL); if (o) return { k: 'ol', s: Number(o[1]), n: o[0].length };
  const u = t.match(TYPED_UL); return u ? { k: 'ul', n: u[0].length } : null;
};

/* ---------- Places in the text ---------- */
export const starts = (lines: Line[]) => { const s: number[] = []; let n = 0; for (const l of lines) { s.push(n); n += lenOf(l) + 1; } return s; };
export const total = (lines: Line[]) => lines.reduce((n, l) => n + lenOf(l) + 1, 0) - 1;
export function pos(lines: Line[], off: number): [number, number] {
  let n = 0;
  for (let i = 0; i < lines.length; i++) { const L = lenOf(lines[i]); if (off <= n + L) return [i, Math.max(0, off - n)]; n += L + 1; }
  const i = lines.length - 1; return [i, lenOf(lines[i])];
}

/* ---------- Changes to the lines ---------- */
const blank = (k: Kind = 'p'): Line => ({ k, r: [] });
/** Takes out what lies between two places and puts other lines there. The first line keeps its kind, unless it was empty before. */
export function splice(lines: Line[], a: number, b: number, frag: Line[]): { lines: Line[]; at: number } {
  // Everything selected, and taken out or written over: the box starts again from an empty line, not inside the list it began with.
  if (a <= 0 && b > a && b >= total(lines)) { lines = [blank()]; a = b = 0; }
  const L = lines.slice(), [la, ca] = pos(L, a), [lb, cb] = pos(L, b), A = L[la], head = cut(A.r, 0, ca), tail = cut(L[lb].r, cb);
  const f = frag.length ? frag : [blank()], s = starts(L)[la];
  let out: Line[], at: number;
  // Into an empty line, a pasted item stays an item.
  if (f.length === 1) { const into = ca === 0 && A.k === 'p' && !lenOf(A) && f[0].k !== 'p'; out = [{ k: into ? f[0].k : A.k, s: into ? f[0].s : A.s, r: norm([...head, ...f[0].r]) }]; at = s + textOf(out[0].r).length; out[0].r = norm([...out[0].r, ...tail]); }
  else {
    const empty = !textOf(head).trim() && ca === 0, first: Line = { k: empty ? f[0].k : A.k, s: empty ? f[0].s : A.s, r: norm([...head, ...f[0].r]) }, z = f[f.length - 1];
    out = [first, ...f.slice(1, -1), { k: z.k, s: z.s, r: norm([...z.r, ...tail]), ...(tail.length ? {} : { md: z.md, sig: z.sig }) }];
    at = s + out.slice(0, -1).reduce((n, l) => n + lenOf(l) + 1, 0) + textOf(z.r).length;
  }
  L.splice(la, lb - la + 1, ...out);
  return { lines: L, at };
}
/** Enter: a new line, or a new item. In an empty item the list ends, with a blank line after it, as two Enters in the plain box. */
export function enter(lines: Line[], a: number, b: number): { lines: Line[]; at: number } {
  const { lines: L, at } = splice(lines, a, b, []), [i, col] = pos(L, at), l = L[i];
  if (l.k !== 'p' && !textOf(l.r).trim()) {
    const last = !L[i + 1] || L[i + 1].k !== l.k; L[i] = blank();
    if (!last) return { lines: L, at };
    if (L[i + 1] && !lenOf(L[i + 1])) return { lines: L, at: at + 1 };
    L.splice(i + 1, 0, blank()); return { lines: L, at: at + 1 };
  }
  L.splice(i, 1, { k: l.k, s: l.s, r: cut(l.r, 0, col) }, { k: l.k, r: cut(l.r, col) });
  return { lines: L, at: at + 1 };
}
/** Backspace at the start of a line: an item leaves its list; a paragraph line joins the line above. Null when there is nothing to do. */
export function backAtStart(lines: Line[], i: number): { lines: Line[]; at: number } | null {
  const L = lines.slice(), l = L[i], s = starts(L)[i];
  if (l.k !== 'p') { L[i] = { k: 'p', r: l.r }; return { lines: L, at: s }; }
  if (i === 0) return null;
  const p = L[i - 1]; L.splice(i - 1, 2, { k: p.k, s: p.s, r: norm([...p.r, ...l.r]) }); return { lines: L, at: s - 1 };
}
/** Delete at the end of a line: the next line joins this one. */
export function joinNext(lines: Line[], i: number): { lines: Line[]; at: number } | null {
  if (i >= lines.length - 1) return null;
  const L = lines.slice(), l = L[i], at = starts(L)[i] + lenOf(l); L.splice(i, 2, { k: l.k, s: l.s, r: norm([...l.r, ...L[i + 1].r]) }); return { lines: L, at };
}
/** Changes the runs between two places. */
export function mapRange(lines: Line[], a: number, b: number, f: (r: Run) => Run): Line[] {
  const L = lines.slice(), [la, ca] = pos(L, a), [lb, cb] = pos(L, b);
  for (let i = la; i <= lb; i++) {
    const l = L[i], from = i === la ? ca : 0, to = i === lb ? cb : lenOf(l);
    if (to <= from) continue;
    L[i] = { k: l.k, s: l.s, r: norm([...cut(l.r, 0, from), ...cut(l.r, from, to).map(f), ...cut(l.r, to)]) };
  }
  return L;
}
export const runsIn = (lines: Line[], a: number, b: number) => { const [la, ca] = pos(lines, a), [lb, cb] = pos(lines, b); const out: Run[] = []; for (let i = la; i <= lb; i++) out.push(...cut(lines[i].r, i === la ? ca : 0, i === lb ? cb : Infinity)); return out; };
/** Bold or italic on everything selected, or off again when all of it has it already. */
export function toggle(lines: Line[], a: number, b: number, flag: 'b' | 'i'): Line[] {
  const has = runsIn(lines, a, b).filter((r) => r.t.trim()), on = !has.length || !has.every((r) => r[flag]);
  return mapRange(lines, a, b, (r) => ({ ...r, [flag]: on || undefined }));
}
/** The selected lines become a list, or stop being one. Blank lines in between stay blank. */
export function list(lines: Line[], a: number, b: number, k: 'ol' | 'ul'): Line[] {
  const L = lines.slice(), [la] = pos(L, a), [lb0, cb] = pos(L, b), lb = b > a && cb === 0 && lb0 > la ? lb0 - 1 : lb0;
  const rows = L.slice(la, lb + 1), full = rows.filter((l) => textOf(l.r).trim()), off = full.length > 0 && full.every((l) => l.k === k);
  for (let i = la; i <= lb; i++) { const l = L[i]; if (off) L[i] = { k: 'p', r: l.r }; else if (textOf(l.r).trim() || la === lb) L[i] = { k, r: l.r }; }
  return L;
}
/** The link around a place: where its words start and end. */
export function linkAt(lines: Line[], off: number): { a: number; b: number; href: string } | null {
  const [i, col] = pos(lines, off), s = starts(lines)[i], rs = lines[i].r; let at = 0;
  for (let k = 0; k < rs.length; k++) {
    const e = at + rs[k].t.length;
    if (rs[k].a && col >= at && col <= e) { let x = k, y = k; while (x > 0 && rs[x - 1].a === rs[k].a) x--; while (y < rs.length - 1 && rs[y + 1].a === rs[k].a) y++; const from = rs.slice(0, x).reduce((n, r) => n + r.t.length, 0), to = from + textOf(rs.slice(x, y + 1)).length; return { a: s + from, b: s + to, href: rs[k].a! }; }
    at = e;
  }
  return null;
}

/* ---------- The page ---------- */
const SKIP = /^(SCRIPT|STYLE|TEMPLATE|SVG|MATH|IMG|PICTURE|VIDEO|AUDIO|IFRAME|FRAME|OBJECT|EMBED|CANVAS|INPUT|BUTTON|SELECT|TEXTAREA|NOSCRIPT|HEAD|TITLE|META|LINK|BASE|FORM)$/;
const BLOCK = /^(P|DIV|H[1-6]|BLOCKQUOTE|PRE|SECTION|ARTICLE|HEADER|FOOTER|TABLE|TBODY|THEAD|TR|TD|TH|DL|DT|DD|FIGURE|ADDRESS|ASIDE|NAV|MAIN|HR)$/;
export type Read = { lines: Line[]; at: Map<Text, [number, number]>; texts: [Text, number][][]; blocks: (Element | null)[] };
const clean = (s: string) => s.replace(ZW, '').replace(/[ \n\r]/g, ' ');
/** The lines that stand in the box, whatever the browser made of it. */
export function read(root: HTMLElement, raw?: Raw): Read {
  const lines: Line[] = [], at = new Map<Text, [number, number]>(), texts: [Text, number][][] = [], blocks: (Element | null)[] = [];
  let cur: Line | null = null, brk = false, len = 0;
  const open = (k: Kind, s: number | undefined, block: Element | null) => {
    cur = { k, r: [] }; if (s !== undefined) cur.s = s; lines.push(cur); texts.push([]); blocks.push(block); brk = false; len = 0;
    const m = block && raw?.get(block); if (m) { cur.md = m.md; cur.sig = m.sig; }
  };
  type Ctx = { k: Kind; s?: number; block: Element | null };
  const lazy = (c: Ctx) => { if (!cur) { open(c.k, c.s, c.block); c.s = undefined; } else if (brk) open(cur.k, undefined, null); };
  const walk = (node: Node, f: Omit<Run, 't'>, c: Ctx) => {
    for (const n of Array.from(node.childNodes)) {
      if (n.nodeType === 3) {
        const t = n as Text, s = clean(t.data); if (!s && !t.data) continue; lazy(c);
        at.set(t, [lines.length - 1, len]); texts[texts.length - 1].push([t, len]);
        // Joined to the run before it when it looks the same: each letter is looked at once, however many pieces a line has.
        if (s) { const r = run(s, f), l = cur!.r[cur!.r.length - 1]; if (l && same(l, r)) l.t += s; else cur!.r.push(r); len += s.length; }
        continue;
      }
      if (n.nodeType !== 1) continue;
      const e = n as Element, tag = e.tagName.toUpperCase();
      if (SKIP.test(tag)) continue;
      // A lone <br> the browser leaves between or after lines only holds a place open.
      if (tag === 'BR') { if (!cur && !c.block && lines.length && !n.nextSibling) continue; lazy(c); brk = true; continue; }
      if (tag === 'OL' || tag === 'UL') {
        const k: Kind = tag === 'OL' ? 'ol' : 'ul'; let first = true; cur = null;
        for (const li of Array.from(e.childNodes)) {
          if (li.nodeType === 1 && (li as Element).tagName.toUpperCase() === 'LI') {
            const before = lines.length, s = k === 'ol' && first ? Math.max(0, Number((e as HTMLOListElement).getAttribute('start')) || 1) : undefined; first = false; cur = null;
            walk(li, f, { k, s, block: li as Element }); if (lines.length === before) open(k, s, li as Element); cur = null;
          } else walk(li, f, { k, block: null });
        }
        cur = null; continue;
      }
      if (tag === 'LI') { const before = lines.length; cur = null; walk(e, f, { k: 'ul', block: e }); if (lines.length === before) open('ul', undefined, e); cur = null; continue; }
      if (BLOCK.test(tag)) {
        // The first block inside an item is the item's own line (Google Docs writes <li><p>).
        if (c.block && c.block.tagName === 'LI' && (!cur || blocks[blocks.length - 1] === c.block) && !(cur && len)) { walk(e, f, c); continue; }
        const before = lines.length; cur = null; walk(e, f, { k: 'p', block: e }); if (lines.length === before) open('p', undefined, e); cur = null; continue;
      }
      if (tag === 'STRONG' || tag === 'B') walk(e, { ...f, b: true }, c);
      else if (tag === 'EM' || tag === 'I') walk(e, { ...f, i: true }, c);
      else if (tag === 'A') {
        const h = safeHref(e.getAttribute('href') ?? ''), words = clean(e.textContent ?? '').trim();
        walk(e, !h ? f : /^https:\/\/\S+$/i.test(words) && safeHref(words) === h ? { ...f, u: true, a: undefined } : { ...f, a: h, u: undefined }, c);
      } else walk(e, f, c);
    }
  };
  walk(root, {}, { k: 'p', block: null });
  if (!lines.length) open('p', undefined, null);
  return { lines, at, texts, blocks };
}
/** The place of a point of the page in the text. */
export function offsetOf(root: HTMLElement, R: Read, node: Node, off: number): number {
  const s = starts(R.lines);
  if (node.nodeType === 3) { const p = R.at.get(node as Text); if (p) return s[p[0]] + p[1] + clean((node as Text).data.slice(0, off)).length; }
  if (node !== root && !root.contains(node)) return 0;
  // Whatever text stands before the point.
  const here = document.createRange(); here.setStart(node, off); let best = 0;
  for (const [t, [i, col]] of R.at) { if (here.comparePoint(t, t.data.length) > 0) break; best = s[i] + col + clean(t.data).length; }
  // Inside a line: at least its start.
  for (let i = R.blocks.length - 1; i >= 0; i--) { const b = R.blocks[i]; if (b && (b === node || b.contains(node))) return Math.max(s[i], best); }
  // Between lines: the start of the next one.
  const after = node.nodeType === 1 ? node.childNodes[off] : undefined;
  if (after) for (let i = 0; i < R.blocks.length; i++) { const b = R.blocks[i]; if (b && (b === after || after.contains(b))) return s[i]; }
  return after ? best : Math.max(best, node === root ? total(R.lines) : best);
}
const inLink = (n: Node, root: Node) => { for (let x: Node | null = n.parentNode; x && x !== root; x = x.parentNode) if ((x as Element).tagName === 'A') return true; return false; };
/** The point of the page at a place in the text. At the end of bold words it stays inside them, so typing goes on in bold; after a link it goes outside. */
export function pointAt(root: HTMLElement, R: Read, off: number): [Node, number] {
  const [i, col] = pos(R.lines, off), ts = R.texts[i] ?? [];
  for (let k = 0; k < ts.length; k++) {
    const [t, c] = ts[k], L = clean(t.data).length, next = ts[k + 1];
    if (col < c + L || (col === c + L && (!next || !inLink(t, root) || inLink(next[0], root)))) {
      let n = col - c, j = 0; while (j < t.data.length && (n > 0 || t.data[j] === '​')) { if (t.data[j] !== '​') n--; j++; }
      return [t, Math.min(j, t.data.length)];
    }
  }
  const b = R.blocks[i]; if (b) return [b, 0];
  return [root, root.childNodes.length];
}

function h(tag: string, doc: Document) { return doc.createElement(tag); }
/**
 * Where a link with words over it goes, shown after its words (richbox.css), unless it goes to gerz.dev or its words are its address: words pasted
 * from a client's email or a page can't hide another address, as agent.ts does for the assistant's drafts. Short, and in the letters of the address (an IDN host as xn--).
 */
export function shownTo(href: string, words: string): string {
  const bare = (s: string) => s.trim().replace(/^(https?:\/\/|mailto:)/i, '').replace(/^www\./i, '').replace(/\/$/, '').toLowerCase();
  if (/^https:\/\/(www\.)?gerz\.dev(\/|$)/i.test(href) || bare(words) === bare(href)) return '';
  const to = href.replace(/^(https:\/\/|mailto:)/i, '').replace(/\/$/, '');
  return to.length > 48 ? `${to.slice(0, 47)}…` : to;
}
/** One line's words as elements: strong, em, a, and text. */
function words(parent: Element, rs: Run[], doc: Document) {
  let a: Element | null = null, key = '';
  rs.forEach((r, k) => {
    let n: Node = doc.createTextNode(r.t);
    if (r.i) { const e = h('em', doc); e.appendChild(n); n = e; }
    if (r.b) { const e = h('strong', doc); e.appendChild(n); n = e; }
    const kind = r.a ? `a${r.a}` : r.u ? 'u' : '';
    if (!kind) { a = null; key = ''; parent.appendChild(n); return; }
    if (!a || key !== kind) {
      let href = r.a ?? null;
      if (!href) { let t = ''; for (let j = k; j < rs.length && rs[j].u; j++) t += rs[j].t; href = safeHref(t); }
      if (!href) { a = null; key = ''; parent.appendChild(n); return; }
      a = h('a', doc); a.setAttribute('href', href); parent.appendChild(a); key = kind;
      if (r.a) { let t = ''; for (let j = k; j < rs.length && rs[j].a === r.a; j++) t += rs[j].t; const to = shownTo(href, t); if (to) a.setAttribute('data-to', to); }
    }
    a.appendChild(n);
  });
  if (!parent.firstChild) parent.appendChild(h('br', doc));
}
/** The elements for all lines: p for a line, ol or ul with li for a list. */
export function build(lines: Line[], doc: Document, raw: Raw): Node[] {
  const out: Node[] = []; let lst: Element | null = null;
  for (const l of lines) {
    let e: Element;
    if (l.k === 'p') { lst = null; e = h('p', doc); out.push(e); }
    else {
      if (!lst || lst.tagName.toLowerCase() !== l.k) { lst = h(l.k, doc); if (l.k === 'ol' && (l.s ?? 1) !== 1) lst.setAttribute('start', String(l.s)); out.push(lst); }
      e = h('li', doc); lst.appendChild(e);
    }
    words(e, l.r, doc); if (l.md !== undefined) raw.set(e, { md: l.md, sig: l.sig });
  }
  return out;
}
const lineEls = (n: Node): Element[] => (n.nodeType !== 1 ? [] : /^(OL|UL)$/.test((n as Element).tagName) ? Array.from((n as Element).children) : [n as Element]);
/** Puts the lines into the box. What stands there already and looks the same stays, so a caret or a word being typed elsewhere is not touched. */
export function render(root: HTMLElement, lines: Line[], raw: Raw): boolean[] {
  const fresh = build(lines, root.ownerDocument, raw), old = Array.from(root.childNodes), kept: boolean[] = [];
  fresh.forEach((n, i) => {
    const o = old[i];
    if (o && o.isEqualNode(n)) { const a = lineEls(o), b = lineEls(n); b.forEach((e, j) => { const m = raw.get(e); if (m) raw.set(a[j], m); else if (a[j]) raw.delete(a[j]); }); kept.push(true); return; }
    if (o) root.replaceChild(n, o); else root.appendChild(n); kept.push(false);
  });
  for (let i = fresh.length; i < old.length; i++) root.removeChild(old[i]);
  return kept;
}
/** Whether the box holds only what render makes: p, ol and ul at the top, li in lists, and strong, em, a and br in a line, with no other attributes. */
export function tidy(root: HTMLElement): boolean {
  const okIn = (e: Element): boolean => {
    for (const n of Array.from(e.childNodes)) {
      if (n.nodeType === 3) continue;
      if (n.nodeType !== 1) return false;
      const c = n as Element, t = c.tagName;
      if (!/^(STRONG|EM|A|BR)$/.test(t) || c.attributes.length > (t === 'A' ? 1 + +c.hasAttribute('data-to') : 0) || (t === 'A' && !c.hasAttribute('href')) || !okIn(c)) return false;
    }
    return true;
  };
  for (const n of Array.from(root.childNodes)) {
    if (n.nodeType !== 1) return false;
    const e = n as Element, t = e.tagName;
    if (t === 'P') { if (e.attributes.length || !e.firstChild || !okIn(e)) return false; }
    else if (t === 'OL' || t === 'UL') { if (!e.firstChild || e.attributes.length > (t === 'OL' && e.hasAttribute('start') ? 1 : 0)) return false; for (const li of Array.from(e.childNodes)) if (li.nodeType !== 1 || (li as Element).tagName !== 'LI' || (li as Element).attributes.length || !li.firstChild || !okIn(li as Element)) return false; }
    else return false;
  }
  return root.childNodes.length > 0;
}
/** The look at a place on the page: bold, italic, inside a link, in which list. */
export function flagsOfNode(root: HTMLElement, node: Node | null, off: number): { b: boolean; i: boolean; a: boolean; list: '' | 'ol' | 'ul' } {
  let n: Node | null = node;
  if (n && n.nodeType === 1) { const before = n.childNodes[off - 1], after = n.childNodes[off]; if (before) { n = before; while (n.lastChild && !/^(OL|UL|P|LI)$/.test((n as Element).tagName ?? '')) n = n.lastChild; } else if (after) { n = after; while (n.firstChild && !/^(OL|UL)$/.test((n as Element).tagName ?? '')) n = n.firstChild; } }
  const o = { b: false, i: false, a: false, list: '' as '' | 'ol' | 'ul' };
  for (let x: Node | null = n; x && x !== root; x = x.parentNode) {
    const t = (x as Element).tagName;
    if (t === 'STRONG' || t === 'B') o.b = true; else if (t === 'EM' || t === 'I') o.i = true; else if (t === 'A') o.a = true;
    else if (t === 'LI' && !o.list) o.list = (x.parentNode as Element)?.tagName === 'OL' ? 'ol' : 'ul';
  }
  return o;
}
