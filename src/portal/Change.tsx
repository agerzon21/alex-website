import { useEffect, useState, type ReactNode } from 'react';
import { ApiError, arrived, call, draftOf, fileUrl, keyFor, markRead, near, setDraft, tooLong, useDraft, web } from './api';
import { isOpen, said, soon, splitPictures, STATUS, type Proj } from './logic';
import { Track } from './Changes';
import { Face, Go, Grow, Icon, Top, Words, usePortal } from './ui';

/** One change: where it is, and the conversation about it. */
export default function Change({ r, p, ask }: { r: Proj['requests'][number]; p: Proj; ask?: boolean }) {
  const { home, reload, say } = usePortal(), [text, setText] = useDraft(`note${r.id}`), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [body, names] = splitPictures(r.body), s = STATUS[r.status], waits = said(r)?.asks, url = web(p.url);
  const before = r.follows ? p.requests.find((x) => x.id === r.follows) : undefined, last = Math.max(0, ...r.notes.map((n) => n.id)), answered = r.notes.some((n) => n.who === 'me' || n.who === 'agent');
  useEffect(() => markRead(`seen:r${r.id}`, `requests/${r.id}`, last, r.read), [last, r.id]); // eslint-disable-line
  const send = async () => {
    if (busy) return;
    if (!text.trim()) { setErr('Write something first.'); return document.getElementById('note')?.focus(); }
    const long = tooLong(text, 5000); if (long) return setErr(long);
    setBusy(true); setErr('');
    try { await call(`requests/${r.id}/note`, { text: text.trim(), key: keyFor(`note${r.id}`, text.trim()) }); arrived(`note${r.id}`, text); await reload(); say('Sent.'); } catch (e) { setErr(`${(e as ApiError).message} What you wrote is still here.`); } finally { setBusy(false); }
  };
  return <>
    <Top back={['#changes', 'All changes']} title={r.title} />
    <div className="wide body two even">
      <div><section className="sheet"><Track status={r.status} /><h2 className="state">{waits ? 'I have a question' : s.name}</h2><p>{waits ? 'I go on as soon as you answer it below.' : s.step < 0 && !answered ? 'Write below if you have a question about it.' : r.status === 'new' && !answered ? `${s.text} I'll answer ${soon(home)}.` : s.text}</p>{r.status === 'live' && url && <p><a className="link" href={url} target="_blank" rel="noreferrer">Have a look</a></p>}{before && <p className="soft">A change to <a className="link" href={`#changes/${before.id}`}>{before.title}</a></p>}</section>{r.status === 'live' && <Again r={r} p={p} ask={ask} />}</div>
      <div className="first"><section className="talk" aria-label="Conversation">
        <div className="say mine"><span>You, {near(r.created_at)}</span><div><Words text={body || r.title} />{names.length > 0 && <ul className="pics">{names.map((n) => { const f = p.files.find((x) => x.name === n && x.by === 'client'); return <li key={n}>{f ? <a href={fileUrl(f.id)}><img src={fileUrl(f.id)} alt={n} /></a> : <span>{n}</span>}</li>; })}</ul>}</div></div>
        {r.notes.map((n) => n.who === 'system' ? <p className="event" key={n.id}>{n.text.replace(/[.]$/, '')}, {near(n.created_at)}</p>
          : n.update ? <Update key={n.id} r={r} n={n} />
          : <div key={n.id} className={`say${n.who === 'client' ? ' mine' : ''}`}>{n.who === 'me' && <Face />}<span>{n.who === 'client' ? 'You' : n.who === 'me' ? 'Alex' : "Alex's assistant"}, {near(n.created_at)}</span><div><Words text={n.text} /></div></div>)}
      </section>
      <form className="sheet write" onSubmit={(e) => { e.preventDefault(); send(); }}><label htmlFor="note">{waits ? 'Your answer' : 'Add something'}</label><Grow id="note" rows={2} value={text} onChange={(v) => { setText(v); setErr(''); }} onSend={send} placeholder={waits ? 'A few words are enough' : 'A detail, a question, or what you think of it'} aria-invalid={!!err} aria-describedby="note-err" /><p className="err" id="note-err" role="alert">{err}</p><div className="acts"><Go type="submit" busy={busy}>Send</Go></div></form></div>
    </div>
  </>;
}

