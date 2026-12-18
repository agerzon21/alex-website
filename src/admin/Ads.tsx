import { Fragment, useEffect, useState, type CSSProperties } from 'react';
import { usd } from './advice';
import { note, useData } from './store';
import { dayOf, shortDay, since } from './time';
import { Block, Bones, Icon, Tick } from './ui';
import './ads.css';

/** server/adsreport.ts */
interface Nums { clicks: number; views: number; cents: number; conv: number | null }
interface Net extends Nums { net: string; name: string }
interface Camp extends Nums { name: string; kind: string | null; status: string | null; state: string | null; reasons: string[]; budget: number | null; share: number | null; lostBudget: number | null; lostRank: number | null; ideas: number; calls: number; won: number; nets: Net[] }
interface Word extends Nums { words: string; campaign: string }
interface Place { place: string; name: string; type: string | null; url: string | null; views: number }
interface Person { id: number; name: string; at: string; campaign: string; call: boolean; won: boolean }
export interface Report { days: number; month?: boolean; touch: string; seen: string | null; missing: string[]; campaigns: Camp[]; words: Word[]; people: Person[]; places?: Place[] }

const num = (n: number) => n.toLocaleString('en-US'), many = (n: number, one: string, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`;
const each = (cents: number, n: number) => (n ? usd(Math.round(cents / n)) : cents ? 'none yet' : '–'), pct = (x: number) => `${Math.round(x * 100)}%`;
const counted = (c: number | null) => (c == null ? '–' : c % 1 ? c.toFixed(1) : num(c));
const KIND: Record<string, string> = { SEARCH: 'Search', PERFORMANCE_MAX: 'Performance Max', DISPLAY: 'Display', VIDEO: 'Video', DEMAND_GEN: 'Demand Gen', SHOPPING: 'Shopping' };
const STATE: Record<string, string> = { ELIGIBLE: 'Running', LIMITED: 'Running, limited', LEARNING: 'Learning', PAUSED: 'Paused', ENDED: 'Ended', PENDING: 'Not started yet', NOT_ELIGIBLE: 'Not running', MISCONFIGURED: 'Needs a fix', REMOVED: 'Removed' };
const WHY: Record<string, string> = { BUDGET_CONSTRAINED: 'its budget runs out', BIDDING_STRATEGY_LEARNING: 'bidding is still learning', SEARCH_VOLUME_LIMITED: 'few people search for its words', HAS_ADS_DISAPPROVED: 'some ads are not approved', HAS_ADS_LIMITED_BY_POLICY: 'some ads are limited by a policy', BIDDING_STRATEGY_LIMITED: 'its bidding is limited', MOST_ADS_UNDER_REVIEW: 'most ads are still being reviewed' };
const why = (r: string) => WHY[r] ?? r.toLowerCase().replace(/_/g, ' ');
const MISSING: Record<string, string> = { nets: 'the networks', words: 'the search terms of Search campaigns', 'pmax words': 'the search terms of Performance Max', camps: 'budgets and status', share: 'how often Search ads could show', places: 'where Performance Max showed', countries: 'which countries campaigns are shown in' };
/** What is copied stays one line each, whatever Google's text holds: a line break in it would paste as a second blocked word. */
const line = (s: string) => s.replace(/\s+/g, ' ').trim();
const and = (l: string[]) => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

/** One hue for what was spent, on one scale for every row, so where the money goes shows at a glance. The number beside it is the value. */
const Bar = ({ n, top }: { n: number; top: number }) => <i className="ch-bar ga-bar" aria-hidden><u style={{ '--w': `${top ? (n / top) * 100 : 0}%` } as CSSProperties} /></i>;
const COLS: [string, string][] = [['cents', 'Spent'], ['budget', 'A day'], ['views', 'Shown'], ['clicks', 'Clicks'], ['click', 'Per click'], ['ideas', 'Ideas'], ['idea', 'Per idea'], ['calls', 'Calls'], ['won', 'Clients'], ['conv', 'Google counted']];
function cells(c: Nums & Partial<Camp>, top: number, part = false) {
  const v: Record<string, string> = { cents: usd(c.cents), budget: c.budget == null ? '–' : usd(c.budget), views: num(c.views), clicks: num(c.clicks), click: c.clicks ? usd(Math.round(c.cents / c.clicks)) : '–', ideas: part ? '–' : num(c.ideas ?? 0), idea: part ? '–' : each(c.cents, c.ideas ?? 0), calls: part ? '–' : num(c.calls ?? 0), won: part ? '–' : num(c.won ?? 0), conv: counted(c.conv) };
  return COLS.map(([k, l]) => <td key={k} data-l={l} className={k === 'cents' ? 'ga-spent' : part && ['budget', 'ideas', 'idea', 'calls', 'won'].includes(k) ? 'ga-none' : undefined}>{k === 'cents' ? <><span>{v[k]}</span>{top > 0 && <Bar n={c.cents} top={top} />}</> : v[k]}</td>);
}
const sumOf = (l: Camp[]) => l.reduce((s, c) => ({ ...s, clicks: s.clicks + c.clicks, views: s.views + c.views, cents: s.cents + c.cents, conv: c.conv == null ? s.conv : (s.conv ?? 0) + c.conv, ideas: s.ideas + c.ideas, calls: s.calls + c.calls, won: s.won + c.won, budget: c.budget == null || c.status === 'PAUSED' ? s.budget : (s.budget ?? 0) + c.budget }), { clicks: 0, views: 0, cents: 0, conv: null as number | null, ideas: 0, calls: 0, won: 0, budget: null as number | null });

/** What deserves a look, in plain words, from what Google and this site say. */
function advice(l: Camp[]) {
  const out: string[] = [];
  for (const c of l) {
    if (c.lostBudget != null && c.lostBudget >= 0.1) out.push(`${c.name} missed ${pct(c.lostBudget)} of the searches it could have shown for in the last 7 days, because its daily budget ran out.`);
    if (c.lostRank != null && c.lostRank >= 0.2) out.push(`${c.name} missed ${pct(c.lostRank)} of the searches because other ads ranked higher (their bid or their ad).`);
    if (c.state === 'LEARNING' || c.reasons.includes('BIDDING_STRATEGY_LEARNING')) out.push(`${c.name}: Google is still learning. Better leave it alone for about a week.`);
    if (c.clicks >= 25 && !c.ideas) out.push(`${c.name}: ${many(c.clicks, 'click')} and ${usd(c.cents)} without an idea yet. Look at its search terms below.`);
    if (c.reasons.some((r) => /DISAPPROVED|POLICY/.test(r))) out.push(`${c.name}: ${and(c.reasons.filter((r) => /DISAPPROVED|POLICY/.test(r)).map(why))}. Open it in Google Ads.`);
  }
  const paid = l.filter((c) => c.ideas && c.cents);
  if (paid.length > 1) { const b = [...paid].sort((x, y) => x.cents / x.ideas - y.cents / y.ideas)[0]; out.push(`The cheapest ideas came from ${b.name}, at ${usd(Math.round(b.cents / b.ideas))} each.`); }
  return out;
}

function Campaigns({ d }: { d: Report }) {
  const [open, setOpen] = useState<string[]>([]), flip = (k: string) => setOpen((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]));
  const top = Math.max(1, ...d.campaigns.flatMap((c) => [c.cents, ...c.nets.map((n) => n.cents)])), all = sumOf(d.campaigns);
  return <table className="ga-table">
    <thead><tr><th scope="col">Campaign</th>{COLS.map(([k, l]) => <th key={k} scope="col">{l}</th>)}</tr></thead>
    <tbody>{d.campaigns.map((c) => { const k = c.name, on = open.includes(k), nets = c.nets.length > 1 || (c.nets.length === 1 && c.kind === 'PERFORMANCE_MAX');
      const about = [c.kind && (KIND[c.kind] ?? c.kind), c.state && (STATE[c.state] ?? c.state.toLowerCase())].filter(Boolean).join(', ') + (c.state === 'LIMITED' && c.reasons.length ? `: ${and(c.reasons.map(why))}` : '');
      const name = <><span>{c.name || 'Without a campaign name'}</span><small>{about || (c.name ? 'Ideas only, no numbers from Google' : 'Came by an ad, without its name')}</small></>;
      return <Fragment key={k}>
        <tr className={`ga-row${on ? ' on' : ''}`}><th scope="row">{nets ? <button type="button" aria-expanded={on} onClick={() => flip(k)}>{name}<Icon n="down" s={18} /></button> : <span className="ga-name">{name}</span>}</th>{cells(c, top)}</tr>
        {on && c.nets.map((n) => <tr key={n.net} className="ga-part"><th scope="row"><span>{n.name}</span></th>{cells(n, top, true)}</tr>)}
      </Fragment>; })}</tbody>
    {d.campaigns.length > 1 && <tfoot><tr><th scope="row">All together</th>{cells(all, 0)}</tr></tfoot>}
  </table>;
}

/** Search terms with what they cost. Ticked ones are copied as blocked words: Alex adds them in Google Ads, nothing changes there by itself. */
function Searches({ words }: { words: Word[] }) {
  const [on, setOn] = useState<string[]>([]), [all, setAll] = useState(false), [camp, setCamp] = useState(''), names = [...new Set(words.map((w) => w.campaign))];
  const list = words.filter((w) => !camp || w.campaign === camp), shown = all ? list : list.slice(0, 25), key = (w: Word) => `${w.campaign}|${w.words}`;
  const picked = [...new Set(words.filter((w) => on.includes(key(w))).map((w) => w.words))];
  const copy = () => navigator.clipboard.writeText(picked.map((w) => `"${line(w).replace(/"/g, '')}"`).join('\n')).then(() => note(`${many(picked.length, 'blocked word', 'blocked words')} copied. Paste them in Google Ads`), () => note('Copying is blocked in this browser', { bad: true }));
  if (!words.length) return <p className="quiet-line">Once people click an ad, what they typed into Google shows up here with what it cost.</p>;
  return <>
    {names.length > 1 && <div className="ga-camps" role="group" aria-label="Campaign">{['', ...names].map((n) => <button key={n} type="button" aria-pressed={camp === n} onClick={() => setCamp(n)}>{n || 'All'}</button>)}</div>}
    <ul className="ga-words">{shown.map((w) => { const k = key(w), t = on.includes(k); return <li key={k} className={t ? 'on' : ''}>
      <Tick on={t} set={(v) => setOn((o) => (v ? [...o, k] : o.filter((x) => x !== k)))} label={`Block “${w.words}”`} />
      <div><b>{w.words}</b><small>{names.length > 1 && !camp ? `${w.campaign} · ` : ''}{many(w.clicks, 'click')}{w.conv ? ` · Google counted ${counted(w.conv)}` : ''}</small></div><em>{usd(w.cents)}</em></li>; })}</ul>
    {list.length > 25 && <button type="button" className="txt ga-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${num(list.length)}`}</button>}
    <div className="ga-copy"><button type="button" className={picked.length ? 'go' : 'btn'} disabled={!picked.length} onClick={copy}><Icon n="copy" s={17} />{picked.length ? `Copy ${many(picked.length, 'blocked word', 'blocked words')}` : 'Tick searches to block'}</button>
      <p className="soft">In Google Ads: Campaigns, Keywords, Negative keywords, the plus. Choose the campaign and paste, one a line. Nothing changes in Google by itself.</p></div>
  </>;
}

