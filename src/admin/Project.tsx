import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { FormatArea } from './Format';
import { PHASES, type Deliverable, type Payment, type Phase, type Plan, type ProjectPage, type Step } from '../shared/platform';
import { LAUNCH, monthly, readyBy } from '../shared/parts';
import { NO_CREDIT } from '../site/pricing';
import { groupsOf, isSplit } from '../shared/groups';
import { partPrice } from '../shared/discount';
import { byCard } from '../shared/pay';
import { INCLUDED_DAYS, planPrice, promoText } from '../shared/careflow';
import { useOthers } from './Ways';
import { careCents, kindRate, payRate, plusTax, rateFor, taxCents, whole } from '../shared/tax';
import { api, money } from './api';
import { uploading } from './unsaved';
import { called, first, openAdd, writeTo } from './Add';
import Build from './Build';
import { Payments, Private, Soon } from './Client';
import { useEdit } from './Newer';
import { Care, useCareNext } from './Care';
import { CarePlanBox } from './CareSize';
import { Line } from './Line';
import { Access } from './Access';
import { InputDocs } from './InputDocs';
import { Agenda } from './Dates';
import { Lead, RequestRow } from './Requests';
import { change, create, hold, mailed, note, oops, refresh, remove, settled, useData } from './store';
import { addDays, between, dayOf, due, shortDay, since, today } from './time';
import { Area, Block, Bones, DateField, Dollars, Field, Icon, Loading, Menu, Seg, Select, Sheet, Switch, TestTag, Tick, Trouble } from './ui';
import { waits } from './where';

/** The client reads "Your review"; on this side it is theirs. */
export const phaseName = (p: Phase) => (p === 'review' ? 'Their review' : p === 'paused' ? 'Paused' : p === 'ended' ? 'Ended' : PHASES.find((x) => x.key === p)!.name);
export function PhaseLine({ phase, small = false, set }: { phase: Phase; small?: boolean; set?: (p: Phase) => void }) {
  const at = PHASES.findIndex((p) => p.key === phase);
  if (small) return <span className={`phasebar${at < 0 ? ' off' : ''}`}>{PHASES.map((p, i) => <i key={p.key} className={i <= at ? 'on' : ''} />)}<small>{phaseName(phase)}</small></span>;
  return <ol className={`phases${at < 0 ? ' off' : ''}`}>{PHASES.map((p, i) => <li key={p.key} className={i < at || phase === 'live' ? 'past' : i === at ? 'now' : ''}><button onClick={() => i !== at && set?.(p.key)} aria-current={i === at ? 'step' : undefined}><i>{(i < at || phase === 'live') && <Icon n="check" s={14} />}</i><span>{phaseName(p.key)}</span></button></li>)}</ol>;
}
const size = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

