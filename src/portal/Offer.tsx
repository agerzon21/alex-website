import { useEffect, useRef, useState } from 'react';
import { runs } from '../shared/after';
import { halves, letterOf, monthly, showPartPrices } from '../shared/parts';
import type { Proposal } from '../shared/platform';
import { cardsOf, SOON } from '../shared/pay';
import { groupsOf, whenLive } from '../shared/groups';
import { partPrice } from '../shared/discount';
import { careTax, plusTax, sums } from '../shared/tax';
import { NO_CREDIT } from '../site/pricing';
import { baseOf, careWords } from '../shared/carewords';
import { careTexts, charged, planPrice } from '../shared/careflow';
import { CareBox, useOfferCare } from './CareTerms';
import { ApiError, call, day, money, setDraft, up, useDraft } from './api';
import { first, isLive, late } from './logic';
import { PayButton } from './Pay';
import { Face, Go, Icon, Top, Words, usePortal } from './ui';

/** "a, b and c". */
const andList = (l: string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

/** The proposal, made to be read like a letter and understood without asking. */
export default function Offer({ o }: { o: Proposal }) {
  const { home, reload, say, pick } = usePortal(), [name, setName] = useDraft(`name${o.id}`), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [no, setNo] = useState<boolean | null>(null);
  // The page refreshes by itself, so it remembers which version was read. Nobody accepts one they haven't seen.
  const [read, setRead] = useState(o.sent_at);
  // Saying yes is about the price once. Anything monthly is their choice after launch.
  const cards = !!home.cards, deal = home.agreement, [known, setKnown] = useState(deal?.id), l = letterOf(o), { care, line } = monthly(o, NO_CREDIT), free = !o.credit_line && (!!o.line_free || care === 0), // Left out at no charge, or without care, which costs nothing either.
     words = careWords(o, line), mine = home.projects.find((x) => x.id === o.project_id), costs = runs(o, mine?.live_on), due = cards && !home.soon ? mine?.payments.find((x) => !x.paid_on && x.due_on) : undefined, c = cardsOf(o),
    // Once the first payment is in, or it is live, this page is only what they agreed to. What to do now stands on Home.
    begun = !!mine && (isLive(mine) || mine.payments.some((x) => x.paid_on));
  // When the server knew first that something changed: the page has just told them, so the next tap counts for what is shown now.
  const told = useRef(false);
  useEffect(() => { if (told.current) { told.current = false; setRead(o.sent_at); setKnown(deal?.id); } }, [o.sent_at, deal?.id]);
  const others = home.others ?? '', t = sums(o), two = (card: number | undefined, keep: number) => (c && card ? (others ? `${money(card)} by card or ${money(keep)} paid another way (${others})` : `${money(card)} by card`) : money(keep)), rest = o.one_time - o.deposit, old = late(o) && o.status === 'sent', open = o.status === 'sent' && !old, priced = showPartPrices(o), pay = halves(o), part = pay.first.toLowerCase(), yes = o.status === 'accepted';
  // Care agreed on the call (src/shared/careflow.ts): the included month, then the plan or the handover. With a plan, accepting includes the Care terms, under a box of their own.
  const pl = o.care_plan ?? null, ct = pl ? careTexts(pl, care, baseOf(care, line), words, o.care_normal, o.care_why) : null, careTax_ = careTax(care, o.tax), yearTax = careTax_ ? Math.round(careTax_ * 10 * 100) / 100 : 0;
  const { s: terms, err: termsLost, again: termsAgain } = useOfferCare(o.id, open && charged(pl), o.sent_at ?? ''), [careOk, setCareOk] = useState(false), [careErr, setCareErr] = useState('');
  useEffect(() => { setCareOk(false); }, [terms?.key]); // Other words, another yes.
  const answer = async (a: 'accepted' | 'declined') => {
    if (a === 'accepted' && name.trim().length < 2) { setErr('Type your full name to accept.'); return document.getElementById('sign')?.focus(); }
    if (a === 'accepted' && o.sent_at !== read) { setRead(o.sent_at); scrollTo({ top: 0, behavior: 'smooth' }); return setErr('We changed this proposal while you had it open. Please read it once more, then accept.'); }
    if (a === 'accepted' && deal?.id !== known) { setKnown(deal?.id); return setErr('We changed the agreement while you had this open. Please read it once more, then accept.'); }
    if (a === 'accepted' && charged(pl) && !terms) return setCareErr(termsLost || 'The Care terms are still loading. One moment, please.');
    if (a === 'accepted' && charged(pl) && !careOk) { setCareErr('Tick the box to agree to the Care terms first.'); return document.getElementById('offer-care')?.focus(); }
    setBusy(true); setErr(''); setCareErr('');
    try { const r = await call<Proposal>(`proposals/${o.id}`, { answer: a, name: name.trim(), sent_at: read, agreement: known, ...(a === 'accepted' && terms ? { care_terms: terms.id, care_key: terms.key, care_ok: careOk } : {}) }); if (a === 'accepted') setName(''); await reload(); if (a === 'accepted' && r?.project_id) pick(r.project_id); /* The project with the payments, also when one yes made several. */ setTimeout(() => scrollTo({ top: 0, behavior: 'instant' }), 60); if (a === 'declined') say('Thank you for telling us.'); } catch (e) { const { status, message } = e as ApiError, changed = status === 409 && /has changed/.test(message); if (/Care terms/.test(message)) { setCareErr(message); termsAgain(); setBusy(false); return; } setErr(changed ? `We changed ${/^The agreement/.test(message) ? 'the agreement' : 'this proposal'} while you had it open. Please read it once more, then accept.` : message); told.current = changed; if (status === 409) await reload(); } finally { setBusy(false); }
  };
  // One proposal for several projects (src/shared/groups.ts): each with its parts. The price and the payments stay one set.
  const gs = groupsOf(o), split = gs.length > 1, gotLine = (x: Proposal['items'][number], i: number) => <li key={i}><Icon n="check" /><div><h3>{x.text}</h3>{x.detail && <p>{x.detail}</p>}</div>{priced && x.price !== 0 && <b>{partPrice(x.price, money)}</b>}</li>;
  const ask = () => setDraft('message', 'About the proposal: ');
  const start = home.soon ? `${SOON} We'll write to you when it opens.` : o.deposit > 0 && cards ? (c ? `You pay the ${part} here on your page: ${two(c.first, t.first)}.` : `You pay the ${part}, ${money(t.first)}, by card, here on your page.`) : o.deposit > 0 ? `We write to you about how to pay the ${part}, ${money(t.first)}.` : 'We write to you with the first questions.';
  const usual = [start, 'We start, and you see every step here.', "You try everything. We change what isn't right.", rest > 0 && o.deposit > 0 ? `It goes live when you say so, and the other ${two(c?.rest, t.rest)} is due${split ? ` ${whenLive(o)}` : ''}.` : 'It goes live when you say so.'];
  // Once it's agreed, the steps stay below where they were read. Up here is only what happens right now.
  const now = l.steps.length ? [start, 'Every step is on your page, and we email you when it is your turn.'] : usual;
  const foot = <div><p className="soft meta">Proposal {o.number} from Gerz.dev LLC{o.sent_at && `, sent ${day(o.sent_at)}`}{yes && o.accepted_name && `, accepted by ${o.accepted_name}`}{yes && o.agreement ? <>, together with <a href={`#agreement/${o.agreement}`}>version {o.agreement} of our agreement</a></> : null}.</p>{yes ? <a className="link faint" href={`#signed/${o.id}`}>Your signed copy</a> : <button className="link faint" onClick={() => print()}>Print or save as PDF</button>}</div>;
  return <>
    <Top back={['#', 'Home']} title={yes && !begun ? `Thank you${first(o.accepted_name ?? home.me.name) ? `, ${first(o.accepted_name ?? home.me.name)}` : ''}. Let's build it.` : o.title} sub={yes ? `You accepted ${begun ? 'this' : `"${o.title}"`}${o.answered_at ? ` on ${day(o.answered_at)}` : ''}.` : `A proposal for ${home.me.company || home.me.name || home.me.email}`}>
      <dl className="price"><div>{c ? <><dd>{money(c.total)}</dd><dt>once by card{t.tax > 0 && ', sales tax included'}{others && `, or ${money(t.total)} paid another way (${others}), a lower price`}</dt></> : <><dd>{money(o.one_time)}</dd><dt>once{t.tax > 0 && `, plus ${money(t.tax)} sales tax`}</dt></>}</div></dl>{!!o.weeks && !yes && <p className="sub">Ready in about {o.weeks === 1 ? 'a week' : `${o.weeks} weeks`}.</p>}
    </Top>
    <article className="wide body two even offer">
      {!open && <div className="stay">{yes && begun && <section className="sheet"><h2>This is what we agreed.</h2><div className="acts"><Go href="#">See your project</Go></div></section>}{yes && !begun && <section className="sheet next-up"><h2>What happens now</h2><ol className="steps">{now.map((s) => <li key={s}><p>{s}</p></li>)}</ol><div className="acts">{due ? <><PayButton x={due} /><a className="calm" href="#">See your project</a></> : <Go href="#">See your project</Go>}</div></section>}
      {old && <section className="sheet"><h2>This price was good until {day(o.valid_until!)}.</h2><p>Still interested? Tell us, and we'll send you a fresh proposal.</p><div className="acts"><Go href="#messages">Ask for a new proposal</Go></div></section>}
      {o.status === 'declined' && <section className="sheet"><h2>You said no to this one.</h2><p>That's fine. If you change your mind, or want something smaller, write to us.</p><div className="acts"><Go href="#messages">Write to us</Go></div></section>}</div>}
      <div className="first">{l.intro.trim() && <section className="letter"><Words text={l.intro} /><div className="by"><Face /><div><b>Alex Gerzon</b><span>I build your project, and I answer your messages</span></div></div></section>}
      {o.items.length > 0 && (split ? <section className="group"><h2>What you get</h2><p className="soft">{gs.length === 2 ? 'Two projects' : `${gs.length} projects`}, with one price. {yes ? 'Each has its own steps on your page.' : 'Once you accept, each has its own steps on your page.'}</p>
        {gs.map((g, gi) => <div key={gi} className="project-part"><h3 className="ptitle">{g.name}</h3><ul className="items">{g.items.map((x, i) => gotLine(x, i))}</ul></div>)}{priced && <ul className="items"><li className="sum"><span /><div><h3>Together</h3></div><b>{money(o.one_time)}</b></li></ul>}</section>
        : <section className="group"><h2>What you get</h2><ul className="items">{o.items.map((x, i) => gotLine(x, i))}{priced && <li className="sum"><span /><div><h3>Together</h3></div><b>{money(o.one_time)}</b></li>}</ul></section>)}
      <section className="group"><h2>What it costs</h2><dl className="costs">
        {c ? <div><dt>The whole project, by card<span>A fixed price. It only changes if you change the plan.</span></dt><dd>{money(c.price.total)}</dd></div>
          : <div><dt>The whole project<span>A fixed price. It only changes if you change the plan.</span></dt><dd>{money(o.one_time)}</dd></div>}
        {t.tax > 0 && <><div><dt>Sales tax{c && ', by card'}<span>{t.rate}%{o.tax?.on?.length ? ` on ${andList(o.tax.on)}${c ? ', at the card price' : ''}` : c && ' of the card price'}, which goes to the state</span></dt><dd>{money(c ? c.tax.total : t.tax)}</dd></div>{c ? <div><dt>Together, by card</dt><dd>{money(c.total)}</dd></div> : <div><dt>Together</dt><dd>{money(t.total)}</dd></div>}</>}
        {c && others && <div><dt>Paid another way ({others})<span>{t.tax > 0 && `${money(o.one_time)} and ${money(t.tax)} sales tax. `}A lower price.</span></dt><dd>{money(t.total)}</dd></div>}
        {o.deposit > 0 && <div className="part"><dt>{rest > 0 ? pay.first : 'All of it'}<span>So that we can start{c && (others ? `. By card, or ${money(t.first)} paid another way` : '. By card')}</span></dt><dd>{money(c ? c.first : t.first)}</dd></div>}
        {o.deposit > 0 && rest > 0 && <div className="part"><dt>{pay.second}<span>Only {whenLive(o)}{c && (others ? `. By card, or ${money(t.rest)} paid another way` : '. By card')}</span></dt><dd>{money(c ? c.rest : t.rest)}</dd></div>}
      </dl>
        {home.soon && <p className="soft">{SOON}</p>}
        {o.credit_line && <div className="credit"><div className="mock" aria-hidden><i /><i /><span>Made by gerz.dev<b /></span></div><p><b>One small line at the bottom.</b> The price includes a little "gerz.dev" line at the very end of your site. It's tiny, and it helps us. {care > 0 ? <>If you'd rather leave it out while we look after your site, that adds {money(NO_CREDIT)}{plusTax(careTax(NO_CREDIT, o.tax))} a month to care. {open ? "Tell us before you accept, and we'll change the proposal." : 'Just tell us.'} If you run it yourself, the site is yours, line and all.</> : "The site is yours, so you can take it off whenever you like."}</p></div>}
        {line > 0 && <p className="soft noline"><b>Without the gerz.dev line, as you asked.</b> While we look after your site, that is {money(line)}{plusTax(careTax(line, o.tax))} a month, included in the price for care below. If you run it yourself, it costs nothing.</p>}
        {free && <p className="soft noline"><b>Without the gerz.dev line, as you asked.</b> At no extra charge.</p>}
      </section>
      {l.needs.length > 0 && <section className="group"><h2>What we need from you</h2><ul className="points">{l.needs.map((x) => <li key={x}>{x}</li>)}</ul></section>}
      {l.steps.length > 0 ? <section className="group"><h2>How it goes</h2><ol className="steps">{l.steps.map((x) => <li key={x}><p>{x}</p></li>)}</ol>{!!o.weeks && <p className="soft">Building takes about {o.weeks === 1 ? 'a week' : `${o.weeks} weeks`}. Quick answers from you help the most.</p>}</section>
        : !yes && <section className="group"><h2>What happens next</h2><ol className="steps">{['You accept.', ...usual].map((x) => <li key={x}><p>{x}</p></li>)}</ol>{!!o.weeks && <p className="soft">Building takes about {o.weeks === 1 ? 'a week' : `${o.weeks} weeks`}. Quick answers from you help the most.</p>}</section>}
      {l.without.length > 0 && <section className="group"><h2>Not included</h2><ul className="points">{l.without.map((x) => <li key={x}>{x}</li>)}</ul></section>}
      {pl ? <section className="group later"><h2>After launch</h2>{l.after.trim() && <Words text={l.after} />}<p>{ct!.first}</p>
        <ul className="points"><li><b>{charged(pl) ? `Care: ${planPrice(pl, care)}${pl === 'year' ? (yearTax ? ` plus ${money(yearTax)} sales tax` : '') : plusTax(careTax_)}.` : 'No care after that.'}</b> {ct!.then}</li></ul>{ct!.note && <p className="carenote">{ct!.note}</p>}
        {costs?.all && <p>You pay the services directly, at their price: {costs.all}. They bill you, and we add nothing.</p>}</section>
        : (care > 0 || costs || l.after.trim()) && <section className="group later"><h2>After launch</h2>{l.after.trim() && <Words text={l.after} />}
        {care > 0 && words ? <><p>It belongs to you, and you choose what suits you. Not now, only once it's live:</p><ul className="points"><li><b>I'll run it myself: {money(0)} to us.</b> You keep the accounts you already pay. We hand over the code and remove our access.</li><li><b>We look after it: {money(care)}{plusTax(careTax(care, o.tax))} a month.</b> {words}</li></ul>{costs?.all && <p>Either way, you pay the services directly, at their price: {costs.all}. They bill you, and we add nothing.</p>}</>
          : care > 0 ? <><p>It belongs to you, and you choose what suits you. Not now, only once it's live:</p><ul className="points"><li><b>I'll run it myself: {money(0)} to us.</b> You keep the accounts you already pay. We hand over the code and remove our access.</li><li><b>We look after it: {money(care)}{plusTax(careTax(care, o.tax))} a month.</b> We look after your hosting (updates, a daily check, backups) and small changes, in your own accounts{(line > 0 || free) && `, and no gerz.dev line`}. Stop any month.</li></ul>{costs?.all && <p>Either way, you pay the services directly, at their price: {costs.all}.</p>}</> : costs && <p>It belongs to you, and you run it yourself: {money(0)} to us.{costs.all && ` Other companies charge you ${costs.all}.`}</p>}</section>}
      {!open && foot}</div>
      {open && <div className="stay"><section className="sheet accept" aria-labelledby="agree"><h2 id="agree">Shall we?</h2>
        <p>By accepting, you agree to:</p><ul className="agree"><li>{o.title}, as described on this page{split && `: ${gs.length === 2 ? 'two projects' : `${gs.length} projects`}, with one price`}</li><li>{c ? <>{money(c.total)} once by card{c.tax.total > 0 && `, with ${money(c.tax.total)} sales tax`}{o.deposit > 0 && rest > 0 ? `: ${money(c.first)} to start and ${money(c.rest)} when it goes live` : o.deposit > 0 ? ', paid before we start' : ''}{others && <>. Or {money(t.total)} paid another way ({others}), a lower price{t.tax > 0 && `, with ${money(t.tax)} sales tax`}{o.deposit > 0 && rest > 0 ? `: ${money(t.first)} and ${money(t.rest)}` : ''}</>}</> : <>{money(t.total)} once{t.tax > 0 && `, with ${money(t.tax)} sales tax`}{o.deposit > 0 && rest > 0 ? `: ${money(t.first)} to start, and ${money(t.rest)} when it goes live` : o.deposit > 0 ? ', paid before we start' : ''}</>}</li>{pl ? <li>{charged(pl) ? <>The first 30 days included, then care at {planPrice(pl, care)}{pl === 'year' ? (yearTax ? ` plus ${money(yearTax)} sales tax` : '') : plusTax(careTax_)}, from the later of day 30 or launch, until you cancel. Cancel any time on your page</> : <>The first 30 days included, then no care: we hand everything over</>}</li> : care > 0 && <li>Nothing monthly. You choose that after launch{line > 0 && `. Without the gerz.dev line, care includes ${money(line)} for that, and running it yourself costs nothing`}</li>}{o.credit_line && <li>The small gerz.dev line at the bottom of your site</li>}{free && <li>No gerz.dev line on your site, at no extra charge</li>}{costs?.all && <li>What other companies charge after launch, as listed on this page</li>}{deal && <li><a href={`#agreement/${deal.id}`}>Our agreement</a>, version {deal.id} from {day(deal.created_at)}</li>}</ul>
        <form noValidate onSubmit={(e) => { e.preventDefault(); answer('accepted'); }}>{charged(pl) && (terms ? <CareBox s={terms} ok={careOk} set={(on) => { setCareOk(on); if (on) setCareErr(''); }} err={careErr} at={`#care-terms/${o.project_id ?? ''}`} id="offer-care" /> : termsLost ? <p className="err" role="alert">{termsLost} <button type="button" className="link" onClick={termsAgain}>Try again</button></p> : <p role="status" className="soft">Loading the Care terms…</p>)}<label htmlFor="sign">Your full name</label><input id="sign" autoComplete="name" value={name} maxLength={100} onChange={(e) => { setName(e.target.value); setErr(''); }} aria-invalid={!!err} aria-describedby="sign-e sign-h" /><p className="err" id="sign-e" role="alert">{err}</p><p className="soft" id="sign-h">Typing your name counts as your signature. Nothing is charged now.{home.soon && ' Payment opens here soon, and nothing is due before then.'}{o.valid_until && ` This price is good until ${day(o.valid_until)}.`}</p>
          <div className="acts"><Go type="submit" icon="check" busy={busy}>Accept the proposal</Go><a className="calm" href="#messages" onClick={ask}><Icon n="chat" />I have a question</a></div></form>
        {no ? <div className="sure" role="group" aria-label="Are you sure you want to say no?"><p>Are you sure you want to say no?</p><button className="calm" disabled={busy} onClick={() => answer('declined')}>Yes, say no</button><button className="link" autoFocus onClick={() => setNo(false)}>Keep it open</button></div> : <button className="link faint" autoFocus={no === false} onClick={() => setNo(true)}>No, thank you</button>}
      </section>{foot}</div>}
    </article>
  </>;
}
export const stateOf = (o: Proposal) => (o.status === 'accepted' ? 'Agreed' : o.status === 'declined' ? 'You said no' : late(o) ? 'This price has run out' : o.valid_until ? up(`good until ${day(o.valid_until)}`) : 'Waiting for your answer');
