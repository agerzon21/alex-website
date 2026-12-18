import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { Marked, type Look } from '../shared/Marked';
import { fromPaste, fromPastedText, richPaste, safeHref, type May } from '../shared/markup';
import RichBox, { type BoxEl } from './RichBox';

/**
 * Light formatting for a plain text box that goes to a client (ALEX-WORDS #138): a small toolbar, Cmd+B, Cmd+I and Cmd+K, pasted lists that keep their numbers, and a preview.
 * The box stays a plain text box: the marks are ordinary letters (**bold**, *italic*, "1. ", "- ", [words](https://...)), and each channel turns them into its own (src/shared/markup.ts).
 * Every change goes in as typing, so the box's own Undo takes it back.
 */
type Box = RefObject<HTMLElement>;
function put(el: HTMLTextAreaElement, from: number, to: number, text: string, select?: [number, number]) {
  el.focus(); el.setSelectionRange(from, to);
  // insertText keeps the browser's Undo. Where it doesn't work, the value is set as React expects it.
  if (!document.execCommand('insertText', false, text) || el.value.slice(from, from + text.length) !== text) {
    const v = el.value.slice(0, from) + text + el.value.slice(to);
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const [a, b] = select ?? [from + text.length, from + text.length]; el.setSelectionRange(a, b);
}
/** Bold or italic around what is selected, or taken away again. */
function wrap(el: HTMLTextAreaElement, mark: string) {
  const v = el.value; let s = el.selectionStart, e = el.selectionEnd;
  while (s < e && /\s/.test(v[s])) s++; while (e > s && /\s/.test(v[e - 1])) e--;
  const sel = v.slice(s, e), n = mark.length, is = (before: string, after: string) => before.endsWith(mark) && after.startsWith(mark) && (n === 2 || !(before.endsWith('**') && !before.endsWith('***')));
  if (sel && is(v.slice(0, s), v.slice(e))) return put(el, s - n, e + n, sel, [s - n, e - n]);
  if (sel.length > 2 * n && sel.startsWith(mark) && sel.endsWith(mark) && (n === 2 || !sel.startsWith('**') || sel.startsWith('***'))) { const inner = sel.slice(n, -n); return put(el, s, e, inner, [s, s + inner.length]); }
  put(el, s, e, `${mark}${sel}${mark}`, [s + n, s + n + sel.length]);
}
const ITEM = /^(\s*)(\d{1,3}[.)]|[-*•])[ \t]+/;
/** The selected lines become a list, or stop being one. */
function list(el: HTMLTextAreaElement, ordered: boolean) {
  const v = el.value, s = v.lastIndexOf('\n', el.selectionStart - 1) + 1, endAt = v.indexOf('\n', Math.max(el.selectionEnd - (el.selectionEnd > el.selectionStart && v[el.selectionEnd - 1] === '\n' ? 1 : 0), s)), e = endAt < 0 ? v.length : endAt;
  const lines = v.slice(s, e).split('\n'), full = lines.filter((l) => l.trim()), kind = ordered ? /^\s*\d{1,3}[.)][ \t]/ : /^\s*[-*•][ \t]/;
  const off = full.length > 0 && full.every((l) => kind.test(l));
  let i = 0; const out = lines.map((l) => { const bare = l.replace(ITEM, '$1'); return off || !l.trim() ? bare : `${ordered ? `${++i}. ` : '- '}${bare.trimStart()}`; }).join('\n');
  put(el, s, e, out, [s, s + out.length]);
}
function link(el: HTMLTextAreaElement) {
  const v = el.value, s = el.selectionStart, e = el.selectionEnd, sel = v.slice(s, e).trim();
  if (sel && safeHref(sel)) return put(el, s, e, `[${sel.replace(/^https:\/\/(www\.)?/, '')}](${sel})`, [s + 1, s + 1 + sel.replace(/^https:\/\/(www\.)?/, '').length]);
  const words = sel || 'words', text = `[${words}](https://)`;
  put(el, s, e, text, sel ? [s + words.length + 3, s + text.length - 1] : [s + 1, s + 1 + words.length]);
}

const B = <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" /></svg>;
const I = <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="M10 5h8M6 19h8M14.5 5l-5 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
const UL = <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M10 7h10M10 12h10M10 17h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><circle cx="5" cy="7" r="1.4" fill="currentColor" /><circle cx="5" cy="12" r="1.4" fill="currentColor" /><circle cx="5" cy="17" r="1.4" fill="currentColor" /></svg>;
const OL = <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M10 7h10M10 12h10M10 17h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><text x="2.5" y="9" fontSize="7" fontWeight="700" fill="currentColor" fontFamily="system-ui,sans-serif">1</text><text x="2.5" y="14" fontSize="7" fontWeight="700" fill="currentColor" fontFamily="system-ui,sans-serif">2</text><text x="2.5" y="19" fontSize="7" fontWeight="700" fill="currentColor" fontFamily="system-ui,sans-serif">3</text></svg>;
const A = <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>;
const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const key = (k: string) => `${mac ? '⌘' : 'Ctrl+'}${k}`;

