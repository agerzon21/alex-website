import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Action, Estimate, HelperPage, Line, Memory, Offer, Scope } from '../shared/helper';
import './helper.css';
import { api, type ApiError, type Clash } from './api';
import type { Deliverable, PersonPage, Proposal, Step } from '../shared/platform';
import { BESIDE, getDesk, putReply, setDesk, useDesk } from './desk';
import { unsure } from './Proposal';
import { change, create, hold, note, oops, patch, refresh, useData } from './store';
import { dayOf, shortDay, today } from './time';
import { Area, Icon, useMedia } from './ui';
import { go, type Where } from './where';
import { Mic } from './Mic';

const given = (name: string) => (name.includes('@') ? name : name.split(' ')[0]);
/** New or changed lines go into every copy of this conversation, so it is the same one in the inbox and on the client's page. */
export const addTalk = (person: number | null, lines: Line[]) => patch((d, path) => (path.startsWith('admin/helper') && (d.person?.id ?? null) === person ? { ...d, talk: [...d.talk.filter((l: Line) => !lines.some((x) => x.id === l.id)), ...lines].sort((a, b) => a.id - b.id) } : d));
const answer = async (line: number, n: number, what: string, person: number | null) => { try { const l = await api<Line>('admin/helper/offer', { line, n, do: what }); addTalk(person, [l]); if (l.offers[n].type === 'memory') refresh(); return l; } catch (e) { oops(e); return null; } };

/** Lets the assistant write a first proposal and opens it. What it wasn't sure about is shown there. */
export async function writeProposal(person: number) {
  const x = await api<Proposal & { unsure?: string[] }>(`admin/people/${person}/proposal`, {}); unsure.set(x.id, x.unsure ?? []);
  patch((v: PersonPage, path) => (path === `admin/people/${person}` ? { ...v, proposals: [x, ...v.proposals.filter((y) => y.id !== x.id)] } : v)); go(`client/${person}/proposal/${x.id}`);
}

/* ---------- What it offers ---------- */
/** One thing to remember, and for whom it counts. Alex can move it to the other place with one tap. */
export function Remember({ line, n, memory: m, person, changed }: { line: number; n: number; memory: Memory; person: number | null; changed?: (l: Line) => void }) {
  const [busy, setBusy] = useState(false), name = m.person ? given(m.person.name) : '';
  const tell = async (what: string) => { setBusy(true); const l = await answer(line, n, what, person); if (l) changed?.(l); setBusy(false); };
  if (m.status === 'off') return <div className="hp-card hp-off"><p>Not remembered: {m.text}</p><button className="txt" disabled={busy} onClick={() => tell('yes')}>Remember it after all</button></div>;
  const places: [Scope, string][] = [...(m.person ? [['client', `Only for ${name.includes('@') ? 'them' : name}`] as [Scope, string]] : []), ['general', 'For everybody']];
  return (
    <div className="hp-card"><small>{m.status === 'active' ? <><Icon n="check" s={16} />Remembered</> : 'Should I remember this?'}</small><p>{m.text}</p>
      <div className="hp-two">{places.length > 1 ? <div className="seg" role="group" aria-label="For whom it counts">{places.map(([k, l]) => <button key={k} aria-pressed={m.scope === k} disabled={busy} onClick={() => m.scope !== k && tell(k)}>{l}</button>)}</div> : <span className="soft">For everybody</span>}
        {m.status === 'active' ? <button className="txt" disabled={busy} onClick={() => tell('no')}>Forget it</button> : <span className="hp-yes"><button className="btn small" disabled={busy} onClick={() => tell('no')}>No</button><button className="btn small solid" disabled={busy} onClick={() => tell('yes')}>Yes</button></span>}</div></div>
  );
}

