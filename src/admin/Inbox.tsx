import { useCallback, useEffect, useRef, useState } from 'react';
import { ago, api, money, STAGES, when } from './api';

type Any = any;
const FOLDERS = [['inbox', 'Inbox'], ['done', 'Done'], ['junk', 'Junk']] as const;

/** The email exactly as it was sent, in a locked frame that can show it but can't run anything. */
function Rich({ id }: { id: number }) {
  const [v, setV] = useState<Any>(null), [pictures, setPictures] = useState(false), [older, setOlder] = useState(false), [hasOlder, setHasOlder] = useState(false), [fail, setFail] = useState('');
  const frame = useRef<HTMLIFrameElement>(null), watch = useRef<ResizeObserver>();
  useEffect(() => { api(`admin/messages/${id}/view${pictures ? '?pictures=1' : ''}`).then(setV, (e) => setFail(e.message)); }, [id, pictures]);
  const fit = useCallback(() => {
    const d = frame.current?.contentDocument; if (!d?.body) return;
    const old = d.querySelectorAll<HTMLElement>('.gmail_quote, blockquote[type=cite], #divRplyFwdMsg, #appendonsend, .yahoo_quoted, .moz-cite-prefix');
    setHasOlder(old.length > 0 && (d.body.innerText.trim().length > 0));
    old.forEach((e) => { e.style.display = older ? '' : 'none'; });
    const size = () => { if (frame.current) frame.current.style.height = `${Math.max(40, d.body.scrollHeight + 6)}px`; };
    size(); watch.current?.disconnect(); watch.current = new ResizeObserver(size); watch.current.observe(d.body);
  }, [older]);
  useEffect(() => { fit(); return () => watch.current?.disconnect(); }, [fit]);
  if (fail) return <p className="warn">{fail}</p>;
  if (!v) return <p className="soft">Opening…</p>;
  return <>
    {v.remote && !pictures && !v.doc.includes('data: https:') && <button className="link" onClick={() => setPictures(true)}>Show pictures</button>}
    <iframe ref={frame} title="Email" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={v.doc} onLoad={fit} />
    {hasOlder && <button className="link" onClick={() => setOlder(!older)}>{older ? 'Hide earlier emails' : 'Show earlier emails'}</button>}
  </>;
}

const STATUS: Record<string, string> = { sending: 'Sending', sent: 'Sent', delivered: 'Delivered', bounced: "Didn't arrive", failed: 'Not sent' };
const size = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

