import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ClientLogins } from './LoginBox';
import { shownPhone } from '../shared/typed';
import { how, QUOTE, type Fact, type Kind, type Payment, type Person, type PersonPage, type Project, type Proposal, type Stage } from '../shared/platform';
import { callOf, missing, needed } from '../shared/call';
import { kindOf, letters } from '../shared/kit';
import { byCard, SOON } from '../shared/pay';
import { whole } from '../shared/tax';
import { api, money, STAGES, subjectOf, type Clash } from './api';
import { AfterSheet, CallSheet } from './Call';
import AsClient from './AsClient';
import { callAt, called, first, KINDS, openAdd, writeTo } from './Add';
import { moveTo, worth } from './Clients';
import { Agenda } from './Dates';
import { offer, putReply } from './desk';
import { AskButton, writeProposal } from './Helper';
import { Choose, fromHere, typed } from './Newer';
import Editor, { openPay, pickedKind, state } from './Proposal';
import { PhaseLine } from './Project';
import { Same } from './Same';
import { chatName } from '../shared/chats';
import { oneLine } from '../shared/markup';
import { Chan } from './chan';
import { ClientTax } from './Tax';
import { Unreached } from './Unreached';
import { Lead, RequestRow } from './Requests';
import { change, create, forget, note, oops, patch, peek, refresh, useData } from './store';
import { addDays, between, dayOf, due, shortDay, since, today } from './time';
import { Area, Block, Bones, Icon, Loading, Seg, Select, Sheet, STAGE_DOT, Switch, TestTag, Trouble } from './ui';
import { campaign } from './journey';
import { fromGoogleForm, GOOGLE_FORM } from '../shared/leadform';
import { go, step } from './where';
import { split } from './split';
import { WithMic } from './Mic';
import type { Estimate } from '../shared/estimate';
import Signed, { type SignedCopy } from '../shared/Signed';
import { AfterLine } from './afterline';
import { CareConsents } from './CareTerms';
import { CheckInsTogether } from './InputDocs';

/** The worksheet of a call, fetched when it is first opened. */
const Worksheet = split(() => import('./Worksheet').then((m) => m.default));
/** After the call: the recap, and the way to the proposal (#180). */
const AfterCall = split(() => import('./AfterCall').then((m) => m.default));

/** A proposal's state in one word, as a chip on its row. */
const OFFER: Record<string, string> = { draft: 'Draft', sent: 'Sent', accepted: 'Accepted', declined: 'Declined' };
const PRODUCT: Record<string, string> = { spysocial: 'SpySocial', vero: 'Vero Photography', wellinhaled: 'Well Inhaled', whathelped: 'What Helped', grumpyshib: 'GrumpyShib', duotrackr: 'DuoTrackr', neptolab: 'NeptoLab', salon: 'the example salon' };

/** `call`: the sheet that is open over the page, and the event it is about. */
export default function Client({ id, proposal, call, agent }: { id: number; proposal: number | null; call: string[]; agent: boolean }) {
  const { data: d, fail, again } = useData<PersonPage>(`admin/people/${id}`);
  if (!d) {
    if (fail) return <Trouble text={fail} again={again} />;
    const known = peek<{ people: Person[] }>('admin/people')?.people.find((p) => p.id === id);
    return <Loading><a className="backlink" href="#clients"><Icon n="left" s={16} />Clients</a><header className="head"><h1>{known ? called(known) : ' '}</h1></header><div className="three"><Bones n={3} h={170} /><Bones n={4} h={90} /></div></Loading>;
  }
  const open = proposal && d.proposals.find((p) => p.id === proposal);
  return open ? <Editor key={open.id} p={open} page={d} /> : call[0] === 'signed' && Number(call[1]) ? <SignedHome key={call[1]} id={Number(call[1])} who={d.person} /> : call[0] === 'estimate' && call[2] === 'after' && Number(call[1]) ? <AfterCall d={d} id={Number(call[1])} agent={agent} /> : call[0] === 'estimate' ? <Worksheet d={d} id={Number(call[1]) || null} /> : <Page d={d} call={call} agent={agent} />;
}

/** What the questions are about. Until there is a project, Alex can say; this device remembers. */
function useKind(d: PersonPage): [Kind, (k: Kind) => void, Kind | null] {
  const key = `gerz.kind.${d.person.id}`, [k, set] = useState(() => { try { return localStorage.getItem(key) as Kind | null; } catch { return null; } });
  return [kindOf(d, k), (v) => { set(v); try { localStorage.setItem(key, v); } catch { /* private mode */ } }, k];
}