/**
 * "I'd like a change" on something that is live, at any time after: a new change that follows this one (server/portal.ts, `changeAgain`).
 * While one is on its way, this points to it instead. If one started meanwhile in another tab, what they wrote waits there, ready to add.
 */
function Again({ r, p, ask }: { r: Proj['requests'][number]; p: Proj; ask?: boolean }) {
  const { reload, say } = usePortal(), id = `again${r.id}`, [text, setText] = useDraft(id), [asking, setAsking] = useState(!!ask || !!text.trim()), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const open = p.requests.find((x) => x.follows === r.id && isOpen(x));
  useEffect(() => { if (ask && !open) document.getElementById(id)?.focus(); }, []); // eslint-disable-line
  if (open) return <section className="sheet again"><p>A change to this is on its way: <a className="link" href={`#changes/${open.id}`}>{open.title}</a></p></section>;
  const send = async () => {
    if (busy) return;
    const words = text.trim();
    if (!words) { setErr('Tell me in a few words what should be different.'); return document.getElementById(id)?.focus(); }
    const long = tooLong(text, 6000); if (long) return setErr(long);
    setBusy(true); setErr('');
    try {
      const x = await call<{ again: boolean; request: { id: number; body: string } }>(`requests/${r.id}/change`, { note: words, key: keyFor(id, words) });
      const lost = x.again && x.request.body.trim() !== words;
      if (lost && !draftOf(`note${x.request.id}`).trim()) setDraft(`note${x.request.id}`, words);
      arrived(id, text); await reload();
      say(lost ? 'A change to this was on its way already. What you wrote waits there: press Send to add it.' : "Got it. It's a new change now, and I'll answer soon.");
      location.hash = `#changes/${x.request.id}`;
    } catch (e) { setErr(`${(e as ApiError).message} What you wrote is still here.`); } finally { setBusy(false); }
  };
  return <section className="sheet again">{asking
    ? <form className="ask" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <label htmlFor={id}>What should be different now?</label>
      <Grow id={id} value={text} onChange={(v) => { setText(v); setErr(''); }} onSend={send} placeholder="For example: the opening hours changed again." aria-invalid={!!err} aria-describedby={`${id}-err`} />
      <p className="err" id={`${id}-err`} role="alert">{err}</p>
      <div className="acts"><Go type="submit" busy={busy}>Send it to me</Go><button type="button" className="calm" onClick={() => { setAsking(false); setErr(''); }}>Never mind</button></div>
    </form>
    : <><p>Something about it should be different?</p><div className="acts"><button type="button" className="calm" onClick={() => { setAsking(true); requestAnimationFrame(() => document.getElementById(id)?.focus()); }}><Icon n="pen" />I'd like a change</button></div></>}
  </section>;
}

type Note = Proj['requests'][number]['notes'][number];
/** **bold**, *italic*, paragraphs and lists, as the update is written (server/loop.ts). Everything else stays text: React escapes it. The shared converter for messages can take its place. */
const inline = (s: string): ReactNode[] => s.split(/(\*\*\S(?:[^*\n]*\S)?\*\*|\*[^\s*](?:[^*\n]*[^\s*])?\*(?![*\w]))/g).map((x, i) => (i % 2 ? (x.startsWith('**') ? <b key={i}>{x.slice(2, -2)}</b> : <em key={i}>{x.slice(1, -1)}</em>) : x));
export function Rich({ text }: { text: string }) {
  return <div className="words">{text.trim().split(/\n{2,}/).map((s, i) => {
    const l = s.split('\n'), num = l.every((x) => /^\d+[.)] /.test(x));
    if (num || l.every((x) => /^[-•*] /.test(x))) { const li = l.map((x, j) => <li key={j}>{inline(x.replace(/^(\d+[.)]|[-•*]) /, ''))}</li>); return num ? <ol key={i}>{li}</ol> : <ul key={i}>{li}</ul>; }
    return <p key={i}>{l.map((x, j) => <span key={j}>{j > 0 && <br />}{inline(x)}</span>)}</p>;
  })}</div>;
}

