/**
 * What a reload would lose, asked before a pull on the Home Screen app loads it again (src/site/pull.ts, main.tsx): an upload that is still on its way, and words typed into a field that are not saved yet.
 * A field that keeps its own words, with every letter or when it is left (the reply, the notes during a call), says so with `data-saves` and never counts. A search field never counts either.
 */
type Field = HTMLInputElement | HTMLTextAreaElement;
const TEXT = /^(text|email|tel|url|number|password)$/;
const field = (t: EventTarget | null): Field | null => ((t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && TEXT.test(t.type))) && !t.closest('[data-saves]') ? t : null);

/** Each field that was typed in, with what it held before the first letter. */
const was = new Map<Field, string>();
// Before the letter lands. Where a browser sends no beforeinput (some autofill), the input event still comes before React has drawn the new value, so defaultValue still holds the old one.
addEventListener('beforeinput', (e) => { const f = field(e.target); if (f && !was.has(f)) was.set(f, f.value); }, true);
addEventListener('input', (e) => { const f = field(e.target); if (f && !was.has(f)) was.set(f, f.defaultValue); }, true);
// Sent: what the form holds is on its way to the server. A form that fails says so in a note.
addEventListener('submit', (e) => { for (const f of [...was.keys()]) if ((e.target as Node).contains(f)) was.delete(f); }, true);

/** Words typed that are not saved: a field still on the page holds something else than before the first letter. Cleared, sent or closed, it is nothing to lose. */
export function unsaved() {
  for (const [f, v] of was) {
    if (!f.isConnected || f.closest('[data-saves]')) was.delete(f);
    else if (!f.disabled && !f.readOnly && f.value !== v) return true;
  }
  return false;
}

/** Uploads still on their way, and those waiting until they are all done, with whether each of them arrived. */
let going = 0;
const waiting = new Set<{ ok: boolean; done: (ok: boolean) => void }>();
export async function uploading<T>(work: Promise<T> | (() => Promise<T>)): Promise<T> {
  going++;
  try { return await (typeof work === 'function' ? work() : work); } catch (e) { waiting.forEach((w) => { w.ok = false; }); throw e; } finally {
    if (!--going) { const all = [...waiting]; waiting.clear(); all.forEach((w) => w.done(w.ok)); }
  }
}
/** Null when nothing is on its way. Otherwise it settles once everything is, with true when all of it arrived. */
export const uploads = (): Promise<boolean> | null => (going ? new Promise<boolean>((done) => { waiting.add({ ok: true, done }); }) : null);
