import { useState } from 'react';
import type { Next, ReplyClock, Today as Data } from '../shared/platform';
import { money } from './api';
import { openAdd } from './Add';
import { Agenda } from './Dates';
import { useData } from './store';
import { brief, yesterdayLine, type Data as Sources, type Yesterday } from './sources';
import Setup from './Setup';
import { addDays, due, local, longDay, since, today, until } from './time';
import { Block, Bones, Loading, Trouble } from './ui';
import { Alarm, Checked } from './Watch';
import { offer } from './desk';
import { notShown } from './adwords';
import { BING, creditLine, type Bing } from './Bing';
import { linkTo, step, VERB } from './where';
import { Badge, NotifyNudge } from './NotifyBits';
import { OwedLine } from './Owed';
import { DueTodo } from './Deadlines';
import { answered, AwayLine, LateClocks, sameClock } from './Clock';
import { WeekNudge } from './Busy';
import MoneyCard from './MoneyCard';
import { LoginsWaiting } from './LoginBox';

type Row = Next & { person: string | null };
const same = (a: Next, b: Next) => a.where === b.where && a.id === b.id;
export function Todo({ n, main = false, clock }: { n: Row; main?: boolean; /** A client on care: "Answered" stops their 24-hour clock. */ clock?: ReplyClock }) {
  // An email: who wrote, the beginning of it, and until when the promised answer is due.
  if (n.by && n.person) { const t = until(n.by); return <li className={`todo${main ? ' first' : ''}`}><div><b>{n.person}</b><p className="words">{n.where === 'thread' ? n.what.replace(/^(Answer(:| them\.)|Read and answer|Answer) /, '').replace(/\.? They have waited \d+ days$/, '') : n.what}</p><p><span className={t.late ? 'late' : t.soon || clock?.soon ? 'soon' : ''}>{t.late ? `Answer is ${t.text}` : `Answer ${t.text}`}</span>{clock && <button type="button" className="txt" onClick={() => answered(clock)}>Answered</button>}</p>{n.back && <p><span className="late">Emails to them come back. Check the address</span></p>}</div><a className={main ? 'go' : 'btn'} href={linkTo(n.where, n.id)} aria-label={`${VERB[n.where]}: ${n.person}`}>{VERB[n.where]}</a></li>; }
  const s = step(n), d = n.due && n.where !== 'event' ? due(n.due) : null;
  return <li className={`todo${main ? ' first' : ''}`}><div><b>{n.what}</b>{(n.person || d) && <p>{n.person && !n.what.includes(n.person) && <span>{n.person}</span>}{d && <span className={d.late ? 'late' : d.soon ? 'soon' : ''}>{d.late ? d.text : `${n.where === 'proposal' ? 'Runs out' : 'Due'} ${d.text}`}</span>}</p>}</div><a className={main ? 'go' : 'btn'} href={s.to} onClick={() => n.draft && offer(n.id, n.draft)} aria-label={`${s.text}: ${n.what}`}>{s.text}</a></li>;
}
/** The server sends the first 90 characters of an email. This ends them at a word. */
const whole = (t: string) => { const said = t.match(/^(.{1,120}? wrote: )(.{88,})$/); return said && !/[.!?]$/.test(said[2]) ? `${said[1]}${said[2].replace(/\s+\S*$/, '')}…` : t; };
const hello = () => { const h = local(Date.now()).min / 60; return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
export default function Today({ ready }: { ready: { agent: boolean } }) {
  const { data: d, fail, again } = useData<Data>('admin/today', 60_000), now = today(), [all, setAll] = useState(false), sources = useData<Sources>('admin/channels?days=7&touch=first', 300_000).data, ads = useData<Yesterday>('admin/adsreport/yesterday', 300_000).data, ms = useData<Bing>(BING, 300_000).data?.credit;
  if (!d) return fail ? <Trouble text={fail} again={again} /> : <Loading><header className="head"><div><h1>{hello()}, Alex</h1><p className="lead">{longDay(now)}.</p></div></header><div className="day3"><Bones n={4} h={84} /><Bones n={5} h={52} /></div></Loading>;
  // What waits comes as "Name: what to do"; the name gets its own line here.
  const named = (n: Next): Row => { const who = d.next.find((x) => x.person && n.what.startsWith(`${x.person}: `))?.person ?? d.next.find((x) => same(x, n))?.person ?? null, what = who && n.what.startsWith(`${who}: `) ? n.what.slice(who.length + 2) : n.what; return { ...n, person: who, what: what[0].toUpperCase() + what.slice(1) }; };
  // A client on care past their 24 hours has its own red place on top (Clock.tsx), so it isn't twice here.
  const clocks = d.clocks ?? [], late = clocks.filter((c) => c.late), over = (n: Next) => late.some((c) => sameClock(c, n)), timer = (n: Next) => clocks.find((c) => !c.late && sameClock(c, n));
  const rest = d.next.filter((n) => (n.card || !d.waiting.some((w) => same(w, n))) && !over(n)), now1 = rest.filter((n) => n.urgent), waiting = [...now1.filter((n) => n.where === 'event'), ...now1.filter((n) => n.card), ...d.waiting.filter((n) => !over(n)).map(named), ...now1.filter((n) => n.where !== 'event' && !n.card)], after = rest.filter((n) => !n.urgent), c = d.counts;
  // The business's own tax and filing dates: from 14 days before under After that, from 3 days before (or late) under Needs you.
  const dl = d.deadlines ?? [], dlNow = dl.filter((x) => x.urgent), dlLater = dl.filter((x) => !x.urgent), listed = waiting.length + dlNow.length, need = listed + late.length;
  // Who waits for an answer is on top already.
  const news = d.news.filter((n) => n.where !== 'thread' || !waiting.some((w) => w.where === 'thread' && w.id === n.id));
  const numbers: [string, string, string][] = ([[c.leads, c.leads === 1 ? 'lead' : 'leads', '#clients'], [c.clients, c.clients === 1 ? 'client' : 'clients', '#clients'], [c.building, 'being built', '#clients'], [c.requests, c.requests === 1 ? 'open request' : 'open requests', '#requests']] as [number, string, string][]).filter(([n]) => n > 0).map(([n, l, to]) => [String(n), l, to]);
  return (
    <main className="pg">
      <Alarm />
      <LateClocks list={clocks} />
      <header className="head"><div><h1>{hello()}, Alex</h1><p className="lead">{longDay(now)}. {need === 0 ? (after.length + dlLater.length ? 'Nothing is urgent.' : 'Nothing needs you today.') : need === 1 ? 'One thing needs you.' : `${need} things need you.`}</p>{sources && sources.total.visitors + sources.total.ideas > 0 && <p className="tdy-from"><a href="#channels">{brief(sources)}</a></p>}{ads?.seen && ads.cents + ads.clicks + ads.ideas > 0 && <p className="tdy-ads"><a href="#channels/ads">{yesterdayLine(ads)}</a></p>}{ms && (ms.done || ms.days <= 3 || ms.used >= 0.9 * ms.cents) && <p className="tdy-ads tdy-dark"><a href="#channels">{creditLine(ms)}.{ms.done ? ' From here on Microsoft’s ads cost real money.' : ''}</a></p>}{ads?.dark && <p className="tdy-ads tdy-dark"><a href="#channels/ads">Your Google ads aren’t being shown{notShown(ads.dark.camps) ? `: ${notShown(ads.dark.camps)}` : '. Google gives no reason here: open Campaigns in Google Ads'}.</a></p>}<OwedLine o={d.owed} /></div>
        <ul className="numbers">{numbers.map(([n, l, to]) => <li key={l}><a href={to}><b>{n}</b> {l}</a></li>)}{c.monthly > 0 && <li><a href="#money"><b>{money(c.monthly)}</b> a month</a></li>}</ul></header>
      {/* What we spend against what we make, this month, always in sight (Alex, December 19, 2026). */}
      <MoneyCard />
      <div className="day3">
        <div className="col">
          <Block title="Needs you">{listed ? <ul className="todos">{waiting.map((n, i) => <Todo key={`${n.where}${n.id}${n.what}`} n={n} main={i === 0 && !late.length} clock={timer(n)} />)}{dlNow.map((x, i) => <DueTodo key={x.key} d={x} main={!waiting.length && !late.length && i === 0} />)}</ul> : null}
            {need === 0 && <p className="quiet-line">{after.length + dlLater.length ? 'All answered. What comes next is below.' : <>New ideas from the site and emails show up here. Somebody called? <button className="txt" onClick={() => openAdd({ what: 'client' })}>Add them</button></>}</p>}
          </Block>
          <LoginsWaiting />
          {after.length + dlLater.length > 0 && <Block title="After that"><ul className="todos">{after.map((n, i) => <Todo key={`${n.where}${n.id}${n.what}`} n={n} main={!need && i === 0} />)}{dlLater.map((x, i) => <DueTodo key={x.key} d={x} main={!need && !after.length && i === 0} />)}</ul></Block>}
          {!!c.spam && <p className="quiet-line"><a className="txt" href="#inbox/spam">The assistant moved {c.spam} to Spam</a></p>}
          {!!c.lessons && <p className="quiet-line">Your assistant noticed {c.lessons === 1 ? 'something' : `${c.lessons} things`} in how you answer. <a className="txt" href="#assistant">Should it remember {c.lessons === 1 ? 'it' : 'them'}?</a></p>}
          <AwayLine away={d.away} />
          <WeekNudge />
          <NotifyNudge />
          <Setup ready={ready} />
        </div>
        <Block title="Coming days" act={<a className="txt" href="#calendar">Calendar</a>}>{d.events.length ? <Agenda events={d.events} from={now} to={addDays(now, 14)} /> : <p className="quiet-line">Nothing planned this week. <button className="txt" onClick={() => openAdd({ what: 'event' })}>Plan a call</button></p>}</Block>
        {(news.length > 0 || !d.news.length) && <Block title="Lately" className="lately">{news.length ? <ul className="news">{news.slice(0, all ? 40 : 7).map((n, i) => <li key={i}><a href={linkTo(n.where, n.id)}><span>{whole(n.text)}</span><time>{since(n.when)}</time></a></li>)}</ul> : <p className="quiet-line">What clients do shows up here: new ideas, answers, approvals.</p>}{news.length > 7 && <button className="txt" onClick={() => setAll(!all)}>{all ? 'Show less' : 'Show more'}</button>}</Block>}
      </div>
      <Checked />
      <Badge n={need} />
    </main>
  );
}
