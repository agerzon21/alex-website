import { useState, type CSSProperties, type ReactNode } from 'react';
import { advise, campaigns, checked, contacts, scope, spots, usd, type Ad, type Stats, type Tip } from './advice';
import { ago, gadget, lines, origin, pageName, place, PRODUCT, source, span, story, type Trip } from './journey';
import { go } from './where';
import { refresh, useData } from './store';
import { api } from './api';
import { shortDay, since } from './time';
import Told from './Told';
import { differ } from './adwords';
import type { Data as Sources } from './sources';
import { BING, creditLine, type Bing } from './Bing';
import { Block, Bones, Icon, Loading, Seg, Trouble } from './ui';
import './visitors.css';

interface Live { here: Trip[]; people: number; ideas: number; cents: number | null; last: string | null; ads_seen: string | null }
const RANGE: [number, string][] = [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days']];
const num = (n: number) => n.toLocaleString('en-US'), many = (n: number, one: string, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`, people = (n: number) => many(n, 'person', 'people');
/** A country's name from its two letters, as the browser knows it. */
const land = (c: string) => { try { return new Intl.DisplayNames(['en-US'], { type: 'region' }).of(c) ?? c; } catch { return c; } };
const share = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');

/** What happened, in one or two sentences. */
function Say({ d, when }: { d: Stats; when: string }) {
  const ads = scope(d, 'ads'), google = scope(d, 'google'), cents = d.ads.rows.reduce((s, r) => s + r.cents, 0), { people: n, ideas } = d.now, more = campaigns(d).some((a) => a.by !== 'Google');
  if (!n) return <>Nobody has visited {when} yet.{cents > 0 && <> Google says you spent <b>{usd(cents)}</b>.</>}</>;
  return <><b>{people(n)}</b> visited {when} and <b>{ideas ? `${num(ideas)} sent an idea` : 'nobody sent an idea'}</b>{ideas ? '.' : ' yet.'}{ads.people > 0 && <> {ads.people === n ? (n === 1 ? 'They came from an ad' : 'All of them came from your ads') : `${num(ads.people)} of them came from your ads`}{ads.sent > 0 && ads.sent < ideas && `, and ${num(ads.sent)} of the ideas`}.{cents > 0 && <> You spent <b>{usd(cents)}</b>{more && ' on Google'}{google.sent > 0 && <>, so one idea{more && ' from there'} cost <b>{usd(Math.round(cents / google.sent))}</b></>}.</>}</>}</>;
}

function Now({ d }: { d: Live | undefined }) {
  const l = d?.here ?? [];
  return <section className="block vz-now" aria-label="Right now"><div className="vz-here"><h2><i className={l.length ? 'on' : ''} aria-hidden /><span role="status">{l.length ? `${num(l.length)}${l.length === 20 ? ' or more' : ''} on the site now` : 'Nobody on the site right now'}</span></h2>
    {l.length ? <ul>{l.slice(0, 4).map((t) => { const p = t.pages?.at(-1), part = p && p.path !== '/' && p.path !== '/build' ? `the page “${pageName(p.path)}”` : place(p?.steps.filter(([w]) => !/:|^(sent|mail|tel|text|whatsapp|instagram|privacy|page)$/.test(w)).at(-1)?.[0] ?? t.last_section ?? 'stage'); return <li key={t.id}><b>{origin(t)}</b>{gadget(t) && `, ${gadget(t)}`}. Looking at {part}, {span(t.seconds)} so far.</li>; })}{l.length > 4 && <li>And {l.length - 4} more.</li>}</ul>
      : <p>{d?.last ? `The last visit was ${since(d.last)}.` : 'The first visit shows up here within seconds.'}</p>}</div>
    <dl><div><dt>People today</dt><dd>{d ? num(d.people) : '–'}</dd></div><div><dt>Ideas today</dt><dd>{d ? num(d.ideas) : '–'}</dd></div><div><dt>Spent today</dt><dd>{d?.cents != null ? usd(d.cents) : '–'}</dd></div></dl></section>;
}

/**
 * Everything at a glance, in plain words: what Google Analytics' home page would show, and what the ads cost against what came of them.
 * The visits are this page's own numbers (server/stats.ts); the cost per idea, call and client come from "Where clients come from" (server/channels.ts),
 * which counts everybody who wrote in the period, by the form, email, WhatsApp or Instagram. The parts below go into each of them.
 */
function Overview({ d, live, ch }: { d: Stats; live: Live | undefined; ch: Sources | undefined }) {
  const credit = useData<Bing>(BING, 300_000).data?.credit;
  const n = d.now, all = scope(d, 'all'), before = d.days === 1 ? 'yesterday' : `in the ${d.days} days before`, t = ch?.total, paid = (ch?.rows ?? []).filter((r) => r.paid && (r.cost ?? 0) > 0).sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0));
  const each = (k: number) => (!t?.cost ? '–' : k ? usd(Math.round(t.cost / k)) : 'none yet'), top = <T,>(l: T[], f: (x: T) => string) => (l.length ? l.slice(0, 3).map(f).join(', ') : '–');
  const tiles: [string, string, string][] = [
    ['Visitors', num(n.people), n.people ? `${num(n.people - n.came_back)} new, ${num(n.came_back)} returning` : `${num(d.was.people)} ${before}`],
    ['Sent an idea', num(n.ideas), `${num(d.was.ideas)} ${before}`],
    ['Ads cost', t ? (t.cost ? usd(t.cost) : '$0') : '–', paid.length ? paid.map((r) => `${r.name.replace(/ ads?$/i, '')} ${usd(r.cost ?? 0)}`).join(', ') : 'Nothing spent'],
    ['Per idea', t?.cost && t.ideas ? each(t.ideas) : '–', !t?.cost ? 'Once ads cost something' : t.ideas || t.calls || t.won ? `${each(t.calls)} a call, ${each(t.won)} a client` : 'No idea, call or client from it yet'],
  ];
  const facts: [string, string][] = [
    ['Right now', live ? (live.here.length ? `${num(live.here.length)} on the site` : 'Nobody on the site') : '–'],
    ['The way to an idea', all.people ? `${num(all.people)} came, ${num(all.stayed)} stayed, ${num(all.started)} started the form, ${num(all.sent)} sent it` : '–'],
    ['Came from', top(d.sources, (x) => `${source(x.source)} ${num(x.people)}`)],
    ['Pages', top(d.pages, (x) => `${pageName(x.path)} ${num(x.people)}`)],
    ['Devices', top(d.devices, (x) => `${x.device === '?' ? 'Unknown' : x.device} ${share(x.people, n.people)}`)],
    ['Countries', top(d.countries ?? [], (x) => `${land(x.country)} ${num(x.people)}`)],
    ['Typical visit', n.visits ? span(n.seconds) : '–'],
    ...(credit ? [['Microsoft credit', creditLine(credit)] as [string, string]] : []),
    ...(t ? [['Calls and clients', `${many(t.calls, 'booked call')}, ${many(t.won, 'new client')} from ${many(t.ideas, 'person', 'people')} who wrote`] as [string, string]] : []),
  ];
  return <section className="block vz-over" aria-label="At a glance">
    <dl className="vz-tiles">{tiles.map(([l, v, sub]) => <div key={l}><dt>{l}</dt><dd>{v}</dd><dd className="sub">{sub}</dd></div>)}</dl>
    <dl className="vz-facts">{facts.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>
  </section>;
}

/** Buttons in one row that can be pushed sideways on a phone. */
const Chips = ({ value, items, set, label }: { value: string; items: [string, string, number?][]; set: (v: string) => void; label: string }) => <div className="vz-chips" role="group" aria-label={label}>{items.map(([v, l, n]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => set(v)}>{l}{n !== undefined && <span>{num(n)}</span>}</button>)}</div>;

function Path({ d, k }: { d: Stats; k: string }) {
  const s = scope(d, k), ad = k === 'ads' || k.startsWith('c:'), all = campaigns(d), ticked = d.ticked?.find((x) => x.scope === k), reach = contacts(d, k), said = k === 'ads' ? scope(d, 'google') : (s.by ?? 'Google') === 'Google' ? s : null, google = k === 'ads' ? all.filter((a) => a.by === 'Google').reduce((n, a) => n + a.google, 0) : all.find((a) => `c:${a.key}` === k)?.google ?? 0;
  const steps: [string, number, string][] = [[ad ? 'Came from the ad' : 'Opened the site', s.people, ''], ['Stayed and looked around', s.stayed, 'left within ten seconds'], ['Started a form', s.started, 'looked, but didn\'t start the form'], ['Sent their idea', s.sent, 'started, but didn\'t send it']];
  const lost = steps.map(([, n], i) => (i ? steps[i - 1][1] - n : 0)), worst = s.people >= 30 ? lost.indexOf(Math.max(...lost)) : 0;
  return <>
    <ol className="vz-path">{steps.map(([l, n, why], i) => <li key={l}>
      {i > 0 && <p className={lost[i] && worst === i ? 'worst' : ''}>{lost[i] ? <><span>{num(lost[i])} {why}</span>{worst === i && <b>Biggest loss</b>}</> : <span>{s.people ? 'Nobody lost here' : ''}</span>}</p>}
      <div><span>{l}</span><b>{num(n)}</b>{i > 0 && <em>{share(n, s.people)}</em>}</div><i aria-hidden><u style={{ transform: `scaleX(${s.people ? n / s.people : 0})` }} /></i></li>)}</ol>
    {reach.people > 0 && <p className="vz-note">{people(reach.people)} tapped another way to reach you: {reach.ways}. Whether they really called or wrote isn't counted here.</p>}
    {ticked && <p className="vz-note">{people(ticked.people)} ticked parts on the phone in the form, {ticked.sent ? num(ticked.sent) : 'none'} of them sent an idea.</p>}
    {ad && said && (google > 0 || said.clicks > 0) && <p className="vz-note">{google === 0 ? `${many(said.clicks, 'click')} opened the page. Google hasn't reported this yet: its numbers come up to a few hours late.` : said.clicks > google ? `Google has reported ${many(google, 'click')} so far, ${num(said.clicks)} already opened the page. Its numbers come up to a few hours late.` : said.clicks === google ? `Google counted ${many(google, 'click')}, and all of them opened the page.` : `Google counted ${many(google, 'click')}, ${num(said.clicks)} of them opened the page. A few always get lost on the way.`}{said.people > 0 && said.clicks > said.people ? ' Somebody who clicks twice is one person.' : said.clicks < said.people ? ' Some people came back later without a new click.' : ''}</p>}
  </>;
}

function Left({ d, k }: { d: Stats; k: string }) {
  const l = spots(d, k), most = Math.max(1, ...l.map((x) => x.saw)), top = Math.max(0, ...l.map((x) => x.left));
  if (!l.length) return <p className="quiet-line">Nobody to follow yet.</p>;
  return <><p className="vz-key"><span><i className="left" />left there</span><span><i />went on</span></p>
    <Short list={l} n={8}>{(l) => <ul className="vz-left">{l.map((x) => <li key={x.place} className={top > 2 && x.left === top ? 'most' : ''}><span>{x.name}</span><em>{x.left ? `${num(x.left)} of ${num(x.saw)} left` : `${num(x.saw)} saw it`}</em><i aria-hidden><u style={{ width: `${(x.left / most) * 100}%` }} /><s style={{ width: `${((x.saw - x.left) / most) * 100}%` }} /></i></li>)}</ul>}</Short></>;
}

const TIP: Record<Tip['kind'], string> = { check: 'Check this', act: 'Try this', good: 'All fine', wait: 'Wait' };
const Advice = ({ list }: { list: Tip[] }) => <ul className="vz-tips">{list.map((t) => <li key={t.title} className={t.kind}><small>{TIP[t.kind]}</small><b>{t.title}</b><p>{t.text}</p>{t.meter && <div className="vz-meter"><i role="img" aria-label={`${t.meter[0]} of ${t.meter[1]}`}><u style={{ width: `${Math.min(100, (t.meter[0] / t.meter[1]) * 100)}%` }} /></i><span>{num(t.meter[0])} of {t.meter[1]}</span></div>}</li>)}</ul>;

function Campaigns({ list, words, seen }: { list: Ad[]; words: Stats['ads']['words']; seen: string | null }) {
  if (!list.length) return <p className="quiet-line">{seen ? 'No ads ran in this period.' : 'Once the ads run, each campaign is listed here with what it cost and what one idea cost.'}</p>;
  // Google's count beside the people seen here, for Google's campaigns once Google sends numbers; and why they differ.
  return <><ul className="vz-ads">{list.map((a) => { const g = a.by === 'Google' && !!seen && a.views + a.google + a.people + a.checks > 0, why = g ? differ({ clicks: a.google, visitors: a.people, checks: a.checks }) : '';
    // Four numbers for each campaign, the same everywhere, so the one that costs without bringing anything stands out (Alex, December 18, 2026).
    const lose = a.cents > 0 && !a.sent, plan = a.daily ? `${usd(a.daily)} a day planned` : a.waits ? 'Waiting for its first lead' : '';
    return <li key={a.key} className={lose ? 'lose' : undefined}><div><b>{a.name}</b>{plan && <p className="vz-plan">{plan}</p>}{g && <p className="vz-g">Google: shown {many(a.views, 'time')}, {many(a.google, 'click')}{a.google > 0 && ` at ${usd(Math.round(a.cents / a.google))}`}. Here: {people(a.people)}.</p>}<p>{[!g && a.google > 0 && `${many(a.google, 'click')} at ${usd(Math.round(a.cents / a.google))}`, a.started > 0 && `${num(a.started)} started the form`, a.reached > 0 && `${num(a.reached)} tapped call, text or email`].filter(Boolean).join(', ')}</p>{why && <p className="vz-why">{why}</p>}</div>
    <dl className="vz-nums"><div><dt>Visitors</dt><dd>{num(a.people)}</dd></div><div><dt>Ideas</dt><dd>{num(a.sent)}</dd></div><div><dt>Spent</dt><dd>{a.cents ? usd(a.cents) : '–'}</dd></div>
      <div><dt>Per idea</dt><dd className={lose ? 'bad' : undefined}>{a.sent && a.cents ? usd(Math.round(a.cents / a.sent)) : lose ? 'no idea yet' : '–'}</dd></div></dl></li>; })}</ul>
    {words.length > 0 && <details><summary>What they typed into Google</summary><ul className="plainlist words">{words.map((w) => <li key={w.words}><span>{w.words}</span><b>{many(w.clicks, 'click')}, {usd(w.cents)}</b></li>)}</ul></details>}
    <p className="vz-note">{seen ? `Costs come from Google, last ${since(seen)}. They can lag a few hours behind.` : 'Costs appear once Google Ads sends its numbers.'}{list.some((a) => a.by === 'Bing') && ' Microsoft\'s come from its script once a day.'}{list.some((a) => a.by !== 'Google' && a.by !== 'Bing') && ' What ads elsewhere cost is on Where clients come from, not here.'} Planned budgets are the ad budget on Costs.</p></>;
}

/** Why a visit was Google's own check and no person (server/checks.ts). */
const CHECK: Record<string, string> = { burst: 'One of several visits within two minutes, each over in seconds: Google checking the ad', place: 'An ad click from a country the ads are not shown in: Google checking the ad', bot: 'An ad click from a browser that names no system: an automatic check' };
/** One quiet line under the title: how many checks were left out, and a way to see them. */
function Checks({ d, show }: { d: Stats; show: () => void }) {
  const c = checked(d);
  return c.n ? <p className="vz-checks"><span>{many(c.n, `automatic check${c.who}`, `automatic checks${c.who}`)} left out.</span><button type="button" className="txt" onClick={show}>See {c.n === 1 ? 'it' : 'them'}</button></p> : null;
}
const DOT = (t: Trip) => (t.lead ? 'green' : t.form_started ? 'amber' : t.seconds >= 10 ? 'blue' : ''), MARK = (t: Trip) => (t.lead ? 'Sent an idea' : t.form_started ? 'Started the form' : t.seconds >= 10 ? 'Looked around' : 'Left quickly');
function Visit({ t }: { t: Trip }) {
  const [open, setOpen] = useState(false);
  return <li className={open ? 'open' : ''}><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><i className={`dot ${DOT(t)}`} role="img" aria-label={MARK(t)} /><span><b>{origin(t)}{gadget(t) && <em>{gadget(t).replace(/ (phone|computer)$/, '')}</em>}</b><time>{ago(t)}</time><Icon n="down" s={18} /></span><small>{t.robot ? CHECK[t.robot] ?? 'An automatic check' : story(t)}</small></button>
    {open && <div className="vz-trip"><ol>{lines(t).map((x, i) => <li key={i} className={x.kind ?? ''}><span>{x.text}</span>{x.seconds ? <em>{span(x.seconds)}</em> : null}</li>)}</ol>{t.person && <a className="btn small" href={`#client/${t.person.id}`}>Open {t.person.name}</a>}</div>}</li>;
}
function Visits({ days, who, setWho }: { days: number; who: string; setWho: (v: string) => void }) {
  const [n, setN] = useState(8), { data, fail, again } = useData<{ visits: Trip[]; more: boolean }>(`admin/stats/visits?days=${days}&who=${who}&n=${n}`, 30_000), [kept, setKept] = useState<typeof data>(undefined);
  if (data && data !== kept) setKept(data); const d = data ?? kept;
  return <Block title="Single visits" id="visits"><Chips label="Which visits" value={who} set={(v) => { setWho(v); setN(8); }} items={[['', 'Everybody'], ['ads', 'From ads'], ['started', 'Started, didn\'t send'], ['sent', 'Sent an idea'], ...(who === 'checks' ? [['checks', 'Automatic checks'] as [string, string]] : [])]} />
    {!d ? (fail ? <p className="quiet-line">{fail} <button className="txt" onClick={again}>Try again</button></p> : <Bones n={4} h={56} />) : d.visits.length ? <ul className="vz-visits" aria-busy={!data}>{d.visits.map((t) => <Visit key={t.id} t={t} />)}</ul> : <p className="quiet-line vz-gap">{who === 'sent' ? 'Nobody sent an idea in this period yet.' : who === 'started' ? 'Nobody stopped half way in this period.' : who === 'checks' ? 'No automatic checks in this period.' : 'None in this period yet.'}</p>}
    {d?.more && <button className="btn vz-more" onClick={() => setN(n + 30)}>Show more</button>}</Block>;
}

function Days({ d }: { d: Stats }) {
  const [tip, setTip] = useState<number | null>(null), [table, setTable] = useState(false), l = d.daily, most = Math.max(1, ...l.map((x) => x.people)), name = (day: string) => (d.step === 7 ? `Week from ${shortDay(day)}` : shortDay(day));
  return <Block title={d.step === 7 ? 'People per week' : 'People per day'} act={<button className="txt" onClick={() => setTable(!table)}>{table ? 'Show the chart' : 'Show as a table'}</button>}>
    {table ? <table><thead><tr><th>{d.step === 7 ? 'Week from' : 'Day'}</th><th>People</th><th>Ideas</th></tr></thead><tbody>{[...l].reverse().map((x) => <tr key={x.day}><td>{shortDay(x.day)}</td><td>{num(x.people)}</td><td>{num(x.ideas)}</td></tr>)}</tbody></table>
      : <><div className="days vz-days" onPointerLeave={() => setTip(null)}>{l.map((x, i) => <button type="button" key={x.day} className="day" aria-label={`${name(x.day)}: ${people(x.people)}, ${many(x.ideas, 'idea')}`} onPointerEnter={() => setTip(i)} onFocus={() => setTip(i)} onBlur={() => setTip(null)}><i style={{ height: `${(x.people / most) * 86}%` } as CSSProperties}>{x.ideas > 0 && <u />}</i>{tip === i && <span className="tip" style={{ [i > l.length / 2 ? 'right' : 'left']: 0 }}><b>{people(x.people)}</b>{many(x.ideas, 'idea')}<br />{name(x.day)}</span>}</button>)}</div>
        <p className="ends"><span>{shortDay(l[0].day)}</span>{d.now.ideas > 0 && <span className="vz-idea"><u />an idea came</span>}<span>{d.step === 7 ? 'This week' : 'Today so far'}</span></p></>}</Block>;
}

/** The first few of a list, and the rest when somebody asks for it. */
function Short<T>({ list, n, children }: { list: T[]; n: number; children: (l: T[]) => ReactNode }) {
  const [all, setAll] = useState(false), more = list.length > n + 1;
  return <>{children(all || !more ? list : list.slice(0, n))}{more && <button type="button" className="txt vz-all" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${list.length}`}</button>}</>;
}
const Rows = ({ list, none }: { list: [string, ReactNode, string?][]; none: string }) => (list.length ? <Short list={list} n={5}>{(l) => <ul className="vz-rows">{l.map(([k, v, small]) => <li key={k}><span>{k}{small && <small>{small}</small>}</span><b>{v}</b></li>)}</ul>}</Short> : <p className="quiet-line">{none}</p>);

/** Before the first visit of a period there is nothing to draw. This says what works already and how to try it. */
function Ready({ live, days, set }: { live: Live | undefined; days: number; set: (n: number) => void }) {
  const ok = !!live?.ads_seen;
  return <section className="block vz-ready"><h2>{live?.last ? 'Quiet so far' : 'Ready for the first visitor'}</h2>
    <ul><li className="ok"><Icon n="check" s={18} /><div><b>Visits are counted</b><p>Your own devices are left out as soon as you have signed in here on them. To try it, open www.gerz.dev/build on somebody else's phone and look at the top of this page.</p></div></li>
      <li className={ok ? 'ok' : ''}>{ok ? <Icon n="check" s={18} /> : <i aria-hidden />}<div><b>{ok ? 'Google Ads sends what you spend' : 'Google Ads doesn\'t send what you spend yet'}</b><p>{ok ? `Its numbers last came ${since(live!.ads_seen!)}. They can lag a few hours behind.` : 'In Google Ads, open Tools, Bulk actions, Scripts, and run the gerz.dev script once. After that it runs every hour by itself.'}</p></div></li></ul>
    {live?.last && days < 30 && <button className="btn" onClick={() => set(30)}>Show the last 30 days</button>}</section>;
}

interface Searched { set: boolean; days: number; seen: string | null; error: { at: string; said: string } | null; last: string | null; clicks: number; views: number; position: number | null; words: Hit[]; pages: Hit[] }
interface Hit { words?: string; page?: string; clicks: number; views: number; position: number | null }
const where = (p: number | null) => (p == null ? '' : `, place ${p.toLocaleString('en-US', { maximumFractionDigits: 1 })}`);
/** What people searched on Google before they saw gerz.dev in the results, from Search Console (server/search-console.ts). Until it is connected, what Alex has to do. */
function Search({ days }: { days: number }) {
  const { data: d } = useData<Searched>(`admin/search?days=${days}`, 600_000), [busy, setBusy] = useState(false), [fail, setFail] = useState('');
  const now = async () => { setBusy(true); setFail(''); try { await api('admin/search', {}); refresh(); } catch (e) { setFail((e as Error).message); } setBusy(false); };
  const title = 'Google search';
  if (!d) return <Block title={title}><Bones n={2} h={40} /></Block>;
  if (!d.set) return <Block title={title} className="vz-search"><p>What people type into Google before they find gerz.dev, how often it is shown and clicked, and at which place, comes from Google Search Console. It isn't connected yet. Three steps, once:</p>
    <ol className="vz-steps"><li>In Google Cloud, create a service account and download a JSON key for it.</li><li>In Search Console, add the service account's email to the gerz.dev property as a user, permission Restricted.</li><li>In Vercel, add <code>GSC_SERVICE_ACCOUNT_JSON</code> (the whole JSON file) and <code>GSC_SITE</code> (<code>sc-domain:gerz.dev</code>), for Production, and redeploy.</li></ol>
    <p className="soft">Every step in detail: docs/redesign/SEARCH-CONSOLE.md. Paste the key only into Vercel, never into a chat.</p></Block>;
  const again = <button type="button" className="btn small" disabled={busy} onClick={now}>{busy ? 'Reading…' : 'Read now'}</button>;
  if (!d.seen) return <Block title={title} className="vz-search" act={again}>{d.error ? <p className="warn" role="alert">{d.error.said}</p> : <p className="quiet-line">Connected. The first numbers come with the daily check, or now with Read now. Google's own numbers are 2 to 3 days late.</p>}{fail && <p className="warn" role="alert">{fail}</p>}</Block>;
  const row = (h: Hit): [string, ReactNode, string?] => [h.words ?? pageName((() => { try { return new URL(h.page!).pathname; } catch { return h.page!; } })()), num(h.clicks), `shown ${many(h.views, 'time')}${where(h.position)}`];
  return <Block title={title} className="vz-search" act={<span className="soft">Read {since(d.seen)}</span>}>
    <p className="vz-say">{d.views ? <>In Google's last {d.days} days, gerz.dev was shown <b>{many(d.views, 'time')}</b> in Google's results and clicked <b>{many(d.clicks, 'time')}</b>{d.position != null && <>, at place <b>{d.position.toLocaleString('en-US', { maximumFractionDigits: 1 })}</b> on average</>}.</> : <>Google hasn't shown gerz.dev in its results in the last {d.days} days yet.</>} Google's numbers are 2 to 3 days late{d.last ? `; the last day is ${shortDay(d.last)}` : ''}.</p>
    {d.error && <p className="warn" role="alert">{d.error.said} {again}</p>}{fail && <p className="warn" role="alert">{fail}</p>}
    <div className="two vz-found"><div><h3>What they searched</h3><Rows none="No searches yet." list={d.words.map(row)} /></div><div><h3>Pages they found</h3><Rows none="No pages yet." list={d.pages.map(row)} /></div></div>
    <p className="soft vz-note">The number beside each is the clicks; below, how often it was shown and its average place, 1 is the top. Google leaves out rare searches to protect people's privacy.</p>
  </Block>;
}

const Switch = ({ on }: { on: 'visitors' | 'channels' }) => <Seg className="cs-switch" label="Show" value={on} items={[['visitors', 'Visitors'], ['channels', 'Where clients come from']] as const} set={(v) => go(v)} />;
export default function Visitors() {
  const [days, setDays] = useState(7), { data, fail, again } = useData<Stats>(`admin/stats?days=${days}`, 60_000), ch = useData<Sources>(`admin/channels?days=${days}&touch=first`, 60_000).data, live = useData<Live>('admin/stats/now', 15_000).data, [kept, setKept] = useState<Stats | null>(null), [pick, setPick] = useState(''), [who, setWho] = useState('');
  if (data && data !== kept) setKept(data); const d = data ?? kept;
  const head = (say: ReactNode) => <header className="head"><div><h1>Visitors</h1><p className="lead">{say}</p></div><div className="ch-pick"><Switch on="visitors" /><Seg label="Period" value={String(days)} items={RANGE.map(([n, l]) => [String(n), l] as const)} set={(n) => setDays(Number(n))} /></div></header>;
  if (!d) return fail ? <Trouble text={fail} again={again} /> : <Loading>{head('')}<Bones n={1} h={112} /><div className="two"><Bones n={1} h={420} /><Bones n={1} h={420} /></div></Loading>;
  const list = campaigns(d), ran = list.filter((a) => a.cents || a.people || a.checks || a.sent), ads = scope(d, 'ads'), rest = scope(d, 'rest'), when = d.days === 1 ? 'today' : `in the last ${d.days} days`;
  const views: [string, string, number][] = [...(ads.people || ran.length ? [['ads', 'All ads', ads.people] as [string, string, number], ...(list.filter((a) => a.people).length > 1 ? list.filter((a) => a.people).map((a) => [`c:${a.key}`, a.name, a.people] as [string, string, number]) : [])] : []), ...(rest.people && ads.people ? [['rest', 'Without an ad', rest.people] as [string, string, number]] : []), ['all', 'Everybody', d.now.people]];
  const k = views.some(([v]) => v === pick) ? pick : views[0][0];
  const checks = <Checks d={d} show={() => { setWho('checks'); requestAnimationFrame(() => document.getElementById('visits')?.scrollIntoView({ block: 'start' })); }} />;
  if (!d.now.visits && !ran.length && who !== 'checks') return <main className="pg vz" aria-busy={!data}>{head(<Say d={d} when={when} />)}{checks}<Now d={live} /><Ready live={live} days={days} set={setDays} /><Told /></main>;
  return (
    <main className="pg vz" aria-busy={!data}>
      {head(<Say d={d} when={when} />)}
      {checks}
      <Overview d={d} live={live} ch={ch} />
      <Now d={live} />
      <div className="two vz-first">
        <Block title="From the first look to an idea">{views.length > 1 && <Chips label="Whose way" value={k} set={setPick} items={views} />}<Path d={d} k={k} /></Block>
        <div className="vz-col"><Block title="What to do"><Advice list={advise(d)} /></Block><Block title="Campaigns"><Campaigns list={list} words={d.ads.words} seen={d.ads.seen} /></Block></div>
      </div>
      <div className="two vz-low">
        <div className="vz-col"><Visits days={days} who={who} setWho={setWho} /><Days d={d} />{d.projects.length > 0 && <Block title="Projects they looked at"><Rows none="" list={d.projects.map((p) => [PRODUCT[p.id] ?? p.id, num(p.people)])} /></Block>}</div>
        <div className="vz-col"><Block title="Where they left" act={views.length > 1 ? <span className="soft">{views.find(([v]) => v === k)![1]}</span> : undefined}><Left key={k} d={d} k={k} /></Block>
          <Block title="Pages"><Rows none="This fills in with the next visits." list={d.pages.map((p) => [pageName(p.path), num(p.people), `${span(p.seconds)} on it is typical${p.left ? `, ${num(p.left)} left there` : ''}`])} /></Block>
          <Block title="Where they come from"><Rows none="Nothing yet." list={d.sources.map((s) => [source(s.source), num(s.people), [s.came_back > 0 && `${num(s.came_back)} came back`, s.ideas > 0 && many(s.ideas, 'idea')].filter(Boolean).join(', ') || undefined])} /></Block>
          <Block title="Their devices"><Rows none="None yet." list={d.devices.map((p) => [p.device === '?' ? 'Unknown' : p.device, num(p.people), `${share(p.stayed, p.people)} stayed${p.ideas ? `, ${many(p.ideas, 'idea')}` : ''}`])} /></Block>
          {d.countries && <Block title="Their countries"><Rows none="None yet." list={d.countries.map((c) => [land(c.country), num(c.people), c.ideas ? many(c.ideas, 'idea') : undefined])} /></Block>}</div>
      </div>
      <Search days={days} />
      <Told />
    </main>
  );
}
