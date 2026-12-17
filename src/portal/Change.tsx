import { useEffect, useState } from 'react';
import { ApiError, arrived, call, fileUrl, keyFor, markRead, near, tooLong, useDraft, web } from './api';
import { said, soon, splitPictures, STATUS, type Proj } from './logic';
import { Track } from './Changes';
import { Face, Go, Grow, Top, Words, usePortal } from './ui';

/** One change: where it is, and the conversation about it. */
export default function Change({ r, p }: { r: Proj['requests'][number]; p: Proj }) {
  const { home, reload, say } = usePortal(), [text, setText] = useDraft(`note${r.id}`), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [body, names] = splitPictures(r.body), s = STATUS[r.status], waits = said(r)?.asks, url = web(p.url);
  const last = Math.max(0, ...r.notes.map((n) => n.id)), answered = r.notes.some((n) => n.who === 'me' || n.who === 'agent');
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
      <div><section className="sheet"><Track status={r.status} /><h2 className="state">{waits ? 'I have a question' : s.name}</h2><p>{waits ? 'I go on as soon as you answer it below.' : s.step < 0 && !answered ? 'Write below if you have a question about it.' : r.status === 'new' && !answered ? `${s.text} I'll answer ${soon(home)}.` : s.text}</p>{r.status === 'live' && url && <p><a className="link" href={url} target="_blank" rel="noreferrer">Have a look</a></p>}</section></div>
      <div className="first"><section className="talk" aria-label="Conversation">
        <div className="say mine"><span>You, {near(r.created_at)}</span><div><Words text={body || r.title} />{names.length > 0 && <ul className="pics">{names.map((n) => { const f = p.files.find((x) => x.name === n && x.by === 'client'); return <li key={n}>{f ? <a href={fileUrl(f.id)}><img src={fileUrl(f.id)} alt={n} /></a> : <span>{n}</span>}</li>; })}</ul>}</div></div>
        {r.notes.map((n) => n.who === 'system' ? <p className="event" key={n.id}>{n.text.replace(/[.]$/, '')}, {near(n.created_at)}</p>
          : <div key={n.id} className={`say${n.who === 'client' ? ' mine' : ''}`}>{n.who === 'me' && <Face />}<span>{n.who === 'client' ? 'You' : n.who === 'me' ? 'Alex' : "Alex's assistant"}, {near(n.created_at)}</span><div><Words text={n.text} /></div></div>)}
      </section>
      <form className="sheet write" onSubmit={(e) => { e.preventDefault(); send(); }}><label htmlFor="note">{waits ? 'Your answer' : 'Add something'}</label><Grow id="note" rows={2} value={text} onChange={(v) => { setText(v); setErr(''); }} onSend={send} placeholder={waits ? 'A few words are enough' : 'A detail, a question, or what you think of it'} aria-invalid={!!err} aria-describedby="note-err" /><p className="err" id="note-err" role="alert">{err}</p><div className="acts"><Go type="submit" busy={busy}>Send</Go></div></form></div>
    </div>
  </>;
}
