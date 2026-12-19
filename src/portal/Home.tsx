import { useState } from 'react';
import { flat } from '../shared/markup';
import { DESIGN, LAUNCH } from '../shared/parts';
import { PHASES } from '../shared/platform';
import { plusTax } from '../shared/tax';
import { bare, clock, daysTo, money, near, up, web } from './api';
import { AccessRow, AccessTurn, useAccessToDo } from './Access';
import { TurnCard, turnDue, turnName } from './cards';
import { first, isLive, isOpen, late, newMessages, said, onCare, soon, STATUS, thing, turns, wantsFile, type Proj } from './logic';
import { Empty, Face, Go, Icon, Line, Row, Top, toTop, usePortal } from './ui';
import Review from './Review';
import { AppHint } from './AppHint';
import { CheckInTurn, useCheckIns } from './CheckIn';

const hello = () => { const h = new Date().getHours(); return h < 5 ? 'Hello' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

/** One page that always says where the project is and what comes next. */
export default function Home() {
  const { home, project: p, pick } = usePortal(), [big, setBig] = useState(''), access = useAccessToDo(), checkins = useCheckIns(), list = turns(home, p), live = isLive(p), doable = live && !home.cards ? list.filter((t) => t.kind !== 'payment') : list, main = doable.find((t) => t.key === big) ?? doable[0], rest = list.filter((t) => t !== main && (t.kind !== 'message' || t.asks));
  // Every other project that is still going on, with what comes next there: one yes can make two projects, and both belong on this page.
  const others = home.projects.filter((x) => x !== p).map((x) => ({ x, n: turns(home, x).filter((t) => (t.kind !== 'offer' || t.offer.project_id === x.id) && t.kind !== 'message').length })).filter((o) => o.n || o.x.phase !== 'ended');
  const who = first(home.me.name), next = p?.steps.filter((s) => s.who === 'me' && !s.done_at) ?? [], fix = p?.deliverables.find((d) => d.status === 'changes'), agreed = home.proposals.find((o) => o.status === 'accepted');
  // Without a project, and every proposal answered no or run out: no promise of a project to come, and no hint to keep the page. The newest one says which.
  const gone = !p && !agreed && home.proposals.length > 0 && home.proposals.every((o) => o.status === 'declined' || (o.status === 'sent' && late(o))) ? (home.proposals[0].status === 'declined' ? 'no' : 'late') : null;
  const url = web(p?.url), fresh = live && !!p?.live_on && daysTo(p.live_on) > -7, passed = p?.phase === 'review' && p.deliverables.some((d) => d.status === 'accepted' && d.kind === 'link' && !DESIGN.test(d.title)) && !next.some((s) => !LAUNCH.test(s.title));
  return <>
    <Top title={fresh ? `It's live${who ? `, ${who}` : ''}.` : `${hello()}${who ? `, ${who}` : ''}.`} sub={p ? undefined : main ? undefined : agreed ? "It's agreed. We're setting up your project now." : gone ? undefined : 'This is where your project will live.'}>{p && <Line p={p} />}{live && url && <a className="visit" href={url} target="_blank" rel="noreferrer"><span>{bare(url)}</span><Icon n="out" /></a>}</Top>
    <div className="wide body two">
      <div>
        <CheckInTurn list={checkins} project={p?.id} />
        {!main && access?.ask ? <AccessTurn ask={access.ask} /> : main ? <section className="sheet turn" key={main.key} aria-labelledby="turn"><p className="tag" id="turn"><b>{(main.kind === 'answer' || main.kind === 'message') && !main.asks ? 'News' : main.kind === 'payment' && !home.cards ? 'To pay' : 'Your turn'}</b>{turnDue(main) && <span>{turnDue(main)}</span>}</p><TurnCard t={main} /></section>
          : checkins?.docs.some((x) => x.status === 'open') ? null
          : live ? <section className="sheet turn" aria-labelledby="turn">{!rest.length && <p className="tag"><b>Nothing for you to do</b></p>}<div className="try"><h2 id="turn">Want something changed?</h2><p>New opening hours, another picture, a whole new page. Tell us in your own words.{p?.care ? '' : ' If it costs something, we tell you the price first.'}</p><div className="acts"><Go href="#changes">Ask for a change</Go></div></div></section>
          : p ? <section className="sheet turn quiet" aria-labelledby="turn"><p className="tag" id="turn"><b>Nothing for you to do</b></p><div className="try">{fix && p.phase !== 'paused' && p.phase !== 'ended' ? <><h2>We're changing it: {fix.title}</h2>{fix.answer && <p>You wrote: {fix.answer}</p>}<p>We'll email you when you can look at it again.</p></> : <><h2>{p.phase === 'paused' ? "We're taking a break." : p.phase === 'ended' ? 'This project is over.' : passed ? 'You said yes. Now we put it live.' : "We're on it."}</h2>{p.phase === 'paused' || p.phase === 'ended' ? <p>Write to us any time.</p> : passed ? <p>We'll email you the moment it's out.</p> : <><p>We'll email you when there's news.</p>{next[0] && <p><b>Next:</b> {next[0].title}.{next[0].due_on && daysTo(next[0].due_on) >= 0 && ` Planned for ${near(next[0].due_on)}.`}</p>}</>}</>}</div></section>
          : <section className="sheet turn quiet" aria-labelledby="turn"><p className="tag" id="turn"><b>Nothing for you to do</b></p><div className="try"><h2>{agreed ? `Next: ${agreed.title}` : gone === 'no' ? 'You said no to this proposal.' : gone ? 'This proposal has run out.' : 'We are just getting started.'}</h2><p>{agreed ? "You'll see every step here, and we'll email you when it's your turn." : gone === 'no' ? 'If anything changes, write to us.' : gone ? "Write to us if you'd like a new one." : "Once we agree on what to build, you'll follow every step here: how it looks, what's ready to try, and what comes next."}</p></div></section>}
        {p && (main || !access?.ask) && !(main?.kind === 'step' && access?.ask && /\binvit/i.test(`${main.step.title} ${main.step.detail}`)) && <AccessRow n={access} wrap />}
        {!gone && <AppHint />}
        {main && live && <div className="rows"><Row href="#changes" icon="pen" title="Want something changed?" text="Tell us in your own words" /></div>}
        {p && <Review p={p} />}
        {rest.length > 0 && <section className="group"><h2>{main ? 'After that' : 'Also open'}</h2><div className="rows">{rest.map((t) => <Row key={t.key} icon={t.kind === 'answer' || t.kind === 'message' ? 'chat' : t.kind === 'offer' ? 'offer' : t.kind === 'payment' ? 'card' : t.kind === 'step' ? 'check' : 'window'} title={turnName(t)} text={turnDue(t)} href={t.kind === 'payment' ? '#payments' : t.kind === 'message' ? '#messages' : t.kind === 'answer' ? `#changes/${t.request.id}` : undefined} onClick={() => { setBig(t.key); toTop(); }} />)}</div></section>}
        {others.length > 0 && <section className="group"><h2>On your other projects</h2><div className="rows">{others.map(({ x, n }) => <Row key={x.id} icon={x.kind === 'app' ? 'phone' : 'window'} title={x.name} text={n ? (n === 1 ? 'One thing is waiting for you' : `${n} things are waiting for you`) : whatNext(x)} dot={n > 0} onClick={() => { pick(x.id); scrollTo({ top: 0 }); }} />)}</div></section>}
        {p && live && <Care p={p} above={main?.kind === 'answer' ? main.request.id : 0} />}
        {p && <Plan p={p} />}
        {!p && home.proposals.filter((o) => o.status !== 'sent' || late(o)).length > 0 && <section className="group"><h2>Your proposals</h2><div className="rows">{home.proposals.filter((o) => o.status !== 'sent' || late(o)).map((o) => <Row key={o.id} href={`#proposal/${o.id}`} icon="offer" title={o.title} text={o.status === 'accepted' ? 'Agreed' : o.status === 'declined' ? 'You said no' : 'This price has run out'} />)}</div></section>}
      </div>
      <aside>{main?.kind !== 'message' && <Latest />}{p && <Dates p={p} />}{p && <Links p={p} files={!(main?.kind === 'step' && wantsFile(main.step))} />}</aside>
    </div>
  </>;
}

/** What comes next on a project where nothing waits for them: the next step, whoever's it is, or where it stands. */
const whatNext = (x: Proj) => { const s = x.steps.find((y) => !y.done_at); return x.phase === 'paused' ? 'On pause' : s && !isLive(x) ? `Next: ${s.title}` : isLive(x) ? 'Live' : PHASES.find((y) => y.key === x.phase)?.client ?? ''; };

/** The latest word from Alex, with a face to it. */
function Latest() {
  const { home } = usePortal(), m = [...home.messages].reverse().find((x) => x.from === 'alex'), n = newMessages(home);
  return <section className="note"><div className="by"><Face /><div><b>Alex</b><span>{m ? up(near(m.created_at)) : `We answer ${soon(home, onCare(home))}`}</span></div>{n > 0 && <i className="n">{n} new</i>}</div>
    <p>{m ? (flat(m.text).length > 180 ? `${flat(m.text).slice(0, 180).replace(/\s+\S*$/, '')}...` : flat(m.text)) : "Questions? Write to us here."}</p><a className="link" href="#messages">{m ? 'Read and answer' : 'Write to us'}</a></section>;
}
function Dates({ p }: { p: Proj }) {
  // Alex's calendar names the client ("Call with Nora"). Here it is the other way around. A call that is over is no longer coming up.
  const ahead = (e: Proj['events'][number]) => (e.all_day ? daysTo(e.ends_at ?? e.starts_at) >= 0 : +new Date(e.ends_at ?? e.starts_at) + (e.ends_at ? 0 : 36e5) > Date.now()), named = (e: Proj['events'][number]) => (e.kind === 'call' ? e.title.replace(/^Call( with .+)?$/, 'Call with Alex') : e.title);
  const soon = p.events.filter(ahead).sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at)).slice(0, 4), end = p.due_on && !['live', 'paused', 'ended'].includes(p.phase) && daysTo(p.due_on) >= 0 && !soon.some((e) => e.kind === 'launch') ? p.due_on : null;
  if (!soon.length && !end) return null;
  return <section className="group"><h2>Coming up</h2><ul className="dates">{soon.map((e) => <Date1 key={e.id} on={e.starts_at} title={named(e)} text={e.all_day ? '' : clock(e.starts_at)} link={web(e.link)} />)}{end && <Date1 on={end} title={`Your ${thing(p)} should be ready`} text="" link={null} />}</ul></section>;
}
const Date1 = ({ on, title, text, link }: { on: string; title: string; text: string; link: string | null }) => {
  const d = new Date(/T/.test(on) ? on : `${on}T12:00`), n = daysTo(on);
  return <li><time dateTime={on}><b>{d.getDate()}</b><span>{d.toLocaleDateString('en-US', { month: 'short' })}</span></time><div><b>{title}</b><span>{[n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long' }), text].filter(Boolean).join(', ')}</span>{link && <a className="link" href={link} target="_blank" rel="noreferrer">Join the call</a>}</div></li>;
};
/** `files`: the row to send files, unless the card above already has that button. */
function Links({ p, files }: { p: Proj; files: boolean }) {
  const admin = web(p.admin_url), pre = web(p.preview_url);
  if (isLive(p) ? !admin : ['paused', 'ended'].includes(p.phase) || (!pre && !files)) return null;
  return <section className="group"><h2>Quick links</h2><div className="rows">{isLive(p) && admin && <Row out href={admin} icon="gear" title="Your admin" text="Change things yourself" />}{!isLive(p) && pre && <Row out href={pre} icon="window" title="See it as it is today" text={p.phase === 'review' ? 'The version you can try' : 'Still being built, so expect loose ends'} />}{!isLive(p) && files && <Row href="#files" icon="image" title="Send photos or files" />}</div></section>;
}
/** What the monthly fee did. Only counts what really happened. */
function Care({ p, above }: { p: Proj; /** The change that is already shown above. */ above: number }) {
  const plan = p.plan, choice = plan && plan.state === 'offer' && !plan.agreed, late = plan?.state === 'late', agreed = plan?.state === 'offer' && plan.agreed && plan.agreed.plan !== 'none' && plan.agreed.starts ? plan.agreed : null;
  const done = p.requests.filter((r) => r.status === 'live'), open = p.requests.filter((r) => isOpen(r) && r.id !== above);
  // Once they run it themselves, that is settled. The offer stays under Payments and is not repeated here.
  if (!p.care && !choice && !agreed && !late && !done.length && !open.length) return null;
  const list = p.care || late || done.length + open.length > 0;
  return <>{list && <section className="group"><h2>{p.care ? 'Your care plan' : late ? 'Your monthly plan' : 'Your changes'}</h2><div className="sheet care">
    {p.care && <p>We look after your hosting (updates, a daily check, backups) and small changes, in your own accounts.{!!p.plan?.amount && <> {money(p.plan.amount)}{plusTax(p.plan.tax)} a month{!p.plan.ends_on && ', and you can stop any month'}.</>}</p>}
    {done.length > 0 && <dl><div><dd>{done.length}</dd><dt>{done.length === 1 ? 'change made' : 'changes made'}</dt></div><div><dd>{open.length}</dd><dt>in progress</dt></div>{p.live_on && <div><dd>{Math.max(1, -daysTo(p.live_on))}</dd><dt>{daysTo(p.live_on) >= -1 ? 'day live' : 'days live'}</dt></div>}</dl>}
    {open[0] && <a className="link" href={`#changes/${open[0].id}`}>{open[0].title}: {said(open[0])?.asks ? 'waiting for your answer' : STATUS[open[0].status].name.toLowerCase()}</a>}
    {late && <p className="bad">Your card didn't go through. <a href="#payments">Change the card</a></p>}
    {plan?.ends_on && ['ending', 'late'].includes(plan.state) && <p>It stops on {near(plan.ends_on)}.</p>}
  </div></section>}
  {agreed && <section className="group"><h2>Your care</h2><div className="sheet care"><p>Care starts on {near(agreed.starts!)}, as agreed in your proposal. Nothing is charged before then, and you can cancel any time.</p><a className="link" href="#payments">{plan?.first_on !== undefined ? 'Add your card' : 'See your care plan'}</a></div></section>}
  {choice && <section className="group"><h2>Who looks after it now?</h2><div className="sheet care"><p>You or us. If you run it yourself, you pay us nothing more. Both are fine, and there is no hurry.</p><a className="link" href="#payments">Choose what suits you</a></div></section>}</>;
}
/** Every step, done and to come. Folded away once the project is live. */
function Plan({ p }: { p: Proj }) {
  const done = p.steps.filter((s) => s.done_at).sort((a, b) => +new Date(b.done_at!) - +new Date(a.done_at!)), todo = p.phase === 'ended' ? [] : p.steps.filter((s) => !s.done_at), [all, setAll] = useState(false), over = isLive(p) && !todo.length;
  if (!p.steps.length) return isLive(p) || p.phase === 'paused' || p.phase === 'ended' ? null : <section className="group"><h2>The plan</h2><Empty icon="check" title="The steps will appear here."><p>As soon as we've planned them, you'll see what we do and what we need from you.</p></Empty></section>;
  if (over && !all) return <section className="group"><button className="link" onClick={() => setAll(true)}>Show what has been done</button></section>;
  if (!todo.length && !done.length) return null;
  const step = (s: Proj['steps'][number], i: number) => <li key={s.id} className={i === 0 ? 'next' : ''}><i aria-hidden /><div><b>{s.title}</b><span>{s.who === 'client' ? 'You' : 'Alex'}{s.due_on && `, ${daysTo(s.due_on) < 0 ? 'was planned for' : 'by'} ${near(s.due_on)}`}</span></div></li>;
  const past = (s: Proj['steps'][number]) => <li key={s.id} className="done"><i aria-hidden><Icon n="check" /></i><div><b>{s.title}</b><span>Done {near(s.done_at!)}</span></div></li>;
  // While steps are ahead, the plan is one line that opens: what to do now stands in the card above (Georgii, December 19, 2026: too much text after the yes).
  if (todo.length) return <details className="fold plan-fold"><summary><span>The plan <small>Step {done.length + 1} of {done.length + todo.length}</small></span><Icon n="down" /></summary><ol className="plan">{[...done].reverse().map(past)}{todo.map(step)}</ol></details>;
  const shown = [...(all ? done : done.slice(0, 2))].reverse();
  return <section className="group"><h2>What has been done</h2>{done.length > shown.length && <button className="link before" onClick={() => setAll(true)}>Show {done.length - shown.length} earlier</button>}<ol className="plan">{shown.map(past)}</ol></section>;
}
