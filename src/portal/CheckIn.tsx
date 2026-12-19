import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CHECKIN, answerText, boxWaits, isAnswered, namedFirst, withProject, isOwnPath, minutesOf, recommendedOf, SECRET_ANSWER, type Answer, type Answers, type ChoiceA, type ChoiceQ, type ClientDoc, type ClientDocs, type NeedA, type NeedQ, type Question } from '../shared/inputdocs';
import { typedSecret } from '../shared/access';
import { READ_ONLY } from '../shared/platform';
import type { ClientBox } from '../shared/secretbox';
import SendLogin from './SendLogin';
import { ApiError, AS, apiOf, call, day, sendFile } from './api';
import { Dots, Go, Icon, Row, usePortal } from './ui';
import './checkin.css';

/**
 * A check-in (server/inputdocs.ts, src/shared/inputdocs.ts; Alex #242, #243): what we need from a client, one question per screen. A first screen with how long it takes,
 * then each question, then a review with Send. Every answer is saved as they go, so they can stop and come back on another device. Few words, big pictures.
 * Alex looking from the admin (AS) can click through it all as a preview: nothing is saved there.
 */
const ICONS = {
  spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6.300 6.300l2.800 2.800M14.900 14.900l2.800 2.800M6.300 17.700l2.800-2.800M14.900 9.100l2.800-2.800',
  need: 'M5 4.500h14v15H5zM9 4.500v-1h6v1M8.500 10h7M8.500 13.500h7M8.500 17h4',
  zoom: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.300 15.300 20 20M10.500 8v5M8 10.500h5',
  lock: 'M6 10.500h12v9.500H6zM8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500M12 14v2.500',
  pen: 'M5 19l1-4L16.500 4.500l3 3L9 18zM14 7l3 3',
  up: 'M12 16V5M7 9.500l5-5 5 5M5 20h14',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.500 9h17M3.500 15h17M12 3c-2.500 2.600-3.500 5.600-3.500 9s1 6.400 3.500 9c2.500-2.600 3.500-5.600 3.500-9s-1-6.400-3.500-9',
  map: 'M12 21s-6.500-5.600-6.500-11a6.500 6.500 0 0 1 13 0c0 5.400-6.500 11-6.500 11zM12 7.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5',
  hash: 'M9 4 7 20M17 4l-2 16M4.500 9h16M3.500 15h16',
  day: 'M4 6h16v14H4zM4 10.500h16M8.500 3.500V7M15.500 3.500V7',
  list: 'M9 6.500h11M9 12h11M9 17.500h11M4.500 6.500h.1M4.500 12h.1M4.500 17.500h.1',
  text: 'M5 6h14M5 10.500h14M5 15h9',
  check: 'm5 12.500 4.500 4.500L19 7.500',
  x: 'M6 6l12 12M18 6 6 18',
  out: 'M7 17 17 7M9 7h8v8',
  left: 'M20 12H5M11 6l-6 6 6 6',
} as const;
type Ic = keyof typeof ICONS;
const Ico = ({ n }: { n: Ic }) => <svg className="i" viewBox="0 0 24 24" aria-hidden><path d={ICONS[n]} /></svg>;
const FIELD_ICON: Record<NeedQ['field']['type'], Ic> = { text: 'text', url: 'globe', address: 'map', number: 'hash', date: 'day', pick: 'list', file: 'up', login: 'lock' };
const TYPED = new Set<NeedQ['field']['type']>(['text', 'url', 'number', 'address', 'date']);
const iconOf = (q: Question): Ic => (q.kind === 'choice' ? 'spark' : FIELD_ICON[q.field.type]);

