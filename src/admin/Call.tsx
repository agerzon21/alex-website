import { useRef, useState } from 'react';
import { shownPhone } from '../shared/typed';
import { RECORD } from '../shared/slots';
import { after, afterLaunch, AWKWARD, callOf, EVERYTHING, isClient, letter, likely, toAsk, type Step } from '../shared/call';
import { begin, kindOf, starts } from '../shared/kit';
import { QUOTE, type CalEvent, type Kind, type PersonPage, type Proposal } from '../shared/platform';
import { linkTo, quote } from '../shared/rates';
import { packOf } from '../shared/scope';
import './call.css';
import { CHAN } from './chan';
import { called, first, KINDS } from './Add';
import { api, money } from './api';
import { hours } from './Dates';
import { putReply } from './desk';
import { writeProposal } from './Helper';
import { jot, sendJots, useJots, withJots } from './jot';
import { chosenFor, forgetChoice } from './chosen';
import { unsure } from './Proposal';
import { change, create, note, oops, refresh, useData } from './store';
import { addDays, clock, dayOf, local, moment, nameDay, shortDay, today } from './time';
import { Area, DateField, Field, Icon, Seg, Select, Sheet, TimeField } from './ui';
import { go } from './where';
import { WithMic } from './Mic';

/** The price list, with what Alex chose there for them, or else with what they seem to want. */
const pricesFor = (id: number, o: ReturnType<typeof likely> | null) => { const pack = o && packOf(o.name); return linkTo(o && chosenFor(id) || (pack ? { pack, keys: [...(o.free ? [o.free] : []), ...o.paid].map((x) => x.key), more: o.more } : undefined)); };
interface Prep { known: { label: string; text: string }[]; unknown: { key: string; name: string; ask: string }[]; questions: string[]; extras: { key: string; name: string; price: number; why: string; usage: string | null }[]; show?: string[] }
type Props = { d: PersonPage; id: number | null; kind: Kind | null; setKind: (k: Kind) => void };
const digits = (s: string | null) => (s ?? '').replace(/[^\d+]/g, '');
const soonOver = (e: CalEvent) => +new Date(e.starts_at) - Date.now() < 36e5;
const close = (d: PersonPage) => { go(`client/${d.person.id}`); refresh(); };

