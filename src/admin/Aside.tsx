import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from 'react';
import type { AsideLine, AsideSuggestion } from '../shared/aside';
import './aside.css';
import { api } from './api';
import { note, oops, refresh } from './store';
import { Area, Icon } from './ui';
import { Marked } from '../shared/Marked';
import { closed as signedOut } from './wipe';

/**
 * The assistant under the reply box (server/aside.ts): one conversation with it for each conversation with a client, the same on every device.
 * It answers questions about this client, suggests a text for the box and offers facts and notes to keep. Nothing goes into the box, and nothing is kept, without Alex's press.
 * It never sends. Its words are shown as text, never as HTML.
 */
const FOLD = 'gerz.aside.open', unsent = (thread: number) => `gerz.aside.${thread}`;
// Signed out (wipe.ts), a question that comes back after a failed answer is not written back.
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, write = (k: string, v: string | null) => { if (v !== null && signedOut()) return; try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode: only the safety copy is lost */ } };
/** Open or folded, the same in every conversation. While it is open, its box takes the place of the one-line question beside Send. */
let open = read(FOLD) !== '0';
const heard = new Set<() => void>();
export const useAsideOpen = () => useSyncExternalStore((f) => { heard.add(f); return () => { heard.delete(f); }; }, () => open);
const setOpen = (v: boolean) => { open = v; write(FOLD, v ? '1' : '0'); heard.forEach((f) => f()); };

type Version = { text: string; used: unknown };
/** Speaking instead of typing, where the browser can (Safari and Chrome). The words land in the box below, to be read before they go. */
const Speech: any = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
const Mic = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M12 3.5a3 3 0 0 0-3 3V12a3 3 0 0 0 6 0V6.5a3 3 0 0 0-3-3ZM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" /></svg>;
interface Props {
  thread: number; /** What to call them. */ name: string; /** What stands in the reply box now. */ text: string; /** The box is being written or sent. */ busy: boolean;
  /** Puts a text into the box, so that Undo there brings back what stood there. Gives back what stood there. */ put: (v: Version) => Version;
}
const HINTS = ['What did they ask for?', 'What should I charge?', 'Put the questions in a numbered list'];

