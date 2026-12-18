import { useEffect, useRef, useState } from 'react';
import { backOn, BACK_DAYS, openLines, type Estimate } from '../shared/estimate';
import { AfterLine } from './afterline';
import type { PersonPage, Proposal } from '../shared/platform';
import { called, first } from './Add';
import { api, money } from './api';
import { unsure } from './Proposal';
import { note, oops, refresh, useData } from './store';
import { addDays, since, today } from './time';
import { Area, Bones, Icon, Loading, Trouble } from './ui';
import { go } from './where';
import { WithMic } from './Mic';
import './loop.css';

/**
 * After the call (Alex, December 18, 2026, #180), at #client/<person>/estimate/<estimate>/after. Only Alex sees this page.
 * 1. The recap for the client, written right away by the assistant (server/callflow.ts). Alex reads it, changes it, and presses Send. Nothing goes out before.
 * 2. Every line has a price: "Make the proposal" fills the proposal editor from the sheet.
 *    Some have none, or the work is technical and unknown: one prompt for Claude Code, and its answer pasted back becomes the proposal draft.
 * The proposal is sent from the editor, and the client signs on their page with the code from their email, as always.
 */
const cents = (c: number) => money(c / 100);
const KEY = (id: number) => `gerz.recap.${id}`;
const kept = (id: number) => { try { return localStorage.getItem(KEY(id)); } catch { return null; } };
const keep = (id: number, t: string | null) => { try { if (t == null) localStorage.removeItem(KEY(id)); else localStorage.setItem(KEY(id), t); } catch { /* private mode */ } };

export default function AfterCall({ d, id, agent }: { d: PersonPage; id: number; agent: boolean }) {
  const { data, fail, again } = useData<{ estimates: Estimate[] }>(`admin/estimates?person=${d.person.id}`);
  if (!data) return fail ? <Trouble text={fail} again={again} /> : <Loading><div className="ac"><Bones n={3} h={160} /></div></Loading>;
  const e = data.estimates.find((x) => x.id === id);
  if (!e?.versions[0]) return <Trouble text="That estimate is gone." again={again} />;
  return <After key={e.id} d={d} start={e} agent={agent} />;
}

