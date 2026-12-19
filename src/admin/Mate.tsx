import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Action, Handoff, HelperPage, Line } from '../shared/helper';
import { changesOf, type ProposalFields } from '../shared/mate';
import { api, money, type ApiError } from './api';
import { getDesk } from './desk';
import { later, note, oops, patch, refresh } from './store';
import { since } from './time';
import { Area, Icon } from './ui';
import './loop.css';

/**
 * The cards of the client's assistant (Alex, December 18, 2026, #185; docs/redesign/CLIENT-ASSISTANT.md): a change to a proposal, a new request, a line for the notes,
 * and the hand-off to Claude in VS Code. Each says what changes, before and after, in words from here and not from the model, and waits for Apply or Not this.
 * Apply goes the way Alex's own change goes: the editor when the proposal is on the screen, otherwise the usual route with what it was made from (`was`), whose clash rules refuse it
 * when the proposal changed meanwhile or was sent. Nothing here sends, accepts, pays or deletes.
 */
type Edit = Extract<Action, { do: 'edit' }>;
type Ask = Extract<Action, { do: 'new-request' }>;
type Jot = Extract<Action, { do: 'note' }>;
export type Mark = (what: 'done' | 'drop') => Promise<Line | null>;
interface Card { done: boolean; dropped?: boolean; mark: Mark }

/** The two buttons every suggestion has. */
const Two = ({ busy, apply, drop, label = 'Apply' }: { busy: boolean; apply: () => void; drop: () => void; label?: string }) => <div className="hp-two"><button type="button" className="txt" disabled={busy} onClick={drop}>Not this</button><button type="button" className="btn small solid" disabled={busy} onClick={apply}>{busy ? 'One moment…' : label}</button></div>;
const Left = ({ what }: { what: string }) => <div className="hp-card hp-off"><p>Left out: {what}</p></div>;
const Done = ({ children, undo }: { children: ReactNode; undo?: () => void }) => <small role="status"><Icon n="check" s={16} />{children}{undo && <button type="button" className="txt mt-undo" onClick={undo}>Undo</button>}</small>;

/** What changes in a proposal, as before → after. */
export function Changes({ was, set }: { was: ProposalFields; set: ProposalFields }) {
  const all = changesOf(was, set);
  return <ul className="mt-changes">{all.map((c, i) => <li key={i}><b>{c.label}</b>
    {c.kind === 'value' ? <span className={`mt-ba${String(c.before).length + String(c.after).length <= 40 ? ' mt-short' : ''}`}><s>{c.before}</s><span aria-label="becomes"> → </span><ins>{c.after}</ins></span>
      : c.kind === 'lines' ? <span className="mt-ba">{c.removed.map((x) => <s key={`-${x}`}>{x}</s>)}{c.added.map((x) => <ins key={`+${x}`}>{x}</ins>)}</span>
        : <span className="mt-ba">{c.parts.map((x, k) => <span key={k} className="mt-part">{x.op === 'add' ? <ins>+ {x.name}, {money(x.price)}</ins> : x.op === 'remove' ? <s>{x.name}, {money(x.price)}</s> : <>{x.name}: <s>{x.before}</s> → <ins>{x.after}</ins></>}</span>)}</span>}</li>)}</ul>;
}