/** Where a picture comes from: uploaded with the check-in (served only to its client), or a path on our own site. */
const src = (doc: number, image: string) => (isOwnPath(image) ? image.replace(/^https:\/\/www\.gerz\.dev/, '') : apiOf(`checkins/${doc}/images/${encodeURIComponent(image)}`));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Their open check-ins, for Home and More. Null while it loads. */
export function useCheckIns() {
  const [d, setD] = useState<ClientDocs | null>(null);
  useEffect(() => { let on = true; call<ClientDocs>('checkins').then((x) => on && setD(x), () => on && setD({ docs: [] })); return () => { on = false; }; }, []);
  return d;
}
/** Their open check-ins, oldest first: the order of the email, and of "Next" after a Send. */
const openOf = (list: ClientDocs | null) => (list?.docs.filter((x) => x.status === 'open') ?? []).sort((x, y) => x.id - y.id);
const questions = (n: number) => `${n} ${n === 1 ? 'question' : 'questions'}`;
/** On Home: every open check-in is their turn (Alex #254), this project's first; the others stand under it, each with its project. */
export function CheckInTurn({ list, project }: { list: ClientDocs | null; project: number | undefined }) {
  const all = openOf(list), c = all.find((x) => x.project_id === project) ?? all[0];
  if (!c) return null;
  const started = c.done > 0, more = all.filter((x) => x !== c);
  return <section className="sheet turn ci-turn" aria-labelledby="ci-turn"><p className="tag"><b>Your turn</b><span>{more.length ? `${all.length} check-ins` : CHECKIN}</span></p>
    <div className="try">{more.length > 0 && c.on && !namedFirst(c.title, c.on) && !namedFirst(c.title, c.project) && <p className="ci-on">{c.on}</p>}<h2 id="ci-turn">{c.title}</h2><Bar done={c.done} total={c.total} /><p>{started ? `${c.done} of ${c.total} done. It's saved.` : `${questions(c.total)}, mostly a tap each.`}</p>
      <div className="acts"><Go href={`#checkin/${c.id}`}>{started ? 'Continue' : 'Start'}</Go></div></div>
    {more.length > 0 && <div className="rows ci-more">{more.map((x) => <Row key={x.id} href={`#checkin/${x.id}`} icon="check" title={withProject(x.on ?? x.project, x.title, x.project)} text={x.done ? `${x.done} of ${x.total} done` : questions(x.total)} dot />)}</div>}</section>;
}
/** Under More: every check-in, also the ones they sent. */
export function CheckInRows({ list }: { list: ClientDocs | null }) {
  if (!list?.docs.length) return null;
  return <>{list.docs.map((c) => <Row key={c.id} href={`#checkin/${c.id}`} icon="check" title={`${CHECKIN}: ${c.title}`} text={c.status === 'done' ? `Sent ${day(c.sent_at!)}` : `${c.done} of ${c.total} done`} dot={c.status === 'open'} />)}</>;
}
const Bar = ({ done, total }: { done: number; total: number }) => <span className="ci-mini" role="img" aria-label={`${done} of ${total} answered`}><i style={{ transform: `scaleX(${total ? done / total : 0})` }} /></span>;