function Person({ p, visit, changed }: { p: Any; visit: Any; changed: () => void }) {
  const save = (b: Any) => api(`admin/people/${p.id}`, b).then(changed);
  return (
    <details className="person"><summary><span className={`stage ${p.stage}`}>{STAGES.find(([k]) => k === p.stage)![1]}</span>{p.one_time > 0 && <b>{money(p.one_time)}</b>}{p.monthly > 0 && <b>{money(p.monthly)} a month</b>}<span className="soft">Client details</span></summary>
      <div className="fields">
        <label>Where are you with them?<select defaultValue={p.stage} onChange={(e) => save({ stage: e.target.value })}>{STAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Project price<input type="number" min={0} inputMode="numeric" defaultValue={p.one_time || ''} placeholder="0" onBlur={(e) => save({ one_time: e.target.value })} /></label>
        <label>Monthly<input type="number" min={0} inputMode="numeric" defaultValue={p.monthly || ''} placeholder="0" onBlur={(e) => save({ monthly: e.target.value })} /></label>
        <label className="wide">Notes, which the assistant reads too<textarea rows={2} defaultValue={p.note} onBlur={(e) => save({ note: e.target.value })} /></label>
      </div>
      {visit && <p className="soft">Came from {visit.source}{visit.campaign ? `, campaign "${visit.campaign}"` : ''}, on a {visit.device.toLowerCase()}, and spent {Math.max(1, Math.round(visit.seconds / 60))} min on the site{visit.projects.length ? `. Opened ${visit.projects.join(', ')}` : ''}.</p>}
    </details>
  );
}

function Thread({ id, back, changed, ready, say }: { id: number; back: () => void; changed: () => void; ready: Any; say: (t: Any) => void }) {
  const [t, setT] = useState<Any>(null), [text, setText] = useState(''), [used, setUsed] = useState<Any>(null), [ask, setAsk] = useState(''), [busy, setBusy] = useState(''), [fail, setFail] = useState('');
  const end = useRef<HTMLDivElement>(null), box = useRef<HTMLTextAreaElement>(null), key = `gerz.reply.${id}`;
  const load = useCallback((first = false) => api(`admin/threads/${id}`).then((x) => { setT(x); if (first) { const mine = localStorage.getItem(key); setText(mine ?? x.draft?.text ?? ''); setUsed(x.draft?.used ?? null); setTimeout(() => end.current?.scrollIntoView({ block: 'end' }), 60); } changed(); }, (e) => setFail(e.message)), [id]); // eslint-disable-line
  useEffect(() => { setT(null); setFail(''); setAsk(''); setText(''); setUsed(null); load(true); }, [load]);
  useEffect(() => { const b = box.current; if (b) { b.style.height = 'auto'; b.style.height = `${Math.min(b.scrollHeight + 2, innerHeight * 0.42)}px`; } }, [text, t]);
  const type = (v: string) => { setText(v); if (v) localStorage.setItem(key, v); else localStorage.removeItem(key); };
  const write = async (how: string) => { setBusy('draft'); setFail(''); try { const d = await api(`admin/threads/${id}/draft`, { ask: how }); type(d.text); setUsed(d.used); setAsk(''); } catch (e) { setFail((e as Error).message); } setBusy(''); };
  const send = async () => {
    setBusy('send'); setFail('');
    try { const r = await api(`admin/threads/${id}/send`, { text }); localStorage.removeItem(key); setText(''); setUsed(null); await load(); setTimeout(() => end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }), 80); say({ text: 'Sent.', lessons: r.learned }); }
    catch (e) { setFail((e as Error).message); await load(); }
    setBusy('');
  };
  const move = async (folder: string) => { await api(`admin/threads/${id}`, { folder }); changed(); back(); };
  if (!t) return <section className="thread"><button className="link back" onClick={back}>Back</button><p className={fail ? 'warn' : 'soft'}>{fail || 'Opening…'}</p></section>;
  const name = t.person.name || t.person.email;
  return (
    <section className="thread">
      <header><button className="link back" onClick={back}>Back</button><div><h2>{t.subject || '(no subject)'}</h2><p className="soft">{name}{t.person.name ? `, ${t.person.email}` : ''}{t.person.phone ? <>, <a href={`tel:${t.person.phone}`}>{t.person.phone}</a></> : ''}</p></div>
        <div className="tools">{t.folder === 'inbox' ? <button onClick={() => move('done')}>Done</button> : <button onClick={() => move('inbox')}>Move to inbox</button>}{t.folder !== 'junk' && <button onClick={() => move('junk')}>Junk</button>}</div></header>
      <Person key={t.person.id + t.person.stage} p={t.person} visit={t.visit} changed={() => load()} />
      <div className="mails">
        {t.messages.map((m: Any) => (
          <article key={m.id} className={`mail ${m.direction}`}>
            <p className="who"><b>{m.direction === 'out' ? 'You' : m.from_name || m.from_email}</b><time>{when(m.created_at)}</time>{m.direction === 'out' && <span className={`sent ${m.status}`}>{STATUS[m.status] ?? m.status}</span>}</p>
            {m.warning && <p className="warn">{m.warning}</p>}{m.error && <p className="warn">{m.error}</p>}
            {m.rich ? <Rich id={m.id} /> : <p className="plain">{m.body}</p>}
            {t.files.filter((f: Any) => f.message_id === m.id).map((f: Any) => f.saved ? <a key={f.id} className="file" href={`/api/admin/files/${f.id}`}>{f.name} <span>{size(f.size)}</span></a> : <span key={f.id} className="file">{f.name} <span>too large to keep here, see Gmail</span></span>)}
          </article>
        ))}
        <div ref={end} />
      </div>
      <div className="reply">
        {used?.ask?.length > 0 && <ul className="asks" aria-label="Check before sending">{used.ask.map((a: string) => <li key={a}>{a}</li>)}</ul>}
        {fail && <p className="warn" role="alert">{fail}</p>}
        <textarea ref={box} value={text} onChange={(e) => type(e.target.value)} placeholder={`Write to ${name.split(' ')[0]}`} aria-label="Your reply" rows={3} />
        {used && text && <details className="why"><summary>Why this draft</summary><p>{used.summary}</p><p>Based on {used.facts} facts{used.examples.length ? `, ${used.examples.length} of your past replies` : ''}{used.lessons.length ? `, and what it learned: ${used.lessons.join(' ')}` : '.'}</p></details>}
        <div className="bar">
          {text ? <form onSubmit={(e) => { e.preventDefault(); if (ask.trim()) write(ask); }}><input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Tell the assistant what to change" aria-label="Tell the assistant what to change" disabled={!ready.agent || !!busy} /><button disabled={!ask.trim() || !!busy}>{busy === 'draft' ? 'Writing…' : 'Change'}</button></form>
            : <button className="draft" onClick={() => write('')} disabled={!ready.agent || !!busy}>{busy === 'draft' ? 'Writing…' : 'Write a draft for me'}</button>}
          <button className="go" onClick={send} disabled={!text.trim() || !!busy || !ready.sending}>{busy === 'send' ? 'Sending…' : 'Send'}</button>
        </div>
        {(!ready.agent || !ready.sending) && <p className="soft">{!ready.sending && 'Sending needs the Resend key. '}{!ready.agent && 'The assistant needs the Anthropic key.'}</p>}
      </div>
    </section>
  );
}

