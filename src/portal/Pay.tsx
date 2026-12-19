import { useCallback, useEffect, useState } from 'react';
import type { Plan } from '../shared/platform';
import { byCard, laterFor, overTime, paidSum } from '../shared/pay';
import { plusTax, whole } from '../shared/tax';
import { ApiError, apiOf, call, day, daysTo, money, remember } from './api';
import { first, isLive, thing, type Pay, type Proj } from './logic';
import { Dots, Go, Icon, Top, usePortal } from './ui';
import { CancelAgreed, CancelCare, CareStart, KeepCare } from './CareTerms';
import { halfOf, INCLUDED_DAYS, planPrice, promoText, YEAR_MONTHS } from '../shared/careflow';

/** Asks for one of Stripe's pages and goes there. The card is typed there, never here. */
function useLeave(): [string, (path: string, body?: unknown) => Promise<void>] {
  const { say, reload, settle } = usePortal(), [busy, setBusy] = useState('');
  // Coming back with the browser's own button shows this page as it was left, dots and all.
  useEffect(() => { const back = (e: PageTransitionEvent) => { if (e.persisted) { setBusy(''); reload(); } }; addEventListener('pageshow', back); return () => removeEventListener('pageshow', back); }, [reload]);
  return [busy, async (path, body = {}) => {
    setBusy(path + JSON.stringify(body));
    await settle();
    try { const { url } = await call<{ url: string }>(path, body); remember('left', String(Date.now())); location.assign(url); } catch (e) { setBusy(''); say((e as ApiError).message, true); if ((e as ApiError).status === 409) reload(); }
  }];
}
export function PayButton({ x, quiet }: { x: Pay; quiet?: boolean }) {
  const [busy, leave] = useLeave(), go = () => leave(`pay/${x.id}`);
  if (x.check) return <div className="confirming" role="status"><p><b>We have to check something.</b></p><p className="soft">Your payment went through, but something about it doesn't match. We know about it and will write to you. Please don't pay again.</p></div>;
  if (x.confirming) return <Confirming />; // Paid at Stripe, its confirmation still on the way: a second Pay would be a second charge.
  return quiet ? <button className="calm" aria-disabled={!!busy || undefined} onClick={() => !busy && go()}>{busy ? <Dots /> : <Icon n="card" />}Pay {money(byCard(x))} {x.dual ? 'by card' : 'now'}</button> : <Go busy={!!busy} onClick={go}>Pay {money(byCard(x))} by card</Go>;
}
/**
 * One quiet line under the card button, only when Stripe's page will offer it too: a client without a company (both lenders are for consumers only), a single payment, from the lenders' smallest sum, with cards open and the lender switched on (src/shared/pay.ts `laterFor`).
 * Never terms, months, interest or "0%": the lender sets them, not us.
 */
export function OverTime({ x }: { x: Pay }) {
  const { home } = usePortal(), t = home.cards && !home.soon && !home.me.company?.trim() && !x.monthly && !x.paid_on && !x.confirming && !x.check ? overTime(laterFor(home.later, Math.round(byCard(x) * 100), !!x.dual && Math.round(byCard(x) * 100) !== Math.round(whole(x) * 100))) : '';
  return t ? <p className="soft later">{t}</p> : null;
}
/** In place of the Pay button while a card payment is being confirmed, wherever that button would be. */
export function Confirming() {
  const { reload } = usePortal(), [busy, setBusy] = useState(false);
  return <div className="confirming" role="status"><p><Dots /><b>Confirming your payment…</b></p><p className="soft">It went through at Stripe, and you don't need to pay again. It shows here as paid in a minute or two; this page checks by itself. <button className="link" disabled={busy} onClick={async () => { setBusy(true); await reload(); setBusy(false); }}>Check now</button></p></div>;
}
export const receiptOf = (x: Pay) => apiOf(`receipt/${x.id}`);
/** What came in, after everything that went back. */
export const kept = (x: Pay) => (x.state === 'lost' ? 0 : paidSum(x) - (x.refunded ?? 0));