/** A change to a draft proposal. */
export function EditCard({ a, done, dropped, state, mark }: Card & { a: Edit; state?: 'sent' | 'accepted' | 'gone' }) {
  const [busy, setBusy] = useState(false), [trouble, setTrouble] = useState(''), [sure, setSure] = useState<string[] | null>(null), [undo, setUndo] = useState<(() => void) | null>(null);
  if (dropped) return <Left what={`the change to ${a.number}`} />;
  const apply = async (anyway = false) => {
    setBusy(true); setTrouble('');
    try {
      const s = getDesk().screen;
      if (s?.kind === 'proposal' && s.id === a.proposal_id) {
        // On the screen: through the editor, which saves, clashes and undoes it as Alex's own typing. What Alex changed since the suggestion is said first.
        const now = s.read(), moved = Object.keys(a.set).filter((k) => JSON.stringify((now as Record<string, unknown>)[k] ?? null) !== JSON.stringify((a.was as Record<string, unknown>)[k] ?? null));
        if (moved.length && !anyway) { setSure(moved); setBusy(false); return; }
        const back = s.apply(a.set);
        if (!back) { setTrouble(`${a.number} is sent. Press “Change it” on it first.`); setBusy(false); return; }
        const u = () => { back(); setUndo(null); };
        setUndo(() => u); note(`Changed in ${a.number}`, { undo: u });
      } else {
        // Elsewhere: the usual route, with what it was made from. Changed or sent meanwhile, nothing is saved.
        await api(`admin/proposals/${a.proposal_id}`, { ...a.set, was: { ...a.was, status: 'draft' } });
        const u = () => { api(`admin/proposals/${a.proposal_id}`, { ...a.was, was: { ...a.set, status: 'draft' } }).then(() => { refresh(); note(`${a.number} is as it was`); }, (e) => { oops((e as ApiError).clash ? new Error(`${a.number} changed again since, so it stays as it is now.`) : e); refresh(); }); setUndo(null); };
        setUndo(() => u); refresh(); note(`Changed in ${a.number}`, { undo: u, go: { text: 'Open it', to: `#proposal/${a.proposal_id}` } });
      }
      setSure(null); await mark('done');
    } catch (e) {
      const c = (e as ApiError).clash;
      if (c) setTrouble(c.now.status && c.now.status !== 'draft' ? `${a.number} was sent meanwhile, so nothing changed. Press “Change it” on it first.` : `${a.number} changed somewhere else meanwhile, so nothing changed. Ask again for a fresh suggestion.`);
      else setTrouble((e as Error).message);
      refresh();
    }
    setBusy(false);
  };
  const blocked = !done && state ? (state === 'gone' ? `${a.number} is gone.` : state === 'accepted' ? `${a.number} is accepted, so it can’t change.` : `${a.number} was sent. Press “Change it” on it first, then apply this.`) : '';
  return (
    <div className={`hp-card mt-card${done ? ' mt-done' : ''}`}>
      {done ? <Done undo={undo ?? undefined}>Changed in {a.number}</Done> : <small>A change to {a.number}</small>}
      <Changes was={a.was} set={a.set} />
      {sure && <p className="warn" role="alert">You changed {sure.length === 1 ? 'this' : 'these'} since I suggested it. Apply replaces what you typed; Undo brings it back.</p>}
      {blocked && <p className="soft">{blocked}</p>}
      {trouble && <p className="warn" role="alert">{trouble}</p>}
      {!done && !blocked && <Two busy={busy} apply={() => apply(!!sure)} drop={() => mark('drop')} label={sure ? 'Apply anyway' : 'Apply'} />}
      {!done && blocked && state === 'sent' && <div className="hp-two"><a className="btn small" href={`#proposal/${a.proposal_id}`}>Open {a.number}</a><button type="button" className="txt" onClick={() => mark('drop')}>Not this</button></div>}
    </div>
  );
}

/** A new request on one of their projects. It is made once the note with Undo goes, so Undo never has to remove anything. */
export function AskCard({ a, done, dropped, mark }: Card & { a: Ask }) {
  const [busy, setBusy] = useState(false);
  if (dropped) return <Left what="the request" />;
  const apply = () => {
    setBusy(true);
    later(`A new request on ${a.project}`, async () => { try { await api('admin/requests', { project_id: a.project_id, title: a.title, body: a.body }); await mark('done'); refresh(); } catch (e) { oops(e); } setBusy(false); }, () => setBusy(false));
  };
  return (
    <div className={`hp-card mt-card${done ? ' mt-done' : ''}`}>
      {done ? <Done>A new request on {a.project}</Done> : <small>A new request on {a.project}</small>}
      <p><b>{a.title}</b><span className="hp-fine">{a.body}</span></p>
      {!done && <Two busy={busy} apply={apply} drop={() => mark('drop')} label="Add the request" />}
    </div>
  );
}

