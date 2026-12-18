import type { ReactNode } from 'react';
import { parse, toPlain, type Inline, type May } from './markup';

/**
 * A message with its light formatting, as the client sees it: in the admin, on the client's page and in the preview of the reply box.
 * Only React elements, never HTML from the text. `look`: "rich" as in an email and on the client's page, "chat" as WhatsApp shows it, "plain" as on Instagram.
 * `links`: which links may be links, as for an update from the loop (`updateLink`). Any other stays words, with where it goes after them.
 */
export type Look = 'rich' | 'chat' | 'plain';
const spoken = (a: string, words: string) => { const b = (s: string) => s.trim().replace(/^(https?:\/\/|mailto:)/i, '').replace(/^www\./i, '').replace(/\/$/, '').toLowerCase(); return !words.trim() || b(words) === b(a) ? a.replace(/^mailto:/, '') : `${words} (${a.replace(/^mailto:/, '')})`; };
const words = (l: Inline[]): string => l.map((x) => (typeof x === 'string' ? x : 'b' in x ? words(x.b) : 'i' in x ? words(x.i) : words(x.c))).join('');
function bits(l: Inline[], look: Look, key: string): ReactNode[] {
  return l.map((x, i) => {
    const k = `${key}.${i}`;
    if (typeof x === 'string') return x;
    if ('b' in x) return <strong key={k}>{bits(x.b, look, k)}</strong>;
    if ('i' in x) return <em key={k}>{bits(x.i, look, k)}</em>;
    return look === 'rich' ? <a key={k} href={x.a} target="_blank" rel="noreferrer noopener">{bits(x.c, look, k)}</a> : spoken(x.a, words(x.c));
  });
}
export function Marked({ text, look = 'rich', className = 'marked', links }: { text: string; look?: Look; className?: string; links?: May }) {
  if (look === 'plain') return <div className={`${className} is-plain`}>{toPlain(text, links)}</div>;
  return <div className={`${className}${look === 'chat' ? ' is-chat' : ''}`}>{parse(text, links).map((b, i) => {
    const k = String(i), cls = !b.gap && i > 0 ? 'tight' : undefined;
    if ('p' in b) return <p key={k} className={cls}>{b.p.map((l, j) => <span key={j}>{j > 0 && <br />}{bits(l, look, `${k}.${j}`)}</span>)}</p>;
    if (look === 'chat') return <p key={k} className={cls}>{('ol' in b ? b.ol : b.ul).map((l, j) => <span key={j}>{j > 0 && <br />}{'ol' in b ? `${b.start + j}. ` : '• '}{bits(l, look, `${k}.${j}`)}</span>)}</p>;
    const items = ('ol' in b ? b.ol : b.ul).map((l, j) => <li key={j}>{bits(l, look, `${k}.${j}`)}</li>);
    return 'ol' in b ? <ol key={k} className={cls} start={b.start}>{items}</ol> : <ul key={k} className={cls}>{items}</ul>;
  })}</div>;
}