type Save = 'idle' | 'saving' | 'saved' | 'failed';
/** `go`: from "Next" after another check-in's Send, straight to the first question. */
export default function CheckIn({ id, go: straight = false }: { id: number; go?: boolean }) {
  const { say, home } = usePortal(), [d, setD] = useState<ClientDoc | null>(null), [fail, setFail] = useState(''), [a, setA] = useState<Answers>({}), [at, setAt] = useState(-2), [dir, setDir] = useState<'on' | 'back'>('on');
  const [state, setState] = useState<Save>('idle'), [errs, setErrs] = useState<Record<string, string>>({}), [busy, setBusy] = useState(''), [zoom, setZoom] = useState<string | null>(null), [missing, setMissing] = useState<string[]>([]), [next, setNext] = useState<ClientDocs['docs'][number] | null>(null);
  const stateRef = useRef<Save>('idle'), mark = (x: Save) => { stateRef.current = x; setState(x); };
  const timers = useRef<Record<string, number>>({}), pending = useRef<Record<string, Promise<void>>>({}), aRef = useRef(a); aRef.current = a;
  useEffect(() => {
    let on = true;
    call<ClientDoc>(`checkins/${id}`).then((x) => {
      if (!on) return; setD(x); setA(x.answers);
      const first = x.doc.questions.findIndex((q) => !isAnswered(q, x.answers[q.id], x.box_ready));
      setAt(x.status === 'done' ? x.doc.questions.length : Object.keys(x.answers).length === 0 ? (straight ? 0 : -1) : first < 0 ? x.doc.questions.length : first);
    }, (e) => on && setFail((e as ApiError).status === 404 ? "This check-in isn't here. It may have been replaced by a newer one." : (e as ApiError).message));
    return () => { on = false; Object.values(timers.current).forEach(clearTimeout); };
  }, [id]);
  useEffect(() => { document.title = `${CHECKIN} · gerz.dev`; }, [at]);
  const n = d?.doc.questions.length ?? 0, open = d?.status === 'open' || (AS !== 0 && d?.status === 'draft'), done = d ? d.doc.questions.filter((q) => isAnswered(q, a[q.id], d.box_ready)).length : 0;

  /** Saves one answer: at once for a tap, a moment later while typing. */
  const put = useCallback((q: Question, v: Answer, wait = 0) => {
    setA((x) => ({ ...x, [q.id]: v })); setErrs(({ [q.id]: _, ...x }) => x); setMissing((m) => m.filter((k) => k !== q.id));
    if (AS || !d || d.status !== 'open') return;
    const text = [(v as ChoiceA).note, (v as ChoiceA).else, (v as NeedA).value, (v as NeedA).why].filter(Boolean).join('\n');
    if (typedSecret(text)) { setErrs((x) => ({ ...x, [q.id]: SECRET_ANSWER })); return; }
    clearTimeout(timers.current[q.id]);
    const go = () => { delete timers.current[q.id]; mark('saving'); const p = call<ClientDoc>(`checkins/${d.id}/answer`, { question: q.id, value: v }).then(() => { if (pending.current[q.id] === p) { delete pending.current[q.id]; mark(Object.keys(pending.current).length ? 'saving' : 'saved'); } }, (e) => { delete pending.current[q.id]; mark('failed'); if ((e as ApiError).status === 409) { setFail((e as ApiError).message); return; } setErrs((x) => ({ ...x, [q.id]: (e as ApiError).message })); }); pending.current[q.id] = p; };
    if (wait) { mark('saving'); timers.current[q.id] = window.setTimeout(go, wait); } else go();
  }, [d]);
  /** What waits to be saved goes now, before the next screen or Send. */
  const flush = async () => { for (const k of Object.keys(timers.current)) { clearTimeout(timers.current[k]); const q = d!.doc.questions.find((x) => x.id === k); delete timers.current[k]; if (q) put(q, aRef.current[k]); } await Promise.all(Object.values(pending.current)); };
  const go = (to: number) => { flush(); setDir(to < at ? 'back' : 'on'); setAt(to); scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); };

  const all = async () => {
    if (!d) return; setBusy('all');
    try {
      let next: Answers;
      if (AS || d.status !== 'open') next = Object.fromEntries(d.doc.questions.map((q) => [q.id, q.kind === 'choice' && !isAnswered(q, a[q.id], d.box_ready) ? { pick: recommendedOf(q).id } : a[q.id]]).filter(([, v]) => v));
      else { await flush(); const r = await call<ClientDoc>(`checkins/${d.id}/recommended`, {}); next = { ...r.answers, ...Object.fromEntries(Object.entries(aRef.current).filter(([, v]) => v)) }; for (const q of d.doc.questions) if (q.kind === 'choice' && !isAnswered(q, aRef.current[q.id])) next[q.id] = r.answers[q.id]; }
      setA(next); const picked = d.doc.questions.filter((q) => q.kind === 'choice' && !isAnswered(q, a[q.id], d.box_ready)).length;
      say(picked ? `Done: ${picked === 1 ? 'one choice' : `${picked} choices`} set to what we recommend.` : 'Every choice has an answer already.');
      const need = d.doc.questions.findIndex((q) => q.kind === 'need' && !isAnswered(q, next[q.id], d.box_ready)); go(need < 0 ? n : need);
    } catch (e) { say((e as ApiError).message, true); } finally { setBusy(''); }
  };
  const send = async () => {
    if (!d) return;
    if (AS) return say(READ_ONLY, true);
    // What the review shows must be what is stored: an answer that wasn't saved stops Send until it is.
    const unsaved = d.doc.questions.filter((q) => errs[q.id]);
    if (!unsaved.length && stateRef.current === 'failed') { for (const q of d.doc.questions) if (aRef.current[q.id]) put(q, aRef.current[q.id]); await Promise.all(Object.values(pending.current)); if (stateRef.current === 'failed') return say("An answer wasn't saved. Check your connection, then press Send again.", true); }
    if (unsaved.length) { setMissing(unsaved.map((q) => q.id)); return say(`${unsaved.length === 1 ? 'One answer was' : `${unsaved.length} answers were`} not saved. Open ${unsaved.length === 1 ? 'it' : 'them'} and change what it says.`, true); }
    const left = d.doc.questions.filter((q) => !isAnswered(q, a[q.id], d.box_ready));
    if (left.length) { setMissing(left.map((q) => q.id)); return say(left.length === 1 ? 'One answer is still missing.' : `${left.length} answers are still missing.`, true); }
    setBusy('send');
    try {
      await flush(); const r = await call<ClientDoc>(`checkins/${d.id}/send`, {});
      // Another one open, on this project or another: the thank-you leads straight into it (Alex #254). The server says which are theirs.
      const rest = await call<ClientDocs>('checkins').catch(() => null); setNext(openOf(rest).find((x) => x.id !== d.id) ?? null);
      setD(r); setA(r.answers); setDir('on'); setAt(n + 1); scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    // Refused: the server knows more than this page. Sent already on another device: what was sent. Else (our login box was set up meanwhile, or the questions changed) the check-in as it is now, with what is open marked.
    catch (e) { const err = e as ApiError; say(err.message, true); if (err.status === 409) { const r = await call<ClientDoc>(`checkins/${d.id}`).catch(() => null); if (r && /sent this check-in already/.test(err.message)) { setD(r); setA(r.answers); setAt(n); } else if (r) { setD(r); setMissing(r.doc.questions.filter((q) => !isAnswered(q, a[q.id], r.box_ready)).map((q) => q.id)); } } }
    finally { setBusy(''); }
  };

  if (fail && !d) return <div className="ci"><div className="wide ci-screen"><h1 className="ci-h">{fail}</h1><div className="acts"><Go href="#">Back to Home</Go></div></div></div>;
  if (!d || at < -1) return <div className="ci" role="status"><div className="wide ci-screen"><Dots /><span className="sr">One moment.</span></div></div>;
  const q = at >= 0 && at < n ? d.doc.questions[at] : null, who = home.me.name?.trim().split(/\s+/)[0] ?? '', choices = d.doc.questions.filter((x) => x.kind === 'choice'), openChoices = choices.filter((x) => !isAnswered(x, a[x.id])).length;
  return (
    <div className="ci">
      <header className="ci-band"><div className="wide">
        <a className="back" href="#"><Icon n="back" />Home</a>
        <p className="ci-what"><b>{CHECKIN}</b><span>{d.project}</span></p>
        {at < n + 1 && <div className="ci-prog">
          <ol aria-label={`${done} of ${n} answered`}>{d.doc.questions.map((x, i) => <li key={x.id} className={`${isAnswered(x, a[x.id], d.box_ready) ? 'ok' : ''}${i === at ? ' now' : ''}`} style={{ backgroundPosition: `${n > 1 ? (i / (n - 1)) * 100 : 0}% 0`, backgroundSize: `${n * 100}% 100%` }}>{open || d.status === 'done' ? <button onClick={() => go(i)} aria-label={`Question ${i + 1}: ${x.title}${isAnswered(x, a[x.id], d.box_ready) ? ', answered' : ''}`} aria-current={i === at ? 'step' : undefined} /> : null}</li>)}</ol>
          <span className="ci-count" aria-live="polite">{done} of {n}{state === 'saving' ? <em> · Saving</em> : state === 'saved' ? <em> · Saved</em> : state === 'failed' ? <em className="bad"> · Not saved</em> : null}</span>
        </div>}
      </div></header>
      {AS !== 0 && <p className="ci-preview wide"><Ico n="zoom" />Preview. Nothing is saved{d.status === 'draft' ? ', and the client cannot see it yet' : ''}.</p>}
      <div className="wide">
        <div key={at} className={`ci-screen ci-${dir}`}>
          {at === -1 ? <Intro d={d} who={who} start={() => go(0)} all={openChoices > 0 ? all : undefined} busy={busy === 'all'} />
            : q ? <QuestionView key={q.id} d={d} q={q} i={at} a={a[q.id]} put={put} err={errs[q.id] ?? (missing.includes(q.id) ? 'This one still needs an answer.' : '')} zoom={setZoom} readOnly={!open} />
              : at === n ? <Review d={d} a={a} go={go} missing={missing} readOnly={!open} />
                : <Thanks who={who} d={d} review={() => go(n)} next={next} />}
        </div>
      </div>
      {at >= 0 && at <= n && <nav className="ci-nav" aria-label="Questions"><div className="wide">
        <button type="button" className="calm" onClick={() => go(at - 1)} disabled={at === 0 && !open}><Ico n="left" /><span>Back</span></button>
        {openChoices > 0 && open && <button type="button" className="link ci-allnav" onClick={all} disabled={!!busy}><Ico n="spark" /><span>Use all recommended</span><small> ({openChoices === 1 ? '1 choice' : `${openChoices} choices`} open)</small></button>}
        {at < n && <Go onClick={() => go(at + 1)}>{at === n - 1 ? 'Review' : q && isAnswered(q, a[q.id], d.box_ready) || !open ? 'Next' : 'Later'}</Go>}
        {at === n && open && <Go icon="out" busy={busy === 'send'} onClick={send}>Send</Go>}
      </div></nav>}
      {zoom && <Zoom src={zoom} close={() => setZoom(null)} />}
    </div>
  );
}