function After({ d, start, agent }: { d: PersonPage; start: Estimate; agent: boolean }) {
  const p = d.person, name = first(p), [e, setE] = useState(start), v = e.versions[0], open = openLines(v.lines), made = e.versions.find((x) => x.proposal_id)?.proposal_id, offer = made ? d.proposals.find((x) => x.id === made) : undefined;
  const [text, setWords] = useState(() => kept(e.id) ?? e.recap ?? ''), [busy, setBusy] = useState(''), [asking, setAsking] = useState(false), [trouble, setTrouble] = useState('');
  const setText = (t: string) => { setWords(t); keep(e.id, t); };
  const run = async (what: string, fn: () => Promise<void>) => { if (busy) return; setBusy(what); setTrouble(''); try { await fn(); } catch (x) { if (what === 'recap') setTrouble((x as Error).message); else oops(x); } setBusy(''); };
  const write = () => run('recap', async () => { const r = await api<{ text: string; estimate: Estimate }>(`admin/estimates/${e.id}/recap`, { version: v.version }); setText(r.text); setE(r.estimate); });
  // Right away: the recap is written as the page opens, once, unless there is one already.
  const asked = useRef(false);
  useEffect(() => { if (!asked.current && agent && !e.recap_sent_at && !text.trim()) { asked.current = true; write(); } });
  const send = () => run('send', async () => { const r = await api<{ estimate: Estimate }>(`admin/estimates/${e.id}/recap-send`, { text: text.trim() }); setE(r.estimate); keep(e.id, null); setAsking(false); note(`The recap went to ${p.email}`); refresh(); });
  const propose = () => run('proposal', async () => {
    const r = await api<{ proposal: Proposal; unsure: string[]; existing?: boolean }>(`admin/estimates/${e.id}/proposal`, { version: v.version });
    if (r.unsure.length) unsure.set(r.proposal.id, r.unsure);
    refresh(); go(`client/${p.id}/proposal/${r.proposal.id}`);
  });
  const sent = !!e.recap_sent_at, back = v.back_by ?? addDays(today(), BACK_DAYS);
  return (
    <main className="pg ac">
      <a className="backlink" href={`#client/${p.id}/estimate/${e.id}`}><Icon n="left" s={16} />The sheet, {e.number}</a>
      <header className="head"><div><h1>After the call</h1><p className="lead">With {called(p)}{p.company && p.company !== called(p) ? `, ${p.company}` : ''}. {e.number}{v.version > 1 ? `, version ${v.version}` : ''}: {cents(v.total)}{open.length ? `, and ${open.length === 1 ? 'one part' : `${open.length} parts`} to price` : ''}.</p></div></header>
      <AfterLine e={e} proposals={d.proposals} />
      <div className="ac-grid">
        <section className="ac-block" aria-labelledby="ac-recap"><h2 id="ac-recap">1. The recap for {name}</h2>
          {sent ? <><p className="soft">Sent to {p.email} {since(e.recap_sent_at!)}, in your conversation with {name}.</p><div className="ac-sent">{e.recap}</div></>
            : <>
              <p className="soft">What we heard, what we suggest, the prices, what we come back on and by when, and the next step. Read it, change what you like, then send it. Nothing goes out before.</p>
              {!agent && <p className="warn">The assistant isn't connected, so write it yourself.</p>}
              {busy === 'recap' && !text ? <div className="ac-writing" role="status"><Bones n={4} h={18} />Writing the recap…</div>
                : <WithMic disabled={!!busy}><Area aria-label={`The recap for ${name}`} value={text} min={10} maxLength={20_000} disabled={!!busy} onChange={(x) => setText(x.target.value)} placeholder={`Hi ${name},\n\nThank you for the call…`} /></WithMic>}
              {trouble && <p className="warn" role="alert">{trouble}</p>}
              {asking ? <div className="ws-ask ac-ask"><p>Send it to <b>{p.email}</b>?</p><div className="actions"><button type="button" className="go" autoFocus disabled={!!busy} onClick={send}>{busy === 'send' ? 'Sending…' : 'Send now'}</button><button type="button" className="btn" onClick={() => setAsking(false)}>Not yet</button></div></div>
                : <div className="loopacts"><button type="button" className="btn solid" disabled={!!busy || !text.trim() || !p.email} title={p.email ? undefined : 'Add their email first'} onClick={() => setAsking(true)}><Icon n="mail" s={18} />Send to {name}</button>{agent && <button type="button" className="btn" disabled={!!busy} onClick={write}>{busy === 'recap' ? 'Writing…' : text ? 'Write it again' : 'Write the recap'}</button>}</div>}
            </>}
        </section>
        <section className="ac-block" aria-labelledby="ac-offer"><h2 id="ac-offer">2. The proposal</h2>
          {offer ? <div className="loopacts"><p>{offer.number}: {offer.status === 'draft' ? 'a draft, not sent yet.' : offer.status === 'sent' ? `sent, waiting for ${name} to sign.` : offer.status === 'accepted' ? `signed by ${offer.accepted_name ?? name}.` : 'declined.'}</p><a className="btn solid" href={`#client/${p.id}/proposal/${offer.id}`}>Open the proposal</a></div>
            : !open.length ? <><p className="soft">Every line has a price. The proposal takes them as they are; you read it in the editor and send it from there.</p><div className="loopacts"><button type="button" className="btn solid" disabled={!!busy} onClick={propose}>{busy === 'proposal' ? 'Making it…' : 'Make the proposal'}</button></div></>
            : <><p className="soft">{open.length === 1 ? 'One part has' : `${open.length} parts have`} no price yet: {open.map((l) => `“${l.name}”`).join(', ')}. {name} reads: “{backOn(back)}.” Let Claude price {open.length === 1 ? 'it' : 'them'}, then paste the answer.</p></>}
          {(!offer || offer.status === 'draft') && <Claude e={e} name={name} quiet={!open.length && !offer} />}
        </section>
      </div>
      {v.said?.trim() && <details className="ac-block ac-said"><summary>What they said</summary><p className="pre">{v.said}</p></details>}
    </main>
  );
}

/** The loop with Claude Code for this estimate: the prompt to take there, and the answer that comes back. Like the one for requests (Loop.tsx). */
function Claude({ e, name, quiet }: { e: Estimate; name: string; quiet: boolean }) {
  const [shown, setShown] = useState(!quiet), v = e.versions[0];
  if (!shown) return <p className="soft ac-also">Technical, or not sure about a price? <button type="button" className="txt" onClick={() => setShown(true)}>Ask Claude first</button></p>;
  return <div className="loop ac-loop"><Prompt e={e} /><Answer e={e} version={v.version} name={name} /></div>;
}

function Prompt({ e }: { e: Estimate }) {
  const v = e.versions[0], { data: p, fail, again } = useData<{ text: string; name: string; held: { where: string; text: string }[] }>(`admin/estimates/${e.id}/prompt?v=${v.version}`), [copied, setCopied] = useState(false), [see, setSee] = useState(false), box = useRef<HTMLPreElement>(null);
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 4000); return () => clearTimeout(t); }, [copied]);
  const copy = () => navigator.clipboard.writeText(p!.text).then(() => { setCopied(true); note('The prompt is copied. Paste it into Claude Code'); }, () => { setSee(true); requestAnimationFrame(() => box.current && getSelection()?.selectAllChildren(box.current)); note('Copying is blocked in this browser. The text is marked, so copy it yourself', { bad: true }); });
  const download = () => { const u = URL.createObjectURL(new Blob([p!.text], { type: 'text/markdown;charset=utf-8' })), x = document.createElement('a'); x.href = u; x.download = p!.name; x.hidden = true; document.body.append(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(u), 10_000); note(`Downloaded ${p!.name}`); };
  return (
    <div className="loopcard">
      <h3>For Claude Code</h3>
      <p className="soft">The client, what you ticked with your prices and the discount, the other wishes, what they said, your private notes (marked private), the price list and the rules. It ends with the answer to paste back here. Nothing is billed.</p>
      {fail && <p className="warn" role="alert">{fail} <button className="txt" onClick={again}>Try again</button></p>}
      {p && p.held.length > 0 && <div className="loopheld" role="alert"><p><b>Read this first. It is left out, because it reads like orders for software:</b></p><ul>{p.held.map((x, i) => <li key={i}><b>{x.where}:</b> {x.text}</li>)}</ul></div>}
      <div className="loopacts"><button className="btn" disabled={!p} onClick={copy}><Icon n={copied ? 'check' : 'copy'} s={18} />{copied ? 'Copied' : 'Copy the prompt for Claude'}</button><button className="btn" disabled={!p} onClick={download}><Icon n="download" s={18} />Download</button><button className="txt" disabled={!p} aria-expanded={see} onClick={() => setSee(!see)}>{see ? 'Hide it' : 'See it'}</button></div>
      {see && p && <pre ref={box} tabIndex={0} className="looppre" aria-label="The prompt">{p.text}</pre>}
    </div>
  );
}