export default function Aside({ thread, name, text, busy, put }: Props) {
  const shown = useAsideOpen(), [talk, setTalk] = useState<AsideLine[] | null>(null), [fail, setFail] = useState('');
  const [words, setWordsState] = useState(() => read(unsent(thread)) ?? ''), [asking, setAsking] = useState(''), [working, setWorking] = useState<number | null>(null);
  // What stood in the box before the last suggestion went in: its card offers Undo while the box still holds that suggestion (a note at the bottom would lie over Send).
  const [undo, setUndo] = useState<{ line: number; was: { text: string; used: any } } | null>(null);
  const log = useRef<HTMLDivElement>(null), latest = useRef({ text, put, busy }); latest.current = { text, put, busy };
  /** What stood in the box when each question was asked, to say when it changed since. */
  const asked = useRef(new Map<number, string>()), here = useRef(thread); here.current = thread;
  const setWords = (v: string) => { setWordsState(v); write(unsent(thread), v.trim() ? v : null); };

  const load = useCallback(() => api<{ talk: AsideLine[] }>(`admin/threads/${thread}/aside`).then((r) => { if (here.current === thread) { setTalk(r.talk); setFail(''); } }, (e) => { if (here.current === thread) setFail(e.message); }), [thread]);
  useEffect(() => { setTalk(null); setWordsState(read(unsent(thread)) ?? ''); setAsking(''); load(); }, [thread, load]);
  // Another device may have talked to it meanwhile.
  useEffect(() => { const back = () => { if (!document.hidden && !asking) load(); }; document.addEventListener('visibilitychange', back); return () => document.removeEventListener('visibilitychange', back); }, [load, asking]);
  useLayoutEffect(() => { const e = log.current; if (e) e.scrollTop = e.scrollHeight; }, [talk?.length, asking, shown]);

  const swap = (l: AsideLine) => setTalk((all) => (all ?? []).map((x) => (x.id === l.id ? l : x)));
  /** The suggestion goes into the box. What stood there comes back with Undo, above the box or on the note. */
  const use = async (l: AsideLine, quiet = false) => {
    const s = l.suggestion!; setWorking(l.id);
    try {
      const now = await api<AsideLine>(`admin/threads/${thread}/aside/use`, { line: l.id }); swap(now);
      const was = latest.current.put({ text: s.text, used: s.used });
      setUndo(was.text.trim() && !quiet ? { line: l.id, was } : null);
    } catch (e) { oops(e); }
    setWorking(null);
  };
  const drop = async (l: AsideLine) => { setWorking(l.id); try { swap(await api<AsideLine>(`admin/threads/${thread}/aside/drop`, { line: l.id })); } catch (e) { oops(e); } setWorking(null); };
  const answer = async (l: AsideLine, n: number, yes: boolean) => {
    setWorking(l.id);
    try { const now = await api<AsideLine>(`admin/threads/${thread}/aside/offer`, { line: l.id, n, do: yes ? 'yes' : 'no' }); swap(now); const o = now.offers[n]; if (yes) { note(o.type === 'fact' ? `Saved under ${o.name}` : `Remembered for ${name}`); refresh(); } } catch (e) { oops(e); }
    setWorking(null);
  };

  const ask = async (q: string) => {
    if (!q.trim() || asking) return;
    const box = latest.current.text; setAsking(q); setWords(''); setFail('');
    try {
      const r = await api<{ talk: AsideLine[] }>(`admin/threads/${thread}/aside`, { ask: q, text: box });
      if (here.current !== thread) return;
      setTalk((all) => [...(all ?? []), ...r.talk]);
      const s = r.talk[1]?.suggestion; if (s) asked.current.set(r.talk[1].id, box);
      // A new text for an empty box goes straight in: nothing of Alex's is replaced, and Undo takes it out again.
      if (s?.status === 'waiting' && !box.trim() && !latest.current.text.trim() && !latest.current.busy) await use(r.talk[1], true);
    } catch (e) { if (here.current === thread) { setFail((e as Error).message); setWordsState((w) => { const v = w.trim() ? w : q; write(unsent(thread), v); return v; }); } }
    setAsking('');
  };
  const [hearing, setHearing] = useState(false), ear = useRef<any>(null);
  const listen = () => {
    if (ear.current) { ear.current.stop(); return; }
    const r = new Speech(), base = words.trim() ? `${words.trim()} ` : ''; ear.current = r;
    r.lang = navigator.language || 'en-US'; r.interimResults = true; r.continuous = false;
    r.onresult = (e: any) => { let t = ''; for (const x of e.results) t += x[0].transcript; setWords(base + t); };
    r.onerror = (e: any) => { if (/not-allowed/.test(e.error)) note('The microphone is blocked for this site. Allow it in the settings of the browser.', { bad: true }); };
    r.onend = () => { ear.current = null; setHearing(false); };
    try { r.start(); setHearing(true); } catch { ear.current = null; setHearing(false); }
  };
  useEffect(() => () => { ear.current?.abort?.(); ear.current = null; }, [thread]);
  const submit = (e: FormEvent) => { e.preventDefault(); ask(words.trim()); };
  const keys = (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(words.trim()); } };

  const first = name.split(' ')[0] || 'them';
  return (
    <section className={`as${shown ? ' as-open' : ''}`} aria-label="Assistant for this conversation">
      <button type="button" className="as-fold" aria-expanded={shown} onClick={() => { setOpen(!shown); if (!shown) requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-aside]')?.focus({ preventScroll: true })); }}>
        <Icon n="assistant" s={18} /><b>Assistant</b><span className="as-what">{shown ? `Knows ${first} and your prices. Never sends.` : talk?.length ? `${talk.length} ${talk.length === 1 ? 'message' : 'messages'}` : 'Ask, or say what to change'}</span><Icon n={shown ? 'down' : 'up'} s={18} />
      </button>
      {shown && <>
        {(talk?.length || asking || fail) ? <div className="as-log" ref={log} role="log" aria-label={`Your conversation with the assistant about ${first}`}>
          {talk?.map((l) => <Line key={l.id} l={l} box={text} before={asked.current.get(l.id)} working={working === l.id || busy} use={() => use(l)} drop={() => drop(l)} answer={(n, yes) => answer(l, n, yes)} back={undo?.line === l.id && text === l.suggestion?.text ? () => { put(undo.was); setUndo(null); } : undefined} />)}
          {asking && <><div className="as-line as-me"><p>{asking}</p></div><p className="as-wait" role="status">Thinking…</p></>}
          {fail && <p className="as-warn" role="alert">{fail}</p>}
        </div> : talk && <div className="as-hints">{HINTS.map((h) => <button key={h} type="button" onClick={() => ask(h)}>{h}</button>)}</div>}
        <form className="as-say" onSubmit={submit}>
          <Area data-aside="" value={words} min={1} onChange={(e) => setWords(e.target.value)} onKeyDown={keys} placeholder={text.trim() ? `Ask about ${first}, or say what to change` : `Ask about ${first}, or say what to write`} aria-label="Talk to the assistant" maxLength={4000} />
          {Speech && <button type="button" className={`as-mic${hearing ? ' as-on' : ''}`} aria-pressed={hearing} aria-label={hearing ? 'Stop listening' : 'Speak instead of typing'} title={hearing ? 'Stop listening' : 'Speak instead of typing'} onClick={listen}><Mic /></button>}
          <button type="submit" className="as-send" aria-label="Send to the assistant" title="Send to the assistant (Enter)" disabled={!words.trim() || !!asking}><Icon n="up" s={20} /></button>
        </form>
      </>}
    </section>
  );
}