/** Asks until Stripe's message has arrived: often at first, then patiently. */
function useStand(path: string) {
  const { reload } = usePortal(), [state, setState] = useState<'' | 'paid' | 'waiting' | 'check' | 'open'>(''), [slow, setSlow] = useState(false);
  useEffect(() => {
    let t = 0, gone = false; const from = Date.now();
    const ask = async () => {
      let s: typeof state = '';
      try { s = (await call<{ state: typeof state }>(path)).state; } catch { /* No connection for a moment. It asks again. */ }
      if (gone) return;
      if (s === 'paid') await reload();
      if (gone) return;
      if (s) setState(s); const long = Date.now() - from > 30_000; setSlow(long);
      if (!s || s === 'waiting') t = window.setTimeout(ask, long ? 10_000 : 1500);
    };
    ask(); return () => { gone = true; clearTimeout(t); };
  }, [path, reload]);
  return { state, slow };
}
const Waiting = ({ went, slow, card }: { went: boolean; slow: boolean; /** Only the card was given, and nothing was paid yet. */ card?: boolean }) => <>
  <Top title={went ? 'Thank you. One moment.' : 'One moment.'} sub={went ? `${card ? 'Your card is in' : 'Your payment went through'}. We're waiting for the confirmation.` : 'We look up your payment.'} />
  <div className="wide body narrow"><section className="sheet waits" role="status"><Dots /><p>{slow ? `This takes a little longer than usual. You can close this page: you don't need to ${card ? 'do it' : 'pay'} again, and we see it too.` : `This page updates by itself. You don't need to ${card ? 'do it' : 'pay'} again.`}</p></section></div>
</>;
const Check = () => <><Top title="Thank you. We have to check something." /><div className="wide body narrow"><section className="sheet"><p>Your payment went through, but something about it doesn't match. We know about it and will write to you. Please don't pay again.</p><div className="acts"><Go href="#messages">Write to us</Go></div></section></div></>;

