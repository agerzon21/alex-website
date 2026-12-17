import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { came, did, typing, visitId } from './track';

/** Long enough for a slow phone, short enough that nobody thinks the page is stuck. After GIVE_UP one try counts as failed. */
const PATIENCE = 12_000, GIVE_UP = 60_000;
/** What somebody has typed stays in this tab until it is sent, so a reload or the Back button doesn't cost them their idea. */
const read = <T,>(slot: string): T | null => { try { return JSON.parse(sessionStorage.getItem(slot) ?? 'null'); } catch { return null; } };
const write = (slot: string, v: unknown) => { try { if (v) sessionStorage.setItem(slot, JSON.stringify(v)); else sessionStorage.removeItem(slot); } catch { /* storage is off */ } };
export const hasDraft = (slot: string) => !!read(slot);
export const dropDraft = (slot: string) => { write(slot, null); write(`${slot}.try`, null); write(`${slot}.was`, null); };

/** The server takes anything sent sooner after opening the page for a robot, and drops it. Somebody quick just waits a moment. */
const HUMAN = 2600;
/** What early.js left behind: forms that were sent before this script was there. */
declare global { interface Window { early?: { slots: Record<string, boolean>; stop: () => void; done: () => void } } }
/**
 * What is really in a form's fields. It can be more than React knows: typed before the page came alive, or filled in by a browser or a password manager
 * without a word. Fields are marked with data-field.
 */
export const fields = (form: HTMLFormElement | null) => Object.fromEntries([...(form?.querySelectorAll<HTMLInputElement>('[data-field]') ?? [])].map((f) => [f.dataset.field!, f.value])) as Record<string, string>;
/** "Next" on a phone's keyboard is the Enter key, which would send the form, or complain about the email nobody has been asked for yet. It goes on to the email. */
export const onward = (e: KeyboardEvent<HTMLInputElement>) => {
  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
  e.preventDefault();
  e.currentTarget.form!.querySelector<HTMLInputElement>('[data-field=email]')!.focus();
};
/** Safari only goes to a field with a mistake when it isn't the one they are in already. Scrolled down to the button, they would tap "Send" and see nothing happen. It puts the page back once more after this event, so this comes a moment later. */
export const toMistake = (e: FormEvent<HTMLInputElement | HTMLTextAreaElement>) => {
  const f = e.currentTarget;
  setTimeout(() => {
    const v = window.visualViewport, r = f.getBoundingClientRect(), top = v ? v.pageTop - scrollY : 0;
    if (document.activeElement === f && (r.top < top + 64 || r.bottom > top + (v?.height ?? innerHeight))) scrollBy({ top: r.top - top - 130, behavior: 'instant' as ScrollBehavior });
  });
};
/** The page is drawn anew instead of taken over: what is already in the fields, for useDraft. */
let before: Record<string, Record<string, string>> = {};
export const remember = () => { before = Object.fromEntries([...document.querySelectorAll<HTMLFormElement>('form[data-slot]')].map((f) => [f.dataset.slot!, fields(f)])); };
const filled = (o: Record<string, string> = {}) => Object.fromEntries(Object.entries(o).filter(([, v]) => v.trim()));

/**
 * Keeps a form's draft and brings it back once. `draft` is null when there is nothing worth keeping; nothing is written while `off`.
 * Anything already in the fields counts more than the draft, and a form that was sent too early is sent now.
 * Gives the time since the page was first opened, also before a reload: the server takes anything sent within seconds for a robot.
 */
