import { useState } from 'react';
import { byCard, cardFor, OTHER_WAYS, paidSum, SOON, WAY_NAMES } from '../shared/pay';
import { whole } from '../shared/tax';
import { day, daysTo, money, near, setDraft } from './api';
import { SAFE } from './cards';
import { isLive, priceOf, type Pay, type Proj } from './logic';
import { kept, OverTime, PayButton, PlanPart, receiptOf } from './Pay';
import { CarePlan } from './CarePlan';
import CareExplain from '../shared/CareExplain';
import { minutesOf } from '../shared/carewords';
import { Empty, Go, Icon, Top, usePortal } from './ui';

/** What happened to a paid one afterwards, in plain words. */
const after = (x: Pay) => ({ part: `${money(x.refunded)} refunded`, refunded: 'refunded in full', disputed: 'your bank is looking into it', lost: 'your bank took it back' } as Record<string, string>)[x.state];
/** "Open: $2,050 by Zelle, Venmo or Cash App, or $2,111.54 by card.", the agreed price first (src/shared/pay.ts). With one price, one sum: "$2,050 is open." */
const said = (card: number, keep: number, state: string, open: string, others: string) => (Math.abs(card - keep) < 0.005 ? `${money(keep)} ${state}.` : `${open}: ${money(keep)} by ${others}, or ${money(card)} by card.`);
export default function Payments() {
  const { home, project, pick } = usePortal(), [all, setAll] = useState(false), p = project!, others = home.others || OTHER_WAYS, wait = !!home.soon, cards = !!home.cards && !wait, open = p.payments.filter((x) => !x.paid_on).sort((a, b) => (a.due_on ?? '9').localeCompare(b.due_on ?? '9')), paid = p.payments.filter((x) => x.paid_on).sort((a, b) => b.paid_on!.localeCompare(a.paid_on!) || b.id - a.id);
  // A card payment being confirmed is paid already, as far as anybody should act on it: out of the sums, and no button (Pay.tsx `Confirming`).
  const going = open.filter((x) => x.confirming), dated = open.filter((x) => x.due_on && !x.confirming), sum = (l: Pay[], f: (x: Pay) => number) => l.reduce((n, x) => n + f(x), 0), left = sum(open.filter((x) => !x.confirming), whole), soon = sum(dated, whole), soonCard = sum(dated, byCard), got = paid.reduce((n, x) => n + kept(x), 0), late = dated.filter((x) => daysTo(x.due_on!) < 0);
  // With more than one project, which one's launch it waits for: this one, which holds the payments.
  const goes = home.projects.length > 1 ? `when ${p.name} goes live` : 'when it goes live';
  // One amber button on the page: the payment that is due first. One without a date, or far away, can be paid too, but nobody is pushed.
  const now = open.find((x) => x.due_on && !x.confirming && daysTo(x.due_on) <= 14);
  const past = paid.length > 0 && <section className="group"><h2>Paid</h2><ul className="paid">{(all ? paid : paid.slice(0, 6)).map((x) => <li key={x.id}><Icon n={kept(x) ? 'check' : 'back'} /><div><b>{x.label}</b><span>{day(x.paid_on!)}{x.method && `, ${x.method}`}{x.tax > 0 && `, with ${money(x.tax)} sales tax`}{after(x) && `, ${after(x)}`}</span>{home.cards && x.card && <a className="link" href={receiptOf(x)} target="_blank" rel="noreferrer">Receipt</a>}</div><b>{money(paidSum(x))}</b></li>)}{paid.length > 1 && <li className="sum"><span /><div><b>Paid so far</b></div><b>{money(got)}</b></li>}</ul>{!all && paid.length > 6 && <button className="link" onClick={() => setAll(true)}>Show all {paid.length}</button>}</section>, main = !!p.plan || open.length > 0;
  const notes = <p className="soft">{cards && soon > 0 && !home.ways ? 'Rather pay another way than by card, or something doesn\'t look right?' : "Something doesn't look right?"} <a href="#messages" onClick={() => cards && soon > 0 && setDraft('message', 'About the payment: ')}>Write to us</a></p>;
  const top = wait && open.length ? "Nothing is charged until payment opens. We'll write to you then." : going.length && !left ? 'Confirming your payment. You don\'t need to pay again.' : left && !soon ? `Nothing to pay right now. ${isLive(p) ? 'Still to come' : `W${goes.slice(1)}`}: ${priceOf(home, open.filter((x) => !x.confirming))}.` : left ? (!late.length ? said(cards ? soonCard : soon, soon, 'is open', 'Open', others) : sum(late, whole) < soon ? said(cards ? soonCard : soon, soon, 'is open, and some of it is late', 'Open, and some of it is late', others) : said(cards ? soonCard : soon, soon, 'is late', 'Late', others)) : p.payments.length ? 'Everything is paid. Thank you.' : 'What is paid and what is open.';
  // A project that another one's proposal pays for (src/shared/groups.ts) has no payments of its own. It says where they are.
  const payer = p.paid_with ? home.proposals.find((o) => o.id === p.paid_with) : undefined, with1 = payer && home.projects.find((x) => x.id === payer.project_id);
  if (payer && !p.payments.length && !p.plan) {
    // What is open there, as that page says it: the agreed price first, the card price beside it.
    const there = with1?.payments.filter((x) => !x.paid_on) ?? [], due = there.filter((x) => !x.confirming), first = due.find((x) => x.due_on);
    const owed = !there.length ? (with1?.payments.length ? 'Everything there is paid.' : 'Nothing is open there yet.') : wait ? SOON : !due.length ? 'Confirming your payment there.' : `Open there: ${priceOf(home, due)}${first ? `, ${daysTo(first.due_on!) < 0 ? 'was due' : 'due'} ${near(first.due_on!)}` : ''}.`;
    return <>
      <Top title="Payments" sub={`Paid with proposal ${payer.number}${with1 ? `, together with ${with1.name}` : ''}.`} />
      <div className="wide body two even"><div><section className="sheet"><h2>The payments are with {with1 ? `“${with1.name}”` : 'the first project'}.</h2><p>Proposal {payer.number} has one price for {with1 ? <>“{with1.name}” and “{p.name}”</> : 'all its projects'}, so “{p.name}” has no payments of its own.</p>{with1 && <p><b>{owed}</b></p>}{with1 && <div className="acts"><Go onClick={() => { pick(with1.id); scrollTo({ top: 0 }); }}>{there.length && !wait ? 'Go to the payments' : 'See those payments'}</Go></div>}</section></div><div>{notes}</div></div>
    </>;
  }
  return <>
    <Top title="Payments" sub={top} />
    <div className="wide body two even"><div>
      {!p.payments.length && !p.plan && <Empty icon="card" title="Nothing to pay right now."><p>When something is due, you'll see it here first. Nothing is charged before you say so.</p></Empty>}
      {open.length > 0 && <section className="group"><h2>{wait ? 'Later' : 'Open'}</h2>{wait ? null : <>{home.opened && <p className="soft opened">Payment opened here {near(home.opened)}, as we wrote to you.</p>}{p.costs && <p className="soft">{p.costs}</p>}</>}<ul className="pays">{open.map((x) => { const card = byCard(x), dual = !!x.dual && card !== whole(x); return <li className="sheet" key={x.id}><div><h3>{x.label}</h3><p className={!wait && p.phase !== 'paused' && x.due_on && daysTo(x.due_on) < 0 ? 'bad' : ''}>{wait ? 'Not open yet' : x.due_on ? (daysTo(x.due_on) < 0 ? `Was due ${near(x.due_on)}` : `Due ${near(x.due_on)}`) : isLive(p) ? "We'll tell you when it's due" : `Only ${goes}`}{x.monthly && ', every month'}</p>{x.tax > 0 && <p>{money(x.amount)} and {money(x.tax)} sales tax</p>}</div><b className="sum">{money(whole(x))}{dual && <small>by {others}, or <b>{money(card)}</b> by card{x.tax > 0 && ` (${money(cardFor(x).item / 100)} and ${money(cardFor(x).tax / 100)} sales tax)`}</small>}</b>
        {cards && x.due_on ? <div className="how">{x.state === 'failed' && <p className="bad">The payment didn't go through{x.failed_on && ` ${near(x.failed_on)}`}. Nothing was charged.</p>}<PayButton x={x} quiet={x !== now} />{x === now && <OverTime x={x} />}</div> : !cards && !wait && x.due_on && <p className="how"><Icon n="chat" />{home.ways ? 'Send it one of the ways below, or we write to you about it.' : 'We write to you about how to pay.'}</p>}</li>; })}</ul>{cards && soon > 0 && <p className="soft safe">{SAFE}</p>}</section>}
      {open.length > 0 && home.ways && others && <Ways p={p} wait={wait} />}
      <PlanPart p={p} />
      {/* What care means, folded under the plan (src/shared/CareExplain.tsx): while care is offered, agreed or running. */}
      {p.plan?.what === 'care' && p.plan.amount > 0 && !['self', 'ended'].includes(p.plan.state) && <CareExplain minutes={minutesOf(p.care_size)} ask="#changes" fold />}
      <CarePlan p={p} />
      {!main && past}{!past && notes}</div>
      {past && <div>{main && past}{notes}</div>}
    </div>
  </>;
}

/** Where else the money can go: only the handles Alex has set under Money in the admin. One that isn't set isn't named. */
function Ways({ p, wait }: { p: Proj; wait: boolean }) {
  // The proposal's number is short enough for a payment note; a project named after a long proposal title isn't.
  const { home } = usePortal(), w = home.ways!, others = home.others ?? '', ref = home.proposals.find((o) => o.project_id === p.id && o.status === 'accepted')?.number ?? p.name;
  return <section className="group ways-to-pay" aria-labelledby="ways"><h2 id="ways">Other ways to pay</h2><div className="sheet">
    <p>{wait ? `Once payment opens, you can also send it by ${others}.` : `You can also send it by ${others}.`}</p>
    <dl className="handles">{WAY_NAMES.filter(([k]) => w[k]?.trim()).map(([k, name]) => <div key={k}><dt>{name}</dt><dd><b>{w[k]}</b></dd></div>)}</dl>
    <p className="soft">Please write “{ref}” with it, so that we can find it, and <a href="#messages" onClick={() => setDraft('message', 'I sent the payment: ')}>tell us when it's on its way</a>.</p>
  </div></section>;
}