/** Where Stripe's page leads back to. Only says "paid" once the server does. */
export function Paid({ x, p }: { x: Pay; p: Proj }) {
  const { home } = usePortal(), { state, slow } = useStand(`pay/${x.id}`), who = first(home.me.name), next = p.steps.find((s) => !s.done_at);
  if (state === 'check') return <Check />;
  if (state === 'open') return <><Top back={['#payments', 'Payments']} title="Nothing was paid yet." sub={`${x.label}: ${money(byCard(x))}${x.dual ? ' by card' : ''}`} /><div className="wide body narrow"><section className="sheet"><p>You left the card page before paying, so nothing was charged.</p><div className="acts"><PayButton x={x} /><a className="calm" href="#payments">Later</a></div><OverTime x={x} /></section></div></>;
  if (!x.paid_on) return <Waiting went={state === 'waiting' || state === 'paid'} slow={slow} />;
  return <>
    <Top back={['#payments', 'Payments']} title={`Paid. Thank you${who ? `, ${who}` : ''}.`} sub={`${money(paidSum(x))} arrived on ${day(x.paid_on)}.`} />
    <div className="wide body narrow"><section className="sheet"><h2>{x.label}</h2><p>{isLive(p) ? `Your ${thing(p)} is live${p.payments.some((y) => !y.paid_on) ? '' : ', and everything is paid'}.` : <>{next ? next.who === 'me' ? `Next, we take care of this: ${next.title}.` : `Next, it's your turn: ${next.title}.` : `Your ${thing(p)} goes on as planned.`} You'll see every step on your page.</>}</p><div className="acts"><Go href="#">See your project</Go>{x.card && <a className="calm" href={receiptOf(x)} target="_blank" rel="noreferrer"><Icon n="file" />Receipt</a>}</div></section></div>
  </>;
}
export function PlanStarted({ p }: { p: Proj }) {
  const { state, slow } = useStand(`plan/${p.id}`), plan = p.plan, runs = !!plan && ['active', 'late', 'ending'].includes(plan.state), first = plan?.first_on;
  if (state === 'check') return <Check />;
  if (state === 'open') return <><Top back={['#payments', 'Payments']} title="Nothing has started." /><div className="wide body narrow"><PlanPart p={p} /></div></>;
  if (!runs) return <Waiting went={state === 'waiting' || state === 'paid'} slow={slow} card={!!first} />;
  return <>
    <Top back={['#payments', 'Payments']} title={first ? 'Your card is in.' : plan.what === 'care' ? 'We look after it from now on.' : 'The line comes off.'} sub={`${money(plan.amount)}${plusTax(plan.tax)} ${plan.every === 'year' ? 'a year' : 'a month'}, until you ${plan.every === 'year' ? 'cancel' : 'stop'} it.`} />
    <div className="wide body narrow"><section className="sheet"><p>{plan.what === 'care' ? `We look after your ${thing(p)}${first ? '' : ' from now on'}: hosting, updates, backups and small changes, in your own accounts.` : `We take the small gerz.dev line off your ${thing(p)}.`}{first ? ` Nothing is charged until ${day(first)}.` : plan.renews_on && ` The next payment is on ${day(plan.renews_on)}.`} You can stop any month, under Payments.</p><div className="acts"><Go href="#">See your project</Go><a className="calm" href="#payments">Your payments</a></div></section></div>
  </>;
}

/** Their plan, with the tax on it. */
const price = (plan: Plan) => `${money(plan.amount)}${plusTax(plan.tax)}`;
const name = (plan: Plan) => (plan.what === 'care' ? 'Your care plan' : 'Without the gerz.dev line');
/** The monthly plan: a free choice after launch, and later the place to change or stop it. */
export function PlanPart({ p }: { p: Proj }) {
  const { home, later } = usePortal(), [busy, leave] = useLeave(), plan = p.plan, w = thing(p), [agreeing, setAgreeing] = useState(false);
  // `yes`: the tick under the Care terms (CareTerms.tsx), which the server keeps before anything starts.
  const pay = useCallback((choice: 'care' | 'line', yes: object = {}) => leave(`plan/${p.id}`, { choice, first_on: choice === 'care' ? plan?.first_on ?? null : null, ...yes }), [leave, p.id, plan?.first_on]);
  if (!plan) return null;
  // Without cards nothing is charged here: the choice is saved, and Alex writes about the payment.
  const tell = (choice: 'care' | 'line', yes: object = {}) => later({ text: choice === 'care' ? "Thank you. We'll look after it, and write to you about the payment." : "All right. We'll write to you about the payment.", path: `plan/${p.id}`, body: { choice, ...yes }, show: (h) => ({ ...h, projects: h.projects.map((x) => (x.id === p.id && x.plan ? { ...x, care: choice === 'care', plan: { ...x.plan, state: 'hand' as const, what: choice, amount: choice === 'care' ? x.plan.amount : x.plan.line!, tax: choice === 'care' ? x.plan.tax : x.plan.line_tax } } : x)) }) });
  // Said before anything starts: it repeats, and how it ends.
  const terms = home.cards ? 'You pay by card, today and then every month by itself. Stop any month, here under Payments.' : 'Stop any month.';
  const wait = plan.first_on && `Nothing is charged before ${day(plan.first_on)}. From then on it's ${money(whole(plan))} every ${plan.every === 'year' ? 'year' : 'month'}, by itself.`;
  // With Care terms published, care starts under them: the terms in full and a box to tick first.
  const start = (choice: 'care' | 'line') => (choice === 'care' && home.care_terms ? setAgreeing(true) : home.cards ? pay(choice) : tell(choice));
  if (agreeing && plan.amount > 0) return <CareStart p={p} plan={plan} busy={!!busy} back={() => setAgreeing(false)} go={(yes) => { if (home.cards) pay('care', yes); else { tell('care', yes); setAgreeing(false); } }} />;
  const careLink = home.care_terms && plan.what === 'care' ? <> <a href={`#care-terms/${p.id}`}>Care terms</a></> : null;
  const own = () => later({ text: 'All right, you run it yourself. We hand over the code and remove our access.', path: `plan/${p.id}`, body: { choice: 'self' }, show: (h) => ({ ...h, projects: h.projects.map((x) => (x.id === p.id && x.plan ? { ...x, plan: { ...x.plan, state: 'self' as const } } : x)) }) });
  const button = (choice: 'care' | 'line', text: string) => <button className="calm" aria-disabled={!!busy || undefined} onClick={() => !busy && start(choice)}>{busy.includes(choice) && <Dots />}{text}</button>;
  const manage = (text: string) => { const go = () => leave(`card/${p.id}`); return <button className="calm" aria-disabled={!!busy || undefined} onClick={() => !busy && go()}>{busy ? <Dots /> : <Icon n="card" />}{text}</button>; };
  const card = home.cards && plan.state === 'hand' && plan.first_on !== undefined;
  // Care agreed with the proposal (src/shared/careflow.ts): nothing to choose here. Until the card plan runs: when it starts, the card, and Cancel care; without care, the handover.
  const deal = plan.agreed;
  if (deal && plan.state === 'offer') {
    const year = deal.plan === 'year', tax = plan.tax ? (year ? Math.round(plan.tax * YEAR_MONTHS * 100) / 100 : plan.tax) : 0, first = plan.first_on, day30 = new Date(Date.parse(`${deal.since}T12:00:00Z`) + INCLUDED_DAYS * 864e5).toISOString().slice(0, 10);
    const pr = plan.promo;
    return <section className="group"><h2>Your care plan</h2><div className="sheet agreedcare"><h3>{pr ? `${promoText(pr, plan.amount)}${tax ? ', plus sales tax' : ''}` : `${planPrice(year ? 'year' : 'month', plan.amount)}${tax ? ` plus ${money(tax)} sales tax` : ''}`}</h3>
      <p>As agreed in your proposal. The first 30 days from {day(deal.since)} are included: we build, deliver and fix what isn't right. We look after your hosting (updates, a daily check, backups) and small changes, in your own accounts. <a href="#help">What it includes</a></p>
      <ul className="points careplain">
        <li>{deal.starts ? <><b>Care starts on {day(deal.starts)}</b>, with the first charge.{first && first !== deal.starts && ` Your card is charged on ${day(first)}.`}</> : <><b>Care starts on {day(day30)}, or when your {w} goes live if that is later.</b> Never before it's live.</>}</li>
        {pr && <li>{pr.kind === 'half' ? <><b>Half price for {pr.months === 1 ? 'the first month' : `the first ${pr.months} months`}: {money(halfOf(plan.amount))}{tax ? ' plus sales tax' : ''}.</b> {pr.ends ? `From ${day(pr.ends)}, ${money(plan.amount)} a month.` : `Then ${money(plan.amount)} a month.`}</> : <><b>{pr.months === 1 ? '1 month' : `${pr.months} months`} prepaid: {money(pr.dollars)}{tax ? ' plus sales tax' : ''}, once{pr.due ? `, on ${day(pr.due)}` : ', on the day care starts'}.</b> {pr.paid ? 'Paid, thank you.' : pr.due ? 'It is with your payments on this page.' : 'It shows with your payments once it is live.'} {pr.ends ? `From ${day(pr.ends)}, ${money(plan.amount)} a month by card.` : `Then ${money(plan.amount)} a month by card.`}</>}</li>}
        <li>{!deal.starts ? "You add your card once it's live. We email you at least a week before the first charge." : home.cards ? (first ? `Add your card before then. Nothing is charged before ${day(first)}.` : `Add your card. The first ${money(pr?.kind === 'half' ? Math.round(whole({ ...plan, tax: tax || undefined }) * 50) / 100 : whole({ ...plan, amount: year ? plan.amount * YEAR_MONTHS : plan.amount, tax: tax || undefined }))} is charged today, on Stripe's page next.`) : "We write to you about how to pay. Nothing is charged here."}</li>
        <li><b>It renews every {year ? 'year' : 'month'} until you cancel.</b> Cancel any time, here on this page. No call or reason needed.</li>
      </ul>
      <CancelAgreed p={p}>{deal.starts && home.cards && <button className="calm" aria-disabled={!!busy || undefined} onClick={() => !busy && pay('care')}>{busy ? <Dots /> : <Icon n="card" />}Add your card</button>}</CancelAgreed>
      {careLink && <p className="soft">{careLink}</p>}</div></section>;
  }
  const over = !!deal?.starts && daysTo(deal.starts) <= 0;
  if (deal && plan.state === 'self' && !(over && plan.amount > 0)) { // After the handover, care they cancelled can start again like any other: with the box (CareStart).
    return <section className="group"><h2>Keeping it running</h2><div className="sheet"><h3>{over ? 'You run it yourself.' : deal.starts ? `We hand everything over on ${day(deal.starts)}.` : 'We hand everything over after the first 30 days.'}</h3>
      <p>{over ? "It's all yours: the site, the code and the accounts. We handed over the code with a short guide and removed our access." : `The first 30 days from ${day(deal.since)} are included: we build, deliver and fix what isn't right. Then we hand over the code with a short guide and remove our access${deal.starts ? '' : `, on the later of ${day(new Date(Date.parse(`${deal.since}T12:00:00Z`) + INCLUDED_DAYS * 864e5).toISOString().slice(0, 10))} or the day it goes live`}. It belongs to you.`}</p>
      {!over && plan.amount > 0 && <div className="acts"><KeepCare p={p} /></div>}</div></section>;
  }
  if (plan.state === 'hand') return <section className="group"><h2>{name(plan)}</h2><div className="sheet"><h3>{price(plan)} a month</h3><p>{plan.what === 'care' ? `We look after your hosting (updates, a daily check, backups) and small changes, in your own accounts.${plan.free_line ? ' No gerz.dev line, at no extra charge.' : ''} ` : ''}{!card && 'You can stop any month.'}{plan.what === 'care' && <> <a href="#help">What it includes</a></>}</p>{card && <p>You can also pay by card from now on. {wait || `The first ${money(whole(plan))} is charged today, and then every month by itself.`} Stop any month, here under Payments.{p.payments.some((x) => x.monthly && !x.paid_on && x.due_on && daysTo(x.due_on) <= 0) && ' What is open above stays open.'}</p>}<div className="acts">{card && button('care', 'Pay by card from now on')}<button className="calm" onClick={own}>{plan.what === 'care' ? "I'd rather run it myself" : 'Bring the line back'}</button></div></div></section>;
  // A promotion while it lasts (CARE-PLAN.md, the client's care page): "Half price until March 14 · 2 of 3 months left. From March 14: $69 a month.", or the prepaid months.
  if (plan.state === 'active' && plan.promo?.ends) { const pr = plan.promo, after = `${money(plan.amount)} a month${plan.tax ? ' plus sales tax' : ''}`; return <section className="group"><h2>{name(plan)}</h2><div className="sheet carepromo"><h3>{pr.kind === 'half' ? `Half price until ${day(pr.ends!)}: ${money(halfOf(plan.amount))} a month` : pr.paid ? `Paid until ${day(pr.ends!)}` : `${pr.months === 1 ? '1 month' : `${pr.months} months`} prepaid for ${money(pr.dollars)}`}</h3><p>{pr.kind === 'half' ? `${pr.left} of ${pr.months} ${pr.months === 1 ? 'month' : 'months'} left. From ${day(pr.ends!)}: ${after}.${plan.renews_on && plan.renews_on < pr.ends! ? ` The next payment, ${money(halfOf(plan.amount))}${plan.tax ? ' plus sales tax' : ''}, is on ${day(plan.renews_on)}.` : ''}` : `${pr.months === 1 ? '1 month' : `${pr.months} months`}, paid in advance${pr.paid ? '' : `: ${money(pr.dollars)}, due ${pr.due ? `on ${day(pr.due)}` : 'when care starts'}, with your payments on this page`}. From ${day(pr.ends!)} it's ${after} by card, until you stop it.`}{careLink}</p><CancelCare p={p}>{manage('Change the card')}</CancelCare></div></section>; }
  if (plan.state === 'active') return <section className="group"><h2>{name(plan)}</h2><div className="sheet"><h3>{price(plan)} {plan.every === 'year' ? 'a year' : 'a month'}</h3><p>{plan.what === 'care' ? `We look after your hosting (updates, a daily check, backups) and small changes, in your own accounts.${plan.free_line ? ' No gerz.dev line, at no extra charge.' : ''} ` : ''}{wait ? `${wait} ` : plan.renews_on && `The next payment is on ${day(plan.renews_on)}. `}{plan.every === 'year' ? 'It renews every year until you cancel.' : 'You can stop any month.'}{careLink}</p>{plan.what === 'care' ? <CancelCare p={p}>{manage('Change the card')}</CancelCare> : <div className="acts">{manage('Change the card or stop')}</div>}</div></section>;
  if (plan.state === 'ending') return <section className="group"><h2>{name(plan)}</h2><div className="sheet"><h3>It stops on {day(plan.ends_on!)}.</h3><p>Until then everything stays as it is, and nothing more is charged.{plan.what === 'care' ? ` After that you run it yourself. We hand over the code and remove our access.${plan.line || plan.free_line ? " The gerz.dev line stays out, at no cost: the site is yours, so it's your choice." : ''}` : ' After that the small line comes back.'}</p>{careLink && <p className="soft">{careLink}</p>}<div className="acts">{plan.what === 'care' ? <KeepCare p={p} /> : manage('I want to keep it')}</div></div></section>;
  if (plan.state === 'late') return <section className="group"><h2>{name(plan)}</h2><div className="sheet"><h3 className="bad">Your card didn't go through{plan.failed_on && ` on ${day(plan.failed_on)}`}.</h3><p>The {money(whole(plan))} for this month couldn't be charged. Nothing is switched off. Pay the open month above, and use another card from now on.{plan.ends_on && ` You stopped the plan, so it ends on ${day(plan.ends_on)}.`}</p><div className="acts">{manage(plan.ends_on ? 'Change the card or keep the plan' : 'Change the card or stop')}</div></div></section>;
  if (plan.state !== 'offer') return <section className="group"><h2>Keeping it running</h2><div className="sheet"><h3>You run it yourself.</h3><p>{plan.state === 'ended' && plan.ends_on ? `Your plan ended on ${day(plan.ends_on)}. ` : ''}It's all yours.{plan.amount > 0 && ` If you change your mind, we can look after it for ${price(plan)} a month: your hosting, updates, backups and small changes, in your own accounts.`}{plan.amount > 0 && ` ${wait ? `You pay by card. ${wait} Stop any month, here under Payments.` : terms}`}</p><div className="acts">{plan.amount > 0 && button('care', 'Let us look after it')}</div></div></section>;
  return <section className="group"><h2>Who looks after it now?</h2><p className="soft lead">Your {w} is live. Both ways are fine, and you can change your mind later.</p><div className="ways">
    <div className="sheet"><h3>I'll run it myself</h3><p className="sum">{money(0)} <small>to us</small></p><p>Your hosting is already in your name, and you keep paying it directly. We hand over the code with a short guide, and remove our access.{(plan.line || plan.free_line) && ' The small gerz.dev line stays off, at no cost. The site is yours.'}</p><div className="acts"><button className="calm" onClick={own}>I'll run it myself</button></div></div>
    {plan.amount > 0 && <div className="sheet"><h3>We look after it</h3><p className="sum">{money(plan.amount)} <small>a month</small></p><p>We look after your hosting (updates, a daily check, backups) and small changes, in your own accounts. You pay the services directly, at their price.{plan.free_line && ' No gerz.dev line, at no extra charge.'} {terms}{plan.tax && ` Sales tax is ${money(plan.tax)} a month on top.`}</p><div className="acts">{button('care', `Start for ${money(whole(plan))} a month`)}</div></div>}
  </div></section>;
}