function Intro({ d, who, start, all, busy }: { d: ClientDoc; who: string; start: () => void; all?: () => void; busy: boolean }) {
  const h = useFocus(), m = minutesOf(d.doc), need = d.doc.questions.filter((q) => q.kind === 'need').length, pick = d.doc.questions.length - need;
  return <div className="ci-intro">
    <h1 ref={h} tabIndex={-1} className="ci-h">{who ? `${who}, a quick check-in` : 'A quick check-in'}</h1>
    <p className="ci-sub">{d.doc.title}</p>
    {d.doc.intro && <p className="ci-tldr">{d.doc.intro}</p>}
    <ul className="ci-stats"><li><b>{m}</b><span>{m === 1 ? 'minute' : 'minutes'}</span></li>{pick > 0 && <li><b>{pick}</b><span>{pick === 1 ? 'choice' : 'choices'}</span></li>}{need > 0 && <li><b>{need}</b><span>{need === 1 ? 'thing we need' : 'things we need'}</span></li>}</ul>
    {d.doc.questions.length > 1 && <ol className="ci-peek" aria-hidden>{d.doc.questions.slice(0, 12).map((q) => <li key={q.id} className={q.kind}><Ico n={iconOf(q)} /></li>)}</ol>}
    <div className="acts"><Go onClick={start}>Start</Go>{all && <button type="button" className="calm" onClick={all} disabled={busy}><Ico n="spark" />{busy ? 'One moment…' : 'Use all recommended'}</button>}</div>
    <p className="ci-fine">Saved as you go. Stop any time.</p>
  </div>;
}

/** The heading takes the focus when a screen comes, so a screen reader starts there. */
function useFocus() {
  const h = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { h.current?.focus({ preventScroll: true }); }, []);
  return h;
}

