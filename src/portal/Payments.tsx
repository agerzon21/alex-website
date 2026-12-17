import { useState } from 'react';
import { whole } from '../shared/tax';
import { day, daysTo, money, near, setDraft } from './api';
import { SAFE } from './cards';
import { isLive, type Pay } from './logic';
import { kept, PayButton, PlanPart, receiptOf } from './Pay';
import { Empty, Icon, Top, usePortal } from './ui';

/** What happened to a paid one afterwards, in plain words. */
const after = (x: Pay) => ({ part: `${money(x.refunded)} refunded`, refunded: 'refunded in full', disputed: 'your bank is looking into it', lost: 'your bank took it back' } as Record<string, string>)[x.state];
export default function Payments() {
  const { home, project } = usePortal(), [all, setAll] = useState(false), p = project!, cards = !!home.cards, open = p.payments.filter((x) => !x.paid_on).sort((a, b) => (a.due_on ?? '9').localeCompare(b.due_on ?? '9')), paid = p.payments.filter((x) => x.paid_on).sort((a, b) => b.paid_on!.localeCompare(a.paid_on!) || b.id - a.id);
  const left = open.reduce((n, x) => n + whole(x), 0), soon = open.filter((x) => x.due_on).reduce((n, x) => n + whole(x), 0), got = paid.reduce((n, x) => n + kept(x), 0), late = open.filter((x) => x.due_on && daysTo(x.due_on) < 0);
  // One amber button on the page: the payment that is due first. One without a date, or far away, can be paid too, but nobody is pushed.
  const now = open.find((x) => x.due_on && daysTo(x.due_on) <= 14);
  const past = paid.length > 0 && <section className="group"><h2>Paid</h2><ul className="paid">{(all ? paid : paid.slice(0, 6)).map((x) => <li key={x.id}><Icon n={kept(x) ? 'check' : 'back'} /><div><b>{x.label}</b><span>{day(x.paid_on!)}{x.method && `, ${x.method}`}{x.tax > 0 && `, with ${money(x.tax)} sales tax`}{after(x) && `, ${after(x)}`}</span>{cards && x.card && <a className="link" href={receiptOf(x)} target="_blank" rel="noreferrer">Receipt</a>}</div><b>{money(whole(x))}</b></li>)}{paid.length > 1 && <li className="sum"><span /><div><b>Paid so far</b></div><b>{money(got)}</b></li>}</ul>{!all && paid.length > 6 && <button className="link" onClick={() => setAll(true)}>Show all {paid.length}</button>}</section>, main = !!p.plan || open.length > 0;
  const notes = <p className="soft">{cards && soon > 0 ? 'Rather pay another way than by card, or something doesn\'t look right?' : "Something doesn't look right?"} <a href="#messages" onClick={() => cards && soon > 0 && setDraft('message', 'About the payment: ')}>Write to me</a></p>;
  return <>
    <Top title="Payments" sub={left && !soon ? `Nothing to pay right now. ${money(left)} ${isLive(p) ? 'is still to come' : 'when it goes live'}.` : left ? `${money(soon)} is ${!late.length ? 'open' : late.reduce((n, x) => n + whole(x), 0) < soon ? 'open, and some of it is late' : 'late'}.` : p.payments.length ? 'Everything is paid. Thank you.' : 'What is paid and what is open.'} />
    <div className="wide body two even"><div>
      {!p.payments.length && !p.plan && <Empty icon="card" title="Nothing to pay right now."><p>When something is due, you'll see it here first. Nothing is charged before you say so.</p></Empty>}
      {open.length > 0 && <section className="group"><h2>Open</h2>{p.costs && <p className="soft">{p.costs}</p>}<ul className="pays">{open.map((x) => <li className="sheet" key={x.id}><div><h3>{x.label}</h3><p className={x.due_on && daysTo(x.due_on) < 0 ? 'bad' : ''}>{x.due_on ? (daysTo(x.due_on) < 0 ? `Was due ${near(x.due_on)}` : `Due ${near(x.due_on)}`) : isLive(p) ? "I'll tell you when it's due" : 'Only when it goes live'}{x.monthly && ', every month'}</p>{x.tax > 0 && <p>{money(x.amount)} and {money(x.tax)} sales tax</p>}</div><b className="sum">{money(whole(x))}</b>
        {cards && x.due_on ? <div className="how">{x.state === 'failed' && <p className="bad">Your card didn't go through{x.failed_on && ` ${near(x.failed_on)}`}. Nothing was charged.</p>}<PayButton x={x} quiet={x !== now} /></div> : !cards && x.due_on && <p className="how"><Icon n="chat" />I write to you about how to pay.</p>}</li>)}</ul>{cards && soon > 0 && <p className="soft safe">{SAFE}</p>}</section>}
      <PlanPart p={p} />
      {!main && past}{!past && notes}</div>
      {past && <div>{main && past}{notes}</div>}
    </div>
  </>;
}
