/**
 * Light formatting in messages to clients, as Alex asked on December 18, 2026 (ALEX-WORDS #138): **bold**, *italic*, lists and links, in plain text.
 * The text is stored as typed. Each channel gets its own version from here: HTML for an email (with its plain twin), WhatsApp's own marks, plain text for Instagram,
 * and the same pieces for the admin and the client's page. Nothing in the text ever becomes a tag: every letter is escaped, and a link opens only https: or mailto:.
 */

export type Inline = string | { b: Inline[] } | { i: Inline[] } | { a: string; c: Inline[] };
/** A paragraph (its lines), or a list (its items). `gap`: a blank line stood before it. */
export type Block = { gap: boolean } & ({ p: Inline[][] } | { ul: Inline[][] } | { ol: Inline[][]; start: number });

const LONGEST = 20_000;
/** Letters nobody sees, or that turn the text around: in an address they would let it read as another one. */
const HIDDEN = /[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/;
/**
 * An address that may become a link: https with a host, or mailto with one plain address. Anything else, javascript: and data: too, stays text.
 * No hidden or reversing letters, and no "%" in a mailto, where an encoded comma, line break or "?" would add a second address or a header.
 */
export function safeHref(raw: string): string | null {
  const u = raw.trim();
  if (HIDDEN.test(u)) return null;
  if (/^mailto:/i.test(u)) return /^mailto:[\w.!#$+\-=^~]{1,64}@[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.\p{L}{2,}$/iu.test(u) ? `mailto:${u.slice(7)}` : null;
  if (!/^https:\/\/[^\s<>"'`\\\u0000-\u001f\u007f-\u009f]+$/i.test(u) || u.length > 2000) return null;
  try { const x = new URL(u); return x.protocol === 'https:' && x.hostname && !x.username && !x.password ? x.href : null; } catch { return null; }
}

/** Which links of a text may be links. One that may not stays words, with where it goes written after them. */
export type May = (href: string) => boolean;
/**
 * A host a client can open (the preview link of the loop review, December 18, 2026, server/loop.ts): on the open web, no address on Alex's Mac, no repository and no sign-in to our admin.
 * A dot at the end is the same host (localhost., gerz.dev.). A name without a dot (a Mac's name) or with an empty part (.gerz.dev, gerz..dev) is no address on the web,
 * and neither are the endings that are never given out on the web (lan, home, corp, localdomain, alt, onion).
 */
export const clientHost = (hostname: string) => { const h = hostname.replace(/\.+$/, ''); return h.includes('.') && !h.split('.').includes('') && !/^(localhost|.*\.(local|localhost|internal|test|invalid|example|arpa|lan|home|corp|localdomain|alt|onion)|[\d.]+|\[.*\])$/i.test(h) && !/^(.+\.)?(github\.com|gitlab\.com|bitbucket\.org|gerz\.dev)$/i.test(h); };
/** The links of an update made in the loop: https to a host the client can open, by the same rule as its preview link. Anything else, mailto too, stays words. */
export const updateLink: May = (href) => { try { const u = new URL(href); return u.protocol === 'https:' && !u.username && !u.password && clientHost(u.hostname); } catch { return false; } };
/** Words that name an address of their own, other than where the link goes: "gerz.dev/login" on a link to another host. Where links are limited (`may`), such words are no link, and where it goes is written after them. */
const otherHost = (words: string, href: string) => {
  if (HIDDEN.test(words)) return true; // Letters that turn the words around can make any of them read as an address.
  let to: string; try { to = new URL(href).hostname.replace(/^www\./, ''); } catch { return true; }
  return [...words.matchAll(/(?:[\p{L}\p{N}-]+[.\u3002\uFF0E\uFF61])+\p{L}{2,}/gu)].some((m) => { try { return new URL(`https://${m[0]}`).hostname.replace(/^www\./, '') !== to; } catch { return true; } });
};

/** A bare address ends before the punctuation of the sentence around it. Every pattern has a bounded length, so a long line costs little. */
const BARE = /\bhttps?:\/\/[^\s<>"]{0,2000}[^\s<>"'\u2019\u201D.,;:!?)\]*_]/g;
const LINK = /\[([^\]\n]{1,300})\]\(([^()\s]{1,2000})\)/g;
const BOLD = /\*\*(?=\S)([^\n]{0,600}?\S)\*\*(?!\*)/g;
const STAR = /(^|[^*\p{L}\p{N}\\])\*(?=[^\s*])([^\n]{0,600}?(?:[^\s*\\]|\*\*))\*(?![*\p{L}\p{N}])/gu;
const UNDER = /(^|[^\p{L}\p{N}_\\])_(?=[^\s_])([^_\n]{0,600}?[^\s_\\])_(?![\p{L}\p{N}_])/gu;
const KINDS = [[LINK, 'link'], [BARE, 'bare'], [BOLD, 'b'], [STAR, 'i'], [UNDER, 'i']] as const;

/** Italic marks take the letter before them along (group 1), because older iPhones know no look-behind in patterns. */
const start = (m: RegExpExecArray, kind: string) => m.index + (kind === 'i' ? m[1].length : 0);
/** The words of a piece, without marks. */
const textOf = (l: Inline[]): string => l.map((x) => (typeof x === 'string' ? x : 'b' in x ? textOf(x.b) : 'i' in x ? textOf(x.i) : textOf(x.c))).join('');
/** The words of one line, with their marks. `links`: false inside a link's own words. `may`: which links may be links (all safe ones when left out). */
export function inline(s: string, links = true, depth = 0, may?: May): Inline[] {
  const out: Inline[] = [], next: (RegExpExecArray | null | undefined)[] = [];
  const push = (x: string) => { if (!x) return; if (typeof out.at(-1) === 'string') out[out.length - 1] += x; else out.push(x); };
  for (let at = 0; at < s.length;) {
    // The earliest mark wins; at the same place a link comes first, so marks inside an address stay as they are. A match is looked for again only once it lies behind.
    let best = -1;
    KINDS.forEach(([re, kind], k) => {
      if ((!links && (kind === 'link' || kind === 'bare')) || depth > 5) return;
      if (next[k] === undefined || (next[k] && start(next[k]!, kind) < at)) { re.lastIndex = Math.max(0, kind === 'i' ? at - 1 : at); next[k] = re.exec(s); if (next[k] && start(next[k]!, kind) < at) { re.lastIndex = at; next[k] = re.exec(s); } }
      if (next[k] && (best < 0 || start(next[k]!, kind) < start(next[best]!, KINDS[best][1]))) best = k;
    });
    if (best < 0) { push(s.slice(at)); break; }
    const m = next[best]!, kind = KINDS[best][1];
    push(s.slice(at, start(m, kind)));
    if (kind === 'link') {
      const href = safeHref(m[2]), c = href ? inline(m[1], false, depth + 1, may) : [];
      if (!href) push(m[0]);
      else if (!may || (may(href) && !otherHost(textOf(c), href))) out.push({ a: href, c });
      else { c.forEach((x) => (typeof x === 'string' ? push(x) : out.push(x))); push(bare(textOf(c)) === bare(href) ? '' : ` (${href.replace(/^mailto:/i, '')})`); } // Words that may not be a link still say where they go.
    }
    else if (kind === 'bare') { const href = safeHref(m[0]); if (href && (!may || may(href))) out.push({ a: href, c: [m[0].replace(/^https:\/\//i, '').replace(/\/$/, '')] }); else push(m[0]); }
    else out.push(kind === 'b' ? { b: inline(m[1], links, depth + 1, may) } : { i: inline(m[2], links, depth + 1, may) });
    at = m.index + m[0].length;
  }
  return out;
}

const OL = /^ {0,3}(\d{1,3})[.)][ \t]+(?=\S)/, UL = /^ {0,3}[-*•][ \t]+(?=\S)/;
/** Paragraphs and lists. A list may follow a line of text directly ("My questions:" and then "1. ..."), and keeps the number it starts with. */
export function parse(text: string, may?: May): Block[] {
  const blocks: Block[] = [], words = (t: string) => inline(t, true, 0, may);
  String(text ?? '').slice(0, LONGEST).replace(/\r\n?/g, '\n').trim().split(/\n[ \t]*\n\s*/).forEach((chunk, n) => {
    let gap = n > 0;
    for (const raw of chunk.split('\n')) {
      const line = raw.replace(/\s+$/, ''), o = line.match(OL), u = !o && line.match(UL), last = blocks.at(-1), here = !gap && last;
      if (o) { const item = words(line.slice(o[0].length)); if (here && 'ol' in last) last.ol.push(item); else blocks.push({ gap, ol: [item], start: Number(o[1]) }); }
      else if (u) { const item = words(line.slice(u[0].length)); if (here && 'ul' in last) last.ul.push(item); else blocks.push({ gap, ul: [item] }); }
      else if (here && !('p' in last) && /^\s{2,}\S/.test(line)) { const l = 'ol' in last ? last.ol : last.ul; l[l.length - 1] = [...l[l.length - 1], ' ', ...words(line.trim())]; } // An indented line goes on with the item above it.
      else if (here && 'p' in last) last.p.push(words(line));
      else blocks.push({ gap, p: [words(line)] });
      gap = false;
    }
  });
  return blocks;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
/** Inline styles for each tag, for mail programs that ignore style sheets. */
export type Looks = Partial<Record<'p' | 'ul' | 'ol' | 'li' | 'a' | 'strong' | 'em', string>>;
const tag = (name: keyof Looks, look: Looks, more = '') => `<${name}${more}${look[name] ? ` style="${esc(look[name]!)}"` : ''}>`;
function inlineHtml(l: Inline[], look: Looks): string {
  return l.map((x) => (typeof x === 'string' ? esc(x) : 'b' in x ? `${tag('strong', look)}${inlineHtml(x.b, look)}</strong>` : 'i' in x ? `${tag('em', look)}${inlineHtml(x.i, look)}</em>` : `${tag('a', look, ` href="${esc(x.a)}"`)}${inlineHtml(x.c, look)}</a>`)).join('');
}
/** For an email: p, strong, em, ol, ul, li and a, nothing else. `may`: which links may be links. */
export function toHtml(text: string, look: Looks = {}, may?: May): string {
  return parse(text, may).map((b) => ('p' in b ? `${tag('p', look)}${b.p.map((l) => inlineHtml(l, look)).join('<br>')}</p>`
    : 'ol' in b ? `${tag('ol', look, b.start !== 1 ? ` start="${b.start}"` : '')}${b.ol.map((l) => `${tag('li', look)}${inlineHtml(l, look)}</li>`).join('')}</ol>`
    : `${tag('ul', look)}${b.ul.map((l) => `${tag('li', look)}${inlineHtml(l, look)}</li>`).join('')}</ul>`)).join('');
}

/** How an address is written out where nothing can be tapped: the address alone when the words are the address. */
const bare = (s: string) => s.trim().replace(/^(https?:\/\/|mailto:)/i, '').replace(/^www\./i, '').replace(/\/$/, '').toLowerCase();
const spelled = (a: string, words: string) => { const shown = a.replace(/^mailto:/, ''); return !words.trim() || bare(words) === bare(a) ? shown : `${words} (${shown})`; };
function inlineText(l: Inline[], bold: (s: string) => string, italic: (s: string) => string): string {
  return l.map((x) => (typeof x === 'string' ? x : 'b' in x ? bold(inlineText(x.b, bold, italic)) : 'i' in x ? italic(inlineText(x.i, bold, italic)) : spelled(x.a, inlineText(x.c, (s) => s, (s) => s)))).join('');
}
function asText(text: string, bold: (s: string) => string, italic: (s: string) => string, may?: May): string {
  return parse(text, may).map((b) => `${b.gap ? '\n\n' : '\n'}${'p' in b ? b.p.map((l) => inlineText(l, bold, italic)).join('\n')
    : 'ol' in b ? b.ol.map((l, i) => `${b.start + i}. ${inlineText(l, bold, italic)}`).join('\n') : b.ul.map((l) => `• ${inlineText(l, bold, italic)}`).join('\n')}`).join('').trim();
}
/** Plain text: the twin of an email, and Instagram, which shows no marks. Numbers and bullets stay. */
export const toPlain = (text: string, may?: May) => asText(text, (s) => s, (s) => s, may);
/** WhatsApp's own marks: *bold* and _italic_. A mark only works next to a letter, so spaces stay outside it. */
const wrap = (m: string) => (s: string) => { const x = s.match(/^(\s*)([^]*?)(\s*)$/)!; return x[2] ? `${x[1]}${m}${x[2]}${m}${x[3]}` : s; };
export const toWhatsApp = (text: string) => asText(text, wrap('*'), wrap('_'));
/** One line without any marks, for titles and summaries. */
export const flat = (text: string) => toPlain(text).replace(/\s*\n+\s*/g, ' ');
/** A message in one line for a list: its lines apart with " · ", so a list's numbers stay with their own words. `marked`: Alex's own text, with marks; somebody else's stays as it came. */
export const oneLine = (text: string, marked = true) => (marked ? toPlain(text) : text).split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' · ');
/** Whether a text uses any formatting at all. */
export const formatted = (text: string) => parse(text).some((b) => !('p' in b) || b.p.some((l) => l.some((x) => typeof x !== 'string')));

/* ---------- Pasting ---------- */
const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6}|#39);/gi, (all, e: string) => { const l = e.toLowerCase(); if (ENTITY[l]) return ENTITY[l]; const n = l.startsWith('#x') ? parseInt(l.slice(2), 16) : l.startsWith('#') ? Number(l.slice(1)) : NaN; return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : all; });
const attr = (raw: string, name: string) => decode(raw.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(2).find((x) => x !== undefined) ?? '');

/**
 * What was copied from a page, a mail, Google Docs or Word, as the same light formatting: lists keep their numbers or bullets, bold and italic stay, links stay as addresses.
 * Only the clipboard's own HTML comes in here, and what comes out is text again, shown only through `parse`.
 */
export function fromPaste(html: string): string {
  let out = '';
  const lists: { ol: boolean; n: number }[] = [], marks: { mark: string; at: number; tag: string }[] = [], links: { href: string | null; at: number }[] = [];
  let skip = '', fresh = true; // `fresh`: nothing written since a line began.
  // Only the end of what is written is looked at, so a long paste costs no more than a short one for each tag.
  const nl = (n = 1) => { let e = out.length; while (e && (out[e - 1] === ' ' || out[e - 1] === '\t')) e--; if (e < out.length) out = out.slice(0, e); let have = 0; while (have < n && out[out.length - 1 - have] === '\n') have++; if (out && have < n) out += '\n'.repeat(n - have); fresh = true; };
  const text = (s: string) => { const t = decode(s).replace(/[\s ]+/g, ' '); if (!t.trim() && fresh) return; out += fresh ? t.replace(/^ /, '') : t; if (t.trim()) fresh = false; };
  const close = (m: { mark: string; at: number }) => {
    const seg = out.slice(m.at), x = seg.match(/^(\s*)([^]*?)(\s*)$/)!;
    if (x[2]) out = out.slice(0, m.at) + x[1] + x[2].split('\n').map((l) => (l.trim() ? `${m.mark}${l.trim()}${m.mark}` : l)).join('\n') + x[3];
  };
  // A tag ends before the next "<", and a comment that never closes runs to the end, as in a browser: each pattern looks at every letter about once.
  const body = html.slice(0, PASTE).replace(/<!--[^]*?(?:-->|$)/g, ''), open: Record<string, number> = {};
  const parts = body.split(/(<\/?[a-z][a-z0-9]*\b[^<>]*>)/i);
  for (const p of parts) {
    const t = p.match(/^<(\/?)([a-z][a-z0-9]*)\b([^<>]*)>$/i);
    if (!t) { if (!skip) text(p); continue; }
    const end = !!t[1], name = t[2].toLowerCase(), raw = t[3], style = attr(raw, 'style').toLowerCase();
    if (skip) { if (end && name === skip) skip = ''; continue; }
    if (!end && /^(style|script|head|title|noscript|template|svg|button|select)$/.test(name)) { skip = name; continue; }
    if (name === 'ol' || name === 'ul') { if (end) { lists.pop(); if (!lists.length) nl(2); } else { nl(lists.length ? 1 : 2); lists.push({ ol: name === 'ol', n: Number(attr(raw, 'start')) || 1 }); } continue; }
    if (name === 'li' && !end) { const l = lists.at(-1) ?? { ol: false, n: 1 }; nl(); out += `${'   '.repeat(Math.min(3, Math.max(0, lists.length - 1)))}${l.ol ? `${l.n++}. ` : '- '}`; fresh = true; continue; }
    if (name === 'li') { nl(); continue; }
    if (name === 'br') { nl(); continue; }
    if (/^(p|h[1-6]|blockquote|table|pre|div|tr|section|article|header|footer)$/.test(name)) { if (lists.length) { if (!fresh) nl(); } else nl(/^(p|h[1-6]|blockquote|table|pre)$/.test(name) ? 2 : 1); continue; }
    if (/^(td|th)$/.test(name)) { if (end) out += ' '; continue; }
    const bold = name === 'b' || name === 'strong' ? !/font-weight\s*:\s*(normal|[1-5]00)\b/.test(style) : name === 'span' && /font-weight\s*:\s*(bold|[6-9]00)\b/.test(style);
    const italic = name === 'i' || name === 'em' ? !/font-style\s*:\s*normal/.test(style) : name === 'span' && /font-style\s*:\s*italic/.test(style);
    if (name === 'a') { if (end) { const l = links.pop(); if (l?.href) { const words = out.slice(l.at).trim(); out = out.slice(0, l.at) + (words && words.replace(/^https?:\/\//, '').replace(/\/$/, '') !== l.href.replace(/^https:\/\//, '').replace(/\/$/, '') ? `[${words.replace(/[[\]]/g, '')}](${l.href})` : l.href); fresh = false; } } else links.push({ href: safeHref(attr(raw, 'href')), at: out.length }); continue; }
    if (/^(b|strong|i|em|span)$/.test(name)) {
      // Deep nesting counts, and only the outermost bold or italic is written; a tag that never closes is forgotten after 50.
      if (!end) { if (marks.length < 50) { const mark = bold ? '**' : italic ? '*' : ''; marks.push({ mark, at: out.length, tag: name }); open[mark] = (open[mark] ?? 0) + 1; } }
      else { let i = marks.length - 1; while (i >= 0 && marks[i].tag !== name) i--; if (i >= 0) { const [m] = marks.splice(i, 1); open[m.mark]--; if (m.mark && !open[m.mark]) close(m); } }
    }
  }
  return out.split('\n').map((l) => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').replace(/\*{4}/g, '').trim();
}
/** Clipboard HTML larger than this is pasted as its plain text: a page that big is no message, and the browser stays quick. */
const PASTE = 100_000;
/** What a plain-text copy of a list looks like in some programs: a tab after the number, or round bullets. It becomes "1. " and "- ". */
export const fromPastedText = (s: string) => s.replace(/\r\n?/g, '\n').replace(/^([ \t]*)(\d{1,3}[.)])\t+/gm, '$1$2 ').replace(/^([ \t]*)[•◦▪●‣∙·–—*-][ \t]+(?=\S)/gm, '$1- ');
/** Whether pasted HTML holds anything that a plain paste would lose. */
export const richPaste = (html: string) => html.length <= PASTE && (/<(ol|ul|li)\b/i.test(html) || /<(b|strong)\b(?![^<>]*font-weight\s*:\s*(normal|[1-5]00))[^<>]*>/i.test(html) || /<(i|em)\b/i.test(html) || /font-weight\s*:\s*(bold|[6-9]00)|font-style\s*:\s*italic/i.test(html) || /<a\b[^<>]*href\s*=\s*["']?(https:|mailto:)/i.test(html));
