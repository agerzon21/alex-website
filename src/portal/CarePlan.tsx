import { useEffect, useRef, useState, type ReactNode } from 'react';
import { baseOf, included, includedShort, itemPrice, perMonth, sizeOf } from '../shared/careplan';
import { whole } from '../shared/tax';
import { CARE_EXTRAS, CARE_SIZES } from '../site/pricing';
import { money } from './api';
import type { Proj } from './logic';
import { Icon } from './ui';

/** Dollars with cents, as on a bill. */
const cents = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** A short text behind an "i": what something is, what is included and why it costs that. A window in the middle on a computer, a sheet from the bottom on a phone. */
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
 * "Your care plan" under Payments, read only (docs/redesign/CARE-PLAN.md part d, step 2): what they pay us, line by line with an "i" on each, the optional services, all off,
 * and the services they pay directly at the vendor's price, like the lines of an insurance policy. Changes start on the next payment date; the button for them comes later.
 * Only with care offered or running, and only once the project has a size or services: before that the plan above says everything.
 */
export function CarePlan({ p }: { p: Proj }) {
  const plan = p.plan, items = p.care_items ?? [], r = sizeOf(p.care_size);
  if (!plan || plan.what !== 'care' || !plan.amount || ['self', 'ended'].includes(plan.state) || (!r && !items.length)) return null;
  const offer = plan.state === 'offer', line = plan.line ?? 0, base = baseOf(plan.amount, line), tax = plan.tax ?? 0, total = whole(plan), them = items.reduce((t, x) => t + perMonth(x), 0), custom = !!r && base !== r.month;
  const chart = r && <>
    <p>Your project is <b>size {r.size}</b> on our chart. The size comes from what your project runs on: a database, logins, payments, AI, and the services it connects to. Each of these needs watching, updates and testing every month, so a bigger project takes more of our time to keep safe and working.</p>
    <p>That's why the size sets the price, and why it's the same for every project of that size. We don't negotiate it, so nobody pays more for the same care.</p>
    <ul className="cp-sizes" aria-label="Care sizes">{CARE_SIZES.map((x) => <li key={x.size} className={x.size === r.size ? 'me' : ''}><b>{x.size}</b><span className="cp-bar" aria-hidden><i style={{ width: `${(x.month / CARE_SIZES.at(-1)!.month) * 100}%` }} /></span><span className="cp-p">{money(x.month)}<span className="sr"> a month</span>{x.size === r.size && ' · yours'}</span><small>{x.typical}</small></li>)}</ul>
    <p><b>Included in every size:</b></p><ul className="cp-dots">{included(r.minutes).map((x) => <li key={x}>{x}</li>)}</ul>
    {custom && <p className="cp-yours"><b>Your price is {money(base)} a month.</b> Alex set it for you; the chart price for size {r.size} is {money(r.month)}.</p>}
    <p className="soft">A small change takes 30 minutes or less and adds no new feature. Anything bigger gets its own price first.</p>
  </>;
  return <>
    <section className="group cp" aria-labelledby="cp-us"><h2 id="cp-us">{offer ? 'If we look after it' : 'Paid to gerz.dev'}</h2>
      <div className="sheet"><ul className="cp-lines">
        <Line name={r ? `Care, size ${r.size}` : 'Care'} amt={cents(base)} info={chart && <Info name={`care, size ${r!.size}`} title={`Why size ${r!.size} costs ${money(r!.month)} a month`}>{chart}</Info>} what={<>{r ? includedShort(r.minutes) : 'Updates, backups and small changes'}{custom && <><br />Size {r!.size} · chart {money(r!.month)} · your price {money(base)}</>}</>} />
        {line > 0 && <Line name="Without the gerz.dev line" amt={cents(line)} what="As you asked. Only while we look after it." />}
        {tax > 0 && <Line name="Sales tax" amt={cents(tax)} info={<Info name="sales tax" title="Sales tax"><p>Pennsylvania sales tax on our services, at the rate where you are. The services you pay directly charge their own.</p></Info>} />}
        <Line cls="cp-total" name={offer ? 'A month, once you choose it' : 'A month'} amt={cents(total)} />
      </ul></div>
    </section>
    <section className="group cp" aria-labelledby="cp-more"><h2 id="cp-more">More we can do each month</h2>
      <div className="sheet"><ul className="cp-lines">{CARE_EXTRAS.map((x) => <Line key={x.key} name={x.name} amt={<span className="cp-off">Off</span>} info={<Info name={x.name} title={x.name}><p>{x.more}</p><p><b>{money(x.month)} a month{x.per ? ` for each ${x.per}` : ''}</b>, on top of your care.</p></Info>} what={<>{money(x.month)} a month{x.per ? ` per ${x.per}` : ''}. {x.what}</>} />)}</ul>
        <p className="soft cp-ask">Want one of these? <a href="#messages">Write to us</a>. It starts on your next payment date.</p></div>
    </section>
    {items.length > 0 && <section className="group cp" aria-labelledby="cp-them"><h2 id="cp-them">Paid by you, directly to the services</h2>
      <p className="soft cp-lead">These run your site. The accounts are in your name, they bill your card at their own price, and we add nothing.</p>
      <div className="sheet"><ul className="cp-lines">{items.map((x) => <Line key={x.id} name={`${x.name}${x.vendor ? ` · ${x.vendor}` : ''}`} amt={itemPrice(x)} what={<><span className={`cp-tag${x.needed ? '' : ' may'}`}>{x.needed ? 'needed' : 'optional'}</span> <span className="cp-tag">you pay them directly</span>{x.note && <> {x.note}</>}</>} />)}</ul>
        <p className="cp-whole">Running your site costs about <b>{money(Math.round(total + them))} a month</b>: {money(Math.round(total))} to us{offer ? ' with care' : ''}, about {money(Math.round(them))} to the services.</p></div>
    </section>}
  </>;
}
