import { useEffect, useRef, useState, type ReactNode } from 'react';
import './mic.css';

/**
 * Speaking instead of typing, wherever Alex asks or tells the assistant something. One button, the same everywhere: tap, speak, tap again, and the words land where the caret was.
 * The sound is recorded here (MediaRecorder: mp4 on the iPhone, webm elsewhere), goes only to our own server (server/hear.ts) and from there to OpenAI's transcription. It is never kept.
 * That works the same in the Home Screen app on the iPhone, where the browser's own speech recognition doesn't. There is no live preview of the words: the browsers' own recognition
 * sends the sound to Google or Apple, and asking Chrome whether it can listen on the device alone (SpeechRecognition.available) crashed the page in tests on December 18, 2026.
 * The words go into the box as if typed, so each box does with them what it does with typing (saves, keeps them on this device, and so on).
 */
export const MOST = 60;
type Field = HTMLTextAreaElement | HTMLInputElement;
type State = { s: 'idle' } | { s: 'start' } | { s: 'rec'; t: number } | { s: 'send' } | { s: 'done' } | { s: 'fail'; why: string; again?: boolean };
const can = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
const KINDS = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
const kind = () => KINDS.find((k) => { try { return MediaRecorder.isTypeSupported(k); } catch { return false; } }) ?? '';
const coarse = () => matchMedia('(pointer: coarse)').matches;
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
/** The box this button belongs to: the nearest text field around it. */
const fieldOf = (b: HTMLElement | null) => { for (let e = b?.parentElement; e; e = e.parentElement) { const f = e.querySelector<Field>('textarea, input:not([type=file]):not([type=hidden]):not([type=checkbox]):not([type=radio])'); if (f) return f; } return null; };
/** Puts the words where the caret is, with a space on either side where one is missing, and tells the box as typing would. */
export function insert(f: Field, words: string) {
  const v = f.value, a = f.selectionStart ?? v.length, z = f.selectionEnd ?? a, before = v.slice(0, a), after = v.slice(z);
  let w = `${before && !/\s$/.test(before) ? ' ' : ''}${words}${after && !/^\s/.test(after) ? ' ' : ''}`;
  if (f.maxLength > 0) w = w.slice(0, Math.max(0, f.maxLength - before.length - after.length));
  const next = before + w + after, set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(f), 'value')!.set!;
  set.call(f, next); f.dispatchEvent(new Event('input', { bubbles: true }));
  const at = before.length + w.length;
  requestAnimationFrame(() => { try { if (!coarse()) f.focus({ preventScroll: true }); f.setSelectionRange(at, at); } catch { /* a field that went away meanwhile */ } });
  return next;
}
/** What getUserMedia's refusals mean, in a few words. */
const whyNot = (e: any) => /NotAllowed|Security|Permission/.test(e?.name) ? 'The microphone is blocked. Allow it for this site in your settings, then try again.'
  : /NotFound|Overconstrained|DevicesNotFound/.test(e?.name) ? 'No microphone was found.' : /NotReadable|TrackStart|Abort/.test(e?.name) ? 'The microphone is busy in another app.' : 'The microphone could not start. Try again.';

/** One recording at a time, in the whole admin: a second button stops the first. */
let current: (() => void) | null = null;