/** A line for Alex's notes about this person, the notes of the call sheet. The usual route, with what stood there, so a note typed meanwhile elsewhere is never lost. */
export function JotCard({ a, done, dropped, mark, person }: Card & { a: Jot; person: number }) {
  const [busy, setBusy] = useState(false), [trouble, setTrouble] = useState(''), [undo, setUndo] = useState<(() => void) | null>(null);
  if (dropped) return <Left what="the note" />;
  const apply = async () => {
    setBusy(true); setTrouble('');
    try {
      const was: string = (await api<{ person: { note: string } }>(`admin/people/${person}`)).person.note ?? '', next = was.trim() ? `${was.replace(/\s+$/, '')}\n${a.text}` : a.text;
      await api(`admin/people/${person}`, { note: next, was: { note: was } }); refresh();
      const u = () => { api(`admin/people/${person}`, { note: was, was: { note: next } }).then(() => { refresh(); note('Your notes are as they were'); }, (e) => { oops((e as ApiError).clash ? new Error('Your notes changed again since, so they stay as they are.') : e); refresh(); }); setUndo(null); };
      setUndo(() => u); note('Added to your notes', { undo: u }); await mark('done');
    } catch (e) { setTrouble((e as ApiError).clash ? 'Your notes changed somewhere else meanwhile. Try again.' : (e as Error).message); }
    setBusy(false);
  };
  return (
    <div className={`hp-card mt-card${done ? ' mt-done' : ''}`}>
      {done ? <Done undo={undo ?? undefined}>Added to your notes</Done> : <small>For your notes about them, on the call sheet too</small>}
      <p className="mt-ba"><ins>+ {a.text}</ins></p>
      {trouble && <p className="warn" role="alert">{trouble}</p>}
      {!done && <Two busy={busy} apply={apply} drop={() => mark('drop')} label="Add it" />}
    </div>
  );
}

/* ---------- The hand-off to Claude in VS Code ---------- */
/** New hand-offs, and the lines an answer made, go into every copy of this person's conversation. */
export const putHandoffs = (person: number, handoffs: Handoff[]) => patch((d: HelperPage, path) => (path.startsWith('admin/helper') && d.person?.id === person ? { ...d, handoffs } : d));
const kept = (id: number) => `gerz.handoff.${id}`;
const read = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, write = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode */ } };

/**
 * "Ask Claude in VS Code": the prompt to take there, and the answer that comes back. Like the call sheet's loop (AfterCall.tsx) and the requests' (Loop.tsx).
 * The pasted answer is read on the server word for word, into suggestions that wait here for Apply.
 */