function Page({ d, call, agent }: { d: PersonPage; call: string[]; agent: boolean }) {
  const p = d.person, [kind, setKind, picked] = useKind(d), [busy, setBusy] = useState<'' | 'read' | 'ask' | 'draft' | 'invite'>(''), [letter, setLetter] = useState<string | null>(null), [bye, setBye] = useState(false), [shut, setShut] = useState(false), [looking, setLooking] = useState(false), [inviting, setInviting] = useState(false), back = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null);
  const has = (k: string) => d.facts.some((f) => f.key === k && f.value.trim()), asks = QUOTE.filter((q) => q.for.includes(kind)), need = asks.filter((q) => !has(q.key)), must = missing(d, kind); // The same rule as in the call sheet.
  const run = async (what: typeof busy, fn: () => Promise<void>) => { setBusy(what); try { await fn(); } catch (e) { oops(e); } setBusy(''); };
  const readIt = () => run('read', async () => { const before = d.facts.length, r = await api<{ facts: Fact[] }>(`admin/people/${p.id}/read`, {}), n = r.facts.length - before; note(n > 0 ? `Found ${n} new ${n === 1 ? 'answer' : 'answers'}` : 'Nothing new in the conversation'); refresh(); });
  // Their answers are picked out by themselves: at first, and again when they wrote more. A problem stays quiet, because the button does the same.
  const words = p.stage === 'new' || p.stage === 'talking' ? d.threads.reduce((n, t) => n + (t.said?.length ?? 0), 0) : 0, blankPage = !d.facts.length;
  useEffect(() => {
    if (!words) return;
    const key = `gerz.read.${p.id}`;
    try { const old = localStorage.getItem(key); if (old === String(words)) return; localStorage.setItem(key, String(words)); if (!old && !blankPage) return; } catch { return; }
    setBusy('read'); api(`admin/people/${p.id}/read`, {}).then(refresh, () => {}).finally(() => setBusy(''));
  }, [words, blankPage, p.id]);
  const askIt = () => run('ask', async () => { setLetter((await api<{ text: string }>(`admin/people/${p.id}/questions`, {})).text); requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); });
  const draftIt = () => run('draft', () => writeProposal(p.id));
  // The invite emails them at once, so it asks first, as Send on a proposal does (Alex, December 19, 2026).
  const invite = () => run('invite', async () => { await api(`admin/people/${p.id}/invite`, {}); setInviting(false); note(`The invitation went to ${p.email}`); refresh(); });
  const keep = () => { setInviting(false); requestAnimationFrame(() => back.current?.focus()); };
  // Send has the focus, so an Enter held down or pressed twice on "Invite" would land on it at once: a key held down, and a key in the first 400 ms after the question shows, send nothing.
  // A click is never stopped (detail 0 is a key): the second click of a double click on Invite lands on the question's words, not on Send.
  const shown = useRef(0); useLayoutEffect(() => { if (inviting) shown.current = performance.now(); }, [inviting]);
  const sure = (e: { detail: number }) => { if (!busy && (e.detail > 0 || performance.now() - shown.current >= 400)) invite(); };
  const thread = d.threads[0], blank = async () => { const x = await create<Proposal>('proposals', { person_id: p.id, title: `A proposal for ${p.company || p.name || p.email || called(p)}`.slice(0, 160), intro: '', items: [], one_time: 0, monthly: 0, deposit: 0, credit_line: true, card_pricing: 'dual', weeks: null, valid_until: addDays(today(), 21) }); if (x?.id) go(`client/${p.id}/proposal/${x.id}`); };

  // The next step leads somewhere else, unless it is about this page: then it does what is missing here.
  const n = p.next, here = !n || n.where === 'person', draft = d.proposals.find((x) => x.status === 'draft'), lead = ['new', 'talking'].includes(p.stage);
  const act: { text: string; to?: string; run?: () => void } | null = n?.go && (n.where === 'proposal' || n.go.to.endsWith('/no')) ? n.go : !here ? { text: n.where === 'proposal' ? 'Open the proposal' : n.where === 'project' ? 'Open the project' : step(n).text, to: n.where === 'proposal' ? `#client/${p.id}/proposal/${n.id}` : step(n).to } : !lead ? null : n && !thread ? { text: `Write to ${first(p)}`, run: () => writeTo(p) } : draft ? { text: 'Finish the proposal', to: `#client/${p.id}/proposal/${draft.id}` } : must.length ? { text: busy === 'ask' ? 'Writing…' : 'Write my questions', run: askIt } : { text: busy === 'draft' ? 'Writing…' : 'Draft a proposal', run: draftIt };
  // Alex wrote last, so there is nothing to ask twice.
  const quiet = !n && lead && !draft && !!thread?.mine, sent = !n && p.stage === 'quoted' ? d.proposals.find((x) => x.status === 'sent') : undefined;
  const what = sent ? `Waiting for ${first(p)} to answer the proposal` : quiet ? `Waiting for ${first(p)} to answer` : n?.what ?? (!lead ? 'Nothing to do right now' : draft ? 'Finish the proposal and send it' : must.length ? `Find out ${must.length === 1 ? 'one more thing' : `${must.length} more things`} before you name a price` : 'You know enough to make a proposal');
  // They have a price, so nothing is missing for one.
  const settled = d.projects.length > 0 || d.proposals.some((x) => x.status === 'sent' || x.status === 'accepted');
  const owed = d.payments.filter((x) => !x.paid_on).reduce((t, x) => t + whole(x), 0);
  // One proposal can make several projects (src/shared/groups.ts). They stand together: the one with the payments first, then those it pays for.
  const payerOf = (x: Project) => (x.paid_with ? d.proposals.find((o) => o.id === x.paid_with) : undefined), paidBy = (x: Project) => d.projects.filter((y) => y.paid_with && payerOf(y)?.project_id === x.id);
  const ordered = d.projects.filter((x) => !(x.paid_with && d.projects.some((y) => y.id === payerOf(x)?.project_id))).flatMap((x) => [x, ...paidBy(x)]);
  const together = (x: Project) => { const o = payerOf(x), n = paidBy(x).length; return o ? `Paid with ${o.number}` : n ? `Has the payments for ${n + 1} projects` : ''; };
  const projects = <Block title="Projects" count={d.projects.length} act={<button className="btn small addpill" onClick={() => openAdd({ what: 'project', person_id: p.id })}><Icon n="plus" s={16} />Add</button>}>{d.projects.length ? <ul className="rowlist">{ordered.map((x) => <li key={x.id} className={x.paid_with && ordered.some((y) => y.id === payerOf(x)?.project_id) ? 'sibrow' : undefined}><a href={`#project/${x.id}`} className="projrow"><span><b>{x.name}</b><small>{[x.due_on && x.phase !== 'live' ? `Ready ${due(x.due_on).text}` : x.live_on ? `Live since ${shortDay(x.live_on)}` : '', together(x)].filter(Boolean).join('. ')}</small></span><PhaseLine phase={x.phase} small /><Icon n="right" s={18} /></a></li>)}</ul> : <p className="quiet-line">A project starts here once they say yes.</p>}</Block>;
  const proposals = <Block title="Proposals" count={d.proposals.length} act={<button className="btn small addpill" onClick={blank}><Icon n="plus" s={16} />Add</button>}>{d.proposals.length ? <ul className="rowlist">{d.proposals.map((x) => <li key={x.id}><a href={`#client/${p.id}/proposal/${x.id}`} className="offerrow"><span><b>{x.title || 'Untitled'}</b><small>{x.number}, {state(x)}</small></span><i className={`offerstate s-${x.status}`}>{OFFER[x.status] ?? x.status}</i><em>{x.one_time ? money(x.one_time) : worth(x)}</em><Icon n="right" s={18} /></a>{x.status === 'accepted' && <p className="rowmore"><a className="txt" href={`#client/${p.id}/signed/${x.id}`}>Signed copy</a></p>}</li>)}</ul> : <p className="quiet-line">{settled ? 'None yet.' : must.length ? `${must.length} ${must.length === 1 ? 'answer is' : 'answers are'} still missing for a good price.` : 'You know enough. The assistant can write a first draft.'}</p>}</Block>;
  return (
    <main className="pg">
      <a className="backlink" href="#clients"><Icon n="left" s={16} />Clients</a>
      <header className="head person-head"><div><h1>{called(p)}<TestTag p={p} /></h1><p className="reach">{p.company && <span>{p.company}</span>}{p.email && <a href={`mailto:${p.email}`}><Icon n="mail" s={17} />{p.email}</a>}{p.phone && <a href={`tel:${p.phone}`}><Icon n="phone" s={17} />{shownPhone(p.phone)}</a>}<button className="txt" onClick={() => openAdd({ what: 'client', person: p })}>Edit</button>{!p.email && <button className="addmail" onClick={() => openAdd({ what: 'client', person: p })}><Icon n="mail" s={17} />Add their email</button>}</p></div>
        <div className="where"><Seg label="Stage" className="stages" value={p.stage} items={STAGES.map(([k, l]) => [k as Stage, <><i className={`dot ${STAGE_DOT[k]}`} />{l}</>] as const)} set={(s) => moveTo(p, s)} />{worth(p) && <p>{worth(p)}</p>}<AskButton className="go askmate" /></div></header>
      <Lead text={what} urgent={n?.urgent} due={n?.where === 'project' ? n.due : null}>{act && !quiet ? act.to ? <a className="go" href={act.to} onClick={() => n?.draft && offer(n.id, n.draft)}>{act.text}</a> : <button className="go" disabled={!!busy} onClick={act.run}>{act.text}</button> : sent ? <a className="btn" href={`#client/${p.id}/proposal/${sent.id}`}>Open the proposal</a> : <button className="btn" onClick={() => openAdd({ what: 'event', person_id: p.id, ...callAt(d.times) })}>{quiet ? 'Plan a call' : 'Plan something'}</button>}{!(n?.go && n.where === 'event') && p.stage !== 'lost' && (callOf(d.events) || p.phone) && <a className="btn" href={`#client/${p.id}/call`}>{callOf(d.events) ? 'Open the call' : 'Call now'}</a>}{p.stage !== 'lost' && <a className="btn" href={`#client/${p.id}/estimate`} title="The worksheet with packages, add-ons and prices, to share on screen. In it, D adds a discount on the whole project and N shows what only you see.">I'm on a call now</a>}</Lead>
      <Unreached d={d} />
      <div className="three">
        <div className="col">
          <Same d={d} />
          <Block title="What we know" id="facts" className="know" act={<span className="knowfor"><span>Questions for</span><Select label="Questions for" className="inline" value={kind} items={KINDS.map(([v, l]) => ({ v, label: v === 'other' ? 'something else' : v === 'app' ? 'an app' : `a ${l.toLowerCase()}` }))} set={(v) => setKind(v as Kind)} /></span>}>
            <div className="assist"><button className="btn" disabled={!!busy || !thread} title={thread ? undefined : 'There is no conversation yet'} onClick={readIt}><Icon n="assistant" s={18} />{busy === 'read' ? 'Reading their messages…' : 'Fill in from messages'}</button>{!settled && <button className="btn" disabled={!!busy || !need.length} onClick={askIt}><Icon n="mail" s={18} />{busy === 'ask' ? 'Writing…' : 'Write my questions'}</button>}{!settled && <button className="btn" disabled={!!busy} onClick={draftIt}><Icon n="guide" s={18} />{busy === 'draft' ? 'Writing…' : 'Draft a proposal'}</button>}</div>
            <div ref={box}>{letter !== null && <div className="letter"><p><b>Your questions for {first(p)}</b><button className="ico" aria-label="Close" onClick={() => setLetter(null)}><Icon n="x" s={18} /></button></p><Area value={letter} onChange={(e) => setLetter(e.target.value)} aria-label="Your questions" /><div className="actions">{thread ? <button className="btn solid" onClick={() => putReply(Number(thread.id), letter)}>Continue in the conversation</button> : p.email && <a className="btn solid" href={`mailto:${p.email}?subject=${encodeURIComponent('A few questions about your project')}&body=${encodeURIComponent(letter)}`}>Open in email</a>}<button className="btn" onClick={() => navigator.clipboard.writeText(letter).then(() => note('Copied'), () => note('Copying is blocked in this browser', { bad: true }))}><Icon n="copy" s={17} />Copy</button></div></div>}</div>
            <Facts id={p.id} facts={d.facts} asks={asks} must={must} total={needed(kind).length} reading={busy === 'read'} settled={settled} />
          </Block>
          <Estimates d={d} />
        </div>
        <div className="col">
          {/* Proposals and projects first, right under Next (Alex, December 19, 2026): what is being sold or built is never further than a glance. A client's projects come first; somebody new has none yet, so that empty box waits lower down. */}
          {d.projects.length > 0 && projects}{d.projects.length > 0 && <CheckInsTogether person={p.id} name={first(p)} />}{proposals}
          <Block title="Messages" count={d.threads.length}>{d.threads.length ? <ul className="rowlist">{d.threads.map((t) => <li key={t.id}><a href={`#${t.id}`} className={`with-chan${t.unread ? ' fresh' : ''}`}><Chan of={t.channel} /><span><b>{chatName(t.channel) && !t.subject ? chatName(t.channel) : subjectOf(t.subject)}</b><small className="clip">{oneLine(t.last, t.mine)}</small></span><time>{since(t.last_at)}</time></a></li>)}</ul> : <p className="quiet-line">No emails yet. <button className="txt" onClick={() => writeTo(p)}>Write the first one</button></p>}</Block>
          {/* The note sits under the messages, where Alex reads and writes about them. */}
          <Block title="Note" className="notebox"><Private kind="people" thing={p} field="note" hint="Only you and the assistant read this." /></Block>
          {d.projects.length > 0 && <ClientLogins person={p.id} />}
          {d.projects.length > 0 && <Block title="Requests" count={d.requests.length}>{d.requests.length ? <ul className="rowlist">{d.requests.map((r) => <RequestRow key={r.id} r={r} who={false} />)}</ul> : <p className="quiet-line">No changes asked for.</p>}</Block>}
          <Block title="Dates" act={<button className="btn small addpill" onClick={() => openAdd({ what: 'event', person_id: p.id, project_id: d.projects[0]?.id })}><Icon n="plus" s={16} />Add</button>}>{d.events.some((e) => dayOf(e.starts_at) >= today()) ? <Agenda events={d.events} from={today()} who={false} /> : <p className="quiet-line">Nothing planned.</p>}</Block>
          {!d.projects.length && projects}
          {d.projects.length > 0 && <Block title="Payments" act={owed > 0 && <em className="sum">{money(owed)} open</em>}>{d.payments.length ? <Payments list={d.payments} cards={d.cards} soon={!!p.pay_soon} /> : <p className="quiet-line">None yet. Add them in <a href={`#project/${d.projects[0].id}`}>the project</a>.</p>}<Soon person={p} open={d.payments.filter((x) => !x.paid_on && !x.monthly).length} /></Block>}
        </div>
        <div className="col last">
          {/* "What the assistant remembers" is no box here any more (Alex, December 19, 2026): the assistant reads everything about them by itself. What it kept stays in the database and is still used. */}
          <Block title="Portal"><p>{d.portal.ended_at ? <>Access ended {since(d.portal.ended_at)}.</> : d.portal.last_seen ? <>Last there <b>{since(d.portal.last_seen)}</b>.</> : d.portal.invited_at ? <>Invited {since(d.portal.invited_at)}, not there yet.</> : `A private page where ${first(p)} sees progress, files and payments, and asks for changes.`}</p>{!p.email ? <p className="soft">They sign in with their email address, so add it first.</p> : (d.portal.ended_at || !d.portal.last_seen) && (inviting ? <div className="second invitesure" role="group" aria-label="Before the invite goes" onKeyDown={(e) => { if (e.key === 'Escape' && busy !== 'invite') keep(); }}><div><h2>Send the invite to {p.email}?</h2><p>They get an email with a sign-in link.</p></div><div className="actions"><button className="btn" disabled={busy === 'invite'} onClick={keep}>Cancel</button><button className="go" autoFocus disabled={!!busy} onKeyDown={(e) => { if (e.repeat) e.preventDefault(); }} onClick={sure}>{busy === 'invite' ? 'Sending…' : 'Send'}</button></div></div>
            : <button ref={back} className="btn" disabled={!!busy} onClick={() => setInviting(true)}>{d.portal.ended_at ? `Invite ${first(p)} again` : d.portal.invited_at ? 'Send the invitation again' : `Invite ${first(p)}`}</button>)}<p className="asopen"><button className="btn" onClick={() => setLooking(true)}><Icon n="shown" s={18} />See their portal</button></p>{d.portal.open && <button className="txt away" onClick={() => setShut(true)}>End access…</button>}</Block>
          <ClientTax d={d} />
          <CareConsents list={d.care_consents} />
          <Block title="Where they came from">{d.visit?.landing === GOOGLE_FORM ? <p>{fromGoogleForm(d.visit.campaign && campaign(d.visit.campaign))}</p> : d.visit ? <><p><b>{d.visit.source}</b>{d.visit.campaign && `, campaign ${campaign(d.visit.campaign)}`}. {d.visit.seconds < 90 ? 'About a minute' : `${Math.round(d.visit.seconds / 60)} minutes`} on the site{d.visit.device && `, on a ${d.visit.device.toLowerCase()}`}.</p>{d.visit.projects.length > 0 && <p className="soft">Looked at {d.visit.projects.map((x) => PRODUCT[x] ?? x).join(', ')}.</p>}</> : <p>{p.source ? <b>{p.source}</b> : chatName(d.threads.at(-1)?.channel) ? `They wrote on ${chatName(d.threads.at(-1)?.channel)}.` : 'Not known. Their visit was not counted, or you added them yourself.'}</p>}<p className="soft">First contact {shortDay(dayOf(p.created_at))}{between(dayOf(p.created_at), today()) > 30 ? `, ${Math.round(between(dayOf(p.created_at), today()) / 30)} months ago` : ''}.</p></Block>
          {/* A client Alex made to walk the client side: in no money sum or count, but emails and the portal work as for anybody (server/schema.ts people.is_test). */}
          <div className="testswitch"><Switch on={!!p.is_test} set={(v) => change('people', p, { is_test: v }, v ? `${called(p)} is a test client now, not counted` : `${called(p)} counts again`)}>Test client: not counted</Switch>{p.is_test && <p className="soft">Left out of Money, the counts on Clients, reports and ad conversions. Emails and their page work as usual.</p>}</div>
          <button className="txt away" onClick={() => setBye(true)}>Delete {first(p)}…</button>
        </div>
      </div>
      {call[0] === 'call' && <CallSheet key="call" d={d} id={Number(call[1]) || null} kind={picked} setKind={setKind} />}
      {call[0] === 'after' && <AfterSheet key="after" d={d} id={Number(call[1]) || null} kind={picked} setKind={setKind} agent={agent} />}
      {shut && <Shut d={d} close={() => setShut(false)} />}
      {looking && <AsClient id={p.id} name={called(p)} close={() => setLooking(false)} />}
      {bye && <Remove d={d} close={() => setBye(false)} />}
    </main>
  );
}