export function Mic({ disabled = false, className = '' }: { disabled?: boolean; className?: string }) {
  const [st, setSt] = useState<State>({ s: 'idle' }), btn = useRef<HTMLButtonElement>(null), ring = useRef<HTMLSpanElement>(null);
  const run = useRef<{ rec?: MediaRecorder; stream?: MediaStream; ctx?: AudioContext; frame?: number; tick?: ReturnType<typeof setInterval>; parts: Blob[]; from: number; keep: boolean; stopped?: boolean; type: string } | null>(null);
  const last = useRef<{ blob: Blob; secs: number } | null>(null), alive = useRef(true), field = useRef<Field | null>(null);
  useEffect(() => () => { alive.current = false; end(false); }, []); // eslint-disable-line

  /** Lets go of the microphone and everything listening to it. `keep`: send what was said. */
  function end(keep: boolean) {
    const r = run.current; if (!r) return; run.current = null; if (current === stopper) current = null;
    clearInterval(r.tick); if (r.frame) cancelAnimationFrame(r.frame);
    // Something is sent only by a recorder whose stop is still to come. Before it ran (the browser still asking, the app sent to the background), or once it stopped by itself, nothing is: the button never waits on a sending that can't come.
    r.keep = keep && !!r.rec && !r.stopped;
    if (r.rec && r.rec.state !== 'inactive') { try { r.rec.stop(); } catch { r.keep = false; r.stream?.getTracks().forEach((t) => t.stop()); } } else r.stream?.getTracks().forEach((t) => t.stop());
    r.ctx?.close().catch(() => {});
    if (alive.current) setSt(r.keep ? { s: 'send' } : { s: 'idle' });
  }
  const stopper = useRef(() => end(false)).current;

  async function send(blob: Blob, secs: number) {
    if (!alive.current) return;
    if (!navigator.onLine) { last.current = { blob, secs }; setSt({ s: 'fail', why: "You're offline. The recording is kept here until you try again.", again: true }); return; }
    setSt({ s: 'send' }); const stop = new AbortController(), slow = setTimeout(() => stop.abort(), 40_000);
    try {
      const r = await fetch('/api/admin/hear', { method: 'POST', headers: { 'content-type': blob.type || 'audio/mp4', 'x-seconds': String(Math.round(secs)) }, body: blob, signal: stop.signal });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) { dispatchEvent(new Event('signed-out')); return; }
      if (!r.ok) { last.current = r.status >= 500 || r.status === 429 ? { blob, secs } : null; if (alive.current) setSt({ s: 'fail', why: d.error ?? 'Speech to text had a problem. Try again.', again: !!last.current }); return; }
      last.current = null; const words = String(d.text ?? '').trim();
      if (!alive.current) return;
      if (!words) { setSt({ s: 'fail', why: 'Nothing was heard. Try again, a little closer to the microphone.' }); return; }
      const f = field.current?.isConnected ? field.current : fieldOf(btn.current);
      if (!f || f.disabled || f.readOnly) { setSt({ s: 'fail', why: 'The box is busy. Try again in a moment.' }); last.current = { blob, secs }; return; }
      insert(f, words); setSt({ s: 'done' });
    } catch {
      last.current = { blob, secs };
      if (alive.current) setSt({ s: 'fail', why: stop.signal.aborted ? 'That took too long. Try again.' : 'No connection. The recording is kept here until you try again.', again: true });
    } finally { clearTimeout(slow); }
  }

  async function start() {
    if (!can()) { setSt({ s: 'fail', why: "This browser can't record. Type instead." }); return; }
    if (!navigator.onLine) { setSt({ s: 'fail', why: "You're offline. Type instead, or try again once you're back." }); return; }
    current?.(); current = stopper; last.current = null; field.current = fieldOf(btn.current);
    // Made inside the tap, or the iPhone keeps it silent.
    let ctx: AudioContext | undefined; try { const A = window.AudioContext ?? (window as any).webkitAudioContext; ctx = A ? new A() : undefined; } catch { /* no level then */ }
    const r: NonNullable<typeof run.current> = { parts: [], from: 0, keep: true, type: kind(), ctx }; run.current = r; setSt({ s: 'start' });
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) { if (run.current === r) { end(false); setSt({ s: 'fail', why: whyNot(e) }); } else ctx?.close().catch(() => {}); return; }
    if (run.current !== r) { stream.getTracks().forEach((t) => t.stop()); return; } // Cancelled while the browser asked.
    r.stream = stream;
    let rec: MediaRecorder; try { rec = new MediaRecorder(stream, { ...(r.type ? { mimeType: r.type } : {}), audioBitsPerSecond: 48_000 }); } catch { try { rec = new MediaRecorder(stream); } catch { end(false); setSt({ s: 'fail', why: "This browser can't record. Type instead." }); return; } }
    r.rec = rec;
    // A microphone taken away ends the recording as a tap would, where the recorder doesn't stop by itself.
    stream.getAudioTracks().forEach((t) => t.addEventListener('ended', () => { if (run.current === r) end(true); }));
    rec.ondataavailable = (e) => { if (e.data.size) r.parts.push(e.data); };
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop()); r.stopped = true;
      // Stopped by itself (a call came in, the microphone went to another app): let go of the timer, the ring and the sound as a tap would, and send what was said.
      if (run.current === r) { run.current = null; if (current === stopper) current = null; clearInterval(r.tick); if (r.frame) cancelAnimationFrame(r.frame); r.ctx?.close().catch(() => {}); }
      const secs = (performance.now() - r.from) / 1000; if (!r.keep) return;
      if (secs < 0.7) { if (alive.current) setSt({ s: 'fail', why: 'That was too short. Tap, speak, then tap again.' }); return; }
      send(new Blob(r.parts, { type: (rec.mimeType || r.type || 'audio/mp4').split(';')[0] }), secs);
    };
    try { rec.start(1000); } catch { end(false); setSt({ s: 'fail', why: 'The microphone could not start. Try again.' }); return; }
    r.from = performance.now(); setSt({ s: 'rec', t: 0 });
    r.tick = setInterval(() => { const t = (performance.now() - r.from) / 1000; if (t >= MOST) end(true); else setSt({ s: 'rec', t }); }, 250);
    // How loud it is, as a ring around the button. Painted directly: no new render sixty times a second.
    if (ctx) try {
      ctx.resume().catch(() => {}); const an = ctx.createAnalyser(); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an); const buf = new Uint8Array(an.fftSize);
      const paint = () => { an.getByteTimeDomainData(buf); let sum = 0; for (const x of buf) sum += (x - 128) ** 2; const lv = Math.min(1, Math.sqrt(sum / buf.length) / 40); ring.current?.style.setProperty('--lv', lv.toFixed(2)); r.frame = requestAnimationFrame(paint); };
      paint();
    } catch { /* no level, the timer still runs */ }
  }
  // Escape cancels a recording, and only that: an open window stays open.
  useEffect(() => {
    if (st.s !== 'rec' && st.s !== 'start') return;
    const keys = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } };
    const away = () => { if (document.hidden) end(true); }; // The iPhone stops the microphone in the background: what was said so far is kept.
    addEventListener('keydown', keys, true); document.addEventListener('visibilitychange', away);
    return () => { removeEventListener('keydown', keys, true); document.removeEventListener('visibilitychange', away); };
  }, [st.s]); // eslint-disable-line
  useEffect(() => { if (st.s !== 'done' && !(st.s === 'fail' && !st.again)) return; const t = setTimeout(() => setSt({ s: 'idle' }), st.s === 'done' ? 1600 : 7000); return () => clearTimeout(t); }, [st]);

  if (!can()) return null;
  const press = () => { if (st.s === 'rec') end(true); else if (st.s === 'start') end(false); else if (st.s !== 'send') start(); };
  const label = st.s === 'rec' ? 'Stop and add the words' : st.s === 'start' ? 'Cancel' : st.s === 'send' ? 'Turning speech into text' : 'Speak instead of typing';
  const left = st.s === 'rec' ? MOST - st.t : MOST;
  return (
    <span className={`mic mic-${st.s}${className ? ` ${className}` : ''}`} ref={ring}>
      <button ref={btn} type="button" className="mic-b" aria-label={label} title={label} aria-pressed={st.s === 'rec'} disabled={(disabled && st.s !== 'rec') || st.s === 'send'} onClick={press}>
        {st.s === 'rec' ? <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" /></svg>
          : st.s === 'send' || st.s === 'start' ? <i className="mic-spin" aria-hidden />
          : st.s === 'done' ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
          : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M12 3.5a3 3 0 0 0-3 3V12a3 3 0 0 0 6 0V6.5a3 3 0 0 0-3-3ZM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" /></svg>}
      </button>
      {st.s !== 'idle' && <span className="mic-pop" role={st.s === 'fail' ? 'alert' : 'status'}>
        {st.s === 'start' && <span>Starting the microphone…</span>}
        {st.s === 'rec' && <><i className="mic-dot" aria-hidden /><b className={left <= 10 ? 'mic-late' : ''}>{clock(st.t)}</b><span className="mic-hint">{left <= 10 ? `${Math.ceil(left)} s left` : 'Listening'}</span><button type="button" className="mic-x" onClick={() => end(false)}>Cancel</button></>}
        {st.s === 'send' && <span>Turning it into text…</span>}
        {st.s === 'done' && <span>Added</span>}
        {st.s === 'fail' && <><span>{st.why}</span>{st.again && last.current && <button type="button" className="mic-x" onClick={() => { const l = last.current!; send(l.blob, l.secs); }}>Try again</button>}<button type="button" className="mic-x mic-close" aria-label="Close" onClick={() => { last.current = null; setSt({ s: 'idle' }); }}>×</button></>}
      </span>}
    </span>
  );
}

/** A box with the button inside its corner, for boxes without a row of buttons of their own. */
export const WithMic = ({ children, disabled }: { children: ReactNode; disabled?: boolean }) => <div className="mic-field">{children}<Mic disabled={disabled} /></div>;