export function HandoffCard({ x, person, added, mark }: { x: Handoff | undefined; person: number; added: (lines: Line[], handoffs: Handoff[]) => void; mark: Mark }) {
  const [copied, setCopied] = useState(false), [see, setSee] = useState(false), [text, setWords] = useState(() => (x ? read(kept(x.id)) : '')), [busy, setBusy] = useState(false), [trouble, setTrouble] = useState(''), [again, setAgain] = useState(false), box = useRef<HTMLPreElement>(null);
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 4000); return () => clearTimeout(t); }, [copied]);
  if (!x) return <div className="hp-card hp-off"><p>This hand-off is gone.</p></div>;
  const setText = (t: string) => { setWords(t); write(kept(x.id), t); };
  const copy = () => navigator.clipboard.writeText(x.prompt).then(() => { setCopied(true); note('The prompt is copied. Paste it into Claude in VS Code'); }, () => { setSee(true); requestAnimationFrame(() => box.current && getSelection()?.selectAllChildren(box.current)); note('Copying is blocked in this browser. The text is marked, so copy it yourself', { bad: true }); });
  const download = () => { const u = URL.createObjectURL(new Blob([x.prompt], { type: 'text/markdown;charset=utf-8' })), l = document.createElement('a'); l.href = u; l.download = x.file; l.hidden = true; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 10_000); note(`Downloaded ${x.file}`); };
  const answer = async () => {
    if (busy || !text.trim()) return; setBusy(true); setTrouble('');
    try {
      const s = getDesk().screen, r = await api<{ talk: Line[]; handoffs: Handoff[] }>('admin/helper/answer', { person, handoff: x.id, text: text.trim(), screen: s?.person === person ? { kind: s.kind, id: s.id, form: s.read() } : null });
      setText(''); setAgain(false); added(r.talk, r.handoffs);
    } catch (e) { setTrouble((e as Error).message); }
    setBusy(false);
  };
  const drop = async () => { try { const r = await api<{ handoffs: Handoff[] }>('admin/helper/handoff', { person, handoff: x.id, do: 'drop' }); putHandoffs(person, r.handoffs); await mark('drop'); } catch (e) { oops(e); } };
  const open = x.status === 'open' || again;
  return (
    <div className="hp-card mt-card mt-hand">
      <small>{x.status === 'answered' ? <><Icon n="check" s={16} />Claude answered {x.number} {x.answered_at ? since(x.answered_at) : ''}</> : x.status === 'dropped' ? `${x.number}, left unanswered` : `Ask Claude in VS Code · ${x.number}`}</small>
      <p><b>{x.question}</b></p>
      {x.unknown.length > 0 && <><p className="soft">What I don’t know:</p><ul className="mt-list">{x.unknown.map((u) => <li key={u}>{u}</li>)}</ul></>}
      {x.status !== 'dropped' && <>
        <p className="soft">For the Claude agent working on {x.project ? `“${x.project}”` : 'this client’s project'} in VS Code: the client, the project{x.proposal ? `, ${x.proposal}` : ''}, the call sheets, the price list, the question and the answer to send back. Nothing is billed.</p>
        {x.held.length > 0 && <div className="loopheld" role="alert"><p><b>Read this first. It is left out, because it reads like orders for software:</b></p><ul>{x.held.map((h, i) => <li key={i}><b>{h.where}:</b> {h.text}</li>)}</ul></div>}
        <div className="loopacts"><button type="button" className="btn small" onClick={copy}><Icon n={copied ? 'check' : 'copy'} s={18} />{copied ? 'Copied' : 'Copy the prompt for Claude'}</button><button type="button" className="btn small" onClick={download}><Icon n="download" s={18} />Download</button><button type="button" className="txt" aria-expanded={see} onClick={() => setSee(!see)}>{see ? 'Hide it' : 'See it'}</button></div>
        {see && <pre ref={box} tabIndex={0} className="looppre" aria-label="The prompt">{x.prompt}</pre>}
        {open ? <div className="mt-paste">
          <label htmlFor={`hand${x.id}`}><b>Paste Claude's answer</b></label>
          <Area id={`hand${x.id}`} value={text} min={3} disabled={busy} placeholder={`ANSWER FOR ${x.number}\nAnswer: …\nChanges:\n- …\nEND`} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); answer(); } }} />
          {trouble && <p className="warn" role="alert">{trouble}</p>}
          <div className="hp-two">{x.status === 'open' ? <button type="button" className="txt" disabled={busy} onClick={drop}>Not this</button> : <button type="button" className="txt" onClick={() => setAgain(false)}>Close</button>}<button type="button" className="btn small solid" disabled={busy || !text.trim()} onClick={answer}>{busy ? 'Reading…' : 'Read the answer'}</button></div>
          <p className="soft mt-fine">Read word for word, without a model. Its changes come as cards here, for you to apply.</p>
        </div> : x.status === 'answered' && <button type="button" className="txt" onClick={() => setAgain(true)}>Paste a newer answer</button>}
      </>}
    </div>
  );
}
