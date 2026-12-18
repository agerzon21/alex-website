import { useEffect, useRef, useState } from 'react';
import { updateLink } from '../shared/markup';
import type { Request, RequestNote } from '../shared/platform';
import { api } from './api';
import { FormatArea } from './Format';
import './loop.css';
import { mailed, note, oops, refresh, useData } from './store';
import { Area, Icon } from './ui';

/** What Alex pasted but didn't read yet, and what OpenAI said about the last handoff, by request. They stay while the admin is open. */
const typed = new Map<number, string>(), said = new Map<number, string>();

/**
 * The loop with Claude Code on one request (server/loop.ts, CLIENT-PLAYBOOK.md part 4): copy the prompt, paste the agent's handoff back,
 * and the update made from it waits here as a draft until Alex shows it to the client.
 */
export function Loop({ r, notes, name }: { r: Request; notes: RequestNote[]; name: string }) {
  const draft = notes.find((n) => n.draft), open = ['new', 'working', 'ready'].includes(r.status);
  if (r.by !== 'client' || (!open && !draft)) return null;
  return <div className="loop">{open && <Prompt r={r} />}<div className="loopcard">{draft ? <Draft key={draft.id} r={r} d={draft} name={name} /> : <Handoff r={r} name={name} />}</div></div>;
}

function Prompt({ r }: { r: Request }) {
  const { data: p, fail, again } = useData<{ text: string; name: string; held: { where: string; text: string }[] }>(`admin/requests/${r.id}/prompt`), [copied, setCopied] = useState(false), [see, setSee] = useState(false), box = useRef<HTMLPreElement>(null);
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 4000); return () => clearTimeout(t); }, [copied]);
  // The text is there before the press, so copying works in Safari too. Where copying is blocked, it is shown and marked, so one key does it.
  const copy = () => navigator.clipboard.writeText(p!.text).then(() => { setCopied(true); note('The prompt is copied. Paste it into Claude Code'); }, () => { setSee(true); requestAnimationFrame(() => box.current && getSelection()?.selectAllChildren(box.current)); note('Copying is blocked in this browser. The text is marked, so copy it yourself', { bad: true }); });
  // The same text as a file, made here: nothing more is asked of the server. A blob: link that is only downloaded is no load, so the admin's CSP needs nothing new.
  const download = () => { const u = URL.createObjectURL(new Blob([p!.text], { type: 'text/markdown;charset=utf-8' })), x = document.createElement('a'); x.href = u; x.download = p!.name; x.hidden = true; document.body.append(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(u), 10_000); note(`Downloaded ${p!.name}`); };
  return (
    <div className="loopcard">
      <h3>For Claude Code</h3>
      <p className="soft">Their words, the project, the tasks, what must not change and how to test. It ends with the handoff to paste back here.</p>
      {fail && <p className="warn" role="alert">{fail} <button className="txt" onClick={again}>Try again</button></p>}
      {p && p.held.length > 0 && <div className="loopheld" role="alert"><p><b>Read this first. It is left out, because it reads like orders for software:</b></p><ul>{p.held.map((x, i) => <li key={i}><b>{x.where}:</b> {x.text}</li>)}</ul></div>}
      <div className="loopacts"><button className="btn" disabled={!p} onClick={copy}><Icon n={copied ? 'check' : 'copy'} s={18} />{copied ? 'Copied' : 'Copy the prompt'}</button><button className="btn" disabled={!p} onClick={download}><Icon n="download" s={18} />Download</button><button className="txt" disabled={!p} aria-expanded={see} onClick={() => setSee(!see)}>{see ? 'Hide it' : 'See it'}</button></div>
      {see && p && <pre ref={box} tabIndex={0} className="looppre" aria-label="The prompt">{p.text}</pre>}
    </div>
  );
}

