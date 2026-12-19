import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CareShown, Plan } from '../shared/platform';
import { plusTax, whole } from '../shared/tax';
import { ApiError, call, day, daysTo, money } from './api';
import { thing, type Proj } from './logic';
import { Dots, Go, Top, usePortal } from './ui';
import CareExplain from '../shared/CareExplain';
import { minutesOf } from '../shared/carewords';

/*
 * The Care terms on the client's page (server/careterms.ts): the page of their own, the box under them when care starts, and Cancel care.
 * Pay.tsx only places these; everything about the terms is here. A proposal asks for them only when it includes a plan agreed on the call (src/shared/careflow.ts): its accept part shows the
 * same box (Offer.tsx, `useOfferCare`), and adding the card later asks nothing more.
 */

/** The Care terms filled in for one project. Asked again when a new version is published, or when `dep` (the price) changes. */
export function useCare(id: number, on = true, dep = '') {
  const { home } = usePortal(), version = home.care_terms?.id ?? 0, [s, setS] = useState<CareShown | null>(null), [err, setErr] = useState(''), [n, setN] = useState(0);
  useEffect(() => {
    if (!on || !version) { setS(null); return; }
    let live = true; setErr('');
    call<CareShown>(`care-terms/project/${id}`).then((x) => live && setS(x), (e: ApiError) => live && setErr(e.message));
    return () => { live = false; };
  }, [id, on, version, dep, n]);
  return { s: version ? s : null, err, again: () => setN((x) => x + 1) };
}

/** The Care terms a proposal with a plan is accepted with (src/shared/careflow.ts), filled in with its price, and the box of its accept part. Asked again when the proposal is sent anew. */
export function useOfferCare(id: number, on: boolean, dep = '') {
  const [s, setS] = useState<CareShown | null>(null), [err, setErr] = useState(''), [n, setN] = useState(0);
  useEffect(() => {
    if (!on) { setS(null); return; }
    let live = true; setErr('');
    call<CareShown>(`care-terms/proposal/${id}`).then((x) => live && setS(x), (e: ApiError) => live && setErr(e.message));
    return () => { live = false; };
  }, [id, on, dep, n]);
  return { s, err, again: () => setN((x) => x + 1) };
}
/** Bold words and links, the only marks inside a line. Links only to https addresses. */
const inline = (s: string): ReactNode[] => s.split(/(\*\*.+?\*\*|\[[^\]]+\]\(https:\/\/[^)\s]+\))/g).map((x, i) => {
  const b = x.match(/^\*\*(.+)\*\*$/), l = x.match(/^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/);
  return b ? <b key={i}>{b[1]}</b> : l ? <a key={i} href={l[2]} target="_blank" rel="noreferrer">{l[1]}</a> : x;
});
/** Headings, lists and paragraphs, like the agreement (Agreement.tsx). The title line goes, because the page or box names it. */
export const Terms = ({ text }: { text: string }) => <div className="words paper">{text.replace(/^# .+\n+/, '').split(/\n{2,}/).map((s, i) => {
  const l = s.trim().split('\n');
  if (/^#{1,3} /.test(l[0])) return <div key={i}><h2>{l[0].replace(/^#+ /, '')}</h2>{l.length > 1 && <p>{inline(l.slice(1).join(' '))}</p>}</div>;
  return l.every((x) => /^[-*] /.test(x)) ? <ul key={i}>{l.map((x, j) => <li key={j}>{inline(x.slice(2))}</li>)}</ul> : <p key={i}>{inline(l.join(' '))}</p>;
})}</div>;

/** The whole text in a box that scrolls, a link to read it on its own page, and the unticked box with the words that are kept with the yes. */
export function CareBox({ s, ok, set, err, at, id }: { s: CareShown; ok: boolean; set: (on: boolean) => void; err: string; /** Its own page. */ at: string; id: string }) {
  return <div className="careterms">
    {s.text && <><div className="termsbox" tabIndex={0} role="region" aria-label={`Care terms, version ${s.id}`}><h3>Care terms</h3><Terms text={s.text} /></div>
    <p className="soft termsmore">Version {s.id}, from {day(s.created_at)}.{at && <> <a href={at}>Open them on their own page</a> to print or save them.</>}</p></>}
    <label className="agreebox"><input id={id} type="checkbox" checked={ok} onChange={(e) => set(e.target.checked)} aria-invalid={!!err || undefined} aria-describedby={`${id}-e`} /><span>{s.box}</span></label>
    <p className="err" id={`${id}-e`} role="alert">{err}</p>
  </div>;
}