/** The estimates made on calls, newest first, each with its newest version. An older server has none, and then nothing shows. */
function Estimates({ d }: { d: PersonPage }) {
  const p = d.person, list = useData<{ estimates: Estimate[] }>(`admin/estimates?person=${p.id}`).data?.estimates;
  if (!list?.length) return null;
  return <Block title="Estimates" count={list.length} act={<a className="txt" href={`#client/${p.id}/estimate`}>Open</a>}><ul className="rowlist">{list.map((e) => { const v = e.versions[0]; return v && <li key={e.id}><a href={`#client/${p.id}/estimate/${e.id}${e.done_at ? '/after' : ''}`} className={e.done_at ? 'estrow' : undefined}><span><b>{e.number}{v.version > 1 ? `, version ${v.version}` : ''}</b><small>{v.proposal_id ? 'Made into a proposal' : v.sent_at ? `Sent ${since(v.sent_at)}` : `Not sent, ${since(v.created_at)}`}</small></span><em>{money(v.total / 100)}</em>{e.done_at && <AfterLine e={e} proposals={d.proposals} />}</a></li>; })}</ul></Block>;
}

function Shut({ d, close }: { d: PersonPage; close: () => void }) {
  const p = d.person, [busy, setBusy] = useState(false);
  const end = async () => { setBusy(true); try { await api(`admin/people/${p.id}/end-access`, {}); refresh(); close(); note(`${first(p)} can no longer sign in`); } catch (e) { oops(e); setBusy(false); } };
  return <Sheet title={`End access for ${first(p)}?`} close={close}><div className="bye">
    <p>They are signed out everywhere and can't sign in until you invite them again. Nothing is deleted.</p>
    <div className="actions"><button className="btn" data-first onClick={close}>Keep</button><button className="btn bad" disabled={busy} onClick={end}>{busy ? 'Ending…' : 'End access'}</button></div>
  </div></Sheet>;
}