function Handoff({ r, name }: { r: Request; name: string }) {
  const [text, setWords] = useState(typed.get(r.id) ?? ''), [busy, setBusy] = useState(false), [trouble, setTrouble] = useState(''), setText = (t: string) => { typed.set(r.id, t); setWords(t); };
  const read = async () => {
    if (busy || !text.trim()) return; setBusy(true); setTrouble('');
    try { const x = await api<{ what: string; draft: RequestNote | null }>(`admin/requests/${r.id}/handoff`, { text: text.trim() }); said.set(r.id, x.what); setText(''); if (!x.draft) note(`${x.what} Nothing for ${name} to see, so there is no update.`); refresh(); } catch (e) { setTrouble((e as Error).message); }
    setBusy(false);
  };
  const last = said.get(r.id);
  return <>
    <h3><label htmlFor={`handoff${r.id}`}>Paste the agent's handoff</label></h3>
    <Area id={`handoff${r.id}`} value={text} min={2} disabled={busy} placeholder={`Request #${r.id}: what changed, the preview link, what to check`} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); read(); } }} />
    {trouble && <p className="warn" role="alert">{trouble}</p>}
    {text.trim() ? <div className="loopacts"><button className="btn solid" disabled={busy} onClick={read}>{busy ? 'Reading…' : 'Read it'}</button><p className="soft">You get an update for {name} to check first. Nothing reaches them before you press.</p></div>
      : last && <p className="soft" role="status">{last}</p>}
  </>;
}

function Draft({ r, d, name }: { r: Request; d: RequestNote; name: string }) {
  const [text, setText] = useState(d.text), [url, setUrl] = useState(d.url ?? ''), [busy, setBusy] = useState(''), changed = text !== d.text || url !== (d.url ?? ''), what = said.get(r.id);
  const send = async (b: object, done: (x: any) => void, word: string) => { if (busy) return; setBusy(word); try { done(await api(`admin/requests/${r.id}/update`, { note: d.id, ...b })); refresh(); } catch (e) { oops(e); } setBusy(''); };
  const show = () => send({ text: text.trim(), url: url.trim(), show: true }, (x) => { said.delete(r.id); if (x?.emailed === false) mailed(x, r.person); else note(`${name} sees the update now, and got an email`); }, 'show');
  return <>
    <div className="loophead"><h3>Update for {name}</h3><span className="loopdraft">Draft, only you see it</span></div>
    {what && <p className="soft">{what}</p>}
    <label className="hush" htmlFor={`upd${d.id}`}>The update</label>
    <FormatArea id={`upd${d.id}`} value={text} min={3} who={name} links={updateLink} disabled={!!busy} onChange={(e) => setText(e.target.value)} />
    <label className="f loopurl"><span>Preview link <small>{name} opens it on their page, with Looks good and I'd like a change.</small></span><input type="url" inputMode="url" value={url} disabled={!!busy} placeholder="https://… (none if empty)" onChange={(e) => setUrl(e.target.value)} /></label>
    <div className="loopacts">
      <button className="btn solid" disabled={!!busy || !text.trim()} onClick={show}>{busy === 'show' ? 'Showing…' : `Show ${name}`}</button>
      {url.trim() && <a className="btn" href={/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`} target="_blank" rel="noreferrer"><Icon n="out" s={18} />Open it</a>}
      {changed && <button className="btn" disabled={!!busy} onClick={() => send({ text: text.trim(), url: url.trim() }, () => note('Saved. It still waits for you'), 'save')}>{busy === 'save' ? 'Saving…' : 'Save'}</button>}
      <button className="txt" disabled={!!busy} onClick={() => send({ drop: true }, () => { said.delete(r.id); note('Thrown away'); }, 'drop')}>Throw away</button>
    </div>
  </>;
}

/** An update in the list of what happened: its link, and what the client answered. */
export function Shown({ n, name }: { n: RequestNote; name: string }) {
  return <>
    {n.url && <p><a className="txt" href={n.url} target="_blank" rel="noreferrer">{n.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a></p>}
    <p className="loopanswer">{n.answer === 'good' ? <><Icon n="check" s={16} />{name}: looks good</> : n.answer === 'change' ? <>{name} would like a change{n.answer_request ? <>: <a href={`#requests/${n.answer_request}`}>the new request</a></> : ''}</> : `${name} hasn't answered yet`}</p>
  </>;
}
