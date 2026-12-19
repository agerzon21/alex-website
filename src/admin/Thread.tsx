import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { shownPhone } from '../shared/typed';
import { PACKAGES, RUNS } from '../site/pricing';
import { careOfPack } from '../shared/careplan';
import type { Line, Memory } from '../shared/helper';
import { chatName } from '../shared/chats';
import { letters } from '../shared/kit';
import type { CalEvent, PersonPage } from '../shared/platform';
import { foreign, tongue, type Tongue } from '../shared/tongue';
import { callAt, called, first, openAdd } from './Add';
import { api, money, STAGES, subjectOf, when } from './api';
import { askHelper, boxKey, composing, getDesk, isTalk, offer, offered, putReply, setDesk, undoKey, useBeside, useDesk } from './desk';
import { addTalk, AskButton, Remember, writeProposal } from './Helper';
import { Chan, CHAN } from './chan';
import { pickedKind } from './Proposal';
import { CHANGES } from '../shared/taught';
import { jot, sendJots, useJots } from './jot';
import { photoOf, type Photo } from './photo';
import RichBox, { type BoxEl } from './RichBox';
import { create, note, oops, refresh, remove, useData } from './store';
import { answered, offeredIn } from './talk';
import { clock, dayOf, local, nameDay } from './time';
import { Icon, type Item, Mail, Menu, PHONE, Select, STAGE_DOT, useMedia } from './ui';
import { KIND_HINTS, KIND_NAMES, KINDS, type Kind } from '../shared/inbox';
import { Shut } from './Unreached';
import { campaign } from './journey';
import { fromGoogleForm, GOOGLE_FORM } from '../shared/leadform';
import { SampleSheet } from './Samples';
import { go, step } from './where';
import { useFormat } from './Format';
import { Marked } from '../shared/Marked';
import { flat } from '../shared/markup';
import { closed as signedOut } from './wipe';
import Aside, { useAsideOpen } from './Aside';
import { Mic } from './Mic';
import './thread.css';

type Any = any;
/** The last thing from them on this screen. The server compares, so that nothing that came meanwhile is put away unread. */
const seen = (t: Any) => Number(t.messages.filter((m: Any) => m.direction === 'in').at(-1)?.id ?? 0);
const size = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const atInsta = (name: string) => `https://www.instagram.com/${encodeURIComponent(name)}/`;
const age = (iso: string) => (Date.now() - +new Date(iso)) / 60_000;

/** The email exactly as it was sent, in a locked frame that can show it but can't run anything. An email laid out wider than the screen is made smaller until it fits, and its links open in a new tab, without telling the other site where they came from. */
function Rich({ id, sized, whole }: { id: number; sized: () => void; /** In the reader: the quoted part behind "Show quoted text". */ whole?: boolean }) {
  const [v, setV] = useState<Any>(null), [pictures, setPictures] = useState(false), [older, setOlder] = useState(false), [hasOlder, setHasOlder] = useState(false), [fail, setFail] = useState('');
  const frame = useRef<HTMLIFrameElement>(null), watch = useRef<ResizeObserver>(), wide = useRef(0);
  useEffect(() => { api(`admin/messages/${id}/view${pictures ? '?pictures=1' : ''}`).then(setV, (e) => setFail(e.message)); }, [id, pictures]);
  const fit = useCallback(() => {
    const d = frame.current?.contentDocument; if (!d?.body) return;
    d.querySelectorAll('a[href]').forEach((a) => { a.setAttribute('target', '_blank'); a.setAttribute('rel', 'noopener noreferrer'); });
    // Gmail puts answers between the old lines, and everything somebody passes on, into the same box as the old email. Those words are new, so that box stays.
    const spoken = (e: HTMLElement) => { if (!e.matches('div.gmail_quote')) return false; const own = e.cloneNode(true) as HTMLElement; own.querySelectorAll('blockquote, .gmail_attr').forEach((x) => x.remove()); return !!own.textContent?.trim(); };
    const old = [...d.querySelectorAll<HTMLElement>('.gmail_quote, blockquote[type=cite], #divRplyFwdMsg, #appendonsend, .yahoo_quoted, .moz-cite-prefix')].filter((e) => !spoken(e));
    setHasOlder(old.length > 0 && (d.body.innerText.trim().length > 0));
    old.forEach((e) => { e.style.display = older ? '' : 'none'; });
    wide.current = 0;
    const size = () => {
      const f = frame.current, r = d.documentElement; if (!f) return;
      // Measured once for each width of the frame: zoom changes the size, which would measure again.
      if (f.clientWidth !== wide.current) { wide.current = f.clientWidth; r.style.zoom = ''; const w = r.scrollWidth; if (w > f.clientWidth + 4 && f.clientWidth > 0) r.style.zoom = String(Math.max(0.45, f.clientWidth / w)); }
      // Engines differ: some give the box zoomed, some not. A box wider than the frame was not zoomed yet.
      const box = r.getBoundingClientRect(), z = box.width > f.clientWidth + 4 ? Number(r.style.zoom) || 1 : 1;
      f.style.height = `${Math.max(40, Math.ceil(box.height * z) + 6)}px`; sized();
    };
    size(); watch.current?.disconnect(); watch.current = new ResizeObserver(size); watch.current.observe(d.body); watch.current.observe(frame.current!);
  }, [older, sized]);
  useEffect(() => { fit(); return () => watch.current?.disconnect(); }, [fit]);
  if (fail) return <p className="ib-warn">{fail}</p>;
  if (!v) return <p className="ib-soft">Opening…</p>;
  return <>
    {v.remote && !pictures && !v.doc.includes('data: https:') && <button className="ib-link" onClick={() => setPictures(true)}>Show pictures</button>}
    <iframe ref={frame} title="Email" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={v.doc} onLoad={fit} />
    {hasOlder && <button className="ib-link" aria-expanded={older} onClick={() => setOlder(!older)}>{whole ? (older ? 'Hide quoted text' : 'Show quoted text') : older ? 'Hide earlier emails' : 'Show earlier emails'}</button>}
  </>;
}

/** An email without a layout. What was taken for an older email can be opened, in case it wasn't one. A very long one shows its beginning until Alex opens it; an idea from the form (at most 5,000 letters) always shows whole. */
function Plain({ text, whole, full, marked }: { text: string; whole?: string | null; full?: boolean; /** Alex's own: shown with its formatting, as the client sees it. */ marked?: boolean }) {
  const [all, setAll] = useState(false), [open, setOpen] = useState(false), long = !all && !full && text.length > 1400;
  return <>{(text || whole) && (marked && !all ? <Marked text={text} className={`ib-marked${long && !open ? ' ib-fold' : ''}`} /> : <p className={`ib-plain${long && !open ? ' ib-fold' : ''}`}>{all ? whole : text}</p>)}{long && <button className="ib-link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read all of it'}</button>}{whole && <button className="ib-link" onClick={() => setAll(!all)}>{all ? 'Show only what is new' : 'Show the whole email'}</button>}</>;
}

/** One tick when it left, two when it arrived, two blue ones when it was read, as in WhatsApp. The words stay for screen readers and for emails. */
const Ticks = ({ n }: { n: 0 | 1 | 2 }) => <svg className="ib-ticks" width={n === 2 ? 17 : 12} height="11" viewBox={`0 0 ${n === 2 ? 17 : 12} 11`} aria-hidden>{n === 0 ? <circle cx="5.500" cy="5.500" r="4" /> : <path d="M1 6l3 3 7-7.500" />}{n === 2 && <path d="M7.500 8.300l.7.7 7-7.500" />}</svg>;
function State({ m, channel, chat }: { m: Any; channel: string; chat: boolean }) {
  const [state, bad] = fate(m, channel), n = /^(read|delivered)$/.test(m.status) ? 2 : m.status === 'sending' ? 0 : 1;
  return <span className={`ib-sent${bad ? ' ib-bad' : ''}${m.status === 'read' ? ' ib-seen' : ''}`} role="status" title={state}>{!bad && <Ticks n={n} />}<span className={chat && !bad ? 'hush' : undefined}>{state}</span></span>;
}
/** Pictures that came with a message lie in the bubble, two beside each other when there are more. */
const isPicture = (f: Any, m: Any) => f.saved && !m.warning && /^image\/(jpeg|png|gif|webp)$/i.test(f.type);

/** Only what is known: "Sent" means it left here, "Delivered" means their mail service took it. */
function fate(m: Any, channel: string): [string, boolean] {
  if (m.status === 'read') return ['Read', false];
  if (m.status === 'delivered') return ['Delivered', false];
  if (m.status === 'bounced') return ["Didn't arrive", true];
  if (m.status === 'failed') return ['Not sent', true];
  if (m.status === 'complained') return ['Marked as spam', true];
  if (m.status === 'late') return ['Delayed', false];
  if (m.status === 'sending') return age(m.created_at) > 2 ? ['May not have been sent', true] : ['Sending', false];
  if (channel === 'instagram') return ['Sent', false]; // Instagram only says when something was read.
  return [age(m.created_at) > 4 * 1440 ? 'Sent, delivery unknown' : 'Sent, not delivered yet', false];
}

const PROJECTS: Record<string, string> = { spysocial: 'SpySocial', vero: 'Vero Photography', wellinhaled: 'Well Inhaled', whathelped: 'What Helped', grumpyshib: 'GrumpyShib', duotrackr: 'DuoTrackr', neptolab: 'NeptoLab', salon: 'the example salon' };
type Hint<T> = { value: T; why: string; from?: string } | null;
/** An amount is not a bare box: what is set, and what the assistant suggests, which one tap takes. Typing stays possible behind Edit. */
function Amount({ name, value, hint, save }: { name: string; value: number; hint: Hint<number>; save: (n: number) => void }) {
  const [edit, setEdit] = useState(false), [fail, setFail] = useState(''), other = hint && hint.value !== value ? hint : null;
  const done = (e: HTMLInputElement) => { const n = Math.round(Number(e.value.replace(/[$,\s]/g, '') || 0)); if (!(n >= 0)) { setFail('A price is a number, such as 1490.'); return; } setFail(''); setEdit(false); if (n !== value) save(n); };
  return <div className="ib-amount">{edit ? <label><span>{name}, $</span><input data-saves="" autoFocus inputMode="numeric" defaultValue={value || ''} placeholder="0" onBlur={(e) => done(e.target)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = String(value || ''); e.currentTarget.blur(); } }} /></label>
    : <p><span>{name}</span><b className={value ? '' : 'ib-soft'}>{value ? money(value) : 'Not set'}</b><button className="ib-link" aria-label={`Change ${name.toLowerCase()}`} onClick={() => setEdit(true)}>Edit</button></p>}
    {fail && <p className="ib-warn" role="alert">{fail}</p>}
    {other && !edit && <p className="ib-hint"><span>Suggested <b>{money(other.value)}</b>{other.why && <small>{other.why}</small>}</span><button onClick={() => save(other.value)} aria-label={`Use ${money(other.value)} for ${name.toLowerCase()}`}>Use</button></p>}</div>;
}
function Person({ t, wide, changed }: { t: Any; wide: boolean; changed: () => void }) {
  const p = t.person, visit = t.visit, [open, setOpen] = useState(false), [fail, setFail] = useState(''), kept = useJots().open[`${Number(p.id)}/note`];
  // The client's assistant suggests status and amounts (people/:id/suggest). An older server has none: then the package they asked for on the form is the suggestion.
  const tip = useData<{ stage: Hint<string>; one_time: Hint<number>; monthly: Hint<number> }>(`admin/people/${p.id}/suggest`);
  const save = (b: Any) => api(`admin/people/${p.id}`, b).then(() => { setFail(''); changed(); tip.again(); }, (e) => setFail(`Not saved. ${e.message}`));
  // The form on the site adds these two lines to the idea.
  const idea = t.channel === 'site' ? t.messages.find((m: Any) => m.direction === 'in')?.body ?? '' : '', pack = idea.match(/^Package: (.+)$/m)?.[1], soon = idea.match(/^When: (.+)$/m)?.[1], known = [...PACKAGES, RUNS].find((x) => x.name === pack);
  const hint = tip.data ?? (known && !tip.data ? { stage: null, one_time: { value: known.from, why: `They chose ${known.name} on the form` }, monthly: { value: careOfPack(known), why: 'Care for that package' } } : null);
  const stage = hint?.stage && hint.stage.value !== p.stage ? hint.stage : null, name = (k: string) => STAGES.find(([x]) => x === k)?.[1] ?? k;
  const chip = <span className={`ib-stage ib-${p.stage}`}>{name(p.stage)}</span>, match = t.loose && t.same?.[0];
  return (
    <div className="ib-person">
      {wide ? <h3>{called(p)}</h3>
        : <button className="ib-more" aria-expanded={open} onClick={() => setOpen(!open)}>{chip}{p.one_time > 0 && <b>{money(p.one_time)}</b>}{p.monthly > 0 && <b>{money(p.monthly)} a month</b>}{(stage || (hint?.one_time && !p.one_time)) && <em className="ib-new">Suggestion</em>}<span>{open ? 'Hide details' : 'Details'}</span></button>}
      {(wide || open) && <div className="ib-about">
        <div className="ib-fields">
          <div className="ib-full ib-where"><span id={`stage${p.id}`}>Where are you with them?</span><Select label="Where are you with them?" value={p.stage} items={STAGES.map(([v, l]) => ({ v, label: l, dot: STAGE_DOT[v] }))} set={(v) => save({ stage: v })} />
            {stage && <p className="ib-hint"><span>Suggested <b>{name(stage.value)}</b>{stage.why && <small>{stage.why}</small>}</span><button onClick={() => save({ stage: stage.value })} aria-label={`Move to ${name(stage.value)}`}>Use</button></p>}</div>
          <Amount name="Project" value={p.one_time} hint={hint?.one_time ?? null} save={(n) => save({ one_time: n })} />
          <Amount name="Every month" value={p.monthly} hint={hint?.monthly ?? null} save={(n) => save({ monthly: n })} />
        </div>
        {fail && <p className="ib-warn" role="alert">{fail}</p>}
        <dl>
          <div><dt>Email</dt><dd>{p.email ? <Mail to={p.email} /> : <button className="ib-link" onClick={() => openAdd({ what: 'client', person: { ...p, id: Number(p.id) } })}>Add it</button>}</dd></div>
          {p.phone && <div><dt>Phone</dt><dd><a href={`tel:${p.phone}`}>{shownPhone(p.phone)}</a></dd></div>}
          {t.chat?.username && <div><dt><Chan of={t.channel} size="s" label={false} />{chatName(t.channel)}</dt><dd>{t.channel === 'instagram' ? <a href={atInsta(t.chat.username)} target="_blank" rel="noreferrer">@{t.chat.username}</a> : t.chat.username}</dd></div>}
          {(match || p.same > 0) && <div><dt>Same person?</dt><dd><a href={`#client/${p.id}`}>{match ? `Could be ${called(match)}` : 'Maybe, see their page'}</a></dd></div>}
          {pack && <div><dt>Asked for</dt><dd>{pack}{known && `, from ${money(known.from)} and ${money(careOfPack(known))} a month`}</dd></div>}
          {soon && <div><dt>When</dt><dd>{soon}</dd></div>}
          <div><dt>Came from</dt><dd>{visit?.landing === GOOGLE_FORM ? fromGoogleForm(visit.campaign && campaign(visit.campaign)) : visit ? <>{visit.source}{visit.campaign ? `, campaign "${campaign(visit.campaign)}"` : ''}. {Math.max(1, Math.round(visit.seconds / 60))} min on the site{visit.device ? `, on a ${visit.device.toLowerCase()}` : ''}{visit.projects.length ? `. Opened ${visit.projects.map((x: string) => PROJECTS[x] ?? x).join(', ')}` : ''}.</> : t.channel === 'site' ? 'The form on your site' : chatName(t.channel) ?? 'An email to you'}</dd></div>
        </dl>
        <label className="ib-note"><span>Notes, which the assistant reads too</span><textarea data-saves="" rows={2} defaultValue={kept ?? p.note} onChange={(e) => jot(Number(p.id), 'note', e.target.value)} onBlur={(e) => { if (e.target.value !== p.note) sendJots().then((ok) => { if (ok) changed(); }); }} /></label>
        <p className="ib-all"><a href={`#client/${p.id}`}>Open profile</a></p>
      </div>}
    </div>
  );
}

