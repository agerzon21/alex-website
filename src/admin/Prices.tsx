import { useRef, useState } from 'react';
import { CARE, bills, spoken } from '../shared/after';
import { AWKWARD, EVERYTHING, everything, inCall } from '../shared/call';
import { groupsOf, LIST, MOST, quote, wanted, type Want } from '../shared/rates';
import { DEMOS } from '../shared/demos';
import { CALL, DECIDED, EXTRAS, FIRST_CLIENT, hasIn, NOT_MINE, offerSay, REVIEWS, ROUNDS, SCOPE, toOffer, type Extra } from '../shared/scope';
import { NO_CREDIT, SEO_ONCE } from '../site/pricing';
import { careOfPack } from '../shared/careplan';
import { money } from './api';
import { choose, forgetChoice } from './chosen';
import './prices.css';
import { Icon, Sheet, Switch } from './ui';

/** The demo of a part, in a new tab, to show on the call (/demo/<slug>). */
const Show = ({ slug, what }: { slug: string; what: string }) => (DEMOS[slug] ? <a className="rate-show" href={`/demo/${slug}`} target="_blank" rel="noopener" aria-label={`Show the demo: ${what}`}>Show</a> : null);
const short = (x: Extra) => x.short ?? x.name[0].toLowerCase() + x.name.slice(1), mark = DECIDED ? '' : ', suggested';
/**
 * Everything to talk somebody through on the phone: what is in a package, what costs extra, what comes every month. It asks the server nothing, so it also opens with a bad connection.
 * `person`: whose call is open below it. What Alex chooses then goes into their proposal.
 */
