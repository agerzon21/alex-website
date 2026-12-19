import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ApiError, call, arrived, clock, draftOf, keyFor, near, sendFile, shared, tooLong, useDraft } from './api';
import { at, awayNote, isLive, isOpen, newNotes, said, soon, statusOf, thing, titleOf, TRACK, unseen, withPictures, type Proj } from './logic';
import { Empty, Go, Grow, Icon, Pick, Top, usePortal } from './ui';

/** The three dots are the part the client fills in; the cursor lands on them. */
const EXAMPLES: [string, string][] = [['Opening hours', 'Change the opening hours to ...'], ['A price', 'Change the price of ... to ...'], ['A picture', 'Use this picture instead of ...'], ['Something new', 'Please add ...'], ["Something's wrong", "This doesn't work: ..."]];

/** The pictures for a change, and how far it is on its way. Both stay when somebody looks at another page meanwhile, one for each project. */
interface Pic { file: File; url: string; name?: string }
interface Bench { pics: Pic[]; busy: string; err: string; got: number }
const EMPTY: Bench = { pics: [], busy: '', err: '', got: 0 }, benches = shared<Record<number, Bench>>({});

export default function Changes() {
  const { home, project, reload, say } = usePortal(), p = project!, [text, setText] = useDraft(`change${p.id}`), { pics, busy, err, got } = benches.use()[p.id] ?? EMPTY, [full, setFull] = useState(false), list = useRef<HTMLElement>(null);
  const now = () => benches.get()[p.id] ?? EMPTY, put = (o: Partial<Bench>) => benches.set({ ...benches.get(), [p.id]: { ...now(), ...o } }), setErr = (s: string) => put({ err: s }), setBusy = (s: string) => put({ busy: s });
  // On care, the answer is promised within 24 hours (server/reply.ts): each new change says when it was received.
  const care = !!p.care && isLive(p), open = p.requests.filter(isOpen), past = p.requests.filter((r) => !isOpen(r)), live = isLive(p), early = at(p) >= 0 && at(p) < 2;
  const use = (s: string) => {
    const next = text.trim() ? `${text.trimEnd()}\n${s}` : s, i = next.length - s.length + s.indexOf('...'); // At once, while the tap still counts: phones only open the keyboard then.
    flushSync(() => { setText(next); setErr(''); });
    const t = document.getElementById('change') as HTMLTextAreaElement; t.focus(); t.setSelectionRange(i, i + 3);
  };
  const send = async () => {
    if (now().busy) return;
    if (!text.trim()) { setErr('Tell me what to change first. A few words are enough.'); return document.getElementById('change')?.focus(); }
    const long = tooLong(text, 6000); if (long) return setErr(long);
    put({ err: '', busy: 'Sending' }); let at = '';
    try {
      // Pictures go first, so a failed one is noticed before the request is out. Those that arrived are not sent twice. One that is added meanwhile still comes along.
      const names: string[] = [];
      for (let i = 0, all; (all = now().pics)[i]; i++) {
        const x = all[i];
        if (!x.name) { at = all.length > 1 ? `Picture ${i + 1}: ` : ''; const label = all.length > 1 ? `Picture ${i + 1} of ${all.length}` : 'Your picture'; setBusy(label); const name = await sendFile(p.id, x.file, (k, lost) => setBusy(lost ? 'Waiting for a connection' : `${label}, ${Math.round(k * 100)}%`), { with: 'request' }); x.name = name; at = ''; }
        names.push(x.name);
      }
      const key = `change${p.id}`, was = draftOf(key).trim() ? draftOf(key) : text, gone = now().pics.slice(0, names.length), body = withPictures(was.trim(), names); setBusy('Sending');
      const r = await call<{ id?: number }>('requests', { project_id: p.id, title: titleOf(was), body, key: keyFor(key, body) });
      arrived(key, was); put({ pics: now().pics.filter((x) => !gone.includes(x)) }); gone.forEach((x) => URL.revokeObjectURL(x.url)); await reload(); put({ got: r.id ?? -1 }); say(`Got it. We'll answer ${soon(home, care)}.`);
      requestAnimationFrame(() => list.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    } catch (e) { setErr(`${at}${(e as ApiError).message} What you wrote is still here.`); if (!document.getElementById('change')) say("Your change wasn't sent. You find it under Changes.", true); } finally { setBusy(''); }
  };
  return <>
    <Top title="What should I change?" sub={live ? `Write it the way you would say it. ${p.care ? 'Small changes are included. If it is a bigger one, I tell you the price first.' : 'If it costs something, I tell you the price first.'}` : early ? "It isn't built yet, so this is the best time for wishes." : 'Write it the way you would say it. I read every one myself.'}>{awayNote(home) && <p className="sub away">{awayNote(home)}</p>}</Top>
    <div className="wide body two even">
      <div><form className="sheet box" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <label htmlFor="change" className="sr">What should I change on {p.name}?</label>
        <Grow id="change" rows={3} value={text} onChange={(v) => { setText(v); setErr(''); }} onSend={send} placeholder={p.kind === 'app' || early ? 'Please add\u00a0...' : 'Change the opening hours to\u00a0...'} aria-invalid={!!err} aria-describedby="change-err" />
        {pics.length > 0 && <ul className="pics">{pics.map((x) => <li key={x.url}><img src={x.url} alt={x.file.name} onError={(e) => { e.currentTarget.hidden = true; }} /><span>{x.file.name}</span><button type="button" className="ic" disabled={!!busy} aria-label={`Remove ${x.file.name}`} onClick={() => { URL.revokeObjectURL(x.url); put({ pics: pics.filter((y) => y !== x), err: '' }); }}><Icon n="x" /></button></li>)}</ul>}
        <p className="err" id="change-err" role="alert">{err}</p>
        <div className="acts"><Pick images icon="image" onFiles={(f) => { put({ err: pics.length + f.length > 10 ? 'Ten pictures fit with one change, so I kept the first ten.' : '', pics: [...pics, ...f.slice(0, 10 - pics.length).map((file) => ({ file, url: URL.createObjectURL(file) }))] }); }}>Add a picture</Pick><Go type="submit" busy={!!busy}>{busy || 'Send it to me'}</Go></div>
      </form>
      <div className="chips" role="group" aria-label="Examples to start from"><span>For example</span>{EXAMPLES.slice(p.kind === 'app' ? 1 : 0).map(([n, s]) => <button key={n} type="button" onClick={() => use(s)}>{n}</button>)}</div></div>
      <div><section className="group" ref={list}>{(open.length > 0 || past.length > 0) && <h2>{open.length ? 'In progress' : 'Your changes'}</h2>}
        {open.length > 0 && <ul className="reqs">{open.map((r) => <Req key={r.id} r={r} p={p} lit={r.id === got} promise={care && r.status === 'new' && (!!home.back || Date.now() - +new Date(r.created_at) < 86_400_000) ? soon(home, true) : undefined} />)}</ul>}
        {!open.length && !past.length && <Empty icon="pen" title="Nothing asked for yet."><p>Each change shows up here, and you can follow it until it's on your {thing(p)}.</p></Empty>}</section>
      {past.length > 0 && <section className="group">{open.length > 0 && <h2>Done</h2>}<ul className="reqs">{(full ? past : past.slice(0, 5)).map((r) => <Req key={r.id} r={r} p={p} next={r.status === 'live' ? p.requests.find((x) => x.follows === r.id && isOpen(x)) ?? null : undefined} />)}</ul>{!full && past.length > 5 && <button className="link" onClick={() => setFull(true)}>Show all {past.length}</button>}</section>}</div>
    </div>
  </>;
}
/** `next`, for something that is live: the change to it that is on its way (null: none, so they can ask for one here). */
/** `promise`: on care, a new change says when it was received and when the answer comes, while that can still be true (a day after it was sent, or while we're away). */
const Req = ({ r, p, lit, next, promise }: { r: Proj['requests'][number]; p: Proj | null; lit?: boolean; next?: Proj['requests'][number] | null; promise?: string }) => (
  <li className={lit ? 'lit' : ''}><a href={`#changes/${r.id}`}><span className="t"><b>{r.title}</b><Track status={r.status} p={p} small /><span>{said(r)?.asks ? 'Waiting for your answer' : statusOf(r.status, p).name}{r.done_at ? `, ${near(r.done_at)}` : promise && !said(r) ? ` ${near(r.created_at)} at ${clock(r.created_at)}. We answer ${promise}.` : `. Asked ${near(r.created_at)}`}</span>{newNotes(r) && <i className="n">New answer</i>}</span><Icon n="arrow" /></a>{next !== undefined && (next ? <a className="more" href={`#changes/${next.id}`}>A change to it is on its way</a> : <a className="more" href={`#changes/${r.id}/change`}>I'd like a change</a>)}</li>
);
/** Four short lines: received, being worked on, being checked, live. */
export function Track({ status, small, p = null }: { status: Proj['requests'][number]['status']; small?: boolean; p?: Proj | null }) {
  const s = statusOf(status, p), names = unseen(p) ? [...TRACK.slice(0, 3), 'Done'] : TRACK; if (s.step < 0) return null;
  if (small) return <span className="track" aria-hidden>{names.map((n, i) => <i key={n} className={i < s.step || s.step === 3 ? 'past' : i === s.step ? 'now' : ''} />)}</span>;
  return <ol className="track big">{names.map((n, i) => <li key={n} className={i < s.step || s.step === 3 ? 'past' : i === s.step ? 'now' : ''} aria-current={i === s.step ? 'step' : undefined}><i aria-hidden /><span>{n}</span></li>)}</ol>;
}
