/**
 * Emails come from anybody, so their HTML is read in one pass. Patterns such as <style[\s\S]*?</style> start over at every "<style",
 * and an email made of nothing else keeps the server busy for half a minute.
 */
/** Finds the next match from a place that only moves forward. Never looks at the same stretch twice. */
function ahead(html: string, what: RegExp) {
  let at = -2;
  return (from: number) => { if (at === -1 || at >= from) return at; what.lastIndex = from; at = what.exec(html)?.index ?? -1; return at; };
}
/** What becomes of a tag: kept (null), replaced by some text, or dropped together with everything up to its end tag. */
export const WHOLE = Symbol('the tag and what is in it');
export function walk(html: string, tag: (name: string, closing: boolean, raw: string) => string | null | typeof WHOLE): string {
  const out: string[] = [], close = ahead(html, />/g), comment = ahead(html, /-->/g), ends: Record<string, (from: number) => number> = {};
  for (let i = 0; ;) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { out.push(html.slice(i)); break; }
    out.push(html.slice(i, lt));
    if (html.startsWith('<!--', lt)) { const e = comment(lt + 4); if (e < 0) break; i = e + 3; continue; }
    const head = html.slice(lt, lt + 24).match(/^<(\/?)([a-z][a-z0-9]{0,18})|^<[!?/]/i), gt = head ? close(lt + 1) : -1;
    if (!head || gt < 0) { out.push('&lt;'); i = lt + 1; continue; } // Not a tag, such as "< 5".
    if (!head[2]) { i = gt + 1; continue; }
    const name = head[2].toLowerCase(), raw = html.slice(lt, gt + 1), r = tag(name, !!head[1], raw);
    i = gt + 1;
    if (r === null) out.push(raw);
    else if (r !== WHOLE) out.push(r);
    else if (!head[1]) { const e = (ends[name] ??= ahead(html, new RegExp(`</${name}`, 'gi')))(i), after = e < 0 ? -1 : close(e); if (after < 0) break; i = after + 1; }
  }
  return out.join('');
}
/** The words of an HTML email. Lines of an older email in it begin with ">", as in a plain one, so that answers between them can be told apart. */
export const toText = (html: string) => {
  const open: boolean[] = []; let deep = 0;
  const quote = (closing: boolean, raw: string) => { const old = closing ? open.pop() : /\btype\s*=\s*["']?cite|\bclass\s*=\s*["'][^"']*quote/i.test(raw); if (!closing) open.push(!!old); return old ? (closing ? '\n\u0002' : '\n\u0001') : '\n'; };
  return walk(html.slice(0, 1_000_000).replace(/[\u0001\u0002]/g, ''), (name, closing, raw) => (/^(style|script|title|noscript)$/.test(name) ? WHOLE : name === 'blockquote' ? quote(closing, raw) : name === 'br' || (closing && /^(p|div|tr|li|h\d)$/.test(name)) ? '\n' : ''))
    .split('\n').map((x) => { for (const c of x) if (c === '\u0001') deep++; else if (c === '\u0002') deep--; const s = x.replace(/[\u0001\u0002]/g, ''); return deep > 0 ? `> ${s}` : s; }).join('\n')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();
};
/** Without anything that acts or loads by itself. The frame it is shown in allows neither; this is the second lock. */
export const still = (html: string) => walk(html, (name, _, raw) => (name === 'script' ? WHOLE : /^(iframe|frame|object|embed|base|meta|link|form|portal)$/.test(name) ? '' : raw.replace(/(?:[\s/]|(?<=["']))on\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, ' ')));