export default function ProjectView({ id, agent }: { id: number; agent: boolean }) {
  const { data: d, fail, again } = useData<ProjectPage>(`admin/projects/${id}`, 60_000), [pay, setPay] = useState<Payment | 'new' | null>(null), [give, setGive] = useState<Deliverable | 'new' | 'guide' | null>(null), [launch, setLaunch] = useState(false), care = useCareNext(d?.project.care && d.project.phase === 'live' ? id : null);
  if (!d) return fail ? <Trouble text={fail} again={again} /> : <Loading><div className="three"><Bones n={3} h={170} /><Bones n={4} h={90} /></div></Loading>;
  const p = d.project, who = d.person, name = first(who), steps = [...d.steps].sort((a, b) => a.sort - b.sort || a.id - b.id), open = steps.filter((s) => !s.done_at), mine = open.filter((s) => s.who === 'me').sort((a, b) => (a.due_on ?? '9').localeCompare(b.due_on ?? '9')), theirs = open.filter((s) => s.who === 'client');
  const ask = d.requests.find((r) => waits(r)), fix = d.deliverables.find((x) => x.status === 'changes'), at = PHASES.findIndex((x) => x.key === p.phase), then = at >= 0 ? PHASES[at + 1] : undefined, active = !!then;
  const phase = (k: Phase) => k === 'live' && !p.live_on ? setLaunch(true) : change('projects', p, { phase: k }, k === 'live' ? `${p.name} is live` : k === 'paused' ? 'The project is paused' : k === 'ended' ? 'The project is over' : `Now in ${phaseName(k).toLowerCase()}`);
  const tick = (s: Step, on: boolean) => on && LAUNCH.test(s.title) ? setLaunch(true) : change('steps', s, { done_at: on ? new Date().toISOString() : null }, on ? `Done: ${s.title}` : `Open again: ${s.title}`);
  const write = <button className="btn" onClick={() => writeTo(who)}>Write to {name}</button>, how = who.next?.where === 'project' && who.next.what.startsWith('Tell them how to pay') ? who.next.what.replace('Tell them', `Tell ${name}`) : '', shown = d.deliverables.find((x) => x.status === 'ready' && x.kind !== 'guide'), made = d.deliverables.find((x) => x.status === 'draft' && x.kind !== 'guide'), owed = d.payments.find((x) => !x.paid_on && !x.monthly && x.due_on && x.due_on < today()), first1 = open[0], later1 = p.phase === 'live' && !open.length ? d.payments.find((x) => !x.paid_on && !x.monthly && !x.due_on) : undefined;
  const left = d.payments.reduce((n, x) => n + (x.paid_on || !x.due_on ? 0 : whole(x)), 0), soon = d.payments.find((x) => !x.paid_on && !x.monthly && x.due_on), alone = p.phase === 'live' && (d.plan?.state === 'self' || d.plan?.state === 'ended') && !(d.plan?.agreed?.starts && d.plan.agreed.starts > today()) && !d.deliverables.some((x) => x.kind === 'guide'); // Without care agreed: not before the 30 included days are over.
  const moved = readyBy(p, d.proposals, d.payments);
  // One proposal, several projects (src/shared/groups.ts): the proposal that pays for this one, the project with its payments, the others, and this project's parts.
  const sibs = d.siblings ?? [], payer = p.paid_with ? d.proposals.find((x) => x.id === p.paid_with) : undefined, money1 = payer ? sibs.find((x) => x.id === payer.project_id) : undefined;
  const part = (() => { const o = d.proposals.find((x) => x.status === 'accepted' && (x.id === p.paid_with || x.project_id === p.id) && isSplit(x)); if (!o) return null; const gs = groupsOf(o), g = gs.find((x) => !!p.offer_group && x.name === p.offer_group) ?? (o.project_id === p.id ? gs[0] : undefined); return g ? { o, g } : null; })();
  const links: [string, string, string | null, string][] = [['Live site', 'out', p.url, ''], ['Its admin', 'out', p.admin_url, ''], ['Preview', 'shown', p.preview_url, ''], ['Code', 'link', p.repo, '']];
  const showIt = (x: Deliverable) => !who.email ? oops(new Error('Add their email first.')) : hold('deliverables', x, { status: 'ready' }, `${name} gets an email about it`, name);
  const lead = ask ? <Lead text={ask.title} urgent><a className="go" href={`#requests/${ask.id}`}>Review</a></Lead>
    : p.phase === 'paused' || p.phase === 'ended' ? <Lead text={`This project is ${p.phase === 'ended' ? 'over' : 'paused'}.${left > 0 ? ` ${money(left)} is still open. Remove it if nothing more is due.` : ''}${d.plan && ['active', 'late'].includes(d.plan.state) ? ` ${name}'s card is ${d.plan.first_on ? `charged from ${shortDay(d.plan.first_on)}:` : 'still charged'} ${money(whole(d.plan))} a month. If that should end too, cancel it in Stripe.` : ''}`}><button className="btn" onClick={() => phase(p.live_on ? 'live' : 'building')}>Pick it up again</button></Lead>
      : fix ? <Lead text={<>{name} wants changes to {fix.title}</>} urgent><button className="go" onClick={() => setGive(fix)}>Look at it</button></Lead>
        : how ? <Lead text={how} urgent><button className="go" onClick={() => writeTo(who)}>Write to {name}</button></Lead>
        : owed ? <Lead text={<>Not paid yet: {owed.label}, {money(whole(owed))},</>} due={owed.due_on} urgent>{write}</Lead>
        // Once they run it alone, the handover comes before any step left from before launch (the walk after G-101, December 18, 2026).
        : alone ? <Lead text={<>{name} runs it alone. Send the short guide, then remove our access under Access</>}><button className="go" onClick={() => setGive('guide')}>Write the guide</button></Lead>
        : shown ? <Lead text={<>Waiting for {name} to look at: {shown.title}</>}>{write}</Lead>
        : first1?.who === 'client' && !mine.some((s) => s.due_on && due(s.due_on).late) ? <Lead text={<>Waiting for {name}: {first1.title}</>} due={first1.due_on}>{write}</Lead>
        : made && mine[0] ? <Lead text={<>Ready to show: {made.title}</>}><button className="go" onClick={() => showIt(made)}>Show {name}</button></Lead>
        : mine[0] ? <Lead text={mine[0].title} due={mine[0].due_on} urgent={!!mine[0].due_on && due(mine[0].due_on).late}>{LAUNCH.test(mine[0].title) ? <button className="go" onClick={() => setLaunch(true)}>Put it live</button> : /\b(show|try|design)\b/i.test(mine[0].title) ? <button className="go" onClick={() => setGive('new')}>Show {name} something</button> : <button className="go" onClick={() => tick(mine[0], true)}>Done</button>}</Lead>
          : theirs[0] ? <Lead text={<>Waiting for {name}: {theirs[0].title}</>} due={theirs[0].due_on}>{write}</Lead>
          : later1 ? <Lead text={<>All done. {later1.label}, {money(whole(later1))}, can be due now</>}><button className="go" onClick={() => change('payments', later1, { due_on: addDays(today(), 7) }, `${later1.label} is due in a week. ${name} sees it on their page`)}>Make it due</button></Lead>
            : then ? <Lead text={steps.length ? 'All steps are done.' : 'No steps yet. Add the first one below, or move on.'}><button className="go" onClick={() => phase(then.key)}>Move to {phaseName(then.key).toLowerCase()}</button></Lead>
              : care && !soon ? <Lead text={care.text}><button className="go" disabled={care.busy} onClick={care.go}>{care.act}</button></Lead> : d.plan?.state === 'late' ? <Lead text={<>It is live. {name}'s card was declined for {money(whole(d.plan))}. Stripe tries again, and {name} sees it</>}>{write}</Lead> : <Lead text={soon ? <>It is live. {soon.label}, {money(whole(soon))}, is due {due(soon.due_on!).text}</> : 'It is live, and nothing is open.'} />;
  const rest = p.one_time - d.payments.reduce((n, x) => n + (x.monthly ? 0 : x.amount), 0);
  // What was agreed stays: payments for an accepted proposal have tax only if it had.
  const deal = d.proposals.find((x) => x.status === 'accepted'), taxed = deal ? { taxed: !!deal.tax?.rate } : {};
  const split = async () => { const half = Math.round(p.one_time / 2); await create('payments', { project_id: p.id, label: 'First half', amount: half, due_on: today(), monthly: false, ...taxed }); await create('payments', { project_id: p.id, label: 'Second half', amount: p.one_time - half, due_on: null, monthly: false, ...taxed }, 'Two payments are added'); };
  return (
    <main className="pg">
      <a className="backlink" href={`#client/${who.id}`}><Icon n="left" s={16} />{called(who)}</a>
      <header className="head tight"><div><h1>{p.name}<TestTag p={who} /></h1>{p.summary && <p className="lead">{p.summary}</p>}</div><div className="actions"><button className="btn" onClick={() => openAdd({ what: 'project', project: p })}><Icon n="edit" s={18} />Edit</button><Menu label="More" items={p.phase === 'paused' ? [{ v: 'ended', label: 'End the project' }] : p.phase === 'ended' ? [{ v: 'paused', label: 'Pause the project' }] : [{ v: 'paused', label: 'Pause the project' }, { v: 'ended', label: 'End the project' }]} choose={(v) => phase(v as Phase)}><Icon n="more" /></Menu></div></header>
      <nav className="links" aria-label="Links">{links.filter(([, , u]) => u).map(([l, i, u]) => <a key={l} className="btn" href={u!} target="_blank" rel="noreferrer"><Icon n={i} s={17} />{l}</a>)}{!links.some(([, , u]) => u) && <button className="txt" onClick={() => openAdd({ what: 'project', project: p })}>Add the links to the site and its preview</button>}</nav>
      {(payer || sibs.length > 0) && <p className="sibs">{payer ? <>Paid with proposal {payer.number}{money1 && <>, together with <a href={`#project/${money1.id}`}>{money1.name}</a>, which has the payments</>}.</> : <>The same yes made {sibs.map((x, k) => <span key={x.id}>{k > 0 && (k === sibs.length - 1 ? ' and ' : ', ')}<a href={`#project/${x.id}`}>{x.name}</a></span>)} too. The payments for {sibs.length > 1 ? 'all' : 'both'} are here.</>}</p>}
      <PhaseLine phase={p.phase} set={phase} />
      {lead}
      <div className="three">
        <div className="col">
          {active && <Build d={d} agent={agent} />}
          <Block title="Steps" className="stepsblock"><div className="sides">{([['me', 'You'], ['client', name]] as const).map(([side, l]) => <Steps key={side} who={side} title={l} project={p.id} list={steps.filter((s) => s.who === side)} next={Math.max(0, ...steps.map((s) => s.sort)) + 1} tick={tick} client={name} />)}</div></Block>
          {/* What we need from them, as a check-in (Alex #242): right under the steps, where the work is. */}
          <InputDocs id={p.id} name={name} />
          <Block title={`What ${name} gets`} count={d.deliverables.length} act={<button className="txt" onClick={() => setGive('new')}>Add</button>}>{d.deliverables.length ? <ul className="rowlist gives">{d.deliverables.map((x) => <li key={x.id}><div><button className="rowtext" onClick={() => setGive(x)}><Icon n={x.kind} s={19} /><span><b>{x.title}</b><small className={x.status === 'changes' ? 'late' : ''}>{x.status === 'changes' ? `“${x.answer}”` : x.status === 'accepted' ? `Accepted ${x.answered_at ? since(x.answered_at) : ''}${x.answer ? `: “${x.answer}”` : ''}` : x.status === 'ready' ? `${name} can see it${x.kind === 'guide' ? '' : ', no answer yet'}` : 'Only you see it'}</small></span></button>{x.status === 'draft' || x.status === 'changes' ? <button className="btn small" onClick={() => showIt(x)}>{x.status === 'draft' ? `Show ${name}` : 'Ready again'}</button> : x.status === 'accepted' ? <span className="paid"><Icon n="check" s={18} /></span> : null}</div></li>)}</ul> : <p className="quiet-line">Links, files and instructions {name} should look at and accept.</p>}</Block>
          <Block title="Requests" count={d.requests.length}>{d.requests.length ? <ul className="rowlist">{d.requests.map((r) => <RequestRow key={r.id} r={r} who={false} />)}</ul> : <p className="quiet-line">{name} asks for changes on their page, and they show up here.</p>}</Block>
          {!active && <Build d={d} agent={agent} />}
        </div>
        <div className="col">
          <Block title="Dates" act={<button className="txt" onClick={() => openAdd({ what: 'event', person_id: who.id, project_id: p.id })}>Add event</button>}><div className="spans"><div><span>Start</span><DateField className="inline" label="Start" value={p.start_on} set={(start_on) => change('projects', p, { start_on }, 'Start changed')} /></div><div><span>Ready by</span><DateField className="inline" label="Ready by" value={p.due_on} set={(due_on) => change('projects', p, { due_on }, 'Date changed')} /></div><div><span>Live since</span><DateField className="inline" label="Live since" none="Not yet" value={p.live_on} set={(live_on) => change('projects', p, { live_on }, 'Date changed')} /></div></div>{moved && <p><button className="txt" onClick={() => change('projects', p, { due_on: moved }, `Ready by ${shortDay(moved)}. ${name} sees it on their page`)}>Move ready by to {shortDay(moved)}</button></p>}{p.due_on && p.phase !== 'live' && between(today(), p.due_on) >= 0 && <p className="soft">{between(today(), p.due_on) === 1 ? 'One day' : `${between(today(), p.due_on)} days`} left.</p>}{d.events.some((e) => !e.from && dayOf(e.starts_at) >= today()) && <Agenda events={d.events.filter((e) => !e.from)} from={today()} who={false} />}</Block>
          <Block title="Payments" act={<button className="txt" onClick={() => setPay('new')}>Add</button>}>{payer && !d.payments.length ? <p className="quiet-line">Paid with proposal {payer.number}{money1 ? <>. Its payments are on <a href={`#project/${money1.id}`}>{money1.name}</a>.</> : '.'}</p> : d.payments.length ? <><Payments list={d.payments} edit={setPay} cards={d.cards} soon={!!d.person.pay_soon} />{rest > 0 && <p className="quiet-line">{money(rest)} of {money(p.one_time)} isn't planned yet. <button className="txt" onClick={() => create('payments', { project_id: p.id, label: 'The rest', amount: rest, due_on: p.phase === 'live' ? addDays(today(), 7) : null, monthly: false, ...taxed }, 'The rest is added')}>Add it for launch</button></p>}</> : <p className="quiet-line">{p.one_time ? <>{money(p.one_time)} in total. <button className="txt" onClick={split}>Half now, half at launch</button></> : 'No payments yet.'}</p>}{d.plan || d.cards ? <PlanLine plan={d.plan} monthly={careOf(p.monthly, d.proposals.filter((o) => o.status === 'accepted' && o.project_id === p.id))} name={name} /> : p.monthly > 0 && <p className="soft">{p.care ? `${money(p.monthly)} a month for looking after it.` : `Looking after it would be ${money(p.monthly)} a month. They decide after launch.`}</p>}{(d.payments.some((x) => !x.paid_on) || d.person.pay_soon) && <Soon person={d.person} open={d.payments.filter((x) => !x.paid_on && !x.monthly).length} />}</Block>
          {part && <Block title={`What it is, from ${part.o.number}`} count={part.g.items.length}><ul className="rowlist">{part.g.items.map((x, k) => <li key={k}><a href={`#client/${who.id}/proposal/${part.o.id}`}><span><b>{x.text}</b>{x.detail && <small>{x.detail}</small>}</span>{x.price !== 0 && <em>{partPrice(x.price, money)}</em>}</a></li>)}</ul></Block>}
          {d.proposals.length > 0 && <Block title="Proposals"><ul className="rowlist">{d.proposals.map((x) => <li key={x.id}><a href={`#client/${who.id}/proposal/${x.id}`}><span><b>{x.title}</b><small>{x.number}</small></span><em>{money(x.one_time)}</em></a></li>)}</ul></Block>}
        </div>
        <div className="col last">
          {(p.phase !== 'ended' || p.care || !!p.care_size) && <CarePlanBox d={d} name={name} />}
          {p.care && p.phase === 'live' && <Care id={p.id} name={name} />}
          {p.care && p.phase !== 'ended' && <Line id={p.id} name={name} />}
          <Access id={p.id} name={name} />
          <Files d={d} name={name} />
          <Block title="Note" className="notebox"><Private kind="projects" thing={p} field="private_note" hint="Only you see this." /></Block>
        </div>
      </div>
      {pay && <PayForm pay={pay === 'new' ? null : pay} d={d} close={() => setPay(null)} />}
      {give && <GiveForm give={typeof give === 'string' ? null : give} guide={give === 'guide'} d={d} name={name} close={() => setGive(null)} />}
      {launch && <LaunchForm d={d} name={name} close={() => setLaunch(false)} />}
    </main>
  );
}

/** Care as their page offers it (server/stripe.ts `plansOf`): without the gerz.dev line, $10 or less a month was only the line, which costs nothing without care since December 18, 2026. */
const careOf = (dollars: number, yes: ProjectPage['proposals']) => { const o = [...yes].sort((a, b) => +new Date(b.answered_at ?? 0) - +new Date(a.answered_at ?? 0))[0]; return monthly({ monthly: dollars, credit_line: !(o && !o.credit_line && !o.line_free && o.monthly >= NO_CREDIT) }, NO_CREDIT).care; };
/** Where the monthly plan stands. Clients choose it themselves, and Stripe keeps it up to date. */
function PlanLine({ plan, monthly, name }: { plan: Plan | null; monthly: number; name: string }) {
  if (!plan) return monthly > 0 ? <p className="soft">After launch, {name} can choose the care plan for {money(monthly)} a month, or run it themselves.</p> : null;
  // Care agreed on the call (src/shared/careflow.ts), until the card plan runs.
  const deal = plan.agreed, pr = plan.promo;
  // The promotion signed with it (src/shared/careflow.ts), and when it ends: the first charge at the full price again.
  const promo = !pr ? '' : ` ${promoText(pr, plan.amount)}${pr.kind === 'half' ? (pr.ends ? `: until ${shortDay(pr.ends)}${['active', 'late', 'ending'].includes(plan.state) ? `, ${pr.left} of ${pr.months} left` : ''}` : ', from the first charge') : `: ${pr.paid ? 'paid' : `${pr.due ? `due ${shortDay(pr.due)}` : 'due on the first charge day'}, not paid yet`}${pr.ends ? `; the card plan charges from ${shortDay(pr.ends)}` : ''}`}.`;
  if (deal && (plan.state === 'offer' || plan.state === 'self')) return <p className="soft">{deal.plan === 'none' ? `No care after the first 30 days${plan.amount ? `: ${name} cancelled it before it began` : ', as agreed'}. Hand it over ${deal.starts ? `on ${shortDay(deal.starts)}` : `on the later of ${shortDay(addDays(deal.since, INCLUDED_DAYS))} or launch`}.` : `Agreed on the call: ${planPrice(deal.plan, plan.amount)}${plusTax(plan.tax)}${deal.plan === 'year' ? ' a month of tax' : ''}. ${deal.starts ? `The first charge is on ${shortDay(deal.starts)}, once ${name} adds the card on their page.` : `It starts on the later of ${shortDay(addDays(deal.since, INCLUDED_DAYS))} or launch.`}${plan.state === 'offer' ? promo : ''}`}</p>;
  const what = plan.what === 'care' ? 'the care plan' : 'leaving out the gerz.dev line', sum = `${money(plan.amount)}${plusTax(plan.tax)} a month for ${what}`;
  const text = { offer: `Offered on their page: ${sum}, or running it themselves. No answer yet.`, self: `${name} runs it themselves.`, hand: `${sum}, not through Stripe.`, active: `${sum}, by card.${plan.first_on ? ` Nothing is charged until ${shortDay(plan.first_on)}.` : plan.renews_on ? ` Next on ${shortDay(plan.renews_on)}.` : ''}`, late: `${sum}. Their card was declined${plan.failed_on ? ` on ${shortDay(plan.failed_on)}` : ''}. Stripe tries again, and they see it on their page.${plan.ends_on ? ` ${name} stopped the plan, it ends on ${shortDay(plan.ends_on)}.` : ''}`, ending: `${sum}. ${name} stopped it, it ends on ${plan.ends_on ? shortDay(plan.ends_on) : 'the next date'}.`, ended: `The plan ended${plan.ends_on ? ` on ${shortDay(plan.ends_on)}` : ''}. ${name} runs it themselves.` }[plan.state];
  return <p className={plan.state === 'late' ? 'late' : 'soft'}>{text}{promo}</p>;
}
function Steps({ who, title, project, list, next, tick, client }: { who: Step['who']; title: string; project: number; list: Step[]; next: number; tick: (s: Step, on: boolean) => void; client: string }) {
  const [text, setText] = useState(''), [open, setOpen] = useState<number | null>(null), [past, setPast] = useState(false), todo = list.filter((s) => !s.done_at), done = list.filter((s) => s.done_at);
  const add = async (e: FormEvent) => { e.preventDefault(); const t = text.trim(); if (!t) return; setText(''); if (!(await create('steps', { project_id: project, title: t, who, sort: next, visible: true }))) setText(t); };
  const row = (s: Step) => open === s.id ? <li key={s.id} className="stepopen"><StepForm s={s} client={client} close={() => setOpen(null)} /></li>
    : <li key={s.id} className={s.done_at ? 'done' : ''}><Tick on={!!s.done_at} set={(on) => tick(s, on)} label={s.title} /><button className="rowtext" onClick={() => setOpen(s.id)}><span><b>{s.title}</b>{(s.due_on || !s.visible) && !s.done_at && <small>{s.due_on && <span className={due(s.due_on).late ? 'late' : ''}>{due(s.due_on).late ? due(s.due_on).text : `Due ${due(s.due_on).text}`}</span>}{!s.visible && <span className="hid"><Icon n="hidden" s={15} />{client} doesn't see it</span>}</small>}</span></button></li>;
  return <div><h3>{title}{todo.length > 0 && <span>{todo.length}</span>}</h3><ul className="steplist">{todo.map(row)}{past && done.map(row)}</ul>
    <form onSubmit={add} className="addstep"><Icon n="plus" s={18} /><input value={text} onChange={(e) => setText(e.target.value)} placeholder={who === 'me' ? 'Add a step' : `Something ${client} does`} aria-label={`Add a step for ${title}`} />{text.trim() && <button className="btn small">Add</button>}</form>
    {done.length > 0 && <button className="txt" aria-expanded={past} onClick={() => setPast(!past)}>{past ? 'Hide what is done' : `${done.length} done`}</button>}</div>;
}
function StepForm({ s, client, close }: { s: Step; client: string; close: () => void }) {
  const [f, setF] = useState({ title: s.title, detail: s.detail, due_on: s.due_on, visible: s.visible, who: s.who }), [was] = useState(f), edit = useEdit('steps', s);
  const save = async (e?: FormEvent) => { e?.preventDefault(); const b = { ...f, title: f.title.trim() || was.title }; if (JSON.stringify(b) === JSON.stringify(was) || (await edit.save(b, 'Step changed'))) close(); };
  return <form className="stepform" onSubmit={save} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}><input autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} aria-label="Step" /><Area value={f.detail} min={1} onChange={(e) => setF({ ...f, detail: e.target.value })} placeholder="Details" aria-label="Details" />
    <div className="steprow"><DateField label="Due" value={f.due_on} set={(due_on) => setF({ ...f, due_on })} /><Seg label="Whose step" value={f.who} items={[['me', 'You'], ['client', client]]} set={(who) => setF({ ...f, who })} /></div><Switch on={f.visible} set={(visible) => setF({ ...f, visible })}>{client} sees it</Switch>{edit.newer}
    <div className="actions"><button type="button" className="btn bad" onClick={() => { close(); remove('steps', s.id, `Removed: ${s.title}`); }}>Remove</button><i /><button type="button" className="btn" onClick={close}>Cancel</button><button className="btn solid">Save</button></div></form>;
}
const METHODS = ['Card', 'Bank transfer', 'Zelle', 'Venmo', 'Cash App', 'Affirm', 'Klarna', 'Check', 'Cash'].map((v) => ({ v, label: v }));
function PayForm({ pay, d, close }: { pay: Payment | null; d: ProjectPage; close: () => void }) {
  const others = useOthers();
  const [f, setF] = useState({ label: pay?.label ?? '', amount: pay?.amount ?? 0, due_on: pay ? pay.due_on : today(), paid_on: pay?.paid_on ?? null, method: pay?.method ?? '', monthly: pay?.monthly ?? false, taxed: pay ? pay.tax > 0 : null as boolean | null, dual: pay ? !!pay.dual : d.proposals.some((o) => o.status === 'accepted' && o.card_pricing === 'dual') }), [busy, setBusy] = useState(false), fixed = !!pay && (pay.card || (pay.monthly && pay.state === 'failed')), usual = f.monthly ? rateFor(d.tax, d.person, 'care') : kindRate(d.tax, d.person, d.project.kind), plan = !pay && f.monthly ? d.plan : null, rate = pay?.tax_rate || plan?.by?.rate || usual, taxed = f.taxed ?? (!plan || !!plan.tax), edit = useEdit<Payment & { taxed?: boolean }>('payments', pay ? { ...pay, taxed: pay.tax > 0 } : undefined); // A new month of care has the tax the client chose it with.
  // What they will pay. Not said while sales tax is off again: a taxed month gets another amount. Only a plan accepted before December 18, 2026 has hosting in care (src/shared/tax.ts).
  const hosting = plan?.by?.hosting ?? (d.tax ? 0 : undefined), cents = pay?.tax && pay.amount === f.amount && pay.monthly === f.monthly ? pay.tax * 100 : !f.monthly ? taxCents(f.amount, rate) : hosting === undefined ? 0 : careCents(f.amount, rate, hosting);
  // A payment of a proposal where only some projects are taxed has the rate of the taxed share, such as 3.52%. It says the real rate.
  const share = d.proposals.find((o) => o.status === 'accepted' && o.tax?.part != null && Math.abs(payRate(o) - rate) < 1e-6), said = share ? `${share.tax!.rate}% sales tax on the taxed share` : `${rate}% sales tax`;
  const save = async (e: FormEvent) => { e.preventDefault(); setBusy(true); const { taxed: _, ...own } = f, b: Partial<Payment> & { taxed?: boolean } = fixed ? { label: f.label.trim() || pay.label } : { ...own, ...(rate ? { taxed, tax_rate: rate } : {}), label: f.label.trim() || 'Payment', method: f.method || null }; if (pay ? await edit.save(b, 'Saved') : await create('payments', { project_id: d.project.id, ...b }, `${b.label} is added`)) return close(); setBusy(false); };
  return <Sheet title={pay ? 'Payment' : 'New payment'} close={close}><form className="form" onSubmit={save}>
    <Field label="For what" wide={fixed}><input value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="Deposit" autoComplete="off" /></Field>{fixed ? <p className="said wide">{pay.card ? `${money(pay.charged ?? whole(pay))}, paid by card${pay.charged && Math.abs(pay.charged - whole(pay)) >= 0.005 ? `, the card price of ${money(whole(pay))}` : ''}. To give money back, refund it in Stripe. It changes here by itself.` : `${money(whole(pay))}. Stripe collects this one every month and keeps trying. It changes here by itself.`}</p> : <><Field label="Amount" group><Dollars label="Amount" value={f.amount} set={(amount) => setF({ ...f, amount })} /></Field>
    <Field label="Due" group><DateField label="Due" value={f.due_on} set={(due_on) => setF({ ...f, due_on })} /></Field><Field label="Paid" group><DateField label="Paid" none="Not yet" value={f.paid_on} set={(paid_on) => setF({ ...f, paid_on })} /></Field>
    {f.paid_on && <Field label="How" group wide><Select label="How" value={f.method} items={METHODS} none="Not noted" set={(method) => setF({ ...f, method })} /></Field>}
    <div className="f wide"><Switch on={f.monthly} set={(monthly) => setF({ ...f, monthly })}>Every month</Switch>{rate > 0 && <Switch on={taxed} set={(taxed) => setF({ ...f, taxed })}>Plus {said}{f.monthly && !!hosting && `, not on the ${money(hosting)} of hosting`}{taxed && cents > 0 && `: ${money(whole({ amount: f.amount, tax: cents / 100 }))} together`}</Switch>}{!f.monthly && <Switch on={f.dual} set={(dual) => setF({ ...f, dual })}>{f.dual && f.amount > 0 ? <>Two prices: {money(byCard({ amount: f.amount, tax: rate && taxed ? cents / 100 : 0, tax_rate: rate, dual: true }))} by card{others ? <>, {money(whole({ amount: f.amount, tax: rate && taxed ? cents / 100 : 0 }))} paid another way ({others})</> : '. No other way to pay is set up under Money, so they see only this'}</> : 'Two prices: the card price, and a lower one for paying another way'}</Switch>}</div></>}
    {edit.newer}
    <footer>{pay && !fixed && <button type="button" className="btn bad" onClick={() => { close(); remove('payments', pay.id, `Removed: ${pay.label}`); }}><Icon n="trash" s={18} />Remove</button>}<i /><button type="button" className="btn" onClick={close}>Cancel</button><button className="go" disabled={busy || !f.amount}>Save</button></footer></form></Sheet>;
}
/** Going live is one moment with several chores. This does them together: the address, the date of the second payment and the email. */
function LaunchForm({ d, name, close }: { d: ProjectPage; name: string; close: () => void }) {
  const p = d.project, [url, setUrl] = useState(p.url ?? ''), [tell, setTell] = useState(true), [busy, setBusy] = useState(false), owed = d.payments.filter((x) => !x.paid_on && !x.monthly && !x.due_on);
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); const u = url.trim();
    try { await settled(); const r = await api(`admin/projects/${p.id}`, { phase: 'live', tell, ...(u ? { url: /^https?:/i.test(u) ? u : `https://${u}` } : {}) }); if (r?.emailed === false) mailed(r, name); else note(tell ? `${p.name} is live, and ${name} got an email` : `${p.name} is live`); refresh(); close(); } catch (x) { oops(x); setBusy(false); }
  };
  return <Sheet title="Put it live" close={close}><form className="form" onSubmit={save}>
    <Field label="Its address" wide><input value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="theirsite.com" required={p.kind !== 'app' && p.kind !== 'other'} autoComplete="off" data-first /></Field>
    {owed.length > 0 && <p className="said wide">{owed.map((x) => `${x.label}, ${money(whole(x))}`).join(' and ')}: due a week from today. {name} sees it on their page.</p>}
    <div className="f wide"><Switch on={tell} set={setTell}>Email {name} that it is live{owed.length > 0 && ', and what is due'}</Switch></div>
    <footer><i /><button type="button" className="btn" onClick={close}>Not yet</button><button className="go" disabled={busy}>{busy ? 'One moment…' : 'It is live'}</button></footer></form></Sheet>;
}
const GUIDE = "Your web address: registered at [company], in your name.\n\nHosting: [company], about [$] a month, paid by you. You got an email to sign in there.\n\nChanging texts and pictures: [how]\n\nUpdates and backups: [what to do, and how often]\n\nIf something breaks, write to us.";
function GiveForm({ give, guide, d, name, close }: { give: Deliverable | null; guide: boolean; d: ProjectPage; name: string; close: () => void }) {
  const early = ['planning', 'design'].includes(d.project.phase), fresh = !give && !guide && !d.deliverables.some((x) => (early ? /design/i : /ready to try/i).test(x.title));
  const [f, setF] = useState({ title: give?.title ?? (guide ? 'How to run it yourself' : fresh && early ? 'The design' : fresh && d.project.phase !== 'live' ? `Your ${d.project.kind === 'app' ? 'app' : 'website'}, ready to try` : ''), kind: give?.kind ?? (guide ? 'guide' : 'link') as Deliverable['kind'], note: give?.note ?? (guide ? GUIDE : ''), url: give?.url ?? (fresh && !early ? d.project.preview_url ?? d.deliverables.find((x) => x.kind === 'link')?.url ?? '' : ''), file_id: give?.file_id ?? null as number | null }), [show, setShow] = useState(give ? give.status !== 'draft' : true), [busy, setBusy] = useState(false);
  const edit = useEdit('deliverables', give ?? undefined), tells = show && !(give && ['accepted', 'ready'].includes(give.status));
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); const u = f.url.trim();
    const gap = f.kind === 'guide' && show && f.note.match(/\[[^\]\n]{1,}\]/)?.[0]; if (gap) { note(`There is still a gap to fill in: ${gap}`, { bad: true }); return setBusy(false); }
    const b = { title: f.title.trim(), kind: f.kind, note: f.note, url: f.kind === 'link' && u ? (/^https?:/i.test(u) ? u : `https://${u}`) : null, file_id: f.kind === 'file' ? f.file_id : null, ...(show ? (give && ['accepted', 'ready'].includes(give.status) ? {} : { status: 'ready' as const }) : { status: 'draft' as const }) };
    const r = give ? await edit.save(b, 'status' in b && b.status === 'ready' ? undefined : 'Saved') : await create('deliverables', { project_id: d.project.id, ...b }, show ? undefined : 'Saved');
    if (r) { if (tells) { if (r.emailed === false) mailed(r, name); else note(`${name} got an email about it`); } return close(); } setBusy(false);
  };
  return <Sheet title={give ? give.title : `Something for ${name}`} close={close}><form className="form" onSubmit={save}>
    {give?.status === 'changes' && <p className="said wide"><b>{name} wants changes:</b> {give.answer}</p>}
    <Field label="What is it?" wide group><Seg className="full" label="What is it?" value={f.kind} items={[['link', 'A link'], ['file', 'A file'], ['guide', 'Instructions']]} set={(kind) => setF({ ...f, kind })} /></Field>
    <Field label="Title" wide><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required placeholder="Design of all screens" autoComplete="off" data-first /></Field>
    {f.kind === 'link' && <Field label="Link" wide><input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} inputMode="url" required autoComplete="off" /></Field>}
    {f.kind === 'file' && <Field label="File" hint={d.files.length ? undefined : 'Add it under Files first.'} wide group><Select label="File" value={String(f.file_id ?? '')} items={d.files.map((x) => ({ v: String(x.id), label: x.name, hint: size(x.size) }))} none="Choose a file" set={(v) => setF({ ...f, file_id: Number(v) })} /></Field>}
    <Field label={f.kind === 'guide' ? 'The instructions' : 'A few words about it'} wide group><FormatArea value={f.note} who={name} aria-label={f.kind === 'guide' ? 'The instructions' : 'A few words about it'} min={f.kind === 'guide' ? 6 : 2} onChange={(note) => setF((x) => ({ ...x, note }))} /></Field>
    <div className="f wide"><Switch on={show} set={setShow}>{name} can see it{f.kind !== 'guide' && ' and answer'}</Switch></div>
    {edit.newer}
    <footer>{give && <button type="button" className="btn bad" onClick={() => { close(); remove('deliverables', give.id, `Removed: ${give.title}`); }}><Icon n="trash" s={18} />Remove</button>}<i /><button type="button" className="btn" onClick={close}>Cancel</button><button className="go" disabled={busy}>{tells ? `Save and email ${name}` : 'Save'}</button></footer></form></Sheet>;
}
function Files({ d, name }: { d: ProjectPage; name: string }) {
  const [busy, setBusy] = useState(0), [over, setOver] = useState(false), pick = useRef<HTMLInputElement>(null);
  const send = (list: FileList | null) => uploading(async () => {
    const files = [...(list ?? [])]; if (!files.length) return; setBusy(files.length);
    for (const f of files) {
      if (f.size > 3e6) { note(`${f.name} is larger than 3 MB. Share it as a link instead.`, { bad: true }); setBusy((n) => n - 1); continue; }
      try { const data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(new Error(`${f.name} could not be read.`)); r.readAsDataURL(f); }); await api(`admin/projects/${d.project.id}/files`, { name: f.name, type: f.type || 'application/octet-stream', data }); } catch (e) { oops(e); }
      setBusy((n) => n - 1);
    }
    if (pick.current) pick.current.value = ''; refresh();
  });
  const drag = { onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }, onDragLeave: () => setOver(false), onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); send(e.dataTransfer.files); } };
  return <div {...drag} className={over ? 'dropfile' : ''}><Block title="Files" count={d.files.length} act={<span className="both">{d.files.length > 0 && <a className="txt" href={`/api/admin/projects/${d.project.id}/files`} title="Everything in one zip, also what came by email">Download</a>}<button className="txt" disabled={!!busy} onClick={() => pick.current!.click()}>{busy ? 'Adding…' : 'Add'}</button></span>}><input ref={pick} type="file" multiple hidden onChange={(e) => send(e.target.files)} />{d.files.length ? <ul className="rowlist">{d.files.map((f) => <li key={f.id}><a href={`/api/admin/project-files/${f.id}`} download={f.name}><Icon n="file" s={19} /><span><b>{f.name}</b><small>{size(f.size)}, from {f.by === 'me' ? 'you' : name}, {shortDay(dayOf(f.created_at))}</small></span></a></li>)}</ul> : <p className="quiet-line">Drop files here, up to 3 MB each. {name} sees one once it is part of what they get.</p>}</Block></div>;
}