export default function Inbox({ ready, unread, say }: { ready: Any; unread: (n: number) => void; say: (t: Any) => void }) {
  const [folder, setFolder] = useState('inbox'), [find, setFind] = useState(''), [list, setList] = useState<Any[] | null>(null), [fail, setFail] = useState('');
  const [open, setOpen] = useState<number | null>(() => Number(location.hash.slice(1)) || null);
  const load = useCallback(() => api(`admin/threads?folder=${folder}&find=${encodeURIComponent(find)}`).then((r) => { setList(r.threads); unread(r.unread); setFail(''); }, (e) => setFail(e.message)), [folder, find, unread]);
  useEffect(() => { const t = setTimeout(load, find ? 250 : 0), every = setInterval(() => { if (!document.hidden) load(); }, 30_000); return () => { clearTimeout(t); clearInterval(every); }; }, [load, find]);
  useEffect(() => { const on = () => setOpen(Number(location.hash.slice(1)) || null); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  const go = (id: number | null) => { if (id) location.hash = String(id); else { history.pushState(null, '', location.pathname); setOpen(null); } };
  return (
    <div className={`inbox${open ? ' reading' : ''}`}>
      <section className="list" aria-label="Conversations">
        <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search names, emails, words" aria-label="Search" />
        <div className="folders">{FOLDERS.map(([k, l]) => <button key={k} aria-pressed={folder === k && !find} onClick={() => { setFolder(k); setFind(''); }}>{l}</button>)}</div>
        {fail && <p className="warn">{fail}</p>}
        {list?.length === 0 && <p className="empty">{find ? 'Nothing matches that.' : folder === 'inbox' ? 'All answered. New emails and ideas from the site land here.' : 'Nothing here.'}</p>}
        <ul>{list?.map((t) => <li key={t.id}><button className={`${t.unread ? 'unread ' : ''}${open === Number(t.id) ? 'now' : ''}`} onClick={() => go(Number(t.id))}><span className="top"><b>{t.name || t.email}</b><time>{ago(t.last_at)}</time></span><span className="subject">{t.subject || '(no subject)'}</span><span className="last">{t.direction === 'out' ? (t.status === 'failed' || t.status === 'bounced' ? 'Not delivered: ' : 'You: ') : ''}{t.last}</span><span className={`stage ${t.stage}`}>{STAGES.find(([k]) => k === t.stage)![1]}</span></button></li>)}</ul>
      </section>
      {open ? <Thread key={open} id={open} back={() => go(null)} changed={load} ready={ready} say={say} /> : <section className="thread none"><p className="soft">Choose a conversation</p></section>}
    </div>
  );
}
