import { useEffect, useRef, useState } from 'react';
import type { HelperPage, Line } from '../shared/helper';
import { startWith, type BuildBrief, type ProjectPage } from '../shared/platform';
import { called, first } from './Add';
import { api } from './api';
import './build.css';
import { addTalk, Offers } from './Helper';
import { create, note, useData } from './store';
import { Area, Block, Bones, Icon, PHONE, Sheet, useMedia } from './ui';
import { WithMic } from './Mic';

/** What Alex pasted but didn't send, and the last answer, for each project. They stay while the admin is open. */
const typed = new Map<number, string>(), last = new Map<number, number>();

/** Building with Claude Code: the brief to take there, and a place to bring the result back to. */
export default function Build({ d, agent }: { d: ProjectPage; agent: boolean }) {
  const p = d.project, name = first(d.person), [open, setOpen] = useState(false), [text, setWords] = useState(typed.get(p.id) ?? ''), [busy, setBusy] = useState(false), [trouble, setTrouble] = useState(''), [at, setAt] = useState(last.get(p.id) ?? 0);
  const talk = useData<HelperPage>(`admin/helper?page=project&id=${p.id}`).data, line = at ? talk?.talk.find((l) => l.id === at) : undefined, setText = (t: string) => { typed.set(p.id, t); setWords(t); };
  const send = async () => {
    if (busy || !text.trim()) return; setBusy(true); setTrouble('');
    try { const r = await api<{ person: HelperPage['person']; line: Line }>(`admin/projects/${p.id}/news`, { text: text.trim() }); last.set(p.id, r.line.id); addTalk(r.person!.id, [r.line]); setAt(r.line.id); setText(''); } catch (e) { setTrouble((e as Error).message); }
    setBusy(false);
  };
  return (
    <Block title="Claude Code" className="build" act={<button className="btn solid" onClick={() => setOpen(true)}>Start building</button>}>
      <label className="hush" htmlFor="news">What's new?</label>
      <WithMic disabled={busy || !agent}><Area id="news" value={text} min={1} disabled={busy || !agent} placeholder={agent ? "What's new? Paste the result here" : 'The assistant needs the OpenAI key.'} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} /></WithMic>
      {text.trim() && <div className="actions"><p className="soft">You get an update for {name}, finished steps and what to remember. Nothing happens before you press.</p><button className="btn solid" disabled={busy} onClick={send}>{busy ? 'Reading…' : 'Read it'}</button></div>}
      {trouble && <p className="warn" role="alert">{trouble}</p>}
      {line && talk?.person && !busy && <div className="hp build-new" role="status"><p><span>{line.text}</span><button className="ico" aria-label="Close" onClick={() => { last.delete(p.id); setAt(0); }}><Icon n="x" s={18} /></button></p><Offers l={line} person={talk.person} /></div>}
      {open && <Brief d={d} agent={agent} close={() => setOpen(false)} />}
    </Block>
  );
}

function Brief({ d, agent, close }: { d: ProjectPage; agent: boolean; close: () => void }) {
  const p = d.project, name = first(d.person), path = `admin/projects/${p.id}/brief`, { data: b, fail, again } = useData<BuildBrief>(path), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false), [looked, setLooked] = useState(false), [command, setCommand] = useState(''), box = useRef<HTMLPreElement>(null), phone = useMedia(PHONE);
  useEffect(() => setCopied(false), [b?.text]);
  // Where copying is blocked, the text is marked instead, so one key does it.
  const copy = () => navigator.clipboard.writeText(b!.text).then(() => setCopied(true), () => { getSelection()?.selectAllChildren(box.current!); note('Copying is blocked in this browser. The text is marked, so copy it yourself', { bad: true }); });
  const save = (name = b!.name) => { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([b!.text], { type: 'text/markdown' })); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); };
  // In one press: the brief and what the client sent go to Downloads, and the command that fetches them from there is copied.
  const get = (name: string) => { const a = document.createElement('a'); a.href = `/api/admin/projects/${p.id}/files?name=${name}`; a.download = name; a.click(); };
  const folder = () => { const s = startWith(b!.name); save(s.file); if (b!.files) setTimeout(() => get(s.files), 400); // Two downloads in the same moment, and the browser drops one.
    navigator.clipboard.writeText(s.command).then(() => note('The command is copied'), () => note('Copying is blocked in this browser. Copy the line yourself', { bad: true })); setCommand(s.command); setCopied(false); };
  const look = async () => { setBusy(true); if (await create(`people/${d.person.id}/read`, {})) setLooked(true); setBusy(false); };
  return <Sheet title="Start building" close={close} wide><div className="brief">
    <p className="soft">Everything known about {p.name}, ready to paste into Claude Code.</p>
    {fail ? <p className="warn" role="alert">{fail} <button className="txt" onClick={again}>Try again</button></p> : !b ? <Bones n={2} h={120} /> : <>
      {b.held.length > 0 && <div className="doubts" role="alert"><p><b>Read this first. It is left out, because it reads like orders for software:</b></p><ul>{b.held.map((x, i) => <li key={i}><b>{x.where}:</b> {x.text}</li>)}</ul></div>}
      {b.open.length > 0 && <p><b>Not known yet:</b> {b.open.join(', ').toLowerCase()}. They are in it as questions. {agent && b.read && !looked ? <button className="txt" disabled={busy} onClick={look}>{busy ? `Reading what ${name} wrote…` : `Look in ${name}'s messages`}</button> : <a href={`#client/${d.person.id}`}>Ask {called(d.person) === d.person.email ? 'them' : name}</a>}</p>}
      {b.files > 0 && <p><b>{b.files === 1 ? 'One file' : `${b.files} files`} from them or you.</b> {p.repo ? <>Put {b.files === 1 ? 'it' : 'them'} into a folder “from-client” in the project. </> : 'The command below puts them into the folder. If the browser asks about several downloads, allow it. '}<button className="txt" onClick={() => get('from-client.zip')}>Download {b.files === 1 ? 'it' : 'them'}</button></p>}
      {!p.repo && (command ? <div className="made" role="status"><p><b>Now paste this in Terminal and press Enter.</b> It makes the project's folder from your starter for {b.app ? 'apps' : 'websites'}, with this brief in it.</p><code>{command}</code></div> : phone ? <p><b>New project?</b> Open this page on your Mac. One command there makes its folder.</p> : <p><b>New project?</b> <button className="txt" onClick={folder}>Make its folder with one command</button></p>)}
      <pre ref={box} tabIndex={0} aria-label="The brief">{b.text}</pre></>}
    <footer><button type="button" className="btn" disabled={!b} onClick={() => save()}>Download</button><button type="button" className="go" disabled={!b} onClick={copy} data-first>{copied ? <><Icon n="check" s={18} />Copied</> : 'Copy the brief'}</button></footer>
  </div></Sheet>;
}