function QuestionView({ d, q, i, a, put, err, zoom, readOnly }: { d: ClientDoc; q: Question; i: number; a: Answer | undefined; put: (q: Question, v: Answer, wait?: number) => void; err: string; zoom: (s: string) => void; readOnly: boolean }) {
  const h = useFocus(), hid = useId();
  return <article className={`ci-q ci-${q.kind}`} aria-labelledby={hid}>
    <p className="ci-kind"><span className={`ci-badge ${q.kind}`}><Ico n={iconOf(q)} />{q.kind === 'choice' ? 'Your pick' : 'We need'}</span><span>{i + 1} of {d.doc.questions.length}</span></p>
    <h1 ref={h} tabIndex={-1} id={hid} className="ci-h">{q.title}</h1>
    {q.tldr && <p className="ci-tldr">{q.tldr}</p>}
    {q.image && <button type="button" className="ci-hero" onClick={() => zoom(src(d.id, q.image!))} aria-label="Show the picture larger"><img src={src(d.id, q.image)} alt="" /><span className="ci-zoomtag"><Ico n="zoom" /></span></button>}
    {q.kind === 'choice' ? <Choice d={d} q={q} a={a as ChoiceA | undefined} put={put} zoom={zoom} label={hid} readOnly={readOnly} /> : <Need d={d} q={q} a={a as NeedA | undefined} put={put} zoom={zoom} readOnly={readOnly} />}
    {err && <p className="err ci-err" role="alert">{err}</p>}
    {q.details && <details className="fold ci-details"><summary><span>Details</span><Icon n="down" /></summary><p className="ci-pre">{q.details}</p></details>}
  </article>;
}