/** Whether a message can still become a request: from them, with a project it can belong to, and not one already. */
const canAsk = (t: Any, m: Any) => m?.direction === 'in' && t.projects?.length > 0 && t.folder !== 'junk' && !m.request;

/** One sentence on what they want, and what is still open. Written once per email they send. */
function useBrief(t: Any, on: boolean, asks: (id: string) => void) {
  const last = [...t.messages].reverse().find((m: Any) => m.direction === 'in'), id = last ? String(last.id) : '';
  const [b, setB] = useState<Any>(t.brief), [fail, setFail] = useState(false), asked = useRef('');
  const get = useCallback(() => { setFail(false); api(`admin/threads/${t.id}/brief`, {}).then(setB, () => setFail(true)); }, [t.id]);
  useEffect(() => { if (!on || !id || t.folder === 'junk' || b?.for === id || asked.current === id) return; asked.current = id; get(); }, [on, id, b, t.folder, get]);
  useEffect(() => asks(b?.change === true ? String(b.for) : ''), [b, asks]);
  const ready = !!b?.summary && b?.for === id;
  return { b, id, fail, get, ready, shown: !(!b?.summary && (!on || !id || t.folder === 'junk')), missing: ready ? (b.missing as string[]) : [] };
}
function Brief({ brief }: { brief: ReturnType<typeof useBrief> }) {
  const { b, id, fail, get, shown } = brief;
  if (!shown) return null;
  return (
    <div className={`ib-brief${!fail && b?.for !== id ? ' ib-wait' : ''}`} aria-live="polite">
      {fail ? <p className="ib-soft">No summary this time. <button className="ib-link" onClick={get}>Try again</button></p> : b?.for !== id ? <p className="ib-soft">Reading what they wrote…</p> : <p>{b.summary}</p>}
    </div>
  );
}

/** A call with them that is still to come, or that began less than an hour ago. */
const callOf = (data: PersonPage | undefined) => data?.events.find((e) => e.kind === 'call' && !e.from && !e.outcome && +new Date(e.starts_at) > Date.now() - 36e5);
const days = (iso: string | null | undefined) => (iso ? Math.floor((Date.now() - +new Date(iso)) / 864e5) : 0);
interface Step { text: string; act?: { label: string; run?: () => void; to?: string } }
/**
 * "Next step" (Alex, December 19, 2026): the one thing to work on now with this person, from where the conversation stands, their proposals and calls, and what is still to find out.
 * Worked out here, by rules, from what the page already has. `reply` opens the answer (folded on a phone) or writes a draft into it.
 */
function nextStep(t: Any, data: PersonPage | undefined, missing: string[], o: { words: boolean; agent: boolean; reply: (draft: boolean) => void }): Step | null {
  if (t.folder === 'junk' || !data) return null;
  const p = t.person, who = nameless(p) ? 'them' : first(p), id = Number(p.id), real = t.messages.filter((m: Any) => !m.robot), last = real.at(-1), theirs = last?.direction === 'in';
  const draft = data.proposals.find((x) => x.status === 'draft'), sent = data.proposals.find((x) => x.status === 'sent'), call = callOf(data), lead = ['new', 'talking', 'quoted'].includes(p.stage);
  const soon = call && +new Date(call.starts_at) - Date.now() < 3 * 36e5;
  if (soon) return { text: `Call with ${who} at ${clock(local(call.starts_at).min)}${dayOf(call.starts_at) === dayOf(new Date().toISOString()) ? '' : `, ${nameDay(dayOf(call.starts_at))}`}`, act: { label: 'Open the call', to: `#client/${id}/call/${call.id}` } };
  if (theirs) {
    const question = /\?/.test(String(last.body ?? ''));
    // The answer is in view or one tap away at the bottom, so there is no second button for it.
    if (o.words) return { text: 'Check the draft and send it' };
    return { text: question ? 'Answer their question' : `Answer ${who}`, ...(o.agent ? { act: { label: 'Write a draft', run: () => o.reply(true) } } : {}) };
  }
  if (draft) return { text: `Send the proposal ${draft.number}`, act: { label: 'Open the proposal', to: `#client/${id}/proposal/${draft.id}` } };
  if (sent) { const n = days(sent.sent_at); return n >= 5 ? { text: `Ask about the proposal ${sent.number}. No answer for ${n} days`, ...(o.agent ? { act: { label: 'Write a follow-up', run: () => o.reply(true) } } : {}) } : { text: `Wait for ${who} to answer the proposal ${sent.number}`, act: { label: 'Open it', to: `#client/${id}/proposal/${sent.id}` } }; }
  if (call) return { text: `Call with ${who}, ${nameDay(dayOf(call.starts_at))} at ${clock(local(call.starts_at).min)}`, act: { label: 'Open the call', to: `#client/${id}/call/${call.id}` } };
  if (lead && missing.length) return { text: `Plan the call to find out ${missing.slice(0, 2).join(' and ')}`, act: { label: 'Plan a call', run: () => openAdd({ what: 'event', person_id: id, kind: 'call', ...callAt(data.times, offeredIn(t.messages)) }) } };
  if (lead && p.stage !== 'quoted' && o.agent) return { text: 'You know enough. Write the proposal', act: { label: 'Write the proposal', run: () => { writeProposal(id).catch(oops); } } };
  const n = data.person.next; if (n && n.where !== 'thread') { const s = step(n); return { text: n.what, act: { label: s.text, to: s.to } }; }
  if (last?.direction === 'out') { const n = days(last.created_at); return n >= 4 && o.agent ? { text: `${who === 'them' ? 'They have' : `${who} has`}n't answered for ${n} days. Follow up`, act: { label: 'Write a follow-up', run: () => o.reply(true) } } : { text: `Wait for ${who} to answer` }; }
  return null;
}
function Next({ s }: { s: Step | null }) {
  if (!s) return null;
  return <div className="ib-next-step"><p><span>Next</span><b>{s.text}</b></p>{s.act && (s.act.to ? <a className="ib-chip" href={s.act.to}>{s.act.label}</a> : <button type="button" className="ib-chip" onClick={s.act.run}>{s.act.label}</button>)}</div>;
}