/** For practice clients, and for anybody who asks to be forgotten. It says what goes, because nothing brings it back. */
function Remove({ d, close }: { d: PersonPage; close: () => void }) {
  const p = d.person, [busy, setBusy] = useState(false), n = (k: number, one: string, more = `${one}s`) => k > 0 && `${k} ${k === 1 ? one : more}`, paid = d.payments.filter((x) => x.paid_on).reduce((t, x) => t + x.amount, 0);
  const what = [n(d.threads.length, 'conversation'), n(d.projects.length, 'project'), n(d.proposals.length, 'proposal'), n(d.payments.length, 'payment'), n(d.events.length, 'date')].filter(Boolean) as string[];
  const go1 = async () => { setBusy(true); try { await api(`admin/people/${p.id}/remove`, { sure: p.email ?? p.name }); go('clients'); forget(); note(`${called(p)} is deleted`); } catch (e) { oops(e); setBusy(false); } };
  return <Sheet title={`Delete ${called(p)}?`} close={close}><div className="bye">
    <p>{what.length ? `${what.length > 1 ? `${what.slice(0, -1).join(', ')} and ${what.at(-1)}` : what[0]} will be gone for good, with all files and notes.` : 'All notes about them will be gone for good.'} Nobody can bring it back.</p>
    {paid > 0 && <p className="warn">{first(p)} has paid you {money(paid)}. If that was real money, you need it for your taxes: don't delete it.</p>}
    <div className="actions"><button className="btn" data-first onClick={close}>Keep</button><button className="btn bad" disabled={busy} onClick={go1}>{busy ? 'Deleting…' : 'Delete for good'}</button></div>
  </div></Sheet>;
}

/** Text only Alex sees, saved when they leave the box. */
export function Private({ kind, thing, field, hint }: { kind: 'people' | 'projects'; thing: { id: number }; field: 'note' | 'private_note'; hint: string }) {
  const text = String((thing as any)[field] ?? ''), key = `${kind}.${thing.id}`, [left] = useState(() => typed.get<{ v: string; was: string }>(key)), [v, setV] = useState(left?.v ?? text), [st, setSt] = useState(''), [clash, setClash] = useState<Clash | null>(null);
  // `was` is the note this one began with. What couldn't be saved stays on this device.
  const dirty = useRef(!!left), sent = useRef<Record<string, string> | null>(null), busy = useRef(false), was = useRef(left?.was ?? text), now = useRef({ v, thing, clash }); now.current = { v, thing, clash };
  useEffect(() => { if (!dirty.current) { was.current = text; setV(text); } }, [text]);
  const put = async () => {
    const { v, thing, clash } = now.current; if (!dirty.current || busy.current) return; if (clash) return typed.set(key, { v, was: was.current });
    busy.current = true; setSt('Saving'); let other: Clash | null = null; const r = await change(kind, { ...thing, [field]: was.current }, { [field]: v }, undefined, (c) => { other = c; }); busy.current = false; setSt(r ? 'Saved' : '');
    if (other && fromHere(other, sent.current)) { was.current = sent.current![field]; sent.current = null; put(); return; } // Saved before, only the answer got lost.
    if (!r) { if (!other) sent.current = { [field]: v }; typed.set(key, { v: now.current.v, was: was.current }); now.current.clash = other; setClash(other); return; }
    sent.current = null; was.current = r[field] ?? v; typed.set(key, null); if (now.current.v === v) dirty.current = false; else put(); // Alex typed on meanwhile.
  };
  useEffect(() => { if (!dirty.current) return; const t = setTimeout(put, 1200); return () => clearTimeout(t); }, [v]); // eslint-disable-line
  useEffect(() => () => { put(); }, []); // eslint-disable-line
  const settle = (mine: boolean) => { const newer = String(clash!.now[field] ?? ''), own = v; was.current = newer; setClash(null); now.current.clash = null; if (mine) { put(); return; } dirty.current = false; typed.set(key, null); setV(newer); note('The newer note is here', { undo: () => { dirty.current = true; setV(own); } }); };
  return <div className="private">{clash && <Choose clash={clash} keep={() => settle(true)} take={() => settle(false)} />}<WithMic><Area data-saves="" value={v} min={3} onChange={(e) => { dirty.current = true; setSt(''); setV(e.target.value); }} onBlur={put} placeholder="Anything worth remembering" aria-label="Private note" /></WithMic>{clash && /\n|.{60}/.test(clash.now[field] ?? '') && <details open><summary>The newer one</summary><p style={{ whiteSpace: 'pre-wrap' }}>{clash.now[field]}</p></details>}<p className="soft" role="status">{st || hint}</p></div>;
}

/** The heart of the page: each question Alex needs answered before naming a price, answered or not. */
function Facts({ id, facts, asks, must, total, settled, reading }: { id: number; facts: Fact[]; asks: typeof QUOTE; must: typeof QUOTE; total: number; settled: boolean; reading: boolean }) {
  const [edit, setEdit] = useState<string | null>(null), [text, setText] = useState(''), [all, setAll] = useState(false);
  const known = asks.filter((q) => facts.some((f) => f.key === q.key)), extra = facts.filter((f) => !asks.some((q) => q.key === f.key)), need = asks.filter((q) => !facts.some((f) => f.key === q.key)), nice = need.filter((q) => !must.includes(q));
  const put = async (key: string, value: string, was: string, undo = true) => {
    const path = `admin/people/${id}`, next = facts.filter((f) => f.key !== key); if (value) next.push({ key, value, by: 'me', updated_at: new Date().toISOString() });
    patch((d, p) => (p === path ? { ...d, facts: next } : d));
    try { await api(`${path}/facts`, { key, value }); if (undo && (was || !value)) note(value ? 'Changed' : 'Removed', { undo: () => put(key, was, value, false) }); refresh(); } catch (e) { patch((d, p) => (p === path ? { ...d, facts } : d)); oops(e); refresh(); }
  };
  const start = (key: string, v: string) => { setEdit(key); setText(v); }, done = (key: string, was: string) => { if (edit !== key) return; setEdit(null); const v = text.trim(); if (v !== was) put(key, v, was); };
  const box = (key: string, was: string, name: string) => <Area data-saves="" autoFocus value={text} min={1} aria-label={name} onChange={(e) => setText(e.target.value)} onBlur={() => done(key, was)} onFocus={(e) => { const l = e.target.value.length; e.target.setSelectionRange(l, l); }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); done(key, was); } if (e.key === 'Escape') { e.stopPropagation(); setEdit(null); } }} />;
  const open = (q: typeof QUOTE[number]) => <li key={q.key} className={must.includes(q) ? 'must' : ''}>{edit === q.key ? <div className="factedit"><b>{q.name}</b>{box(q.key, '', q.name)}</div> : <button onClick={() => start(q.key, '')} title={q.why}><b>{q.name}</b><span>{q.ask}</span></button>}</li>;
  return (
    <div className="facts">
      <div><h3 className="hush">Known</h3>{known.length + extra.length === 0 ? reading ? <Bones n={3} h={38} /> : <p className="quiet-line">Nothing yet. Fill it in from their messages, or press a question and type what you know.</p> : <dl>{[...known.map((q) => ({ key: q.key, name: q.name })), ...extra.map((f) => ({ key: f.key, name: QUOTE.find((q) => q.key === f.key)?.name ?? f.key }))].map(({ key, name }) => { const f = facts.find((x) => x.key === key)!; return <div key={key}><dt>{name}</dt><dd>{edit === key ? box(key, f.value, name) : <button onClick={() => start(key, f.value)} title="Change">{f.value}</button>}{f.by === 'assistant' && edit !== key && <small>Read by the assistant</small>}</dd></div>; })}</dl>}</div>
      <div className={settled && !all ? undefined : 'need'}>{settled ? must.length > 0 && <>{all && <ul>{must.map(open)}</ul>}{!nice.length && <button className="txt" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'Add an answer'}</button>}</> : <h3>What we still need <span>{must.length ? `${total - must.length} of ${total} known` : ''}</span></h3>}
        {settled ? null : must.length ? <ul>{must.map(open)}</ul> : <p className="enough"><Icon n="check" s={18} />Enough for a price.</p>}
        {nice.length > 0 && <>{all && <ul>{nice.map(open)}</ul>}<button className="txt" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : settled ? 'Add an answer' : `${nice.length} more that help`}</button></>}</div>
    </div>
  );
}