/**
 * Before care starts on the Payments page: what they pay and how it renews and ends, the Care terms in full, and the box. The Start button does nothing until it is ticked.
 * `go` gets what the server needs to know which words were agreed to. Nothing is charged here; Stripe's page comes next.
 */
export function CareStart({ p, plan, busy, back, go }: { p: Proj; plan: Plan; busy: boolean; back: () => void; go: (yes: { care_terms: number; care_key: string; care_ok: true }) => void }) {
  const { home } = usePortal(), { s, err: lost, again } = useCare(p.id, true, `${plan.amount}:${plan.tax ?? 0}:${plan.first_on ?? ''}`), [ok, setOk] = useState(false), [err, setErr] = useState(''), h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus({ preventScroll: true }); h.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' as ScrollBehavior : 'smooth' }); }, []);
  useEffect(() => { setOk(false); }, [s?.key]); // Other words, another yes.
  const first = plan.first_on, sum = money(whole(plan)), card = !!home.cards;
  const start = () => { if (!s) return; if (!ok) { setErr('Tick the box to agree to the Care terms first.'); document.getElementById('care-yes')?.focus(); return; } setErr(''); go({ care_terms: s.id, care_key: s.key, care_ok: true }); };
  return <section className="group carestart" aria-labelledby="care-h"><h2 id="care-h" ref={h} tabIndex={-1}>Start care</h2><div className="sheet">
    <dl className="costs">
      <div><dt>Care for {p.name}{!plan.tax && ', every month'}<span>We look after your hosting (updates, a daily check, backups) and small changes, in your own accounts, and reply within 24 hours. <a href="#help">What it includes</a></span></dt><dd>{money(plan.amount)}</dd></div>
      {!!plan.tax && <><div><dt>Sales tax<span>Every month, on top</span></dt><dd>{money(plan.tax)}</dd></div><div><dt>Every month, together</dt><dd>{sum}</dd></div></>}
    </dl>
    <CareExplain minutes={minutesOf(p.care_size)} ask="#changes" fold />
    <ul className="points careplain">
      <li>{first ? <><b>The first charge is on {day(first)}.</b> Nothing today.</> : card ? <><b>The first charge is today</b>, on Stripe's page next.</> : 'We write to you about how to pay. Nothing is charged here.'}</li>
      <li><b>It renews every month until you cancel.</b>{card && ' Your card is charged by itself each month.'}</li>
      <li><b>Cancel any time, here on this page</b>{card && ', with "Cancel care"'}. No call or reason needed. Care then runs to the end of the month you paid for.</li>
      <li>No refund for a month that has started. Our billing mistakes are always refunded.</li>
    </ul>
    {s ? <CareBox s={s} ok={ok} set={(on) => { setOk(on); if (on) setErr(''); }} err={err} at={`#care-terms/${p.id}`} id="care-yes" />
      : lost ? <p className="err" role="alert">{lost} <button className="link" onClick={again}>Try again</button></p> : <p role="status"><Dots /></p>}
    <div className="acts"><Go busy={busy} onClick={start}>{first || !card ? 'Start care' : `Start care: ${sum} today`}</Go><button className="calm" onClick={back}>Not now</button></div>
  </div></section>;
}

/** The answer of a tap on Cancel care or Keep care, said once and shown after the page is read again. */
function useChoice(p: Proj) {
  const { reload, say } = usePortal(), [busy, setBusy] = useState(false);
  return [busy, async (choice: 'cancel' | 'keep', done: string) => {
    setBusy(true);
    try { await call(`plan/${p.id}`, { choice }); await reload(); say(done); } catch (e) { say((e as ApiError).message, true); if ((e as ApiError).status === 409) await reload(); } finally { setBusy(false); }
  }] as const;
}
/** "Cancel care", then one question. It runs to the end of the paid month, and then the handover. `children`: the buttons that stand beside it. */
export function CancelCare({ p, children }: { p: Proj; children?: ReactNode }) {
  // Prepaid months not paid yet, before care starts: it ends now, and the prepaid payment goes with it (server/stripe.ts portalCards).
  const [sure, setSure] = useState(false), [busy, choose] = useChoice(p), plan = p.plan!, now = plan.promo?.kind === 'prepaid' && !plan.promo.paid && !!plan.promo.due && daysTo(plan.promo.due) > 0, until = now ? null : plan.first_on ?? plan.renews_on;
  if (!sure) return <div className="acts">{children}<button className="calm" onClick={() => setSure(true)}>Cancel care</button></div>;
  return <div className="sure cancelcare" role="group" aria-labelledby={`cancel-${p.id}`}>
    <p id={`cancel-${p.id}`}>Cancel care for your {thing(p)}? {now ? `It ends now, before it began: the prepaid ${money(plan.promo!.kind === 'prepaid' ? plan.promo!.dollars : 0)} is taken off your payments` : until ? `It runs until ${day(until)}` : 'It runs to the end of the month you paid for'}, and nothing more is charged. Then we hand over the code and remove our access.</p>
    <button className="calm" aria-disabled={busy || undefined} onClick={() => !busy && choose('cancel', 'Care is cancelled. We emailed you the end date.')}>{busy && <Dots />}Yes, cancel care</button>
    <button className="link" autoFocus onClick={() => setSure(false)}>Keep care</button>
  </div>;
}
/** Cancel care agreed with the proposal, before it began (src/shared/careflow.ts): nothing was charged, the first 30 days stay included, and then the handover. */
export function CancelAgreed({ p, children }: { p: Proj; children?: ReactNode }) {
  const [sure, setSure] = useState(false), [busy, choose] = useChoice(p);
  if (!sure) return <div className="acts">{children}<button className="calm" onClick={() => setSure(true)}>Cancel care</button></div>;
  return <div className="sure cancelcare" role="group" aria-labelledby={`cancel-${p.id}`}>
    <p id={`cancel-${p.id}`}>Cancel care for your {thing(p)}? Nothing is charged. The first 30 days stay included, and then we hand over the code with a short guide and remove our access.</p>
    <button className="calm" aria-disabled={busy || undefined} onClick={() => !busy && choose('cancel', 'Care is cancelled. Nothing will be charged.')}>{busy && <Dots />}Yes, cancel care</button>
    <button className="link" autoFocus onClick={() => setSure(false)}>Keep care</button>
  </div>;
}
/** After Cancel care, until the day it ends: one tap takes it back. */
export function KeepCare({ p }: { p: Proj }) {
  const [busy, choose] = useChoice(p);
  return <button className="calm" aria-disabled={busy || undefined} onClick={() => !busy && choose('keep', 'Care goes on as before.')}>{busy && <Dots />}Keep care</button>;
}

/** The Care terms on a page of their own, filled in with the project's plan. */
export default function CareTermsPage({ id }: { id: number }) {
  const { home } = usePortal(), { s, err } = useCare(id), p = home.projects.find((x) => x.id === id), plan = p?.plan;
  const back: [string, string] = ['#payments', 'Payments'];
  if (!home.care_terms) return <><Top back={back} title="Care terms" /><article className="wide body narrow"><p>There are no Care terms yet. <a href="#messages">Write to us</a> with any question about care.</p></article></>;
  return <>
    <Top back={back} title="Care terms" sub={s ? `Version ${s.id}, from ${day(s.created_at)}.${s.agreed ? ` You agreed on ${day(s.agreed.at)}${s.agreed.terms !== s.id ? `, to version ${s.agreed.terms}` : ''}.` : ''}` : undefined} />
    <article className="wide body narrow">{s ? <><CareExplain minutes={minutesOf(p?.care_size)} ask="#changes" title="In short" /><Terms text={s.text} />
      <p className="soft meta">Filled in with {plan?.what === 'care' && plan.amount ? `your plan as it is today: ${money(plan.amount)}${plusTax(plan.tax)} a month` : 'your plan as it is today'}. A question about them? <a href="#messages">Write to us</a>.</p>
      <button className="link faint" onClick={() => print()}>Print or save as PDF</button></>
      : err ? <p className="err" role="alert">{err}</p> : <p role="status"><Dots /></p>}</article>
  </>;
}
