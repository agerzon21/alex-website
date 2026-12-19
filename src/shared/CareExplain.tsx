import { CARE_ASK, CARE_EVERY, CARE_STOP, minutesSaid, QUOTED_FIRST, SMALL_CHANGES, type CareMark } from './carewords';
import './careexplain.css';

/**
 * What care means, the same short way wherever a client meets it (Alex #222, December 19, 2026): what we do every month, the minutes of small changes as a clock,
 * six small changes that are included beside four things we quote first, how to ask and that they can stop. The words are in src/shared/carewords.ts.
 * Shown in the proposal's care part and its accept box, on Payments, in Help and above the Care terms, and in the admin's preview of a proposal. No price here:
 * the client's own price stands beside it, and nothing names a size.
 */
const P: Record<string, string> = {
  host: 'M4 4.5h16v6H4zM4 13.5h16v6H4zM8 7.5h.01M8 16.5h.01', update: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4', check: 'M3 12h4l2-5 4 10 2-5h6', backup: 'M4.5 5h15v4h-15zM5.5 9v10h13V9M10 13h4',
  tick: 'm5 12.5 4.5 4.5L19 7.5', tag: 'M3.5 12V3.5H12l8.5 8.5-8.5 8.5zM8 8h.01', chat: 'M4 5h16v11H9.5L4 20z', stop: 'M12 3.5v8M6.7 6.8a7.5 7.5 0 1 0 10.6 0',
  text: 'M5 6h14M12 6v13M9 19h6', photo: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.1', person: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M19 8v6M16 11h6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', drop: 'M12 3.5s6 6.5 6 10.5a6 6 0 0 1-12 0c0-4 6-10.5 6-10.5z', faq: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01',
  page: 'M6 3.5h8l4 4v13H6zM14 3.5v4h4M12 11v6M9 14h6', feature: 'M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z', redesign: 'M4 4h16v16H4zM4 9h16M10 9v11', link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  down: 'm6 9 6 6 6-6',
};
/** The picture beside each example, by its first words. */
const PIC: [RegExp, string][] = [[/text|price/i, 'text'], [/photo/i, 'photo'], [/team/i, 'person'], [/hours/i, 'clock'], [/colou?r/i, 'drop'], [/faq/i, 'faq'], [/page/i, 'page'], [/feature/i, 'feature'], [/redesign/i, 'redesign'], [/integration/i, 'link']];
const picOf = (s: string) => PIC.find(([re]) => re.test(s))?.[1] ?? 'tick';
const Ic = ({ n }: { n: CareMark | string }) => <svg className="cx-i" viewBox="0 0 24 24" aria-hidden><path d={P[n] ?? P.tick} /></svg>;

/** The minutes as a clock: 45 minutes fill three quarters of an hour. Without a size, the clock stays empty. */
function Clock({ minutes, small }: { minutes: number | null; small?: boolean }) {
  const r = 15, c = 2 * Math.PI * r, part = Math.max(0, Math.min(60, minutes ?? 0)) / 60;
  return <span className={`cx-clock${small ? ' small' : ''}`} aria-hidden>
    <svg viewBox="0 0 36 36"><circle className="cx-track" cx="18" cy="18" r={r} /><circle className="cx-fill" cx="18" cy="18" r={r} strokeDasharray={`${(c * part).toFixed(2)} ${c.toFixed(2)}`} transform="rotate(-90 18 18)" /></svg>
    {!small && minutes ? <b>{minutes}<small>min</small></b> : null}
  </span>;
}

/** `H`: the level of the three small headings, one below the heading they stand under (axe heading-order): h4 under our own h3, h3 where the page's h2 says it already. */
function Body({ minutes, ask, H = 'h4' }: { minutes: number | null; ask?: string; H?: 'h3' | 'h4' }) {
  const [before, after] = CARE_ASK.split('a change request');
  return <>
    <div className="cx-time"><Clock minutes={minutes} /><div><b>{minutesSaid(minutes)}</b><span>Unused minutes aren't saved up.</span></div></div>
    <div className="cx-every"><H className="cx-k">Every month</H><ul className="cx-l">{CARE_EVERY.map((x) => <li key={x.mark}><Ic n={x.mark} /><span><b>{x.name}</b> {x.what}</span></li>)}</ul></div>
    <div className="cx-cols">
      <div className="cx-col cx-yes"><H className="cx-k"><Ic n="tick" />Included</H><ul className="cx-l">{SMALL_CHANGES.map((x) => <li key={x}><Ic n={picOf(x)} /><span>{x}</span></li>)}</ul></div>
      <div className="cx-col cx-quote"><H className="cx-k"><Ic n="tag" />Quoted first</H><ul className="cx-l">{QUOTED_FIRST.map((x) => <li key={x}><Ic n={picOf(x)} /><span>{x}</span></li>)}</ul><span className="cx-note">Its price first, then your yes.</span></div>
    </div>
    <ul className="cx-l cx-how"><li><Ic n="chat" /><span>{ask ? <>{before}<a href={ask}>a change request</a>{after}</> : CARE_ASK}</span></li><li><Ic n="stop" /><span>{CARE_STOP}</span></li></ul>
  </>;
}

/**
 * `minutes`: their size's minutes of small changes, or null without a size. `ask`: where a change request is sent from (the portal's #changes); without it the words aren't a link.
 * `title`: '' leaves the heading out, where the heading around it says it already.
 * `fold`: closed under one line ("What care includes · 45 min of small changes a month"), for the accept box and Payments, where more stands around it.
 */
export default function CareExplain({ minutes, ask, fold, title = 'What care means' }: { minutes: number | null | undefined; ask?: string; fold?: boolean; title?: string }) {
  const m = minutes ?? null;
  if (fold) return <details className="cx-fold"><summary><Clock minutes={m} small /><span className="cx-say"><b>What care includes</b><small>{minutesSaid(m)}</small></span><Ic n="down" /></summary><div className="cx cx-open"><Body minutes={m} ask={ask} H="h3" /></div></details>;
  return <section className="cx" aria-label={title || 'What care means'}>{title && <h3 className="cx-h">{title}</h3>}<Body minutes={m} ask={ask} H={title ? 'h4' : 'h3'} /></section>;
}