function Choice({ d, q, a, put, zoom, label, readOnly }: { d: ClientDoc; q: ChoiceQ; a: ChoiceA | undefined; put: (q: Question, v: Answer, wait?: number) => void; zoom: (s: string) => void; label: string; readOnly: boolean }) {
  const pick = (id: string) => { if (readOnly || a?.pick === id) return; put(q, { pick: id, ...(a?.note && id !== 'else' ? { note: a.note } : {}), ...(a?.else && id === 'else' ? { else: a.else } : {}) }); };
  const pics = q.options.some((o) => o.image), picked = q.options.find((o) => o.id === a?.pick);
  // Arrow keys move between the options, as in any group of radio buttons.
  const keys = (e: React.KeyboardEvent<HTMLDivElement>) => { if (!/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return; const all = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=radio]')], k = all.indexOf(document.activeElement as HTMLButtonElement); if (k < 0) return; e.preventDefault(); const to = all[(k + (/Down|Right/.test(e.key) ? 1 : all.length - 1)) % all.length]; to.focus(); };
  return <>
    <div className={`ci-opts${pics ? ' ci-pics' : ''}`} role="radiogroup" aria-labelledby={label} onKeyDown={keys}>
      {q.options.map((o, k) => { const on = a?.pick === o.id; return <div key={o.id} className={`ci-opt${on ? ' on' : ''}${o.recommended ? ' rec' : ''}`} style={{ '--k': k } as React.CSSProperties}>
        <button type="button" role="radio" aria-checked={on} tabIndex={on || (!a && k === 0) ? 0 : -1} className="ci-pick" onClick={() => pick(o.id)} disabled={readOnly && !on}>
          {o.image ? <span className="ci-shot"><img src={src(d.id, o.image)} alt="" loading="lazy" /></span> : <span className="ci-glyph" aria-hidden>{String.fromCharCode(65 + k)}</span>}
          <span className="ci-otext"><b>{o.title}</b>{o.text && <span>{o.text}</span>}</span>
          <i className="ci-tick" aria-hidden><Ico n="check" /></i>
        </button>
        {o.recommended && <span className="ci-rec">Recommended</span>}
        {o.image && <button type="button" className="ci-zoombtn" onClick={() => zoom(src(d.id, o.image!))} aria-label={`Show ${o.title} larger`}><Ico n="zoom" /></button>}
        {o.preview && <a className="ci-prev" href={o.preview} target="_blank" rel="noopener noreferrer"><Ico n="out" />Open preview</a>}
      </div>; })}
      <div className={`ci-opt else${a?.pick === 'else' ? ' on' : ''}`}>
        <button type="button" role="radio" aria-checked={a?.pick === 'else'} tabIndex={a?.pick === 'else' ? 0 : -1} className="ci-pick" onClick={() => pick('else')} disabled={readOnly && a?.pick !== 'else'}>
          <span className="ci-glyph" aria-hidden><Ico n="pen" /></span><span className="ci-otext"><b>Something else</b><span>Tell us what you have in mind</span></span><i className="ci-tick" aria-hidden><Ico n="check" /></i>
        </button>
      </div>
    </div>
    {a?.pick === 'else' && <Box id={`else-${q.id}`} label="What do you have in mind?" value={a.else ?? ''} rows={3} readOnly={readOnly} set={(v) => put(q, { pick: 'else', ...(v ? { else: v } : {}) }, 900)} autoFocus />}
    {picked && <Box id={`note-${q.id}`} label={`Anything you'd change about ${picked.title}?`} hint="Optional" value={a?.note ?? ''} rows={2} readOnly={readOnly} set={(v) => put(q, { pick: picked.id, ...(v ? { note: v } : {}) }, 900)} />}
  </>;
}

function Box({ id, label, hint, value, set, rows = 2, readOnly, autoFocus }: { id: string; label: string; hint?: string; value: string; set: (v: string) => void; rows?: number; readOnly: boolean; autoFocus?: boolean }) {
  return <div className="ci-box"><label htmlFor={id}>{label}{hint && <small>{hint}</small>}</label><textarea id={id} rows={rows} value={value} onChange={(e) => set(e.target.value)} readOnly={readOnly} maxLength={1000} autoFocus={autoFocus} /></div>;
}

function Need({ d, q, a, put, zoom, readOnly }: { d: ClientDoc; q: NeedQ; a: NeedA | undefined; put: (q: Question, v: Answer, wait?: number) => void; zoom: (s: string) => void; readOnly: boolean }) {
  // Something they type (a text, an address, a number, a date): "How to answer" and "Not sure yet". Something they do (an invite, files, a login): "How to get it" and "I can't".
  const f = q.field, cant = !!a?.cant, fid = `f-${q.id}`, typed = TYPED.has(f.type);
  // The steps are open when the question comes and stay as they are while they answer: closing them under the typing made the page jump.
  const [guideOpen] = useState(() => !isAnswered(q, a, d.box_ready) && !readOnly);
  return <>
    {q.why && <p className="ci-why">{q.why}</p>}
    {!cant && <div className="ci-field">
      {f.type === 'login' ? <Login d={d} q={q} a={a} put={put} readOnly={readOnly} />
        : f.type === 'pick' ? <Pick q={q} a={a} put={put} readOnly={readOnly} />
          : f.type === 'file' ? <Files d={d} q={q} a={a} put={put} readOnly={readOnly} />
            : <><label className="sr" htmlFor={fid}>{q.title}</label>{f.type === 'address' ? <textarea id={fid} rows={3} autoComplete="street-address" placeholder={f.placeholder ?? 'Street, city, state, ZIP'} value={a?.value ?? ''} readOnly={readOnly} onChange={(e) => put(q, e.target.value ? { value: e.target.value } : {}, 900)} />
              : <input id={fid} type={f.type === 'date' ? 'date' : f.type === 'url' ? 'url' : 'text'} inputMode={f.type === 'number' ? 'numeric' : f.type === 'url' ? 'url' : undefined} autoComplete="off" autoCapitalize={f.type === 'url' ? 'off' : undefined} spellCheck={f.type === 'text'} placeholder={f.placeholder ?? (f.type === 'url' ? 'example.com' : f.type === 'number' ? '12 345 6789' : '')} value={a?.value ?? ''} readOnly={readOnly} onChange={(e) => put(q, e.target.value ? { value: e.target.value } : {}, f.type === 'date' ? 0 : 900)} />}</>}
    </div>}
    {q.guide?.length ? <details className="ci-guide" open={guideOpen}><summary><span><Ico n="list" />{typed ? 'How to answer' : 'How to get it'}</span><small>{q.guide.length} {q.guide.length === 1 ? 'step' : 'steps'}</small><Icon n="down" /></summary>
      <ol>{q.guide.map((s, k) => <li key={k}><span className="ci-num" aria-hidden>{k + 1}</span><div><p>{s.text}</p>{s.link && <a className="link" href={s.link} target="_blank" rel="noopener noreferrer">Open<Ico n="out" /></a>}{s.image && <button type="button" className="ci-stepshot" onClick={() => zoom(src(d.id, s.image!))} aria-label={`Step ${k + 1}, larger`}><img src={src(d.id, s.image)} alt="" loading="lazy" /></button>}</div></li>)}</ol></details> : null}
    {cant ? <div className="ci-cant"><p><b>No problem.</b> We'll find another way.</p><Box id={`why-${q.id}`} label="What's in the way?" hint="Optional" value={a?.why ?? ''} readOnly={readOnly} set={(v) => put(q, { cant: true, ...(v ? { why: v } : {}) }, 900)} /><button type="button" className="link" disabled={readOnly} onClick={() => put(q, {})}>I can answer after all</button></div>
      : !readOnly && <button type="button" className="link ci-cantbtn" onClick={() => put(q, { cant: true })}>{typed ? "Not sure yet, or I can't answer" : "I can't, or I don't have this"}</button>}
  </>;
}

/**
 * A login we need: sent through the login box right here (SendLogin.tsx, locked on their device for Alex's key). The check-in keeps only "sent through the login box"
 * and the number of what was sent, never the login. While our box isn't set up yet, they can say they'll send it there once it is.
 */
function Login({ d, q, a, put, readOnly }: { d: ClientDoc; q: NeedQ; a: NeedA | undefined; put: (q: Question, v: Answer, wait?: number) => void; readOnly: boolean }) {
  const [box, setBox] = useState<boolean | null>(null), [open, setOpen] = useState(false), [label, setLabel] = useState('');
  useEffect(() => { let on = true; call<ClientBox>('secretbox').then((x) => on && setBox(!!x.box), () => on && setBox(false)); return () => { on = false; }; }, []);
  // They said they'd send it once the box was ready, and it is now (the server says so too: then it no longer counts, and Send waits for it).
  const sent = a?.box === 'sent', waits = !sent && a?.box === 'later' && (box || !!d.box_ready);
  return <div className="ci-login"><span className="ci-lock" aria-hidden><Ico n="lock" /></span>
    {/* Open, the login box below says how it is locked: the line here would say it a second time. */}
    <div><b>{sent ? 'Sent through the login box' : 'Send us a login'}</b>{!(open && !sent) && <span>{sent ? `${label ? `${label}. ` : ''}Only Alex can open it, and it deletes itself after reading.` : waits ? "You said you'd send it once our login box was ready. It is now. Locked on your device before it leaves. Only Alex can open it." : box === false ? "Our login box isn't set up yet. Never type a password here." : 'Locked on your device before it leaves. Only Alex can open it.'}</span>}</div>
    {open && !sent ? <div className="ci-sl"><SendLogin embed={{ project: d.project_id, label: q.field.service || q.title, sent: (id, l) => { setLabel(l); setOpen(false); put(q, { box: 'sent', login: id }); }, close: () => setOpen(false) }} /></div>
      : sent ? <button type="button" className="link" disabled={readOnly} onClick={() => { put(q, {}); setOpen(true); }}>Send it again</button>
      : box ? <button type="button" className="calm" disabled={readOnly} onClick={() => setOpen(true)}><Ico n="lock" />{waits ? 'Send it now' : 'Send us a login'}</button>
      : box === false && <button type="button" className={`calm${a?.box ? ' on' : ''}`} aria-pressed={!!a?.box} disabled={readOnly} onClick={() => put(q, a?.box ? {} : { box: 'later' })}><Ico n="check" />{a?.box ? "Got it. I'll send it there once it's ready" : "I'll send it there once it's ready"}</button>}
  </div>;
}

function Pick({ q, a, put, readOnly }: { q: NeedQ; a: NeedA | undefined; put: (q: Question, v: Answer, wait?: number) => void; readOnly: boolean }) {
  const list = q.field.options ?? [], own = a?.value !== undefined && !list.includes(a.value), [typing, setTyping] = useState(own), oid = `own-${q.id}`;
  return <div className="ci-chips" role="radiogroup" aria-label={q.title}>
    {list.map((o) => <button type="button" key={o} role="radio" aria-checked={a?.value === o} className={a?.value === o ? 'on' : ''} disabled={readOnly && a?.value !== o} onClick={() => { setTyping(false); put(q, { value: o }); }}><Ico n="check" /><span>{o}</span></button>)}
    {q.field.own !== false && !readOnly && <button type="button" role="radio" aria-checked={typing} className={`own${typing ? ' on' : ''}`} onClick={() => { setTyping(true); if (!own) put(q, {}); }}><Ico n="pen" /><span>My own</span></button>}
    {typing && <div className="ci-own"><label htmlFor={oid}>Your own</label><input id={oid} autoFocus autoCapitalize="off" spellCheck={false} placeholder={q.field.placeholder ?? ''} value={own ? a!.value : ''} readOnly={readOnly} onChange={(e) => put(q, e.target.value ? { value: e.target.value, ...(list.includes(e.target.value) ? {} : { own: true }) } : {}, 900)} /></div>}
  </div>;
}

/** Files go up with the portal's own upload (the project's Files), and the answer names them. */
function Files({ d, q, a, put, readOnly }: { d: ClientDoc; q: NeedQ; a: NeedA | undefined; put: (q: Question, v: Answer, wait?: number) => void; readOnly: boolean }) {
  const pickRef = useRef<HTMLInputElement>(null), [going, setGoing] = useState<{ name: string; part: number; bad?: string }[]>([]), have = useRef(a?.files ?? []); have.current = a?.files ?? [];
  const add = async (files: File[]) => {
    if (AS) return setGoing([{ name: files[0]?.name ?? '', part: 0, bad: READ_ONLY }]);
    for (const file of files) {
      setGoing((g) => [...g, { name: file.name, part: 0 }]);
      try { await sendFile(d.project_id, file, (part) => setGoing((g) => g.map((x) => (x.name === file.name ? { ...x, part } : x))), { with: 'checkin' }, (kept) => { have.current = [...have.current.filter((x) => x.id !== kept.id), kept]; put(q, { files: have.current }); }); setGoing((g) => g.filter((x) => x.name !== file.name)); }
      catch (e) { setGoing((g) => g.map((x) => (x.name === file.name ? { ...x, bad: (e as ApiError).message } : x))); }
    }
  };
  return <div className="ci-files">
    {!!a?.files?.length && <ul>{a.files.map((f) => <li key={f.id}><Ico n="check" /><span>{f.name}</span>{!readOnly && <button type="button" className="ic" aria-label={`Remove ${f.name}`} onClick={() => put(q, { files: a.files!.filter((x) => x.id !== f.id) })}><Icon n="x" /></button>}</li>)}</ul>}
    {going.map((g) => <p key={g.name} className={`ci-going${g.bad ? ' bad' : ''}`}><span>{g.name}</span><em>{g.bad ?? (g.part < 1 ? 'On its way' : 'Almost there')}</em>{!g.bad && <i style={{ transform: `scaleX(${Math.max(0.05, g.part)})` }} />}</p>)}
    {!readOnly && (q.field.multiple || !a?.files?.length) && <button type="button" className="ci-drop" onClick={() => pickRef.current!.click()}><Ico n="up" /><b>{a?.files?.length ? 'Add another' : q.field.images ? 'Choose pictures' : 'Choose files'}</b><span>Up to 25 MB each</span></button>}
    <input ref={pickRef} type="file" hidden multiple={!!q.field.multiple} accept={q.field.images ? 'image/*' : undefined} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) add(f); }} />
  </div>;
}