export function useDraft<T extends object>(slot: string, draft: T | null, restore: (d: T) => void, off: boolean, form: RefObject<HTMLFormElement>) {
  const [ready, setReady] = useState(false), opened = useRef(0), back = useRef(restore), text = draft && JSON.stringify(draft);
  back.current = restore;
  useEffect(() => {
    const d = read<T & { opened: number }>(slot);
    opened.current = Math.min(d?.opened ?? Infinity, Date.now() - performance.now());
    const typed = { ...filled(before[slot]), ...filled(fields(form.current)) }, early = window.early;
    delete before[slot];
    if (d || Object.keys(typed).length) back.current({ ...d, ...typed } as T);
    setReady(true);
    // A moment later everything on the page has started, the visit too.
    const t = setTimeout(() => {
      if (Object.keys(typed).length) typing();
      if (!early?.slots[slot] || !form.current) return;
      delete early.slots[slot]; early.done();
      form.current.querySelector<HTMLButtonElement>('[type=submit]')?.click();
      form.current?.removeAttribute('data-early');
    });
    return () => clearTimeout(t);
  }, [slot, form]);
  useEffect(() => { if (ready && !off) write(slot, text && { ...JSON.parse(text), opened: opened.current }); }, [ready, off, slot, text]);
  return () => Math.round(Date.now() - opened.current);
}

/**
 * Sends an idea, for the long form and the short one. After PATIENCE the state is 'slow': the visitor can try again while the first try goes on.
 * Every try of the same words carries the same key, also after a reload, so the server writes the idea down once.
 */
export function useSend(slot: string, onDone: () => void) {
  const [state, setState] = useState<'' | 'busy' | 'slow' | 'done'>(''), [fail, setFail] = useState(''), [mail, setMail] = useState<string | null>(null), [refused, setRefused] = useState(false), [back, setBack] = useState('');
  const tries = useRef({ key: '', what: '', open: 0, over: false }), patience = useRef(0), done = useRef(onDone);
  done.current = onDone;
  useEffect(() => () => clearTimeout(patience.current), []);
  /** `words` is what the visitor wrote; `rest` may differ from try to try. */
  const send = async (words: object, rest: { took: number; website: string }) => {
    if (state === 'busy') return;
    const what = JSON.stringify(words);
    if (tries.current.what !== what || tries.current.over) {
      const before = read<{ key: string; what: string }>(`${slot}.try`);
      tries.current = { key: before?.what === what ? before.key : Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''), what, open: 0, over: false };
      write(`${slot}.try`, { key: tries.current.key, what });
    }
    const mine = tries.current, stop = new AbortController(), end = setTimeout(() => stop.abort(), GIVE_UP);
    let refusal = false; // The server answered, and said what is wrong with the input.
    mine.open++;
    setState('busy'); setFail('');
    clearTimeout(patience.current); patience.current = window.setTimeout(() => setState((s) => s === 'busy' ? 'slow' : s), PATIENCE);
    try {
      const took = Math.max(HUMAN, rest.took);
      if (took > rest.took) await new Promise((go) => setTimeout(go, took - rest.took));
      const r = await fetch('/api/lead', { method: 'POST', signal: stop.signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...words, ...rest, took, visit: visitId(), came: came(), key: mine.key, was: read(`${slot}.was`) ?? undefined }) });
      const body = await r.json().catch(() => ({}));
      refusal = r.status >= 400 && r.status < 500;
      if (!r.ok) throw new Error(r.status < 500 && body.error ? body.error : 'That didn\'t go through.');
      // The first try that arrives counts, also one that was slow. The others have nothing more to say.
      if (mine.over) return;
      mine.over = true; clearTimeout(patience.current); dropDraft(slot); did('sent');
      setMail(body.mail ?? null); setRefused(!!body.refused); setBack(body.back ?? ''); setState('done'); done.current();
    } catch (x) {
      if (mine.over || mine.open > 1) return;
      clearTimeout(patience.current);
      if (!refusal) navigator.sendBeacon?.('/api/trouble'); // Alex hears that somebody couldn't reach him.
      setState(''); setFail(stop.signal.aborted ? 'No answer came back.' : x instanceof TypeError ? 'You seem to be offline.' : (x as Error).message);
    } finally { mine.open--; clearTimeout(end); }
  };
  return { state, waiting: state === 'busy' || state === 'slow', fail, mail, refused, back, send, /** `fix`: the email to them came back, and they correct the address. Then the server knows that it is the same idea from the same person. */ again: (fix?: boolean) => { if (fix) write(`${slot}.was`, { key: tries.current.key, email: JSON.parse(tries.current.what).email }); setState(''); setMail(null); } };
}