/** Whether a client can pay yet. "Opens soon" is for the time before the money has a place to go, such as a new business account: no card payment at all until Alex opens it. */
export function Soon({ person, open }: { person: Person; /** Their payments that aren't paid yet, monthly ones left out. */ open: number }) {
  const name = first(person);
  return person.pay_soon ? <div className="said soonline" style={{ marginTop: 14 }}><p><b>Payments open soon.</b> {name} reads “{SOON}”, and nobody can pay by card, also not with a link. Opening them emails {name} what is open, once, and a due date that came while they waited moves later, so nobody is late at once.</p><div className="actions"><button className="btn solid" onClick={() => openPay(person, open)}>Open payments</button></div></div>
    : <p className="quiet-line" style={{ marginTop: 10 }}><button className="txt" onClick={() => change('people', person, { pay_soon: true }, `${name}'s payments open soon`)}>Not ready to take money yet? Let payments open soon</button></p>;
}
/** What became of a payment, in a few words. */
const story = (x: Payment) => {
  const d = x.due_on ? due(x.due_on) : null, every = x.monthly ? ', every month' : '', tax = x.tax ? `, with ${money(x.tax)} sales tax` : '';
  const card = x.dual && byCard(x) !== whole(x) ? `, ${money(byCard(x))} by card` : '';
  if (!x.paid_on) return { bad: x.state === 'failed' || !!d?.late, text: `${x.state === 'failed' ? `Their card was declined${x.failed_on ? ` ${shortDay(x.failed_on)}` : ''}. ` : ''}${d ? (d.late ? d.text : `Due ${d.text}`) : x.open_days != null ? `Due ${x.open_days === 7 ? 'a week' : `${x.open_days} days`} after payments open` : 'No date yet'}${every}${tax}${card}` };
  const then = { part: `${money(x.refunded)} refunded`, refunded: 'refunded in full', disputed: 'their bank asks about it, answer in Stripe', lost: 'their bank took it back' }[x.state as 'part'];
  return { bad: x.state === 'disputed' || x.state === 'lost', text: `Paid ${shortDay(x.paid_on)}${x.method ? `, ${how(x.method)}` : ''}${x.charged && Math.abs(x.charged - whole(x)) >= 0.005 ? `, ${money(x.charged)} with the card price` : ''}${every}${tax}${then ? `, ${then}` : ''}` };
};
/** One click says it was paid, and can be taken back. With cards on, a link to pay it can be copied for an email. */
export function Payments({ list, edit, cards, soon }: { list: Payment[]; edit?: (p: Payment) => void; cards?: boolean; /** Their payments open soon: no link to pay by card. */ soon?: boolean }) {
  const rows = [...list].sort((a, b) => Number(!!a.paid_on) - Number(!!b.paid_on) || (a.due_on ?? '9').localeCompare(b.due_on ?? '9'));
  const copy = (x: Payment) => navigator.clipboard.writeText(`${location.origin}/api/pay/${x.link}`).then(() => note(`Copied. Whoever has this link can pay ${money(byCard(x))} by card.`), () => note('Copying is blocked in this browser', { bad: true }));
  return <ul className="rowlist pays">{rows.map((x) => { const s = story(x), text = <span><b>{x.label}</b><small className={s.bad ? 'late' : ''}>{s.text}</small></span>, stripes = x.monthly && x.state === 'failed'; return <li key={x.id} className={x.paid_on ? 'done' : x.tax ? 'taxed' : ''}><div>{edit ? <button className="rowtext" onClick={() => edit(x)}>{text}</button> : text}<em>{money(whole(x))}</em>{x.paid_on ? <span className="paid">{x.state === 'paid' || x.state === 'part' ? <Icon n="check" s={17} /> : <Icon n="undo" s={17} />}</span> : <>{cards && !soon && <button className="ico" title="Copy a link to pay this by card" aria-label={`Copy a link to pay ${x.label} by card`} onClick={() => copy(x)}><Icon n="link" s={18} /></button>}{!stripes && <button className="btn small" onClick={() => change('payments', x, { paid_on: today() }, `${x.label} is paid`)}>Paid</button>}</>}</div></li>; })}</ul>;
}