/** Before and during a call, on one sheet for one thumb. Everything saves as it is typed. */
export function CallSheet({ d, id, kind: picked, setKind }: Props) {
  const { open, state } = useJots(), now = withJots(d, open), p = d.person, call = callOf(d.events, id), settled = isClient(d);
  // The questions stay while they are being answered. Another kind of project brings others.
  const [start] = useState(() => now), kind = picked ?? kindOf(start), asks = settled ? [] : toAsk(start, kind), offer = settled ? null : likely(now, picked), later = offer && afterLaunch(now, kind, offer);
  const [typed, setTyped] = useState<Record<string, { on: string[]; text: string }>>({}), awkward = useRef<HTMLElement>(null), [noPhone] = useState(!digits(now.person.phone)), [all, setAll] = useState(false), [rang, setRang] = useState(false);
  // An answer is what is ticked and what is typed, in one line.
  const answer = (key: string, ticks: string[] = []) => { if (typed[key]) return typed[key]; const v = key === 'note' || key === 'phone' ? now.person[key] ?? '' : now.facts.find((f) => f.key === key)?.value ?? '', l = v.split(',').map((x) => x.trim()); return ticks.length ? { on: ticks.filter((t) => l.includes(t)), text: l.filter((x) => !ticks.includes(x)).join(', ') } : { on: [], text: v }; };
  const put = (key: string, v: { on: string[]; text: string }) => { setTyped((o) => ({ ...o, [key]: v })); jot(p.id, key, [...v.on, ...(v.text.trim() || !v.on.length ? [v.text] : [])].join(', ')); };
  const thread = d.threads.find((t) => t.unread) ?? d.threads.find((t) => t.said?.trim()), said = thread?.said?.trim() ?? '', fresh = thread?.unread && !thread.mine && !said.replace(/\s+/g, ' ').includes(thread.last.replace(/\s+/g, ' ').slice(0, 60)) ? thread.last : '', known = QUOTE.flatMap((q) => start.facts.filter((f) => f.key === q.key).map((f) => ({ ...f, name: q.name }))), phone = digits(now.person.phone);
  // A call nobody planned is noted when the number is tapped, so Today can ask about it later.
  // Ready before the call (server/mind.ts, people/:id/prep): what is known, what an estimate still needs, the questions, and what to offer besides. An older server has none.
  const prep = useData<Prep>(`admin/people/${p.id}/prep`).data;
  // The reply assistant is offered in the package's own box when there is one (offer.offer); the list has the rest.
  const extras = prep?.extras.filter((x) => !(x.key === 'drafts' && offer?.offer)) ?? [];
  // What to show them on the phone (call.ts showThem): from call prep, or from the package when the server is older.
  const show = prep?.show?.length ? prep.show : offer?.show ? [offer.show] : [];
  const ring = () => { if (call || rang) return; setRang(true); api('admin/events', { kind: 'call', person_id: p.id, title: `Call with ${first(p)}`, starts_at: new Date().toISOString() }).then(refresh, () => setRang(false)); };
  return (
    <Sheet title={`Call with ${first(p)}`} close={() => close(d)}><div className="call-sheet">
      <div className="call-who" tabIndex={-1} data-first><p className="soft">{[p.name && p.name !== first(p) && p.name, p.company, call && `${nameDay(dayOf(call.starts_at))}, ${hours(call)}`].filter(Boolean).join('\u00a0· ')}</p>
        {noPhone && <Field label="Their number" hint={call?.link ? undefined : 'None is noted yet.'}><input data-saves="" type="tel" autoComplete="off" value={answer('phone').text} maxLength={40} onChange={(e) => put('phone', { on: [], text: e.target.value })} /></Field>}
        {call && /Recording:/.test(call.note) && <p className="call-record"><b>{/Recording: they agreed/.test(call.note) ? 'They agreed to recording when booking.' : 'They did not agree to recording. Take notes instead.'}</b> {RECORD.say}</p>}
        {(phone.length > 5 || call?.link) && <div className="actions">{phone.length > 5 && <a className="go" href={`tel:${phone}`} onClick={ring}><Icon n="phone" s={19} />Call {shownPhone(now.person.phone)}</a>}{call?.link && <a className={phone.length > 5 ? 'btn' : 'go'} href={call.link} target="_blank" rel="noreferrer"><Icon n="video" s={19} />Join</a>}</div>}</div>
      {prep && !settled && prep.unknown.length > 0 && <section className="call-open" aria-label="Still to find out for an estimate"><h3>Still to find out</h3><ul>{prep.unknown.map((u) => <li key={u.key} title={u.ask}>{u.name}</li>)}</ul></section>}
      {offer && offer.warn.length > 0 && <p className="doubts"><b>Name no price in this call.</b> {offer.warn.join(' ')}</p>}
      <section><h3>What they want</h3>{fresh && <p><b>New, not answered yet:</b> {fresh}</p>}{said ? <><p className={`pre${all ? '' : ' call-clip'}`}>{said}</p>{said.length > 240 && <button className="txt" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'Show all'}</button>}</> : !fresh && <p className="soft">They haven't written yet.</p>}
        {call?.note && <p><b>For this call:</b> {call.note}</p>}{prep && prep.known.length > 0 ? <dl className="call-known">{prep.known.map((k) => <div key={k.label}><dt>{k.label}</dt><dd>{k.label === 'Wrote on' ? k.text.split(', ').map((c) => CHAN[c] ?? c).join(', ') : k.text}</dd></div>)}</dl> : known.length > 0 && <details><summary>What you know already</summary><dl>{known.map((f) => <div key={f.key}><dt>{f.name}</dt><dd>{f.value}</dd></div>)}</dl></details>}</section>
      {asks.length > 0 && <section><header><h3>Ask them</h3><Select label="Questions for" className="inline" value={kind} items={KINDS.map(([v, l]) => ({ v, label: v === 'other' ? 'Something else' : l }))} set={(v) => setKind(v as Kind)} /></header>
        <ol>{asks.map(({ key, say, ticks }) => { const v = answer(key, ticks); return <li key={key} role="group" aria-label={say}><b>{say}</b><div className="call-ticks">{ticks.map((t) => <button type="button" key={t} aria-pressed={v.on.includes(t)} onClick={() => put(key, { ...v, on: ticks.filter((x) => v.on.includes(x) !== (x === t)) })}>{t}</button>)}<Area data-saves="" min={1} value={v.text} maxLength={900} placeholder="Or type it" aria-label={`Answer: ${say}`} onChange={(e) => put(key, { ...v, text: e.target.value })} /></div></li>; })}</ol></section>}
      {!asks.length && prep && prep.questions.length > 0 && <section><h3>Ask them</h3><ol className="call-questions">{prep.questions.map((q) => <li key={q}>{q}</li>)}</ol></section>}
      <section><h3>Your notes</h3><WithMic><Area data-saves="" min={2} value={answer('note').text} maxLength={4000} placeholder="Anything else they say" aria-label="Your notes" onChange={(e) => put('note', { on: [], text: e.target.value })} /></WithMic></section>
      {offer && <section className="call-offer"><h3>Probably “{offer.name}”</h3><p><b>From {money(offer.price)}</b>{offer.paid.length > 0 && <>, or {money(offer.sum)} with what they mention</>}</p>
        {offer.first.length > 0 && <ul>{offer.first.map((x) => <li key={x}>{x}</li>)}</ul>}
        {show.length === 1 && <p><b>Show them:</b> {show[0]}</p>}{show.length > 1 && <><p><b>Show them:</b></p><ul>{show.map((x) => <li key={x}>{x}</li>)}</ul></>}
        {offer.paid.slice(0, 2).map((x) => <p key={x.key}><b>{x.name}: {money(x.price)}{offer.mark}.</b> {x.trap}</p>)}{offer.paid.length > 2 && <p className="soft">And {offer.paid.slice(2).map((x) => `${x.short ?? x.name.toLowerCase()} (${money(x.price)})`).join(', ')}.</p>}{offer.free && <p>{offer.free.name} is in the price.</p>}{offer.offer && <p><b>Offer it in every call: {offer.offer.name}, {money(offer.offer.price)}{offer.mark}.</b> {offer.offer.detail} Not in the price until they want it.</p>}</section>}
      {prep && extras.length > 0 && <section className="call-extras"><h3>Offer too</h3><ul>{extras.map((x) => <li key={x.key} className={x.key === 'drafts' ? 'call-first' : undefined}><p><b>{x.name}</b> <span>{money(x.price)}</span></p>{x.key === 'drafts' && <p>{x.why}</p>}{x.usage && <p className="soft">{x.usage}</p>}</li>)}</ul></section>}
      {later && <section className="call-say"><h3>Then say what comes after</h3>{later.say.map((x) => <p key={x}>{x}</p>)}</section>}
      {later && <section ref={awkward}><h3>If they ask</h3><dl>{[[EVERYTHING, later.answer], ...AWKWARD].map(([q, a]) => <div key={q}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>{offer?.weeks && <p className="soft">Only for you: about {offer.weeks} weeks{offer.mark}.</p>}</section>}
      <footer>{!settled && <button type="button" className="txt" onClick={() => awkward.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>If they ask</button>}<a className="txt" href={pricesFor(p.id, offer)}>Price list</a><a className="txt" href={`#client/${p.id}/estimate`}>Worksheet</a><span role="status" className={state === 'waiting' ? 'late' : 'soft'}>{{ '': '', saving: 'Saving', saved: 'Saved', waiting: 'No connection. Kept on this device.' }[state]}</span><a className="btn solid" href={`#client/${p.id}/after${call ? `/${call.id}` : ''}`}>How did it go?</a></footer>
    </div></Sheet>
  );
}

const STEPS: [Step, string][] = [['write', 'Write to them'], ['proposal', 'Make the proposal'], ['again', 'Call again'], ['no', 'Not a fit']];
/** After a call: one thing comes next, and it is chosen already. */
export function AfterSheet({ d, id, kind: picked, agent }: Props & { agent: boolean }) {
  const { open } = useJots(), now = withJots(d, open), p = d.person, name = first(p), call = callOf(d.events, id), kind = picked ?? kindOf(now), [best] = useState(() => after(now, kind, call)), settled = isClient(d), offer = likely(now, picked), want = settled ? null : chosenFor(p.id), chose = want && quote(want), draft = d.proposals.find((x) => x.status === 'draft');
  const [step, setStep] = useState<Step>(best.step), [busy, setBusy] = useState(false);
  const [when, setWhen] = useState(() => { const m = call ? local(call.starts_at).min : 600, at = Math.round(m / 15) * 15; return { day: addDays(today(), 1), min: at >= 540 && at <= 1200 ? at : 600 }; });
  /** Says what came of it. A call that nobody planned, or that came early, happened now. */
  const mark = (outcome: NonNullable<CalEvent['outcome']>) => { const at = { starts_at: new Date().toISOString(), ends_at: null }; return call ? api(`admin/events/${call.id}`, { outcome, ...(soonOver(call) ? {} : at) }) : api('admin/events', { kind: 'call', person_id: p.id, title: `Call with ${name}`, ...at, outcome }); };
  const run = async (fn: () => Promise<unknown>) => { if (busy) return; setBusy(true); try { await sendJots(); await fn(); refresh(); } catch (e) { oops(e); } setBusy(false); };
  const write = (what: 'write' | 'no' | 'missed') => run(async () => {
    const thread = p.thread ?? (await api<{ id: number }>(`admin/people/${p.id}/thread`, {})).id; await mark(what === 'no' ? 'no' : 'write');
    if (what === 'no') await change('people', p, { stage: 'lost' }, `${called(p)} moved to Not now`);
    putReply(Number(thread), letter(now, what, kind, call, undefined, offer));
  });
  const propose = () => run(async () => {
    if (!(await sendJots())) throw new Error('No connection. Check your internet and try again.');
    if (draft) { await mark('proposal'); return go(`client/${p.id}/proposal/${draft.id}`); }
    // The assistant writes it from the conversation. Without it, or when it can't, the ready-made one does.
    if (agent && !want) try { await writeProposal(p.id); await mark('proposal'); return; } catch { /* below */ }
    const b = begin(starts(now, picked).best, now, want ?? undefined), x = await create<Proposal>('proposals', { person_id: p.id, ...b.form, card_pricing: 'dual', valid_until: addDays(today(), 21) }); if (!x) return;
    unsure.set(x.id, b.check); forgetChoice(p.id); await mark('proposal'); go(`client/${p.id}/proposal/${x.id}`);
  });
  const again = () => run(async () => { const starts_at = moment(when.day, when.min), x = await create('events', { kind: 'call', person_id: p.id, project_id: call?.project_id ?? null, title: `Call with ${name}`, starts_at, ends_at: moment(when.day, when.min + 15), link: call?.link ?? null, visible: call?.visible ?? false }); if (!x) return; await mark('again'); note(`Call with ${name}: ${shortDay(when.day)}, ${clock(when.min)}`); close(d); });
  const text = step === 'write' || step === 'no' ? letter(now, step, kind, call, undefined, offer) : '', [label, act] = ({ write: ['Put it into the reply', () => write('write')], no: ['Put it into the reply', () => write('no')], proposal: [draft ? 'Open your draft' : busy ? 'Writing…' : 'Make the proposal', propose], again: ['Plan the call', again] } as const)[step];
  return (
    <Sheet title={`How did it go with ${name}?`} close={() => close(d)}><div className="call-sheet">
      <div tabIndex={-1} data-first><Seg label="What comes next" className="call-steps" value={step} items={STEPS.filter(([s]) => s !== 'no' || !settled)} set={setStep} /></div>
      {step === best.step && best.why && <p className="soft">{best.why}</p>}
      {text && <><p className="letter pre">{text}</p><p className="soft">You read and change it in the reply. Nothing is sent before you press Send.{step === 'no' && ` ${name} moves to “Not now”.`}</p></>}
      {step === 'proposal' && <div>{chose ? <p>{draft ? 'What you chose in the price list is not in this draft: ' : 'From the price list: '}<b>{chose.of.name}, {money(chose.total)}.</b>{chose.waived.length > 0 && ` Worth ${money(chose.worth)}. No charge for ${chose.waived.map((x) => x.short ?? x.name.toLowerCase()).join(', ')}.`}</p> : !draft && <p><b>{offer.name}, {money(offer.sum)}.</b>{offer.paid.length > 0 && ` With ${offer.paid.map((x) => (x.short ?? x.name).toLowerCase()).join(', ')}${offer.mark}.`}</p>}{!chose && !draft && offer.offer && <p>Did you offer {offer.offer.short ?? offer.offer.name}? It stands in the proposal as a suggestion, not in the price.</p>}<p className="soft">{name} sees nothing before you send it.</p></div>}
      {step === 'again' && <><div className="form"><Field label="Day" group><DateField label="Day" value={when.day} clear={false} set={(day) => day && setWhen({ ...when, day })} /></Field><Field label="Time" group><TimeField label="Time" value={when.min} set={(min) => setWhen({ ...when, min })} /></Field></div><button className="txt" disabled={busy} onClick={() => write('missed')}>Didn't reach them? Write that you tried</button></>}
      <div className="call-ends"><a className="txt" href={`#client/${p.id}/call${call ? `/${call.id}` : ''}`}>Back to the call</a><button className="txt" disabled={busy} onClick={() => run(async () => { await mark('done'); close(d); })}>Nothing more to do</button></div>
      <footer><a className="txt" href={pricesFor(p.id, settled ? null : offer)}>Price list</a><button className="go" disabled={busy} onClick={act}>{label}</button></footer>
    </div></Sheet>
  );
}