const clock = (t: string) => new Date(`2000-01-01T${t}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
/** Says exactly what the button will do, in words from here and not from the assistant. */
function Do({ a, done, person, press }: { a: Action; done: boolean; person: HelperPage['person']; press: (fn: () => Promise<boolean>) => Promise<void> }) {
  const [busy, setBusy] = useState(false), name = person ? given(person.name) : '';
  const run = async (fn: () => Promise<boolean>) => { setBusy(true); await press(fn); setBusy(false); };
  const card = (what: string, text: ReactNode, button: string, fn: () => Promise<boolean>, after: string, again = false) => (
    <div className="hp-card"><small>{done && !again ? <><Icon n="check" s={16} />{after}</> : what}</small><div className="hp-what">{text}</div>{(!done || again) && <button className="btn small" disabled={busy} onClick={() => run(fn)}>{busy ? 'One moment…' : button}</button>}</div>
  );
  if (a.do === 'fact') return card(a.name, <p>{a.value}{a.was && !done && <span className="soft"> Until now: {a.was}</span>}</p>, a.was ? 'Replace the answer' : 'Save the answer', async () => !!(await create(`people/${person!.id}/facts`, { key: a.key, value: a.value })), `Saved under ${a.name}`);
  if (a.do === 'step') return card(`New step in ${a.project}`, <p>{a.title}{a.detail && <span className="soft"> {a.detail}</span>}<span className="hp-fine">{a.who === 'me' ? 'Your turn, only you see it' : `${name}'s turn, shown in their portal`}{a.due_on ? `, by ${shortDay(a.due_on)}` : ''}</span></p>, 'Add the step', async () => !!(await create('steps', { project_id: a.project_id, title: a.title, detail: a.detail, who: a.who, due_on: a.due_on, visible: a.who === 'client' })), 'Step added');
  if (a.do === 'event') return card(a.kind === 'call' ? 'Call' : 'Date', <p>{a.title}<span className="hp-fine">{shortDay(a.day)}{a.time ? `, ${clock(a.time)}` : ''}</span></p>, 'Put it in the calendar', async () => !!(await create('events', { ...(a.project_id ? { project_id: a.project_id } : { person_id: person?.id ?? null }), kind: a.kind, title: a.title, starts_at: a.time ? `${a.day}T${a.time}` : a.day, all_day: !a.time, visible: false })), 'In the calendar');
  if (a.do === 'proposal') return card('Proposal', <p>A first draft from what is known. {name} doesn't see it until you send it.</p>, 'Write the draft', async () => { await writeProposal(person!.id); return true; }, 'Draft written');
  if (a.do === 'reply') return card('For your reply', <p className="hp-mail">{a.text}</p>, done ? 'Put it in again' : 'Put it into the reply', async () => { putReply(a.thread || (await api<{ id: number }>(`admin/people/${person!.id}/thread`, {})).id, a.text); return true; }, '', true);
  const again = a.do === 'show' ? a.again : undefined;
  if (a.do === 'show') return card(`For ${name}`, <div className="hp-mail hp-show"><b>{a.title}</b><p>{a.note}</p><a href={a.url} target="_blank" rel="noreferrer">{a.url}</a></div>, again ? `Show ${name} again` : 'Save it as a draft', async () => {
    if (!again) return !!(await create('deliverables', { project_id: a.project_id, title: a.title, note: a.note, kind: 'link', url: a.url, status: 'draft' }, `Saved under What ${name} gets. Only you see it until you press Show ${name}`));
    const x: Pick<Deliverable, 'id' | 'url' | 'note' | 'status'> = { id: again, url: null, note: '', status: 'changes' };
    if (!(await change('deliverables', x, { url: a.url, note: a.note }))) return false;
    hold('deliverables', x, { status: 'ready' }, `${name} gets an email about it`, name); return true;
  }, again ? `${name} sees it` : 'Draft saved');
  if (a.do === 'done') return card('Finished?', <p>{a.title}{a.seen && <span className="hp-fine">{name} sees it ticked off in their portal</span>}</p>, 'Tick it off', async () => !!(await change<Pick<Step, 'id' | 'done_at'>>('steps', { id: a.step_id, done_at: null }, { done_at: new Date().toISOString() }, `Done: ${a.title}`)), 'Ticked off');
  if (a.do === 'request') return card('This request is finished, too', <p>{a.title}<span className="hp-fine">Press “It is live” there once it is published, and {name} gets an email</span></p>, 'Open the request', async () => { go(`requests/${a.request_id}`); return true; }, '', true);
  return card('Client', <p>{a.name}</p>, `Open ${given(a.name)}'s page`, async () => { go(`client/${a.person_id}`); return true; }, '', true);
}

/** Everything one line offers. `left`: Alex went to another page with it. */
export const Offers = ({ l, person, left }: { l: Line; person: HelperPage['person']; left?: () => void }) => <>{l.offers.map((o, n) => o.type === 'memory' ? o.memory && <Remember key={n} line={l.id} n={n} memory={o.memory} person={person?.id ?? null} />
  : <Do key={n} a={o.action} done={o.done} person={person} press={async (fn) => { try { if (await fn()) { if (!o.done) await answer(l.id, n, 'done', person?.id ?? null); if (['reply', 'open', 'proposal', 'request'].includes(o.action.do)) left?.(); } } catch (e) { oops(e); } }} />)}</>;

const Guess = ({ e }: { e: Estimate }) => (
  <div className="hp-card hp-guess"><small>An estimate, not a price</small>
    <dl>{([['Size', e.size], ['Cost', e.cost], ['Time', e.time], ['Worth it?', e.worth]] as const).map(([k, v]) => v && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <h3>Why</h3><ul>{e.reasons.map((x) => <li key={x}>{x}</li>)}</ul><h3>Still unknown</h3><ul>{e.unknown.map((x) => <li key={x}>{x}</li>)}</ul></div>
);

/* ---------- The panel ---------- */
/** What Alex typed but didn't send, for each client. It never shows up under another name. */
const typed = new Map<number, string>();
const HINTS = { client: ['What should I do next?', 'How big is this job, and is it worth taking?', 'What is still unknown?'], general: ['What should I do first?', 'Who is waiting for me?', 'How is this month going?'] };
function Panel({ where, ready, close, sheet }: { where: Where; ready: any; close: () => void; sheet: boolean }) {
  const desk = useDesk(), at = desk.about?.page === where.page ? desk.about : where, bound = !!at.id && ['inbox', 'client', 'project', 'proposal', 'requests'].includes(at.page), path = `admin/helper?page=${at.page}${bound ? `&id=${at.id}` : ''}`;
  const { data: d, fail, again } = useData<HelperPage>(path), [text, setWords] = useState(''), [busy, setBusy] = useState<{ path: string; ask: string } | null>(null), [trouble, setTrouble] = useState('');
  const end = useRef<HTMLDivElement>(null), person = d?.person ?? null, owner = d ? person?.id ?? 0 : null, now = useRef(owner); now.current = owner;
  const setText = (t: string) => { if (owner !== null) typed.set(owner, t); setWords(t); };
  useEffect(() => { if (owner === null) return; setWords(typed.get(owner) ?? ''); setTrouble(''); }, [owner]);
  const  reply = bound && desk.reply && at.page === 'inbox' && desk.reply.thread === at.id ? desk.reply : null, off = !ready.agent || !!busy || !d || !!reply?.busy;
  const say = useCallback(async (q: string) => {
    if (!d || !q.trim()) return; setBusy({ path, ask: q }); setTrouble('');
    try { const r = await api<{ person: HelperPage['person']; talk: Line[] }>('admin/helper', { page: at.page, id: bound ? at.id : null, person: person?.id ?? null, ask: q, text: reply?.text ?? '' }); addTalk(r.person?.id ?? null, r.talk); if (r.talk[1].offers.some((o: Offer) => o.type === 'memory')) refresh(); } catch (e) { if (owner !== null && !typed.get(owner)) typed.set(owner, q); if (now.current === owner) { setWords(typed.get(owner!) ?? q); setTrouble((e as Error).message); } }
    setBusy(null);
  }, [d, path, reply?.text]); // eslint-disable-line
  const ask = () => { if (off || !text.trim()) return; setText(''); say(text.trim()); };
  const change = async () => { if (off || !reply) return; const how = text.trim(); setText(''); await reply.write(how); if (sheet) close(); };
  // A question typed beside the reply box is asked here.
  useEffect(() => { const q = getDesk().say; if (!q || !d || busy) return; setDesk({ say: '' }); say(q); }, [desk.say, d, busy, say]);
  const count = d?.talk.length ?? 0, newest = d?.talk.at(-1)?.id, waiting = busy?.path === path;
  useLayoutEffect(() => { const e = end.current; if (e) e.scrollTop = e.scrollHeight; }, [newest, path, waiting, !d]); // eslint-disable-line
  const keys = (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if ((e.metaKey || e.ctrlKey) && reply) change(); else ask(); } };
  const quiet = count === 0 || Date.now() - +new Date(d!.talk.at(-1)!.created_at) > 8 * 3_600_000, hints = HINTS[person ? 'client' : 'general'];
  return (
    <div className="hp">
      <header><div><h2>{d ? person?.name ?? 'Your assistant' : ' '}</h2><p>{!d ? ' ' : person ? `Knows only ${given(person.name)} and your general knowledge` : 'Sees every client, date and price, but not their messages'}</p></div><button className="ico" aria-label="Close the assistant" onClick={close}><Icon n="x" /></button></header>
      <div className="hp-talk" ref={end} role="log" aria-label="Conversation with the assistant">
        {fail && <p className="warn">{fail} <button className="txt" onClick={again}>Try again</button></p>}
        {d?.talk.map((l, i) => { const day = dayOf(l.created_at), fresh = i === 0 || dayOf(d.talk[i - 1].created_at) !== day; return (
          <div key={l.id} className={`hp-line hp-${l.who}`}>{fresh && <time>{day === today() ? 'Today' : shortDay(day)}</time>}<p className="hp-text">{l.text}</p>
            {l.estimate && <Guess e={l.estimate} />}
            <Offers l={l} person={person} left={sheet ? close : undefined} /></div>); })}
        {waiting && <><div className="hp-line hp-me"><p className="hp-text">{busy.ask}</p></div><p className="hp-wait" role="status">Thinking…</p></>}
        {reply?.busy && <p className="hp-wait" role="status">Writing in the reply…</p>}
      </div>
      <div className="hp-say">
        {trouble && <p className="warn" role="alert">{trouble}</p>}
        {!ready.agent && <p className="soft">The assistant needs the OpenAI key.</p>}
        {d && quiet && !text && !waiting && ready.agent && <div className="hp-hints">{hints.map((h) => <button key={h} disabled={off} onClick={() => say(h)}>{h}</button>)}</div>}
        <div className="hp-box"><Area data-helper="" value={text} min={2} onChange={(e) => setText(e.target.value)} onKeyDown={keys} placeholder={reply ? 'Ask, or say what to write' : person ? `Ask about ${given(person.name)}` : 'Ask about anything'} aria-label="Ask the assistant" disabled={!ready.agent} />
          <div><Mic disabled={!ready.agent} />{reply && text.trim() && <button className="btn small" disabled={off} onClick={change}>{reply.text.trim() ? 'Change the reply' : 'Write it'}</button>}<button className="btn small solid" disabled={off || !text.trim()} onClick={ask}>Ask</button></div></div>
      </div>
    </div>
  );
}

const KEYS = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘J' : 'Ctrl J';
export const HelperButton = ({ className }: { className: string }) => { const { open } = useDesk(); return <button className={className} aria-expanded={open} aria-label="Ask the assistant" title={`Ask the assistant (${KEYS})`} onClick={() => setDesk({ open: !open })}><Icon n="assistant" s={22} /><span>Ask</span><kbd>{KEYS}</kbd></button>; };
/** In the header of a conversation: the client's assistant, one tap away, also after it was closed. Open or closed is remembered (desk.ts). */
export const HelperToggle = () => { const { open } = useDesk(); return <button className="ib-helper" aria-expanded={open} title={`The assistant (${KEYS})`} onClick={() => setDesk({ open: !open })}><Icon n="assistant" s={20} /><span>Assistant</span></button>; };
/** Beside the page where there is room, and a sheet from the bottom elsewhere. */
export default function Helper({ where, ready }: { where: Where; ready: any }) {
  const { open } = useDesk(), beside = useMedia(BESIDE), sheet = useRef<HTMLDialogElement>(null), before = useRef(beside), close = useCallback(() => setDesk({ open: false }), []);
  const focus = () => requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-helper]')?.focus({ preventScroll: true }));
  useEffect(() => {
    const keys = (e: globalThis.KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'j') return;
      e.preventDefault(); if (document.querySelector('dialog[open]:not(.hp-sheet)')) return;
      // First the way in, then the way out.
      const inside = !!document.activeElement?.closest('.hp'); if (open && inside) close(); else { setDesk({ open: true }); focus(); }
    };
    addEventListener('keydown', keys); return () => removeEventListener('keydown', keys);
  }, [open, close]);
  useEffect(() => { if (before.current && !beside && open) close(); before.current = beside; }, [beside]); // eslint-disable-line
  useLayoutEffect(() => { const s = sheet.current; if (!s || !open) return; s.showModal(); s.focus(); return () => s.close(); }, [open, beside]);
  if (!open) return null;
  if (beside) return <aside className="hp-side" aria-label="Assistant"><Panel where={where} ready={ready} close={close} sheet={false} /></aside>;
  return <dialog ref={sheet} tabIndex={-1} className="hp-sheet" aria-label="Assistant" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === sheet.current) close(); }}><Panel where={where} ready={ready} close={close} sheet /></dialog>;
}