/** How a channel shows formatting: emails and the client's page all of it, WhatsApp its own marks, Instagram none. */
export const lookOf = (channel?: string | null): Look => (channel === 'whatsapp' ? 'chat' : channel === 'instagram' ? 'plain' : 'rich');

/**
 * Everything the box needs: `keys` and `paste` for the textarea, `editing` to hide it during the preview, `bar` and `view` to show below it.
 * `who`: whom the preview is for, as in "As Georgii sees it". `links`: which links may be links where it is read (an update from the loop: `updateLink`).
 */
export type Format = { keys: (e: KeyboardEvent<HTMLTextAreaElement>) => boolean; paste: (e: ClipboardEvent<HTMLTextAreaElement>) => void; editing: boolean; bar: ReactNode; view: (text: string) => ReactNode;
  /** For the formatted box (RichBox.tsx): how the channel shows formatting, whether the box is busy, and the preview under it. */ look: Look; off: boolean; preview: boolean; setPreview: (on: boolean) => void };
export function useFormat(box: Box, { channel, who, off, links }: { channel?: string | null; who: string; off?: boolean; links?: May }): Format {
  const [preview, setPreview] = useState(false), look = lookOf(channel), plain = look === 'plain';
  // Only the plain text box is changed from here; the formatted one does its own.
  const act = (f: (el: HTMLTextAreaElement) => void) => { const el = box.current; if (el instanceof HTMLTextAreaElement && !off && !el.readOnly) f(el); };
  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return false;
    const k = e.key.toLowerCase(), f = k === 'b' && !plain ? () => act((el) => wrap(el, '**')) : k === 'i' && !plain ? () => act((el) => wrap(el, '*')) : k === 'k' ? () => act(link) : null;
    if (!f) return false; e.preventDefault(); f(); return true;
  };
  const paste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget, html = e.clipboardData.getData('text/html'), text = e.clipboardData.getData('text/plain');
    const made = html && richPaste(html) ? fromPaste(html) : fromPastedText(text);
    if (!made.trim() || made === text || el.readOnly) return;
    e.preventDefault(); put(el, el.selectionStart, el.selectionEnd, made);
  };
  const tool = (label: string, icon: ReactNode, f: (el: HTMLTextAreaElement) => void, hint = '') => <button type="button" className="fm-tool" aria-label={label} title={hint ? `${label} (${hint})` : label} disabled={off || preview} onPointerDown={(e) => e.preventDefault()} onClick={() => act(f)}>{icon}</button>;
  const bar = <div className="fm-bar" role="toolbar" aria-label="Formatting">
    {!plain && tool('Bold', B, (el) => wrap(el, '**'), key('B'))}{!plain && tool('Italic', I, (el) => wrap(el, '*'), key('I'))}
    {tool('Bulleted list', UL, (el) => list(el, false))}{tool('Numbered list', OL, (el) => list(el, true))}{tool('Link', A, link, key('K'))}
    <button type="button" className="fm-see" aria-pressed={preview} onClick={() => { setPreview(!preview); if (preview) requestAnimationFrame(() => box.current?.focus()); }}>{preview ? 'Edit' : 'Preview'}</button>
  </div>;
  const view = (text: string) => preview && <div className="fm-preview" aria-live="polite"><p className="fm-as">As {who} sees it{channel === 'whatsapp' ? ' on WhatsApp' : channel === 'instagram' ? ' on Instagram, without bold or italic' : ''}</p>{text.trim() ? <Marked text={text} look={look} links={links} /> : <p className="fm-empty">Nothing written yet.</p>}</div>;
  return { keys, paste, editing: !preview, bar, view, look, off: !!off, preview, setPreview };
}

/**
 * A box for words a client reads by email and on their page (a request's answer, something to try, instructions): the formatted box of the reply
 * (RichBox.tsx), with the same toolbar, shortcuts, pasting, "How it looks" and the same switch to the plain box with marks, which then grows with its words.
 * Its value is the same markup either way, so what is saved and sent is unchanged. `links`: which links may be links where it is read (useFormat).
 */
export function FormatArea({ value, onChange, who, min = 2, links, disabled, autoFocus, ...o }: { value: string; onChange: (v: string) => void; who: string; min?: number; links?: May; disabled?: boolean; autoFocus?: boolean; 'aria-label': string; placeholder?: string; onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void }) {
  const el = useRef<BoxEl | null>(null), f = useFormat(el, { who, off: disabled, links });
  useEffect(() => { if (autoFocus) el.current?.focus({ preventScroll: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="fm-area"><RichBox ref={el} format={f} value={value} onChange={onChange} readOnly={disabled} rows={min} grow {...o} /></div>;
}