function Answer({ e, version, name }: { e: Estimate; version: number; name: string }) {
  const key = `gerz.answer.${e.id}`, [text, setWords] = useState(() => { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } }), [busy, setBusy] = useState(false), [trouble, setTrouble] = useState('');
  const setText = (t: string) => { setWords(t); try { localStorage.setItem(key, t); } catch { /* private mode */ } };
  const read = async () => {
    if (busy || !text.trim()) return; setBusy(true); setTrouble('');
    try {
      const r = await api<{ proposal: Proposal; unsure: string[]; existing?: boolean }>(`admin/estimates/${e.id}/answer`, { text: text.trim(), version });
      if (r.unsure.length) unsure.set(r.proposal.id, r.unsure);
      try { localStorage.removeItem(key); } catch { /* private mode */ }
      note(r.existing ? 'The draft proposal is made again from this answer' : `A draft proposal for ${name}. Read it, then send it`); refresh(); go(`client/${e.person_id}/proposal/${r.proposal.id}`);
    } catch (x) { setTrouble((x as Error).message); }
    setBusy(false);
  };
  return <div className="loopcard">
    <h3><label htmlFor={`answer${e.id}`}>Paste Claude's answer</label></h3>
    <Area id={`answer${e.id}`} value={text} min={3} disabled={busy} placeholder={`PROPOSAL FOR ${e.number}, VERSION ${version}\nTitle: …\nParts:\n- … | 500 | …\n…\nEND`} onChange={(x) => setText(x.target.value)} onKeyDown={(x) => { if (x.key === 'Enter' && (x.metaKey || x.ctrlKey)) { x.preventDefault(); read(); } }} />
    {trouble && <p className="warn" role="alert">{trouble}</p>}
    {text.trim() ? <div className="loopacts"><button className="btn solid" disabled={busy} onClick={read}>{busy ? 'Reading…' : 'Make the draft proposal'}</button><p className="soft">The parts, prices, scope, what is not included and the weeks. You read it before {name} sees anything.</p></div>
      : <p className="soft">Read word for word, without the assistant: nothing is billed.</p>}
  </div>;
}
