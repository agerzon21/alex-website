import { Fragment } from 'react';
import type { Owed } from '../shared/platform';
import { money } from './api';
import { Block } from './ui';
import './owed.css';

/**
 * Money owed now (server/owed.ts): on Today a line, on Money a list, on Clients a filter. Only payments that exist and whose day has come.
 * The sum is what the client's own Payments page asks for: by card while cards work, and the lower price beside it when they can also pay another way.
 */
export const late = (n: number) => (n <= 0 ? 'due today' : n === 1 ? '1 day late' : `${n} days late`);
/** "$2,111.54 by card, or $2,050 by Zelle" when the two differ and another way is set up; else the one sum. */
export const owedSum = (x: { sum: number; keep: number }, others: string) => (Math.abs(x.sum - x.keep) >= 0.005 && others ? `${money(x.sum)} by card, or ${money(x.keep)} by ${others}` : money(x.sum));

/** Today: one line while somebody owes money. Who has waited longest first; more than three are counted. */
export function OwedLine({ o }: { o: Owed | undefined }) {
  if (!o?.people.length) return null;
  const shown = o.people.length > 3 ? o.people.slice(0, 2) : o.people, more = o.people.length - shown.length;
  const names = shown.map((p, i) => <Fragment key={p.id}>{i > 0 && (i === shown.length - 1 && !more ? ' and ' : ', ')}<a href={`#client/${p.id}`}>{p.name}</a> ({late(p.late)})</Fragment>);
  return <p className="tdy-owed"><a href="#money"><b>{money(o.sum)}</b> is owed to you</a>: {names}{more > 0 && <>, and <a href="#clients/owes">{more} more</a></>}.</p>;
}

/** Money: what is owed now, whichever month is shown, person by person and payment by payment. */
export function OwedBlock({ o }: { o: Owed | undefined }) {
  if (!o) return null;
  return <Block title="Owed to you" className="owed" act={<em className="sum">{money(o.sum)}</em>}>
    {o.people.length ? <>
      {Math.abs(o.sum - o.keep) >= 0.005 && o.others && <p className="soft">By card. Paid by {o.others}, it is {money(o.keep)}.</p>}
      <ul className="rowlist">{o.people.flatMap((p) => p.payments.map((y) => <li key={y.id}><a href={`#client/${p.id}`}><span><b>{p.name}, {y.label}</b><small className={y.late > 0 ? 'late' : ''}>{late(y.late)}{y.failed && ', the card was declined'}{y.monthly && ', a month of the plan'}</small></span><em>{owedSum(y, o.others)}</em></a></li>))}</ul>
    </> : <p className="quiet-line">Nothing is owed right now. A payment shows up here once its day has come and it isn't paid.</p>}
  </Block>;
}