const TYPE: Record<string, string> = { WEBSITE: 'Site', MOBILE_APPLICATION: 'App', YOUTUBE_VIDEO: 'YouTube video' };
/** As Google Ads takes them in a list of excluded placements: a site's address, an app's code, a YouTube video's address. */
const excluded = (p: Place) => (p.type === 'YOUTUBE_VIDEO' ? `youtube.com/video/${p.place}` : p.place).replace(/\s+/g, '');
/** Where Performance Max showed in the last 7 days. Ticked ones are copied for exclusion; nothing changes in Google by itself. */
function Places({ list }: { list: Place[] }) {
  const [on, setOn] = useState<string[]>([]), [all, setAll] = useState(false), shown = all ? list : list.slice(0, 15), picked = list.filter((p) => on.includes(p.place));
  const copy = () => navigator.clipboard.writeText(picked.map(excluded).join('\n')).then(() => note(`${many(picked.length, 'placement')} copied. Paste them in Google Ads`), () => note('Copying is blocked in this browser', { bad: true }));
  if (!list.length) return <p className="quiet-line">Once Performance Max shows on sites, in apps or on YouTube, the places show up here, the most often first.</p>;
  return <>
    <p className="soft ga-note">The last 7 days. Google tells how often an ad was shown there, not the clicks or the cost.</p>
    <ul className="ga-words">{shown.map((p) => { const t = on.includes(p.place); return <li key={p.place} className={t ? 'on' : ''}>
      <Tick on={t} set={(v) => setOn((o) => (v ? [...o, p.place] : o.filter((x) => x !== p.place)))} label={`Exclude ${p.name || p.place}`} />
      <div><b>{p.name || p.place}</b><small>{TYPE[p.type ?? ''] ?? 'Place'}{p.name && p.name !== p.place ? ` · ${p.place}` : ''}</small></div><em>{num(p.views)}<small>shown</small></em></li>; })}</ul>
    {list.length > 15 && <button type="button" className="txt ga-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${num(list.length)}`}</button>}
    <div className="ga-copy"><button type="button" className={picked.length ? 'go' : 'btn'} disabled={!picked.length} onClick={copy}><Icon n="copy" s={17} />{picked.length ? `Copy ${many(picked.length, 'placement')} for exclusion` : 'Tick places to exclude'}</button>
      <p className="soft">In Google Ads: Tools, Content suitability, Excluded placements, the plus. Paste, one a line. It counts for the whole account, Performance Max too. Nothing changes in Google by itself.</p></div>
  </>;
}

function People({ list, days, month }: { list: Person[]; days: number; month?: boolean }) {
  if (!list.length) return <p className="quiet-line">Nobody wrote after a Google ad {month ? 'this month' : days ? `in the last ${days} days` : 'yet'}.</p>;
  return <ul className="ga-people">{list.map((p) => <li key={p.id}><a href={`#client/${p.id}`}><span><b>{p.name}</b><small>{p.campaign || 'An ad without its name'} · {shortDay(dayOf(p.at))}</small></span>{(p.call || p.won) && <i>{p.won ? 'Client' : 'Call'}</i>}</a></li>)}</ul>;
}

/** On "Where clients come from", below the channels: Google Ads, campaign by campaign, with the same period and the same way of counting. */
export default function GoogleAds({ days, touch }: { days: string; touch: string }) {
  const { data } = useData<Report>(`admin/adsreport?days=${days}&touch=${touch}`, 300_000), [kept, setKept] = useState<Report | null>(null);
  if (data && data !== kept) setKept(data); const d = data ?? kept;
  // From the line on Today: straight to this part, once it is there, after the page has gone to its top.
  useEffect(() => { if (!d || location.hash !== '#channels/ads') return; const t = setTimeout(() => document.getElementById('ads')?.scrollIntoView({ block: 'start' }), 150); return () => clearTimeout(t); }, [!!d]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <Block title="Google Ads, campaign by campaign"><Bones n={3} h={52} /></Block>;
  if (!d.seen && !d.campaigns.length) return <Block title="Google Ads, campaign by campaign"><p className="quiet-line">Once the script in Google Ads runs, each campaign shows up here with what it cost and brought.</p></Block>;
  const a = sumOf(d.campaigns), tips = advice(d.campaigns), lost = d.missing.map((m) => MISSING[m]).filter(Boolean), when = d.month ? 'this month' : d.days ? `in the last ${d.days} days` : 'so far';
  return <>
    <Block title="Google Ads, campaign by campaign" id="ads" className="ga" act={d.seen && <span className="soft ga-seen">From Google {since(d.seen)}</span>}>
      <p className="ch-say ga-say">{a.cents || a.ideas ? <><b>{usd(a.cents)}</b> spent {when}, <b>{many(a.clicks, 'click')}</b>{a.clicks ? <> at {usd(Math.round(a.cents / a.clicks))} each</> : null}, <b>{many(a.ideas, 'idea')}</b>{a.ideas ? <> at {usd(Math.round(a.cents / a.ideas))} each</> : null}, {many(a.calls, 'call')} and {many(a.won, 'client')}.{a.budget ? <> Budgets now: {usd(a.budget)} a day.</> : null}</> : <>Nothing spent {when}.</>}</p>
      {tips.length > 0 && <ul className="ga-tips">{tips.map((t) => <li key={t}>{t}</li>)}</ul>}
      {d.campaigns.length ? <Campaigns d={d} /> : null}
      <p className="soft ga-foot">Ideas, calls and clients are counted here, as above. A click on Performance Max doesn't say where it was shown, so ideas can't be split by network. <b>Google counted</b> is Google's own count of inquiries.{lost.length ? ` Google didn't let the script read ${and(lost)}.` : ''}</p>
    </Block>
    <div className="two ga-two">
      <Block title="What people searched" count={d.words.length || undefined}><Searches words={d.words} /></Block>
      <div className="ch-col"><Block title="Who came from which campaign" count={d.people.length || undefined}><People list={d.people} days={d.days} month={d.month} /></Block>
        {d.places && (d.places.length > 0 || d.campaigns.some((c) => c.kind === 'PERFORMANCE_MAX')) && <Block title="Where Performance Max showed" count={d.places.length || undefined}><Places list={d.places} /></Block>}</div>
    </div>
  </>;
}