/** On the way from a next thing to their conversation, with the ready text that fits (see `letters` in kit.ts). It takes its own place in the history, so Back leads to where Alex was. */
export function WriteHome({ id, what }: { id: number; what?: string }) {
  const [fail, setFail] = useState(''), open = useCallback(async () => {
    setFail('');
    try {
      const [d, t] = await Promise.all([api<PersonPage>(`admin/people/${id}`), api<{ id: number }>(`admin/people/${id}/thread`, {})]), text = what && letters(d, [], pickedKind(id)).find((x) => x.key === what)?.text;
      if (text) offer(Number(t.id), text); location.replace(`#${t.id}`);
    } catch (e) { setFail((e as Error).message); }
  }, [id, what]);
  useEffect(() => { open(); }, [open]);
  return fail ? <Trouble text={fail} again={open} /> : <Loading><Bones n={3} h={90} /></Loading>;
}
/** The signed copy of an accepted proposal (server/signed.ts), printable, beside the proposal it belongs to. */
function SignedHome({ id, who }: { id: number; who: Person }) {
  const { data, fail, again } = useData<SignedCopy>(`admin/signed/${id}`), back = <a className="backlink" href={`#client/${who.id}/proposal/${id}`}><Icon n="left" s={16} />The proposal</a>;
  if (!data) return fail ? <Trouble text={fail} again={again} /> : <Loading>{back}<Bones n={3} h={160} /></Loading>;
  return <main className="pg signedpg">{back}<Signed copy={data} /></main>;
}
/** A proposal's own address: finds whose it is. */
export function ProposalHome({ id }: { id: number }) {
  const { data, fail, again } = useData<Proposal>(`admin/proposals/${id}`);
  useEffect(() => { if (data) location.replace(`#client/${data.person_id}/proposal/${id}`); }, [data, id]);
  return fail ? <Trouble text={fail} again={again} /> : <Loading><div className="pair"><Bones n={4} h={90} /><Bones n={1} h={520} /></div></Loading>;
}
