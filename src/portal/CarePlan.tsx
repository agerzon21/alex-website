import { useEffect, useRef, useState, type ReactNode } from 'react';
import { baseOf, CARE_SERVICES, included, includedShort, itemPrice, minutesOf, perMonth } from '../shared/carewords';
import { whole } from '../shared/tax';
import { day, money } from './api';
import { halfOf } from '../shared/careflow';
import type { Proj } from './logic';
import { Icon } from './ui';
import CareExplain from '../shared/CareExplain';

/** Dollars with cents, as on a bill. */
const cents = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A short text behind an "i": what something is and what is included. A window in the middle on a computer, a sheet from the bottom on a phone. */
function Info({ name, title, children }: { name: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false), el = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = el.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return <>
    <button type="button" className="cp-info" aria-label={`About ${name}`} aria-haspopup="dialog" onClick={() => setOpen(true)}><span aria-hidden>i</span></button>
    {open && <dialog ref={el} className="cp-dlg" aria-label={title} onClose={() => setOpen(false)} onClick={(e) => { if (e.target === el.current) setOpen(false); }}>
      <div className="cp-dh"><h2>{title}</h2><button type="button" className="cp-x" aria-label="Close" onClick={() => setOpen(false)}><Icon n="x" /></button></div>
      <div className="cp-db">{children}</div>
    </dialog>}
  </>;
}
const Line = ({ name, amt, what, info, cls = '' }: { name: string; amt: ReactNode; what?: ReactNode; info?: ReactNode; cls?: string }) => <li className={cls}><span className="cp-name">{name}{info}</span><span className="cp-amt">{amt}</span>{what && <span className="cp-what">{what}</span>}</li>;

/**
 * "Your care plan" under Payments, read only (docs/redesign/CARE-PLAN.md part d, step 2): what they pay us, line by line, the optional services, all off and without prices,
 * and the services they pay directly at the vendor's price, like the lines of an insurance policy. Changes start on the next payment date; the button for them comes later.
 * Only with care offered or running, and only once the project has a size or services: before that the plan above says everything.
 * A client sees only their own price (Alex, December 18, 2026): no size, no chart, and an optional service's price only when they ask for it.
 */
export function CarePlan({ p }: { p: Proj }) {
  const plan = p.plan, items = p.care_items ?? [], minutes = minutesOf(p.care_size);
  if (!plan || plan.what !== 'care' || !plan.amount || ['self', 'ended'].includes(plan.state) || (!minutes && !items.length)) return null;
  const offer = plan.state === 'offer' && !plan.agreed, agreed = plan.state === 'offer' && !!plan.agreed, line = plan.line ?? 0, base = baseOf(plan.amount, line), tax = plan.tax ?? 0, total = whole(plan), them = items.reduce((t, x) => t + perMonth(x), 0);
  // Half price (src/shared/careflow.ts) while it lasts: half of the month, its tax half too, as Stripe takes 50% off the whole invoice.
  const half = plan.promo?.kind === 'half' ? plan.promo : null, off = half ? halfOf(base + line) : 0;
  // What care means, the same as in the proposal (src/shared/CareExplain.tsx), with the reply and the monthly note that only this list names.
  const what = minutes && <>
    <ul className="cp-dots">{included(minutes).filter((x) => !/^(Hosting|Up to)/.test(x)).map((x) => <li key={x}>{x}</li>)}</ul>
    <CareExplain minutes={minutes} ask="#changes" />
  </>;
  return <>
    <section className="group cp" aria-labelledby="cp-us"><h2 id="cp-us">{offer ? 'If we look after it' : agreed ? 'Your care, as agreed' : 'Paid to gerz.dev'}</h2>
      <div className="sheet"><ul className="cp-lines">
        <Line name="Care" amt={cents(base)} info={what && <Info name="care" title="What care includes">{what}</Info>} what={minutes ? includedShort(minutes) : 'Hosting looked after in your accounts, updates, backups and small changes'} />
        {line > 0 && <Line name="Without the gerz.dev line" amt={cents(line)} what="As you asked. Only while we look after it." />}
        {half && <Line name={`Half price, ${half.months === 1 ? 'the first month' : `first ${half.months} months`}${half.left < half.months ? ` (${half.left} left)` : ''}`} amt={`−${cents(off)}`} what={half.ends ? `From ${day(half.ends)} the full price, by itself.` : 'Then the full price, by itself.'} />}
        {tax > 0 && <Line name="Sales tax" amt={cents(half ? Math.round(tax * 50) / 100 : tax)} info={<Info name="sales tax" title="Sales tax"><p>Pennsylvania sales tax on our services, at the rate where you are. The services you pay directly charge their own.</p></Info>} />}
        <Line cls="cp-total" name={half ? `A month, for ${half.months === 1 ? 'the first month' : `the first ${half.months} months`}` : offer ? 'A month, once you choose it' : agreed ? 'A month, from the day care starts' : 'A month'} amt={cents(half ? Math.round(total * 50) / 100 : total)} />
      </ul></div>
    </section>
    <section className="group cp" aria-labelledby="cp-more"><h2 id="cp-more">More we can do each month</h2>
      <div className="sheet"><ul className="cp-lines">{CARE_SERVICES.map((x) => <Line key={x.key} name={x.name} amt={<span className="cp-off">Off</span>} info={<Info name={x.name} title={x.name}><p>{x.more}</p></Info>} what={x.what} />)}</ul>
        <p className="soft cp-ask">Want one of these? <a href="#messages">Write to us</a>. It starts on your next payment date.</p></div>
    </section>
    {items.length > 0 && <section className="group cp" aria-labelledby="cp-them"><h2 id="cp-them">Paid by you, directly to the services</h2>
      <p className="soft cp-lead">These run your site. The accounts are in your name, they bill your card at their own price, and we add nothing.</p>
      <div className="sheet"><ul className="cp-lines">{items.map((x) => <Line key={x.id} name={`${x.name}${x.vendor ? ` · ${x.vendor}` : ''}`} amt={itemPrice(x)} what={<><span className={`cp-tag${x.needed ? '' : ' may'}`}>{x.needed ? 'needed' : 'optional'}</span> <span className="cp-tag">you pay them directly</span>{x.note && <> {x.note}</>}</>} />)}</ul>
        <p className="cp-whole">Running your site costs about <b>{money(Math.round(total + them))} a month</b>: {money(Math.round(total))} to us{offer ? ' with care' : ''}, about {money(Math.round(them))} to the services.</p></div>
    </section>}
  </>;
}