function Review({ d, a, go, missing, readOnly }: { d: ClientDoc; a: Answers; go: (i: number) => void; missing: string[]; readOnly: boolean }) {
  const h = useFocus(), open = d.doc.questions.map((q, i) => ({ q, i })).filter(({ q }) => !isAnswered(q, a[q.id], d.box_ready)), left = open.length, none = left === d.doc.questions.length;
  return <div className="ci-review">
    <h1 ref={h} tabIndex={-1} className="ci-h">{readOnly && d.sent_at ? 'What you sent' : none ? 'Nothing answered yet' : left ? 'Almost there' : 'All set?'}</h1>
    <p className="ci-sub">{readOnly && d.sent_at ? `Sent ${day(d.sent_at)}. Thank you.` : left ? `${left} still ${left === 1 ? 'needs' : 'need'} an answer before you send.` : 'Check your answers, then send.'}</p>
    {!readOnly && left > 0 && <div className="ci-left"><button type="button" className="calm" onClick={() => go(open[0].i)}>{none ? 'Start with question 1' : `Go to question ${open[0].i + 1}`}<Icon n="arrow" /></button>
      {open.some(({ q }) => q.kind === 'need') && <p className="ci-fine">Don't have something? On its screen, "I can't" counts as an answer.</p>}</div>}
    <ol className="ci-list">{d.doc.questions.map((q, i) => { const ok = isAnswered(q, a[q.id], d.box_ready); return <li key={q.id} className={`${ok ? 'ok' : 'open'}${missing.includes(q.id) ? ' miss' : ''}`}>
      <button type="button" onClick={() => go(i)}><span className="ci-st" aria-hidden>{ok ? <Ico n="check" /> : i + 1}</span><span className="ci-rt"><b>{q.title}</b><span className="ci-pre">{ok ? answerText(q, a[q.id]) : boxWaits(q, a[q.id], !!d.box_ready) ? 'Our login box is ready now. Send it there.' : 'Needs an answer'}</span></span><Icon n="arrow" /></button></li>; })}</ol>
  </div>;
}

function Thanks({ who, d, review, next }: { who: string; d: ClientDoc; review: () => void; next: ClientDocs['docs'][number] | null }) {
  // A title that starts with its project already ("QiQ Social: five quick things") is the line itself: "Next: QiQ Social: five quick things", then only how long.
  const h = useFocus(), left = next ? next.total - next.done : 0, named = !!next && (namedFirst(next.title, next.on) || namedFirst(next.title, next.project));
  return <div className="ci-thanks">
    <span className="ci-big" aria-hidden><Ico n="check" /></span>
    <h1 ref={h} tabIndex={-1} className="ci-h">Sent. Thank you{who ? `, ${who}` : ''}.</h1>
    {next ? <>
      <div className="ci-next"><p className="ci-sub"><b>Next: {named ? next.title : next.on ?? next.project}</b> ({questions(left || next.total)})</p>{named ? next.minutes ? <p className="ci-fine">About {next.minutes} {next.minutes === 1 ? 'minute' : 'minutes'}</p> : null : <p className="ci-fine">{next.title}{next.minutes ? `, about ${next.minutes} ${next.minutes === 1 ? 'minute' : 'minutes'}` : ''}</p>}</div>
      <div className="acts"><Go href={`#checkin/${next.id}/go`}>{next.done ? 'Continue' : 'Start'}</Go><a className="calm" href="#">Later</a></div>
    </> : <>
      <p className="ci-sub">We have everything we need for now. We'll take it from here.</p>
      <div className="acts"><Go href="#">Back to Home</Go><button type="button" className="calm" onClick={review}>See your answers</button></div>
    </>}
    <p className="ci-fine">{d.title}</p>
  </div>;
}

function Zoom({ src: s, close }: { src: string; close: () => void }) {
  const el = useRef<HTMLDialogElement>(null), shut = useRef(close); shut.current = close;
  useLayoutEffect(() => { const x = el.current!; x.showModal(); return () => x.close(); }, []);
  return <dialog ref={el} className={`ci-zoom${reduced() ? '' : ' moving'}`} aria-label="The picture, larger" onCancel={(e) => { e.preventDefault(); shut.current(); }} onClick={(e) => { if (e.target === e.currentTarget) shut.current(); }}>
    <img src={s} alt="" /><button type="button" className="ci-close" onClick={close} aria-label="Close"><Ico n="x" /></button>
  </dialog>;
}