/** What usually comes next, beside what they wrote: first the client's assistant, which is asked what to do next (Alex, December 19, 2026), then a proposal, a call, a phone call, WhatsApp. */
function Moves({ t, agent, data, split, write }: { t: Any; agent: boolean; data: PersonPage | undefined; /** Beside the conversation, where the header has the phone already. */ split: boolean; /** On a phone the letter is far below, so it can start from here. */ write?: () => void }) {
  const id = Number(t.person.id), [busy, setBusy] = useState(false), words = useDesk().reply?.text.trim(), mine = t.messages.filter((m: Any) => !m.robot).at(-1)?.direction === 'out';
  const lead = ['new', 'talking', 'quoted'].includes(t.person.stage), offer = data?.proposals.find((x) => x.status === 'draft') ?? data?.proposals.find((x) => x.status === 'sent');
  const call = callOf(data);
  if (t.folder === 'junk') return null;
  const dial = String(t.person.phone ?? '').replace(/(?!^)\+|[^\d+]/g, ''), wa = dial.startsWith('+') ? dial.slice(1) : dial.length === 10 ? `1${dial}` : dial; // WhatsApp wants the country, and most numbers here are American.
  const offered = () => { if (offer) return go(`client/${id}/proposal/${offer.id}`); setBusy(true); writeProposal(id).catch(oops).finally(() => setBusy(false)); };
  return <div className="ib-moves"><AskButton className="ib-main ib-helper" />{write && <button onClick={write}>{words ? 'Your answer' : mine ? 'Follow up' : 'Write a draft'}</button>}
    {lead && (offer || agent) && <button disabled={!data || busy} onClick={offered}>{busy ? 'Writing…' : 'Proposal'}</button>}{lead && <button onClick={() => (call ? go(`client/${id}/call/${call.id}`) : openAdd({ what: 'event', person_id: id, kind: 'call', ...callAt(data?.times, offeredIn(t.messages)) }))}>{call ? 'Open the call' : 'Plan a call'}</button>}{dial.length > 6 && <>{!split && <a href={`tel:${dial}`} aria-label={`Call ${t.person.phone}`}>Call</a>}<a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${t.person.phone}`} title={`WhatsApp ${t.person.phone}`} className={split ? 'ib-wa' : undefined}>{split ? <Chan of="whatsapp" size="s" label={false} /> : 'WhatsApp'}</a></>}</div>;
}

/** Above the answer on a computer, above the newest message elsewhere: what they want, the next step, what is still to find out, and the moves. */
function Card({ t, agent, asks, split, write }: { t: Any; agent: boolean; /** Which message clearly asks for a change. */ asks: (id: string) => void; split: boolean; write: (on: boolean) => void }) {
  const brief = useBrief(t, agent, asks), { data } = useData<PersonPage>(`admin/people/${Number(t.person.id)}`), words = !!useDesk().reply?.text.trim();
  const reply = (draft: boolean) => { write(true); if (draft) requestAnimationFrame(() => getDesk().reply?.write('').catch(oops)); };
  const s = nextStep(t, data, brief.missing, { words, agent, reply });
  return <>
    <Brief brief={brief} />
    <Next s={s} />
    {brief.missing.length > 0 && <p className="ib-missing"><span>Still to find out</span>{brief.missing.join(', ')}</p>}
    <Times t={t} />
    <Moves t={t} agent={agent} data={data} split={split} />
  </>;
}

/** They answered "Suggest a call": one tap puts the time they chose into the calendar. After that "Confirm the call" is the first ready text. */
function Times({ t }: { t: Any }) {
  const id = Number(t.person.id), found = useMemo(() => answered(t.messages), [t.messages]), [busy, setBusy] = useState(false), { data } = useData<PersonPage>(found ? `admin/people/${id}` : null);
  const all = useData<{ events: CalEvent[] }>(found ? `admin/events?from=${dayOf(found.times[0])}&to=${dayOf(found.times.at(-1)!)}` : null).data?.events ?? [];
  if (!found || !data || t.folder === 'junk' || data.events.some((e) => e.kind === 'call' && !e.from && !e.outcome && +new Date(e.starts_at) > Date.now() - 36e5)) return null;
  const say = (x: string) => `${nameDay(dayOf(x))}, ${clock(local(x).min)}`, HALF = 18e5, full = (x: string) => all.find((e) => !e.all_day && !e.from && +new Date(e.starts_at) < +new Date(x) + HALF && +new Date(e.ends_at ?? +new Date(e.starts_at) + HALF) > +new Date(x)), best = found.other ?? found.pick, list = best ? [best, ...found.times.filter((x) => x !== best && !(found.other && dayOf(x) === dayOf(best)))] : found.times;
  const plan = async (x: string) => { setBusy(true); const e = await create<CalEvent>('events', { kind: 'call', person_id: id, title: `Call with ${first(t.person)}`, starts_at: x, ends_at: new Date(+new Date(x) + HALF).toISOString(), visible: true }); if (e) note(`Call with ${first(t.person)}: ${say(x)}. Now confirm it to them`, { undo: () => remove('events', e.id, 'The call is removed') }); setBusy(false); };
  return <div className="ib-times" role="group" aria-label="Plan the call"><p>{best ? <b>They seem to choose {say(best)}.</b> : <b>You offered {found.times.length === 1 ? 'this time' : 'these times'}. Which one did they choose?</b>}</p><div className="ib-moves">{list.map((x) => { const e = full(x); return <button key={x} className={x === best && !e ? 'ib-main' : undefined} disabled={busy || !!e} onClick={() => plan(x)}>{x === best && !e ? 'Plan ' : ''}{say(x)}{e && `, taken: ${e.title}`}</button>; })}<button onClick={() => openAdd({ what: 'event', person_id: id, kind: 'call', ...(best ? { day: dayOf(best), min: local(best).min } : {}) })}>Another time</button></div></div>;
}

interface Version { text: string; used: Any }
/** Short texts for the moments that come back with every client. At most two that fit right now, the others on request, and only while nothing is written yet. */
function Starters({ t, use, lang, write }: { t: Any; use: (text: string) => void; /** What they write in, if it isn't English. */ lang: Tongue | null; write?: () => void }) {
  const { data } = useData<PersonPage>(`admin/people/${Number(t.person.id)}`), [all, setAll] = useState(false), list = data ? letters(data, t.messages, pickedKind(Number(t.person.id))) : [], fit = lang ? [] : list.filter((x) => x.now).slice(0, 2);
  return <>{lang && <div className="ib-tongue"><p>They wrote in <b>{lang}</b>. The ready texts are in English.</p>{write && <button className="ib-next" onClick={write}>Write a draft in {lang}</button>}</div>}<div className="ib-changes" role="group" aria-label="Start with a ready text" style={{ minHeight: 58 }}>{(all ? list : fit).map((x) => <button key={x.key} onClick={() => use(x.text)}>{x.name}</button>)}{data && <button aria-expanded={all} style={{ background: 'none', textDecoration: 'underline', textUnderlineOffset: 4, textDecorationColor: '#9aa3b2' }} onClick={() => setAll(!all)}>{all ? 'Fewer' : fit.length ? 'More' : lang ? 'Ready texts, in English' : 'Ready texts'}</button>}</div></>;
}

/** Somebody without a name is called "Someone on Instagram", which already says where. */
const nameless = (p: Any) => /^Someone on (WhatsApp|Instagram)$/.test(p.name ?? ''), onChat = (p: Any, channel: string) => (nameless(p) ? '' : ` on ${chatName(channel)}`);
/** After 24 hours without a word from them, WhatsApp takes only a sentence that Meta approved before, and Instagram nothing at all from here. Or Alex writes an email. */
function Closed({ t, text, ready, reload, clear }: { t: Any; text: string; ready: Any; reload: () => Promise<void>; /** The text has moved into the email. */ clear: () => void }) {
  const p = t.person, { ask, asked, until, username } = t.chat, on = chatName(t.channel), insta = t.channel === 'instagram', [busy, setBusy] = useState(false), [fail, setFail] = useState(''), [check, setCheck] = useState(false), shown = useRef(0), who = nameless(p) ? 'them' : first(p);
  const run = async (work: () => Promise<unknown>) => { setBusy(true); setFail(''); try { await work(); } catch (e) { setFail((e as Error).message); } setBusy(false); };
  const review = () => { shown.current = Date.now(); setFail(''); setCheck(true); };
  const early = () => Date.now() - shown.current < 500; // As below: a double tap must not skip the check, or close it.
  const send = () => { if (early()) return; run(async () => { try { await api(`admin/threads/${t.id}/send`, { ask: true, seen: seen(t) }); refresh(); } finally { setCheck(false); await reload(); } }); };
  const email = () => run(async () => { const x = await api<{ id: number }>(`admin/people/${p.id}/thread`, { email: true }); if (text.trim()) { clear(); putReply(Number(x.id), text); } else go(String(x.id)); });
  return (
    <div className="ib-shut">
      <p><b>{until ? 'The 24 hours are over.' : 'This chat is closed.'}</b> {on} lets you write{insta ? ' from here' : ' freely'} again as soon as {who === 'them' ? 'they write' : `${who} writes`}.</p>
      {insta && <p className="ib-soft">In the Instagram app itself you can still answer.</p>}
      {asked ? <p className="ib-soft">You asked them to write back on {when(asked)}.</p> : ask && ready[t.channel] === 'on' && <><p className="ib-soft">Until then, only this one can go out:</p><p className="ib-ask">{ask}</p></>}
      {fail && <p className="ib-warn" role="alert">{fail}</p>}
      {check && !asked ? <div className="ib-check" role="group" aria-label="Check before sending"><div><p>Send this to <b>{called(p)}</b>{onChat(p, t.channel)}?</p></div><button className="ib-quiet" disabled={busy} onClick={() => early() || setCheck(false)}>Cancel</button><button className="ib-go" autoFocus disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send now'}</button></div>
        : <div className="ib-moves">{!asked && ask && ready[t.channel] === 'on' && <button className="ib-main" disabled={busy} onClick={review}>Send this on {on}</button>}
        {p.email ? <button disabled={busy} onClick={email}>{text.trim() ? 'Send your text as an email' : 'Write an email'}</button> : <button onClick={() => openAdd({ what: 'client', person: { ...p, id: Number(p.id) } })}>Add their email</button>}
          {insta && username && <a href={atInsta(username)} target="_blank" rel="noreferrer">Open on Instagram</a>}</div>}
    </div>
  );
}
/** How long Alex can still answer a chat. Looks at the clock every half minute. */
function useLeft(chat: Any): { open: boolean; text: string; soon: boolean } {
  const [, tick] = useState(0); useEffect(() => { if (!chat?.until) return; const w = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(w); }, [chat?.until]);
  if (!chat) return { open: true, text: '', soon: false };
  const min = chat.until ? Math.floor((+new Date(chat.until) - Date.now()) / 60_000) : -1, h = Math.floor(min / 60);
  return { open: min >= 0, text: h >= 1 ? `${h} ${h === 1 ? 'hour' : 'hours'} left to answer` : `${Math.max(1, min)} min left to answer`, soon: min < 180 };
}

/** An email of Alex's that can become an example for the assistant. Chats are too short and loose for that. */
const canShow = (t: Any, m: Any) => m.direction === 'out' && !t.chat && !/failed|bounced/.test(m.status) && m.body.split(/\s+/).length >= 8;
/** Copies a text, and says so. */
const copy = (text: string, what: string) => navigator.clipboard.writeText(text).then(() => note(`${what} copied`), () => note(`${what} couldn't be copied. Select it and copy it by hand.`, { bad: true }));
const still = () => {};
/** A file that came with a message: a sound plays here, a kept file opens, one that wasn't kept says why. */
const File = ({ f, chat }: { f: Any; chat: boolean }) => (f.saved && f.sound ? <audio className="ib-sound" controls preload="metadata" src={`/api/admin/files/${f.id}`} aria-label={f.name} />
  : f.saved ? <a className="ib-file" href={`/api/admin/files/${f.id}`}><Icon n="file" s={18} />{f.name} <span>{size(f.size)}</span></a>
  : <span className="ib-file"><Icon n="file" s={18} />{f.name} <span>{!chat ? 'not kept here, see Gmail' : f.coming ? 'on its way' : f.size ? `${size(f.size)}, too large to keep. Ask for it by email` : 'could not be fetched. Ask them to send it again'}</span></span>);

/** One message on the whole screen: all of it with the quoted part folded, its pictures and files, and what can be done with it. Escape, Back or the cross closes it; the arrows go to the message before or after. */
function Reader({ t, id, go, close, reply, make, example }: { t: Any; id: number; go: (id: number) => void; close: () => void; reply?: () => void; make: (m: Any) => void; example: (id: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null), body = useRef<HTMLDivElement>(null), list = t.messages.filter((m: Any) => !m.robot), i = list.findIndex((m: Any) => Number(m.id) === id), m = list[i], chat = !!t.chat;
  useLayoutEffect(() => { const d = ref.current!; d.showModal(); return () => { if (d.open) d.close(); }; }, []);
  useEffect(() => { body.current?.scrollTo(0, 0); ref.current?.querySelector<HTMLElement>('.ib-reader-page h2')?.focus({ preventScroll: true }); }, [id]);
  if (!m) return null;
  const files = t.files.filter((f: Any) => f.message_id === m.id), pics = files.filter((f: Any) => isPicture(f, m)), rest = files.filter((f: Any) => !isPicture(f, m));
  const mine = m.direction === 'out', who = mine ? 'You' : m.from_name || m.from_email || called(t.person), address = mine ? t.person.email : m.from_email || t.person.email;
  return (
    <dialog ref={ref} className="ib-reader" aria-label={mine ? 'Your message' : `Message from ${who}`} onCancel={(e) => { e.preventDefault(); close(); }}>
      <header>
        <button className="ib-icon" onClick={close} aria-label="Close" title="Close (Esc)"><Icon n="x" s={22} /></button>
        <span className="ib-count" aria-live="polite">{i + 1} of {list.length}</span>
        <button className="ib-icon" disabled={i <= 0} onClick={() => go(Number(list[i - 1].id))} aria-label="Older message" title="Older message"><Icon n="left" s={22} /></button>
        <button className="ib-icon" disabled={i >= list.length - 1} onClick={() => go(Number(list[i + 1].id))} aria-label="Newer message" title="Newer message"><Icon n="right" s={22} /></button>
      </header>
      <div ref={body} className="ib-reader-body">
        <article className={`ib-reader-page ib-${m.direction}`}>
          <h2 tabIndex={-1}>{chat ? `${chatName(t.channel)} message` : t.channel === 'site' && !mine ? 'From the form on your site' : subjectOf(m.subject || t.subject)}</h2>
          <div className="ib-reader-who"><b>{who}</b>{address && !chat && <span className="ib-addr">{mine && 'to '}<Mail to={address} /><button className="ib-icon ib-copy" onClick={() => copy(address, 'The address')} aria-label={`Copy ${address}`} title="Copy the address"><Icon n="copy" s={17} /></button></span>}<time dateTime={m.created_at}>{when(m.created_at)}</time>{mine && <State m={m} channel={t.channel} chat={chat} />}</div>
          {m.warning && <p className="ib-warn">{m.warning}</p>}{m.error && m.status !== 'complained' && <p className={m.status === 'late' ? 'ib-soft' : 'ib-warn'}>{m.error}</p>}
          {pics.length > 0 && <div className="ib-reader-pics">{pics.map((f: Any) => <a key={f.id} href={`/api/admin/files/${f.id}`} target="_blank" rel="noreferrer"><img src={`/api/admin/files/${f.id}`} alt={f.name} /></a>)}</div>}
          <div className="ib-reader-text">{m.rich && !mine ? <Rich id={m.id} sized={still} whole /> : (m.body || m.whole) && <Plain text={m.body} whole={m.whole} full marked={mine} />}</div>
          {rest.length > 0 && <div className="ib-reader-files" aria-label="Files">{rest.map((f: Any) => <File key={f.id} f={f} chat={chat} />)}</div>}
        </article>
      </div>
      <footer>
        {reply && <button className="ib-go" onClick={reply}><Icon n="reply" s={20} />Reply</button>}
        <button onClick={() => copy(m.whole || m.body, 'The text')}><Icon n="copy" s={18} />Copy text</button>
        {m.request ? <a href={`#requests/${m.request.id}`}>Request: {m.request.title}</a> : canAsk(t, m) && <button onClick={() => make(m)}>Make it a request</button>}
        {m.sample ? <a href="#assistant">An example for the assistant</a> : canShow(t, m) && <button onClick={() => example(Number(m.id))}>Use as an example</button>}
      </footer>
    </dialog>
  );
}
/** What a line of the assistant would like to remember. */
const offers = (l: Line) => l.offers.flatMap((o, n) => (o.type === 'memory' && o.memory ? [{ ...o.memory, line: l.id, n }] : []));
function Reply({ t, ready, news, clearNews, readNews, sent, reload, open, setOpen, split }: { t: Any; ready: Any; news: boolean; clearNews: () => void; readNews: () => void; sent: () => Promise<void>; reload: () => Promise<void>; /** Folded to one slim bar, or open: a sheet over the conversation on a phone, the lower part of it on a computer. Folding keeps every word. */ open: boolean; setOpen: (on: boolean) => void; /** Beside the conversation, always open, the whole height. */ split: boolean }) {
  const key = boxKey(t.id), desk = undoKey(t.id), person = Number(t.person.id);
  // What Alex typed stays on this device until it is sent. Earlier versions stay until the tab closes.
  const [kept] = useState(() => { try { return JSON.parse(sessionStorage.getItem(desk) ?? '{}'); } catch { return {}; } });
  // The email Alex just picked on Today or a client's page comes before an arrival draft nobody touched, which then waits beside the box with Use it. What Alex typed comes first.
  const [now, setNow] = useState<Version>(() => {
    const mine = localStorage.getItem(key), ask = offered(Number(t.id)), auto = !!t.draft?.used?.auto && (mine === null || mine === t.draft.text);
    const own = ask && auto ? '' : mine ?? t.draft?.text ?? ''; return own.trim() ? { text: own, used: t.draft?.used ?? null } : { text: ask, used: null };
  });
  const stored = useRef<string | null>((() => { try { return localStorage.getItem(key); } catch { return null; } })());
  const [back, setBack] = useState<Version[]>(kept.back ?? []), [fwd, setFwd] = useState<Version[]>(kept.fwd ?? []);
  const [ask, setAsk] = useState(''), [learned, setLearned] = useState<(Memory & { line: number; n: number })[]>([]);
  const [busy, setBusy] = useState<'' | 'write' | 'send'>(''), [check, setCheck] = useState(false), [fail, setFail] = useState('');
  const box = useRef<BoxEl>(null), shown = useRef(0), { text, used } = now, p = t.person, name = called(p), chat = t.chat, left = useLeft(chat), sending = chat ? ready[t.channel] === 'on' : ready.sending, closed = !chat && !!p.mail_bad, [photo, setPhoto] = useState<Photo | null>(null), file = useRef<HTMLInputElement>(null), full = !!(text.trim() || photo);
  const own = t.messages.filter((m: Any) => !m.robot), waiting = own.at(-1)?.direction === 'out', lastIn = chat ? null : own.filter((m: Any) => m.direction === 'in').at(-1), lastFrom = (lastIn?.reply ?? lastIn?.from_email)?.toLowerCase(), other = !!lastFrom && !!p.email && lastFrom !== p.email?.toLowerCase(), lostNow = waiting && /failed|bounced/.test(own.at(-1).status);
  // A text to Alex's Google Voice number, passed on by email (…@txt.voice.google.com): Voice takes email answers only from its own Gmail, so one from here very likely never reaches them.
  const voice = !chat && /@txt\.voice\.google\.com$/i.test(p.email ?? '');

  useEffect(() => { const b = box.current; if (!b) return; const y = scrollY; b.style.height = 'auto'; b.style.height = `${b.scrollHeight + 2}px`; if (scrollY !== y) scrollTo(0, y); }, [text]);
  const put = (v: Version, b = back, f = fwd) => {
    setNow(v); setBack(b); setFwd(f); setCheck(false); offer(Number(t.id), '');
    stored.current = v.text; if (signedOut()) return; try { localStorage.setItem(key, v.text); sessionStorage.setItem(desk, JSON.stringify({ back: b, fwd: f })); } catch { /* a full or blocked storage only costs the safety copy */ }
  };
  // A draft written for a newer message never replaces what Alex typed or changed. An untouched box, or one that still holds the last arrival draft as it came, takes it (Undo brings the old one back); otherwise it waits beside the box.
  // A new draft asked for while the box holds Alex's own words ("Write a follow-up" on the card, or the assistant's Draft with nothing typed there) waits beside the box the same way (`asked`).
  // A draft written on arrival after it is newer, so it takes its place beside the box: an older one asked for never hides it.
  const [ask0, setAsked] = useState<Any>(null), arrived: Any = t.fresh ?? (t.draft?.used?.auto ? t.draft : null), asked = ask0 && !(arrived && Number(arrived.id) > ask0.n) ? ask0 : null;
  const newer: Any = asked ?? arrived, came = useRef<string | null>(t.draft?.used?.auto && !stored.current ? t.draft.text : null);
  // Beside words Alex typed, the new draft is never put in their place at one press (Alex, December 19, 2026): it goes below them, or in their place after a second "Replace".
  const [swap, setSwap] = useState<unknown>(null), [added, setAdded] = useState<unknown>(null);
  const untouched = !text.trim() || text === came.current, offerNew = !!newer && !busy && text.trim() !== newer.text.trim() && !untouched && !(added === newer.id && text.includes(newer.text.trim())); // After Add below it rests while the box holds it; Undo brings the offer back.
  useEffect(() => { if (!newer || busy || text === newer.text || !untouched) return; came.current = newer.text; put({ text: newer.text, used: newer.used }, text.trim() ? [...back, now].slice(-12) : back, []); }, [newer?.id]); // eslint-disable-line
  // Two tabs with the same conversation share one reply. What the other one wrote shows here too, and what was only here comes back with Undo, so the older tab never writes over the newer text.
  const meet = useRef<() => void>(() => {}); meet.current = () => {
    let there: string | null; try { there = localStorage.getItem(key); } catch { return; } if ((there ?? '') === (stored.current ?? '') || busy) return;
    const mine = now.text.trim() && now.text !== there && now.text !== stored.current, b = mine ? [...back, now].slice(-12) : back, kept = stored.current !== null; stored.current = there; if (now.text === (there ?? '')) return;
    setNow({ text: there ?? '', used: null }); setBack(b); setCheck(false); if (!signedOut()) try { sessionStorage.setItem(desk, JSON.stringify({ back: b, fwd })); } catch { /* as above */ }
    if (mine && kept) note('This reply was changed in another tab. Undo brings back what stood here.'); else if (there === null) reload();
  };
  useEffect(() => { const look = () => { meet.current(); }, told = (e: StorageEvent) => { if (e.key === key) look(); }, back = () => { if (!document.hidden) look(); }; addEventListener('storage', told); document.addEventListener('visibilitychange', back); return () => { removeEventListener('storage', told); document.removeEventListener('visibilitychange', back); }; }, [key]);
  // `typed` is what Alex told the assistant in their own words; the quick buttons are not worth keeping.
  const write = async (how: string, typed = false) => {
    setBusy('write'); setFail(''); setCheck(false);
    // A draft from scratch, with no words of what to change, never takes the place of what Alex typed: it is offered beside the box, with "Add below" and "Use it instead" (Alex, December 19, 2026).
    const keepMine = !how && !untouched;
    try { const d = await api(`admin/threads/${t.id}/draft`, { ask: how, text, typed }); if (keepMine) setAsked({ id: `asked-${d.id}`, n: Number(d.id), text: d.text, used: d.used }); else put({ text: d.text, used: d.used }, text.trim() ? [...back, now].slice(-12) : back, []); setAsk(''); if (d.talk) { addTalk(person, d.talk); setLearned(offers(d.talk[1])); refresh(); } } catch (e) { setFail((e as Error).message); }
    setBusy('');
  };
  // This client's assistant sees and changes the reply from its panel. While that is open beside the page, it is the only place to talk to it.
  const beside = useBeside(), live = useRef({ write, put: (_: string) => {} });
  live.current = { write, put: (x) => { setOpen(true); put({ text: x, used: null }, text.trim() ? [...back, now].slice(-12) : back, []); } };
  useEffect(() => { setDesk({ reply: { thread: Number(t.id), text, busy: !!busy, write: (how) => live.current.write(how, !!how), put: (x) => live.current.put(x) } }); }, [t.id, text, busy]);
  useEffect(() => () => { if (getDesk().reply?.thread === Number(t.id)) setDesk({ reply: null }); }, [t.id]);
  const phone = useMedia(PHONE), format = useFormat(box, { channel: t.channel, who: nameless(p) ? 'they' : name.split(' ')[0], off: busy === 'write' || busy === 'send' });
  const question = () => { const q = ask.trim(); setAsk(''); if (q) askHelper(q); else setDesk({ open: true }); };
  const review = () => { if (!full || busy || !sending || closed) return; shown.current = Date.now(); setFail(''); setCheck(true); };
  const send = async () => {
    if (busy || Date.now() - shown.current < 500) return; // A double tap on Send must not skip the check.
    setBusy('send'); setFail('');
    try {
      const r = await api(`admin/threads/${t.id}/send`, { text, later: true, seen: seen(t), ...(photo ? { photo: { data: photo.data } } : {}) }); setPhoto(null);
      offer(Number(t.id), ''); setNow({ text: '', used: null }); setBack([]); setFwd([]); setLearned([]); setAsked(null); setOpen(false); refresh();
      clearNews(); stored.current = null; localStorage.removeItem(key); sessionStorage.removeItem(desk);
      await sent();
      // What Alex changed is kept as it went out (server/taught.ts), and the assistant's own lessons from it are saved by themselves, without a question (agent.ts learn). Nobody waits for that.
      if (typeof r.learn === 'number') api(`admin/threads/${t.id}/learn`, { text, draft: r.learn }).catch(() => {});
    } catch (e) { setFail((e as Error).message); await reload(); }
    setCheck(false); setBusy('');
  };
  // Enter on a question asks it, so a question never changes the text.
  const submit = (e: FormEvent) => { e.preventDefault(); if (busy || !ready.agent) return; if (isTalk(ask)) question(); else if (ask.trim() || !text.trim()) write(ask.trim(), !!ask.trim()); };
  const keys = (e: KeyboardEvent) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); review(); } };
  // The address can be corrected from here, and then this page has to know.
  const address = useData<PersonPage>(!chat && (lostNow || other || closed) ? `admin/people/${person}` : null).data?.person.email;
  useEffect(() => { if (address && address !== p.email) reload(); }, [address]); // eslint-disable-line
  // What the assistant wrote as soon as they wrote. It stays marked until Alex changes a word.
  const drafty = !busy && !!text.trim() && text === t.draft?.text && !waiting;
  const lost = lostNow ? own.at(-1) : null, off = !ready.agent || !!busy, gap = text.match(/\[[^\]\n]{2,}\]|\bXX+\b/)?.[0], notes: string[] = text ? used?.ask ?? [] : [];
  const lang = useMemo(() => foreign(t.messages), [t.messages]), english = !!lang && busy !== 'write' && tongue(text) === 'English', into = (how = '') => write(`${how}Write it in ${lang}, the language they wrote in.`);
  const aside = useAsideOpen() && !!ready.agent; // The assistant under the box (Aside.tsx): while it is open, its box takes the place of the one-line question.
  const pickPhoto = async (f?: File) => { if (f) try { setFail(''); setPhoto(await photoOf(f)); } catch (e) { setFail((e as Error).message); } };
  // Folded: one slim bar that says what waits in it. Open on a phone: a sheet over the whole conversation, with its own way back down.
  const first = nameless(p) ? 'them' : name.split(' ')[0], shut = !left.open && !busy;
  const fold = () => { setOpen(false); requestAnimationFrame(() => document.querySelector<HTMLElement>('.ib-compose-bar')?.focus({ preventScroll: true })); };
  const slim = !open && <button type="button" className="ib-compose-bar" aria-expanded="false" onClick={() => { setOpen(true); requestAnimationFrame(() => (phone ? document.querySelector<HTMLElement>('.ib-compose-shut') : box.current)?.focus()); }}>
    <Icon n="reply" s={20} /><b>Reply</b>{busy === 'write' ? <span className="ib-soft">Writing…</span> : shut ? <span className="ib-soft">The {chatName(t.channel)} chat is closed for now</span> : drafty ? <em className="ib-drafty">Draft ready</em> : text.trim() ? <em className="ib-drafty ib-mine">Your answer</em> : null}
    <span className="ib-peek">{shut ? '' : flat(text).replace(/\s+/g, ' ')}</span><Icon n="lift" s={20} /></button>;
  // With nothing in it yet, the assistant can start from the bar: the sheet opens and the draft comes into it.
  const bar = !open && <div className="ib-compose-row">{slim}{!text.trim() && !busy && !shut && ready.agent && t.folder !== 'junk' && <button type="button" className="ib-compose-draft" onClick={() => { setOpen(true); write(''); }}><Icon n="assistant" s={18} />{waiting ? 'Write a follow-up' : 'Write a draft'}</button>}</div>;
  const top = open && <div className="ib-compose-top"><button type="button" className="ib-compose-shut" onClick={fold} aria-label="Hide the reply" title="Hide the reply, keep the words"><Icon n="down" s={24} /></button><b>{shut ? `Write to ${first}` : `Reply to ${first}`}</b></div>;
  if (shut) return <div className={`ib-reply${open ? ' ib-open' : ' ib-folded'}`}>{top}{bar}<Closed t={t} text={text} ready={ready} reload={reload} clear={() => { stored.current = null; localStorage.removeItem(key); sessionStorage.removeItem(desk); setNow({ text: '', used: null }); setBack([]); setFwd([]); }} /></div>;
  return (
    <div className={`ib-reply${open ? ' ib-open' : ' ib-folded'}`}>
      {top}
      {/* What Alex just told it to remember: a small card over the answer that takes no room, with a cross. */}
      {learned.length > 0 && !beside && <div className="ib-learned" role="status">{learned.map((l) => <Remember key={`${l.line}-${l.n}`} line={l.line} n={l.n} memory={l} person={person} changed={(x: Line) => { const o = x.offers[l.n]; setLearned((all) => all.flatMap((y) => (y !== l ? [y] : o.type === 'memory' && o.memory && o.memory.status !== 'off' ? [{ ...o.memory, line: l.line, n: l.n }] : []))); }} />)}<button type="button" className="ib-icon ib-learned-x" onClick={() => setLearned([])} aria-label="Close" title="Close"><Icon n="x" s={18} /></button></div>}
      {bar}
      {lost && chat && <p>Your last message didn't reach them.{!text && lost.body && <> <button className="ib-link" onClick={() => put({ text: lost.body, used: null })}>Use its text again</button></>}</p>}
      {closed && <div className="ib-shut"><Shut p={p} link="ib-next" done={reload} /></div>}
      {lost && !chat && !closed && <p>Your last email didn't reach them. <button className="ib-link" onClick={() => openAdd({ what: 'client', person: { ...p, id: person } })}>Correct the address</button>{p.phone && <> or call <a href={`tel:${p.phone}`}>{shownPhone(p.phone)}</a></>}.{!text && <> <button className="ib-link" onClick={() => put({ text: lost.body, used: null })}>Use its text again</button></>}</p>}
      {notes.length > 0 && <ul className="ib-notes" aria-label="Check before sending">{notes.map((a) => <li key={a}>{a}</li>)}</ul>}
      {offerNew && <p className="ib-fresh" role="status">{swap === newer.id
        ? <>Replace what you wrote? <button className="ib-link" onClick={() => { setSwap(null); came.current = newer.text; put({ text: newer.text, used: newer.used }, [...back, now].slice(-12), []); }}>Replace</button> <button className="ib-link" onClick={() => setSwap(null)}>Keep mine</button></>
        : <>New draft for the latest message. <button className="ib-link" onClick={() => { setAdded(newer.id); put({ text: `${text.trimEnd()}\n\n${newer.text.trim()}`, used }, [...back, now].slice(-12), []); }}>Add below</button> <button className="ib-link" onClick={() => setSwap(newer.id)}>Use it instead</button></>}</p>}
      {voice && <p className="ib-warn ib-voice" role="note">This came in as a text to your (570) number. Answer it in the Google Voice app; a reply from here won't reach them.</p>}
      <div className={`ib-letter${busy === 'write' ? ` ib-writing${text.trim() ? '' : ' ib-blank'}` : ''}`}>
        <div className="ib-to"><p>To <b>{name}</b>{chat ? <span className="ib-on">{onChat(p, t.channel)}</span> : p.email && <span><Mail to={p.email} /></span>}</p>{drafty && <em className="ib-drafty">Draft, not sent</em>}{chat && busy !== 'write' && <span className={left.soon ? 'ib-soon' : ''}>{left.text}</span>}<span role="status">{busy === 'write' ? 'Writing…' : ''}</span>
          {!busy && back.length > 0 && <button className="ib-link" onClick={() => put(back.at(-1)!, back.slice(0, -1), [...fwd, now])}>Undo</button>}{!busy && fwd.length > 0 && <button className="ib-link" onClick={() => put(fwd.at(-1)!, [...back, now], fwd.slice(0, -1))}>Redo</button>}</div>
        {/* The box shows its formatting as it looks (RichBox.tsx); its value is the same markup as before. */}
        <RichBox data-saves="" ref={box} format={format} value={text} readOnly={busy === 'write' || busy === 'send'} onChange={(v) => put({ text: v, used })} onKeyDown={keys} placeholder={busy === 'write' ? '' : `Write to ${nameless(p) ? 'them' : name.split(' ')[0]}`} aria-label="Your reply" rows={phone ? 1 : 3} />
        {photo && <div className="ib-photo"><img src={photo.url} alt="The photo you send" />{!check && <button className="ib-link" onClick={() => setPhoto(null)}>Remove the photo</button>}</div>}
        {text.trim() && !check && <div className="ib-changes" role="group" aria-label="Change the text">{CHANGES.map(([l, how]) => <button key={l} disabled={off} onClick={() => write(how)}>{l}</button>)}</div>}
        {chat && <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />}
        {!chat && !text.trim() && !busy && t.folder !== 'junk' && <Starters t={t} lang={lang} write={ready.agent ? () => into() : undefined} use={(x) => { put({ text: x, used: null }, [...back, now].slice(-12), []); requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(0, 0); }); }} />}
      </div>
      {/* The assistant under the reply box (Aside.tsx). Its suggestions come in only through put, so Undo above the box brings back what stood there. */}
      {/* With the client's assistant beside the page (Helper.tsx), it is the one to talk to, and it changes this box (desk.ts `reply`). Under the box only when it isn't. */}
      {ready.agent && !beside && <Aside thread={Number(t.id)} name={nameless(p) ? '' : name} text={text} busy={!!busy} put={(v) => { const was = now; put({ text: v.text, used: v.used }, text.trim() ? [...back, now].slice(-12) : back, []); return was; }} />}
      {fail && <p className="ib-warn" role="alert">{fail}</p>}
      {news && !check && <p className="ib-warn" role="status">They wrote again. <button className="ib-link" onClick={readNews}>Read it</button></p>}
      {english && <div className="ib-tongue" role="status"><p>They wrote in <b>{lang}</b>, and this is in English.</p>{ready.agent && <button className="ib-next" disabled={!!busy} onClick={() => into('Keep everything it says. ')}>Write it in {lang}</button>}</div>}
      {check ? (
        <div className="ib-check" role="group" aria-label="Check before sending" onKeyDown={(e) => { if (e.key === 'Escape' && !busy) { setCheck(false); box.current?.focus(); } }}>
          <div><p>Send this to <b>{name}</b>{chat ? onChat(p, t.channel) : p.email && <> at <b><Mail to={p.email} /></b></>}?</p>
            {news && <p className="ib-warn">They wrote again while you were writing. Read that first.</p>}
            {other && <p className="ib-warn">{lastIn.reply ? `They ask for answers at ${lastFrom}` : `Their last email came from ${lastFrom}`}, but this goes to {p.email}. <button className="ib-link" onClick={() => openAdd({ what: 'client', person: { ...p, id: person } })}>Change the address</button></p>}
            {english && <p className="ib-warn">This is in English, and they wrote in {lang}.</p>}
            {voice && <p className="ib-warn">This was a text to your Google Voice number. An email from here very likely won't reach them: answer in the Google Voice app.</p>}
            {gap && <p className="ib-warn">There is still a gap to fill in: {gap}</p>}
            {notes.length > 0 && <p className="ib-soft">The assistant left you {notes.length === 1 ? 'a note' : `${notes.length} notes`} above.</p>}</div>
          <button className="ib-quiet" disabled={!!busy} onClick={() => { setCheck(false); box.current?.focus(); }}>Keep editing</button><button className={voice ? 'ib-quiet' : 'ib-go'} autoFocus={!voice} disabled={!!busy} onClick={send}>{busy === 'send' ? 'Sending…' : voice ? 'Send the email anyway' : 'Send now'}</button>
        </div>
      ) : <>
        <div className="ib-bar">{!split && <button type="button" className="ib-hide" onClick={fold} aria-label="Hide the reply" title="Hide the reply, keep the words"><Icon n="down" s={20} /></button>}{chat && !photo && !busy && <button type="button" className="ib-pick" aria-label="Add a photo" title="Add a photo" onClick={() => file.current?.click()}><Icon n="photo" s={22} /></button>}{beside || aside ? <span className="ib-alone" /> : <form onSubmit={submit}><input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder={text.trim() ? 'Ask, or say what to change' : 'Ask, or say what to write'} aria-label="Ask the assistant a question, or say what to write or change" disabled={!ready.agent} /><Mic key={t.id} disabled={!ready.agent} />
          {text.trim() && <button type="button" disabled={off || !ask.trim()} onClick={() => write(ask.trim(), true)}>Change</button>}<button type="button" disabled={off} onClick={question}>Ask</button></form>}
          {/* One main button: first the assistant writes, then Alex sends. */}
          {full || !ready.agent ? <button className="ib-go" onClick={review} disabled={!full || !!busy || !sending || closed}>Send</button>
            : <button className={waiting && !ask.trim() ? 'ib-next' : 'ib-go'} disabled={off} onClick={() => write(ask.trim(), !!ask.trim())}>{busy === 'write' ? 'Writing…' : ask.trim() ? 'Write it' : waiting ? 'Write a follow-up' : 'Write a draft'}</button>}</div>
      </>}
      {(!ready.agent || !sending) && <p className="ib-soft">{!sending && (chat ? `${chatName(t.channel)} isn't connected. ` : 'Sending needs the Resend key. ')}{!ready.agent && 'The assistant needs the OpenAI key.'}</p>}
    </div>
  );
}

/** While the reader lies over the conversation, Back (the browser's, Android's, Safari's swipe) closes it first. */
function useBack(on: boolean, close: () => void) {
  const shut = useRef(close); shut.current = close;
  useEffect(() => {
    if (!on) return;
    const key = `r${Date.now()}`; let gone = false;
    history.pushState({ ...(history.state ?? {}), ibOver: key }, '');
    const pop = () => { if (history.state?.ibOver !== key) { gone = true; shut.current(); } };
    addEventListener('popstate', pop);
    return () => { removeEventListener('popstate', pop); if (!gone && history.state?.ibOver === key) history.back(); };
  }, [on]);
}
/** The app from the Home Screen has no Back of its own: a finger from the left edge pulls the conversation aside, and past a third of the way it goes back to the list. Safari and Android do this themselves. */
const APP = (navigator as Any).standalone === true;
const SIZE = 'gerz.reply.size';
/** From this width of the conversation, the answer stands beside the messages (Alex, December 19, 2026). */
const SPLIT = 900;
function useSwipe(el: React.RefObject<HTMLElement>, back: () => void, on: boolean) {
  const leave = useRef(back); leave.current = back;
  useEffect(() => {
    const e = el.current; if (!e || !on || !APP) return;
    let x0 = 0, y0 = 0, dx = 0, track = false, going = false; const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const start = (v: TouchEvent) => { const f = v.touches[0]; track = v.touches.length === 1 && f.clientX < 24; going = false; dx = 0; x0 = f.clientX; y0 = f.clientY; };
    const move = (v: TouchEvent) => {
      if (!track) return; const f = v.touches[0], dy = f.clientY - y0; dx = f.clientX - x0;
      if (!going) { if (Math.abs(dy) > 10 && Math.abs(dy) > dx) { track = false; return; } if (dx < 10) return; going = true; e.closest('.ib')?.classList.add('ib-peek'); }
      v.preventDefault(); e.style.transition = 'none'; e.style.transform = `translateX(${Math.max(0, dx)}px)`;
    };
    const end = () => {
      if (!going) { track = false; return; } track = going = false; const far = dx > Math.min(130, innerWidth / 3), ms = calm.matches ? 0 : 180;
      e.style.transition = ms ? `transform ${ms}ms ease-out` : ''; e.style.transform = far ? 'translateX(100%)' : '';
      setTimeout(() => { e.style.transition = ''; if (far) leave.current(); else e.closest('.ib')?.classList.remove('ib-peek'); }, ms);
    };
    e.addEventListener('touchstart', start, { passive: true }); e.addEventListener('touchmove', move, { passive: false }); e.addEventListener('touchend', end); e.addEventListener('touchcancel', end);
    return () => { e.removeEventListener('touchstart', start); e.removeEventListener('touchmove', move); e.removeEventListener('touchend', end); e.removeEventListener('touchcancel', end); e.closest('.ib')?.classList.remove('ib-peek'); };
  }, [el, on]);
}

export default function Thread({ id, back, changed, sent, ready, stamp }: { id: number; back: () => void; changed: () => void; sent: (who: string) => void; ready: Any; stamp?: string; /** Before December 19, 2026: room for the client's details beside the conversation. The conversation now measures its own room (`split`). */ wide?: boolean }) {
  const [t, setT] = useState<Any>(null), [fail, setFail] = useState(''), [news, setNews] = useState(false), [asks, setAsks] = useState(''), [example, setExample] = useState(0), [details, setDetails] = useState(false);
  // The reply starts folded, so the messages have the screen. It opens by itself only for a text that was chosen elsewhere for it, and stays open until the tab closes.
  const [writing, setWriting] = useState(() => !!offered(id) || composing(id)), write = useCallback((on: boolean) => { setWriting(on); composing(id, on); }, [id]);
  const [reading, setReading] = useState(0), [far, setFar] = useState(false), [tuck, setTuck] = useState(false);
  // On a computer the open reply can be pulled higher or lower at its top edge; the height is kept on this device. A double click gives back the usual one.
  const [size, setSize] = useState(() => { try { return Number(localStorage.getItem(SIZE)) || 0; } catch { return 0; } }), talk = useRef<HTMLDivElement>(null);
  const keep = (n: number) => { setSize(n); try { if (n) localStorage.setItem(SIZE, String(n)); else localStorage.removeItem(SIZE); } catch { /* private mode */ } };
  const grip = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = talk.current, r = box?.querySelector<HTMLElement>('.ib-reply'); if (!box || !r || e.button) return; e.preventDefault();
    const y0 = e.clientY, h0 = r.offsetHeight, most = box.clientHeight * 0.88, g = e.currentTarget; g.setPointerCapture(e.pointerId); let h = h0;
    const move = (v: PointerEvent) => { h = Math.round(Math.min(most, Math.max(150, h0 - (v.clientY - y0)))); box.style.setProperty('--ib-reply-h', `${h}px`); box.classList.add('ib-sized'); };
    const up = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); if (h !== h0) keep(h); };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  };
  const nudge = (e: React.KeyboardEvent) => { const r = talk.current?.querySelector<HTMLElement>('.ib-reply'), most = (talk.current?.clientHeight ?? 0) * 0.88; if (!r || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault(); keep(Math.round(Math.min(most, Math.max(150, r.offsetHeight + (e.key === 'ArrowUp' ? 40 : -40))))); };
  const phone = useMedia(PHONE), narrow = useMedia('(max-width:429px)'), top = useRef<HTMLDivElement>(null), last = useRef<HTMLElement>(null), pinned = useRef(true), newest = useRef<string | null>(null);
  const room = useRef<HTMLElement>(null), mails = useRef<HTMLDivElement>(null), unseen = useRef<number | null>(null);
  // With room for both (Alex, December 19, 2026): the conversation is a full column on the left, and the answer being worked on a full column on the right, each scrolling on its own.
  // Measured on the conversation itself, so the client's assistant beside or over the page, and the list, are already taken off. Below that, the answer waits folded under the messages as before.
  const [split, setSplit] = useState(false);
  useLayoutEffect(() => { const e = room.current; if (!e) return; const fit = () => setSplit(e.clientWidth >= SPLIT && innerHeight > 500 && !matchMedia(PHONE).matches); fit(); const w = new ResizeObserver(fit); w.observe(e); return () => w.disconnect(); }, [!!t]); // eslint-disable-line
  // Beside the conversation the answer is always open. When the room gets smaller (the assistant's panel opens over the page), it stays open under the messages.
  useEffect(() => { if (split && !writing) write(true); }, [split]); // eslint-disable-line
  // Opens at the end, as a chat does. A newest email that is taller than the window is read from its start, with the summary above it.
  const show = useCallback(() => { const l = last.current, box = l?.closest<HTMLElement>('.ib-mails'); if (!pinned.current || !l || !box) return; const tall = !box.closest('.ib-is-chat') && l.offsetHeight + (top.current?.offsetHeight ?? 0) > box.clientHeight * 0.8; if (!tall) box.scrollTop = box.scrollHeight; else if (l.matches('.ib-mail ~ .ib-mail')) (top.current ?? l).scrollIntoView({ block: 'start' }); }, []);
  const load = useCallback(() => api(`admin/threads/${id}`).then((x) => {
    const n = String(x.messages.filter((m: Any) => m.direction === 'in').at(-1)?.id ?? '');
    if (newest.current !== null && n !== newest.current) setNews(true);
    // What was new when it opened: from the first message of theirs after Alex's last one. It stays marked while the conversation is open.
    if (unseen.current === null) { const real = x.messages.filter((m: Any) => !m.robot); let i = real.length; while (i > 0 && real[i - 1].direction !== 'out') i--; const f = x.unread ? real.slice(i).find((m: Any) => m.direction === 'in') : null; unseen.current = f && real.indexOf(f) > 0 ? Number(f.id) : 0; }
    newest.current = n; setT(x); setFail(''); changed();
  }, (e) => setFail(e.message)), [id]); // eslint-disable-line
  useEffect(() => { load(); }, [load]);
  // Opens at the start of the newest email and stays there while pictures load, until Alex scrolls.
  const here = !!t, count = t?.messages.length;
  useEffect(() => { if (!here) return; show(); const stop = () => { pinned.current = false; }, w = setTimeout(stop, 3000), on = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const; on.forEach((e) => addEventListener(e, stop, { passive: true })); return () => { clearTimeout(w); on.forEach((e) => removeEventListener(e, stop)); }; }, [here, count, show]);
  // The summary, pictures and the answer box take their size a moment later: until Alex scrolls, the end stays in view.
  useEffect(() => { const box = here ? document.querySelector<HTMLElement>('.ib-mails') : null; if (!box) return; const w = new ResizeObserver(() => show()); w.observe(box); [...box.children].forEach((c) => w.observe(c)); return () => w.disconnect(); }, [here, count, show]);
  // Far from the end, a button goes back to the newest message. On a phone, reading on hides the strip under the header, and going back up brings it back.
  useEffect(() => {
    const b = mails.current; if (!b) return; let y = b.scrollTop, way = 0, calm = 0, tucked = false;
    const on = () => {
      const at = b.scrollTop; setFar(b.scrollHeight - at - b.clientHeight > Math.max(320, b.clientHeight * 0.7));
      const d = at - y; y = at; if (!phone || pinned.current || Date.now() < calm) { way = 0; return; }
      way = d * way > 0 || !way ? way + d : d;
      const now = at < 8 ? false : way > 40 ? true : way < -40 ? false : tucked;
      if (now !== tucked) { tucked = now; way = 0; calm = Date.now() + 350; setTuck(now); }
    };
    on(); b.addEventListener('scroll', on, { passive: true }); return () => b.removeEventListener('scroll', on);
  }, [here, phone]);
  const smooth = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  const jump = () => { const b = mails.current, l = last.current; setNews(false); if (!b) return; if (l && l.offsetHeight > b.clientHeight * 0.8) l.scrollIntoView({ block: 'start', behavior: smooth() }); else b.scrollTo({ top: b.scrollHeight, behavior: smooth() }); };
  // Opened from another page, the focus stands on "Inbox" until the conversation is there.
  useEffect(() => { const h = document.querySelector<HTMLElement>('.ib-thread h2'); if (here && h && document.activeElement?.matches('h1')) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }, [here]);
  // Something new came in, according to the list.
  useEffect(() => { if (t && stamp && stamp !== t.last_at) load(); }, [stamp]); // eslint-disable-line
  // An email that just left: look again until it has arrived.
  useEffect(() => {
    const m = t?.messages.filter((x: Any) => x.direction === 'out' && /^(sent|sending)$/.test(x.status)).at(-1); if (!m || age(m.created_at) > 15) return;
    // Not while the page is hidden: what came in meanwhile would count as read.
    const look = () => { if (document.hidden) document.addEventListener('visibilitychange', look, { once: true }); else load(); }, w = setTimeout(look, age(m.created_at) < 0.5 ? 4000 : 20_000); return () => { clearTimeout(w); document.removeEventListener('visibilitychange', look); };
  }, [t, load]);
  // A photo or a voice note comes a moment after its message.
  const coming = t?.files.some((f: Any) => f.coming && age(t.messages.find((m: Any) => m.id === f.message_id)?.created_at) < 15);
  useEffect(() => { if (!coming) return; const w = setTimeout(load, 4000); return () => clearTimeout(w); }, [coming, t, load]);
  useBack(reading > 0, () => setReading(0));
  useSwipe(room, back, phone && !reading && !writing);
  // On a phone the open reply is a sheet over everything. What lies under it can't take the focus or be read out (inert): Shift+Tab from the sheet reached hidden buttons behind it (QA sweep 2).
  // Notes (their Undo) and dialogs (the assistant's sheet, a question) stay as they are.
  useEffect(() => {
    if (!phone || split || !writing) return;
    const sheet = room.current?.querySelector('.ib-reply.ib-open'), off: Element[] = [];
    for (let el = sheet ?? null; el && el !== document.body; el = el.parentElement)
      for (const s of Array.from(el.parentElement?.children ?? [])) if (s !== el && !s.hasAttribute('inert') && !s.matches('.notes, dialog, script, style')) { s.setAttribute('inert', ''); off.push(s); }
    return () => off.forEach((s) => s.removeAttribute('inert'));
  }, [phone, split, writing]);
  // Unrelated is the folder 'junk', with a kind (server/sort.ts). Undo puts it back as it was, kind and all.
  const move = (folder: string, kind?: Kind) => { const was = t!.folder, wasKind = t!.kind && t!.kind !== 'inbox' ? t!.kind : 'spam'; return api(`admin/threads/${id}`, { folder, ...(kind ? { kind } : {}), seen: seen(t) }).then(() => { changed(); back(); note(folder === 'inbox' ? 'Back in the inbox' : folder === 'junk' ? `Moved to Unrelated: ${KIND_NAMES[kind ?? 'spam']}` : 'Moved to Done', { undo: () => void api(`admin/threads/${id}`, { folder: was, ...(was === 'junk' ? { kind: wasKind } : {}) }).then(changed, oops) }); }, async (e) => { if (e.status === 409) await load(); setFail(e.message); }); };
  if (!t) return <section className="ib-thread"><header><button className="ib-link ib-back" onClick={back}>Back</button><h2 className="hush">Conversation</h2><p className={fail ? 'ib-warn' : 'ib-soft'} role="status">{fail || 'Opening…'}</p></header></section>;
  const make = (m: Any) => openAdd({ what: 'request', wish: { id: Number(m.id), text: m.body, who: first(t.person), projects: t.projects, pictures: t.pictures.filter((x: Any) => x.message_id === m.id), done: load,
    doubt: m.warning ? "This sender couldn't be verified. Make sure it is really from them." : m.from_email && m.from_email.toLowerCase() !== t.person.email?.toLowerCase() ? `This came from ${m.from_email}, not from ${t.person.email}.` : '' } });
  // Only under Alex's newest email, so the conversation isn't lined with it; any email can still become one from the reader.
  const mineLast = t.messages.filter((m: Any) => !m.robot && m.direction === 'out').at(-1);
  const real = t.messages.filter((m: Any) => !m.robot).at(-1), card = <Card t={t} agent={ready.agent} asks={setAsks} split={split} write={write} />, person = <Person key={t.person.id} t={t} wide={split} changed={load} />, subject = subjectOf(t.subject);
  const reply = <Reply t={t} ready={ready} news={news} clearNews={() => setNews(false)} readNews={() => { if (phone) write(false); jump(); }} reload={async () => { pinned.current = true; await load(); }} sent={async () => { pinned.current = true; sent(first(t.person)); await load(); }} open={writing || split} setOpen={write} split={split} />;
  const chat = !!t.chat, others = ((t.channels ?? []) as { channel: string; thread: number }[]).filter((c, i, all) => c.channel !== t.channel && all.findIndex((x) => x.channel === c.channel) === i); // The newest conversation of each other channel.
  const p = t.person, number = p.phone || (t.chat?.phone ? `+${String(t.chat.phone).replace(/^\++/, '')}` : ''), dial = String(number).replace(/(?!^)\+|[^\d+]/g, ''), them = nameless(p) ? 'them' : first(p);
  const more: Item[] = [
    ...(phone ? [{ v: 'assistant', label: 'Assistant', hint: 'Ask it anything about your clients', icon: 'assistant' }] : []),
    ...(dial.length > 6 && narrow ? [{ v: 'call', label: `Call ${shownPhone(number)}`, icon: 'phone' }] : []),
    ...(p.email ? [{ v: 'email', label: 'Copy their email', hint: p.email, icon: 'copy' }] : []),
    ...(dial.length > 6 ? [{ v: 'phone', label: 'Copy their number', hint: shownPhone(number), icon: 'copy' }] : []),
    { v: 'unread', label: 'Mark as unread', hint: 'Back to the list, with the dot', icon: 'mail' },
    { v: 'client', label: 'Open profile', hint: `Everything about ${them}`, icon: 'clients' },
    ...others.map((c) => ({ v: `#${c.thread}`, label: `Their ${CHAN[c.channel] ?? 'email'} conversation`, icon: 'chat' })),
  ];
  const pick = (v: string) => {
    if (v === 'assistant') setDesk({ open: true }); else if (v === 'call') location.href = `tel:${dial}`; else if (v === 'email') copy(p.email, 'Their email'); else if (v === 'phone') copy(shownPhone(number), 'Their number');
    else if (v === 'unread') api(`admin/threads/${id}`, { unread: true }).then(() => { changed(); back(); note('Marked as unread'); }, oops); else if (v === 'client') go(`client/${p.id}`); else if (v.startsWith('#')) location.hash = v;
  };
  return (
    <section ref={room} className={`ib-thread${chat ? ' ib-is-chat' : ''}${tuck ? ' ib-tucked' : ''}${writing || split ? ' ib-writes' : ''}${split ? ' ib-is-split' : ''}`}>
      <header><button className="ib-back" onClick={back} aria-label="Back"><Icon n="left" s={22} /></button>
        <div className="ib-head"><h2><a className="ib-name" href={`#client/${p.id}`} title={`Everything about ${them}`}>{called(t.person)}</a></h2>
          <p><Chan of={t.channel} size="s" /><span>{chat ? `${chatName(t.channel)}${t.chat.username ? ` · @${t.chat.username}` : t.person.phone || t.chat.phone ? ` · ${t.person.phone || `+${String(t.chat.phone).replace(/^\++/, '')}`}` : ''}` : t.channel === 'site' ? 'The form on your site' : subject}</span>{others.map((c) => <a key={c.thread} href={`#${c.thread}`} className="ib-also" aria-label={`Their ${CHAN[c.channel] ?? 'email'} conversation`} title={`Open their ${CHAN[c.channel] ?? 'email'} conversation`}><Chan of={c.channel} size="s" label={false} /></a>)}</p></div>
        <div className="ib-tools"><a className="ib-profile" href={`#client/${p.id}`} title={`Everything about ${them}`}><Icon n="clients" s={20} /><span>Open profile</span></a>{dial.length > 6 && <a className="ib-call" href={`tel:${dial}`} aria-label={`Call ${shownPhone(number)}`} title={`Call ${shownPhone(number)}`}><Icon n="phone" s={20} /></a>}{t.folder === 'inbox' ? <button onClick={() => move('done')} title="Move to Done: nothing more to answer here">Mark done</button> : <button onClick={() => move('inbox')}>{t.folder === 'junk' ? <><span className="ib-wide">Not unrelated</span><span className="ib-narrow">To inbox</span></> : 'To inbox'}</button>}
          <Menu className="ib-junk" label={t.folder === 'junk' ? `Unrelated: ${KIND_NAMES[(t.kind && t.kind !== 'inbox' ? t.kind : 'spam') as Kind]}. Move to another kind` : 'Move to Unrelated'} items={KINDS.filter((k) => t.folder !== 'junk' || k !== (t.kind && t.kind !== 'inbox' ? t.kind : 'spam')).map((k) => ({ v: k, label: KIND_NAMES[k], hint: KIND_HINTS[k] }))} choose={(k) => move('junk', k as Kind)}><Icon n="trash" s={20} /><span>{t.folder === 'junk' ? KIND_NAMES[(t.kind && t.kind !== 'inbox' ? t.kind : 'spam') as Kind] : 'Unrelated'}</span><Icon n="down" s={16} /></Menu>
          <Menu className="ib-more-menu" label="More" items={more} choose={pick}><Icon n="more" s={20} /></Menu></div></header>
      {fail && <p className="ib-warn ib-slip" role="alert">{fail}</p>}
      {t.folder === 'junk' && t.moved_by === 'assistant' && <p className="ib-soft ib-slip ib-moved">Moved to {KIND_NAMES[(t.kind && t.kind !== 'inbox' ? t.kind : 'spam') as Kind]} by the assistant. <button className="ib-link" onClick={() => move('inbox')}>Move back</button></p>}
      {t.joined && <p className="ib-soft ib-slip ib-moved ib-joined-to">Joined to {t.joined.name || 'them'}: {t.joined.why}. <button className="ib-link" onClick={() => api(`admin/people/${t.joined.into}/unmerge`, { merge: t.joined.merge }).then(() => { note('They are apart again'); refresh(); load(); }, oops)}>Undo</button></p>}
      <div className={`ib-work${split ? ' ib-split' : ''}`}>
        <div ref={talk} className={`ib-talk${size && !phone && !split ? ' ib-sized' : ''}`} style={size && !phone && !split ? { ['--ib-reply-h' as string]: `${size}px` } : undefined}>
          {!split && person}
          <div className="ib-read">
          <div ref={mails} className="ib-mails" tabIndex={phone ? undefined : 0} role="region" aria-label={`Messages with ${called(t.person)}`}>
            {t.channel !== 'site' && !chat && <p className="ib-title">{subject}</p>}
            {t.messages.length === 0 && <p className="ib-day ib-nothing"><span>No messages yet</span></p>}
            {t.messages.map((m: Any, i: number) => {
              const day = dayOf(m.created_at), before = t.messages[i - 1], fresh = !before || dayOf(before.created_at) !== day, files = t.files.filter((f: Any) => f.message_id === m.id), pics = files.filter((f: Any) => isPicture(f, m)), rest = files.filter((f: Any) => !isPicture(f, m));
              const joined = !fresh && !before.robot && before.direction === m.direction && +new Date(m.created_at) - +new Date(before.created_at) < 5 * 60_000, letter = !chat && (m.direction === 'in' || m.body.length > 600);
              const at = <time dateTime={m.created_at} title={when(m.created_at)}>{clock(local(m.created_at).min)}</time>, foot = <p className="ib-foot"><Chan of={t.channel} size="s" />{m.page && t.channel !== 'portal' && <span className="ib-page">{m.direction === 'in' ? 'Written on their page' : 'Also on their page'}</span>}{at}{m.direction === 'out' && <State m={m} channel={t.channel} chat={chat} />}</p>;
              const who = m.direction === 'out' ? 'You' : m.from_name || m.from_email || called(t.person);
              return <Fragment key={m.id}>{fresh && <p className="ib-day"><span>{nameDay(day)}</span></p>}{Number(m.id) === unseen.current && <p className="ib-unseen" role="separator" aria-label="New since you last looked"><span>New</span></p>}{m.robot
              ? <details className="ib-robot" open={/^Your free website review/.test(m.subject ?? '') || undefined}><summary><span>{/^Your free website review/.test(m.subject ?? '') ? 'The free review, sent automatically' : m.ack ? 'Automatic reply, sent by the site' : 'Confirmation, sent automatically'}</span><State m={m} channel={t.channel} chat={false} /></summary><p className="ib-plain">{m.body}</p></details>
              : <>{!split && m === real && <div ref={top} className="ib-top">{card}</div>}<article ref={m === real ? last : undefined} className={`ib-mail ib-${m.direction}${letter ? ' ib-card' : ''}${joined ? ' ib-joined' : ''}${pics.length && !m.body.trim() ? ' ib-only' : ''}`}>
                {letter && <div className="ib-who"><p><b>{who}</b>{m.direction === 'in' && m.from_name && m.from_email && m.from_email.toLowerCase() !== t.person.email?.toLowerCase() && <span className="ib-soft" style={{ overflowWrap: 'anywhere' }}>{m.from_email}</span>}</p>
                  <button className="ib-expand" onClick={() => setReading(Number(m.id))} aria-label={`Open ${m.direction === 'out' ? 'your email' : `the ${t.channel === 'site' ? 'message' : 'email'} from ${who}`} on the whole screen`} title="Read it on the whole screen"><Icon n="expand" s={16} /><span>Open</span></button></div>}
                {m.warning && <p className="ib-warn">{m.warning}</p>}{m.error && m.status !== 'complained' && <p className={m.status === 'late' ? 'ib-soft' : 'ib-warn'}>{m.error}</p>}
                {pics.length > 0 && <div className={`ib-pics ib-n${Math.min(pics.length, 3)}`}>{pics.map((f: Any) => <a key={f.id} className="ib-pic" href={`/api/admin/files/${f.id}`} target="_blank" rel="noreferrer"><img src={`/api/admin/files/${f.id}`} alt={f.name} loading="lazy" onLoad={show} /></a>)}</div>}
                {m.rich && m.direction === 'in' ? <Rich id={m.id} sized={show} /> : (m.body || m.whole) && <Plain text={m.body} whole={m.whole} full={t.channel === 'site' && m.direction === 'in' && !m.whole} marked={m.direction === 'out'} />}{m.note && !(chat && files.length) && <p className="ib-soft">{m.note}</p>}
                {rest.map((f: Any) => <File key={f.id} f={f} chat={chat} />)}
                {(m.reaction || m.edited) && <p className="ib-soft">{[m.reaction && `${first(t.person)} answered with ${m.reaction}`, m.edited && 'Changed later'].filter(Boolean).join('. ')}</p>}
                {foot}
                {m.request ? <p className="ib-asked"><a href={`#requests/${m.request.id}`}>Request: {m.request.title}</a></p> : canAsk(t, m) && <p className="ib-asked">{asks === String(m.id) && <span className="ib-soft">They ask for a change.</span>}<button className={asks === String(m.id) ? 'ib-next' : 'ib-link'} onClick={() => make(m)}>Make it a request</button></p>}
                {/* No question under an answer any more (Alex, December 19, 2026): the assistant learns by itself from how Alex changes its drafts (server/taught.ts). An email can still become an example, quietly. */}
                {m.sample ? <p className="ib-asked"><a href="#assistant">An example for the assistant</a></p> : m === mineLast && canShow(t, m) && <p className="ib-asked"><button className="ib-link" onClick={() => setExample(Number(m.id))}>Use as an example</button></p>}
              </article></>}</Fragment>; })}
          </div>
          {(far || news) && <button type="button" className={`ib-jump${news ? ' ib-jump-new' : ''}`} onClick={jump} aria-label={news ? 'They wrote again. Go to the newest message' : 'Go to the newest message'} title="Newest message"><Icon n="down" s={20} />{news && <span>New message</span>}</button>}
          </div>
          {!split && writing && !phone && <div className="ib-grip" role="separator" aria-orientation="horizontal" aria-label="Height of the reply. Arrow keys change it, a double click gives back the usual one" title="Drag to give the reply more or less room" tabIndex={0} onPointerDown={grip} onKeyDown={nudge} onDoubleClick={() => { keep(0); talk.current?.classList.remove('ib-sized'); talk.current?.style.removeProperty('--ib-reply-h'); }} />}
          {!split && reply}
        </div>
        {/* Beside the conversation: what to do (who they are, the next step, the moves) over the answer, which takes the rest of the height. Their details open over it. */}
        {split && <div className="ib-desk">
          <div className="ib-card" aria-label={`About ${called(t.person)}`} role="group">
            <div className="ib-card-top"><span className={`ib-stage ib-${p.stage}`}>{STAGES.find(([x]) => x === p.stage)?.[1] ?? p.stage}</span>{p.one_time > 0 && <b>{money(p.one_time)}</b>}{p.monthly > 0 && <b>{money(p.monthly)} a month</b>}<span className="ib-card-gap" /><button type="button" className="ib-link" aria-expanded={details} onClick={() => setDetails(!details)}>Details</button></div>
            {card}
          </div>
          {reply}
          {details && <aside className="ib-details" aria-label={`Details about ${called(t.person)}`} onKeyDown={(e) => { if (e.key === 'Escape') setDetails(false); }}><button type="button" className="ib-icon ib-details-x" onClick={() => setDetails(false)} aria-label="Close the details" title="Close (Esc)"><Icon n="x" s={20} /></button>{person}</aside>}
        </div>}
      </div>
      {reading > 0 && <Reader t={t} id={reading} go={setReading} close={() => setReading(0)} reply={t.folder !== 'junk' ? () => { setReading(0); write(true); } : undefined} make={make} example={setExample} />}
      {example > 0 && <SampleSheet message={example} close={() => setExample(0)} done={load} />}
    </section>
  );
}