/* ---------- What is remembered, on the pages ---------- */
/** A list Alex can correct by clicking on a line, and clear with the cross. */
/** Saves one corrected sentence. */
export const fix = (path: string, b: object, said?: string) => api(`admin/${path}`, b).then(() => { if (said) note(said); refresh(); return null; }, (e) => { const c = (e as ApiError).clash ?? null; if (!c) oops(e); refresh(); return c; });
export function Known({ items, save, remove }: { items: { id: number; text: string; small?: string }[]; /** `was` is the text Alex began with. Gives back how it is when it was changed elsewhere meanwhile. */ save: (id: number, text: string, was: string, again: boolean) => Promise<Clash | null>; remove: (id: number) => void }) {
  const [edit, setEdit] = useState<number | null>(null), [text, setText] = useState(''), [was, setWas] = useState(''), [clash, setClash] = useState<Clash | null>(null), gone = clash?.now.status === 'off';
  const done = (id: number) => { if (edit !== id) return; setEdit(null); setClash(null); const v = text.trim(); if (v && v !== was) save(id, v, was, gone).then((c) => { if (c) { setClash(c); setWas(c.now.text); setText(v); setEdit(id); } }); };
  // One that was removed elsewhere while Alex writes stays until that is settled.
  const list = edit === null || items.some((i) => i.id === edit) ? items : [{ id: edit, text: was }, ...items];
  return <ul className="rowlist know-list">{list.map((i) => <li key={i.id}><div>{edit === i.id
    ? <Area data-saves="" autoFocus className="hp-edit" value={text} min={1} maxLength={300} aria-label="Correct it" onChange={(e) => setText(e.target.value)} onBlur={() => { if (!clash) done(i.id); }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); done(i.id); } if (e.key === 'Escape') { e.stopPropagation(); setEdit(null); setClash(null); } }} />
    : <><button className="rowtext hp-fix" title="Correct it" onClick={() => { setText(i.text); setWas(i.text); setClash(null); setEdit(i.id); }}><span>{i.text}{i.small && <small>{i.small}</small>}</span></button><button className="ico" aria-label={`Remove: ${i.text}`} title="Remove" onClick={() => remove(i.id)}><Icon n="x" s={18} /></button></>}</div>{edit === i.id && clash && <div role="alert"><p className="warn">{gone ? 'This was removed somewhere else meanwhile.' : `This was changed somewhere else meanwhile: “${clash.now.text}”`}</p><button className="btn small" onClick={() => { setEdit(null); setClash(null); }}>{gone ? 'Leave it out' : 'Take that one'}</button><button className="btn small solid" onClick={() => done(i.id)}>Keep mine</button></div>}</li>)}</ul>;
}
/** On a client's page: what only this client's assistant knows. */
export function ClientMemory({ id, name }: { id: number; name: string }) {
  const { data } = useData<HelperPage>(`admin/helper?page=client&id=${id}`), [text, setText] = useState(''), all = data?.memory ?? [], open = all.filter((m) => m.status === 'proposed'), list = all.filter((m) => m.status === 'active');
  const put = async (b: object, said?: string, undo?: object) => { const r = await create('helper/memory', { person: id, ...b }); if (r && said) note(said, undo ? { undo: () => { put(undo); } } : {}); return r; };
  return <>
    {open.length > 0 && <ul className="rowlist hp-open">{open.map((m) => <li key={m.id}><div><span><small>Should I remember this?</small>{m.text}</span><button className="btn small" onClick={() => put({ id: m.id, status: 'off' }, 'Left out', { id: m.id, status: 'active' })}>No</button><button className="btn small solid" onClick={() => put({ id: m.id, status: 'active' })}>Yes</button></div></li>)}</ul>}
    {list.length > 0 && <Known items={list} save={(m, text, was, again) => fix('helper/memory', { person: id, id: m, text, was, ...(again ? { status: 'active' } : {}) })} remove={(m) => put({ id: m, status: 'off' }, 'Removed', { id: m, status: 'active' })} />}
    {data && all.length === 0 && <p className="quiet-line">Nothing yet. What you tell the assistant about {name} is kept here and used only for {name}.</p>}
    <form className="hp-add" onSubmit={async (e) => { e.preventDefault(); if (text.trim() && (await put({ text }))) setText(''); }}><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add something" aria-label={`What to remember about ${name}`} maxLength={300} /><Mic />{text.trim() && <button className="btn small">Add</button>}</form>
  </>;
}