export default function Prices({ rest, person, close }: { rest: string[]; person: number | null; close: () => void }) {
  const [want, setWant] = useState(() => wanted(rest)), { pack, keys, more, free = [] } = want, q = quote(want), one = EXTRAS.filter((x) => x.one?.includes(pack)), chosen = [...(q.free ? [q.free] : []), ...q.paid], lost = EXTRAS.filter((x) => keys.includes(x.key) && !x.in.includes(pack) && !hasIn(pack).includes(x.key)), offer = toOffer(pack, keys);
  const put = (b: Partial<Want>) => { const w = { ...want, ...b }; setWant(w); if (person) choose(person, w); }, clear = () => { setWant({ pack, keys: [], more: 0, free: [] }); if (person) forgetChoice(person); };
  const body = useRef<HTMLDivElement>(null), jump = (id: string) => { const h = body.current!.querySelector<HTMLElement>(`#${id}`)!; h.focus({ preventScroll: true }); h.parentElement!.scrollIntoView({ block: 'start' }); };
  const toggle = (l: string[], key: string) => (l.includes(key) ? l.filter((k) => k !== key) : [...l, key]), later = [...new Map(chosen.flatMap((x) => (x.later ? [x.later] : []))).entries()];
  const row = (x: Extra) => {
    const on = chosen.some((y) => y.key === x.key), included = q.free?.key === x.key, gift = q.waived.some((y) => y.key === x.key), words = <span><b>{x.name}</b><small>{x.key === 'pages' && `${money(x.price)} each. `}{x.detail}</small></span>;
    return <li key={x.key}>{x.key === 'pages' ? <div className="rate-pages">{words}<div role="group" aria-label={x.name}><button type="button" className="ico" aria-label="One page less" disabled={!more} onClick={() => put({ more: more - 1 })}>−</button><b aria-live="polite">{more}</b><button type="button" className="ico" aria-label="One page more" disabled={more >= MOST} onClick={() => put({ more: more + 1 })}><Icon n="plus" s={18} /></button></div></div>
      : <button type="button" role="checkbox" aria-checked={on} onClick={() => put({ keys: toggle(keys, x.key), free: free.filter((k) => k !== x.key) })}><i><Icon n="check" s={15} /></i>{words}<em>{included ? 'In the price' : gift ? <><s>{money(x.price)}</s> {money(0)}</> : money(x.price)}</em></button>}
      {on && <div className="rate-on"><p><b>Careful:</b> {x.trap}</p>{!included && <Switch on={gift} set={() => put({ free: toggle(free, x.key) })}>Included, no charge</Switch>}</div>}<Show slug={x.key} what={x.name} /></li>;
  };
  return (
    <Sheet title="Price list" close={close}><div className="rates" ref={body}>
      <div className="rate-packs" role="group" aria-label="Package">{LIST.map(([k, p]) => <button type="button" key={k} aria-pressed={k === pack} {...(k === pack ? { 'data-first': true } : {})} onClick={() => put({ pack: k })}><b>{money(p.from)}</b><span>{p.name}</span></button>)}</div>
      <section className="rate-in"><div className="rate-head"><h3 id="rate-in" tabIndex={-1}>What's in it</h3><Show slug={pack} what={LIST.find(([k]) => k === pack)![1].name} /></div><ul>{SCOPE[pack].first.map((x) => <li key={x.text}><b>{x.text}.</b> {x.detail}</li>)}</ul>
        <p>One fixed price. Half to start, half at launch. {['One round', 'Two rounds', 'Three rounds'][ROUNDS - 1]} of changes to the design {ROUNDS > 1 ? 'are' : 'is'} in it. After that you hear what each change costs, and you decide.</p>
        <p className="soft">Only for you: about {q.weeks} weeks{mark}, if their answers come within two days. {SCOPE[pack].note} All prices are without sales tax.</p></section>
      <section className="rate-more"><h3 id="rate-more" tabIndex={-1}>Extras, paid once</h3><p className="soft">Tap what they want. The sum is at the bottom.{person ? ' What you choose goes into their proposal.' : ''}{!DECIDED && ' These prices are suggested, until you decide them.'}</p>
        {offer && <p className="rate-one">{offerSay(offer)}</p>}
        {one.length > 0 && <p className="rate-one"><b>One of these is in the price:</b> {one.map(short).join(', ')}. A second one costs extra.</p>}
        {lost.length > 0 && <p className="rate-one"><b>Not in this package:</b> {lost.map(short).join(', ')}.</p>}
        {groupsOf(pack).map(([name, l]) => <div key={name} role="group" aria-label={name}><h4>{name}</h4><ul>{l.map(row)}</ul></div>)}
        <p className="rate-seo"><span>They have a site and only want to be found on Google? That help is {money(SEO_ONCE)}, once.</span><Show slug="seo" what="Found on Google" /></p>
        <div className="rate-say"><h4>If you don't charge for something</h4>{q.waived.length > 0 && <p>“All of that is worth {money(q.worth)}. You are one of my first clients, so you pay {money(q.total)} for this project.”</p>}<p>{FIRST_CLIENT} {REVIEWS}</p></div></section>
      <section className="rate-after"><h3 id="rate-after" tabIndex={-1}>Every month or year, after launch</h3>
        <h4>They pay other companies</h4><dl className="rate-bills">{[...bills(q.thing).map((b) => [b.what, b.amount]), ...later].map(([what, amount]) => <div key={what}><dt>{what}</dt><dd>{amount}</dd></div>)}</dl>
        <h4>They pay me, only if they want it</h4><dl className="rate-bills"><div><dt>We look after it<small>{CARE.map(([x], i) => (i ? x.toLowerCase() : x)).join(', ')}.</small></dt><dd>{money(careOfPack(q.of))} a month</dd></div><div><dt>Without the gerz.dev line<small>Only with care. Without care it costs nothing.</small></dt><dd>+{money(NO_CREDIT)} a month</dd></div></dl>
        <div className="rate-say"><h4>Say it like this</h4>{spoken(q.thing, careOfPack(q.of)).map((x) => <p key={x}>{x}</p>)}{later.length > 0 && <p>What you chose can also cost a little at other companies: {later.map(([what, how]) => `${what.replace(/^T/, 't')} (${how})`).join(', ')}.</p>}</div></section>
      <section className="rate-no"><h3 id="rate-no" tabIndex={-1}>Say no, or wait with a price</h3><dl>{[...CALL.filter((x) => x.in.includes(pack)).map((x) => [x.what, inCall(x.say), x.slug]), ...NOT_MINE].map(([what, say, slug]) => <div key={what}><dt>{what}{slug && <Show slug={slug} what={what} />}</dt><dd>{say}</dd></div>)}</dl></section>
      <section className="rate-ask"><h3 id="rate-ask" tabIndex={-1}>If they ask</h3><dl>{[[EVERYTHING, everything(q.thing)], ...AWKWARD].map(([ask, say]) => <div key={ask}><dt>{ask}</dt><dd>{say}</dd></div>)}</dl></section>
      <footer><div className="rate-sum"><p role="status"><b>{chosen.length ? '' : 'From '}{money(q.total)}</b> <span>{q.waived.length > 0 ? `worth ${money(q.worth)}` : `half to start: ${money(q.start)}`}</span></p>{chosen.length > 0 && <button type="button" className="txt" onClick={clear}>Clear</button>}<button type="button" className="ico" aria-label="Close the price list" onClick={close}><Icon n="x" /></button></div>
        {chosen.length > 0 && <p className="rate-parts">{money(q.of.from)}{q.paid.filter((x) => !q.waived.includes(x)).map((x) => ` + ${short(x)} ${money(x.price)}`).join('')}{q.free && `, with ${short(q.free)}`}{q.waived.length > 0 && `, no charge for ${q.waived.map(short).join(', ')}. Half to start: ${money(q.start)}`}</p>}
        <nav aria-label="Jump to">{[['rate-more', 'Extras'], ['rate-after', 'Monthly'], ['rate-no', 'Say no'], ['rate-ask', 'If they ask']].map(([id, l]) => <button type="button" key={id} onClick={() => jump(id)}>{l}</button>)}</nav></footer>
    </div></Sheet>
  );
}