function Line({ l, box, before, working, use, drop, answer, back }: { l: AsideLine; box: string; before?: string; working: boolean; use: () => void; drop: () => void; answer: (n: number, yes: boolean) => void; back?: () => void }) {
  if (l.who === 'me') return <div className="as-line as-me"><p>{l.text}</p></div>;
  return (
    <div className="as-line as-it">
      <p>{l.text}</p>
      {l.notes.length > 0 && <ul className="as-notes" aria-label="Check this">{l.notes.map((x) => <li key={x}>{x}</li>)}</ul>}
      {l.suggestion && <Suggestion s={l.suggestion} changed={before !== undefined && before !== box && l.suggestion.status === 'waiting'} working={working} use={use} drop={drop} back={back} />}
      {l.offers.map((o, n) => o.type === 'fact'
        ? <div key={n} className="as-card"><small>{o.state === 'saved' ? `Saved under ${o.name}` : o.state === 'no' ? `Not saved under ${o.name}` : `Save under ${o.name}?`}</small><p>{o.value}{o.was && o.state === 'open' && <span className="as-soft"> Until now: {o.was}</span>}</p>
          {o.state === 'open' && <div className="as-two"><button type="button" className="btn small" disabled={working} onClick={() => answer(n, false)}>No</button><button type="button" className="btn small solid" disabled={working} onClick={() => answer(n, true)}>{o.was ? 'Replace it' : 'Save it'}</button></div>}</div>
        : <div key={n} className="as-card"><small>{o.text === null ? 'Removed meanwhile' : o.state === 'saved' ? 'Remembered' : o.state === 'no' ? 'Not remembered' : 'Remember this?'}</small>{o.text && <p>{o.text}</p>}
          {o.state === 'open' && o.text && <div className="as-two"><button type="button" className="btn small" disabled={working} onClick={() => answer(n, false)}>No</button><button type="button" className="btn small solid" disabled={working} onClick={() => answer(n, true)}>Remember it</button></div>}</div>)}
    </div>
  );
}

/** A text for the box. It waits here until Alex takes it; until then the box keeps what Alex wrote. */
function Suggestion({ s, changed, working, use, drop, back }: { s: AsideSuggestion; changed: boolean; working: boolean; use: () => void; drop: () => void; back?: () => void }) {
  const [all, setAll] = useState(false), long = s.text.length > 480, notes = s.used?.ask ?? [];
  if (s.status === 'dropped') return <p className="as-soft as-small">You left this text out.</p>;
  return (
    <div className={`as-card as-text${s.status === 'used' ? ' as-done' : ''}`}>
      <small role={s.status === 'used' ? 'status' : undefined}>{s.status === 'used' ? <><Icon n="check" s={16} />Put into the box</> : s.mode === 'new' ? 'A new text for the box' : 'The changed text for the box'}</small>
      {/* With its bold and italics, as the box and the sent messages show it: React elements from parse (Marked.tsx), never HTML. */}
      <Marked text={s.text} className={`marked as-mail${long && !all ? ' as-fold-text' : ''}`} />
      {back && <button type="button" className="as-link" onClick={back}>Undo, bring back my text</button>}{long && <button type="button" className="as-link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'Show all of it'}</button>}
      {s.status === 'waiting' && notes.length > 0 && <ul className="as-notes" aria-label="Check before sending">{notes.map((x) => <li key={x}>{x}</li>)}</ul>}
      {changed && <p className="as-soft as-small">You changed the box since you asked. This replaces your newer words; Undo brings them back.</p>}
      {s.status === 'waiting' && <div className="as-two"><button type="button" className="btn small" disabled={working} onClick={drop}>No, keep mine</button><button type="button" className="btn small solid" disabled={working} onClick={use}>Put it in the box</button></div>}
    </div>
  );
}