/** An update Alex showed on this change: what is new, the version to try, and their answer. "I'd like a change" makes a new change that follows this one. */
function Update({ r, n }: { r: Proj['requests'][number]; n: Note }) {
  const { reload, say } = usePortal(), link = web(n.url), [opened, setOpened] = useState(!link), [text, setText] = useDraft(`u${n.id}`), [asking, setAsking] = useState(!!text.trim()), [busy, setBusy] = useState(''), [err, setErr] = useState('');
  const send = async (answer: 'good' | 'change') => {
    if (busy) return;
    if (answer === 'change' && !text.trim()) { setErr('Tell me in a few words what should be different.'); return document.getElementById(`u${n.id}`)?.focus(); }
    const long = answer === 'change' && tooLong(text, 6000); if (long) return setErr(long);
    setBusy(answer); setErr('');
    try {
      const x = await call<{ request: { id: number } | null }>(`requests/${r.id}/answer`, { update: n.id, answer, note: answer === 'change' ? text.trim() : '' });
      if (answer === 'change') arrived(`u${n.id}`, text);
      await reload(); say(answer === 'good' ? "Great, thank you. I'll put it live and tell you." : "Got it. It's a new change now, and I'll answer soon.");
      if (x.request) location.hash = `#changes/${x.request.id}`;
    } catch (e) { setErr(`${(e as ApiError).message}${answer === 'change' ? ' What you wrote is still here.' : ''}`); } finally { setBusy(''); }
  };
  return (
    <div className="say upd"><Face /><span>Alex, {near(n.created_at)}</span>
      <div>
        <Rich text={n.text} />
        {n.answer ? <p className="upd-done">{n.answer === 'good' ? <span><Icon n="check" />You said it looks good.</span> : <span>You asked for a change.</span>}{n.answer === 'change' && n.answer_request && <a className="link" href={`#changes/${n.answer_request}`}>Follow it</a>}{link && <a className="link" href={link} target="_blank" rel="noreferrer">Open it again</a>}</p>
          : asking ? <form className="ask" onSubmit={(e) => { e.preventDefault(); send('change'); }}>
            <label htmlFor={`u${n.id}`}>What should be different?</label>
            <Grow id={`u${n.id}`} value={text} onChange={(v) => { setText(v); setErr(''); }} onSend={() => send('change')} placeholder="For example: the photo at the top should be brighter." autoFocus aria-invalid={!!err} aria-describedby={`ue${n.id}`} />
            <p className="err" id={`ue${n.id}`} role="alert">{err}</p>
            <div className="acts"><Go type="submit" busy={busy === 'change'}>Send it to me</Go><button type="button" className="calm" onClick={() => setAsking(false)}>Never mind</button></div>
          </form>
          : <><div className="acts">
            {link && (opened ? <a className="calm" href={link} target="_blank" rel="noreferrer"><Icon n="out" />Open it again</a> : <Go href={link} icon="out" onClick={() => setOpened(true)}>Open and try it</Go>)}
            {opened ? <Go icon="check" busy={busy === 'good'} onClick={() => send('good')}>Looks good</Go> : <button type="button" className="calm" onClick={() => send('good')}><Icon n="check" />Looks good</button>}
            <button type="button" className="calm" onClick={() => setAsking(true)}><Icon n="pen" />I'd like a change</button>
          </div><p className="err" role="alert">{err}</p></>}
      </div>
    </div>
  );
}
