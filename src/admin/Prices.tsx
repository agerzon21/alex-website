import { useRef, useState } from 'react';
import { CARE, bills, spoken } from '../shared/after';
import { AWKWARD, EVERYTHING, everything, inCall } from '../shared/call';
import { groupsOf, LIST, MOST, quote, wanted } from '../shared/rates';
import { CALL, DECIDED, EXTRAS, NOT_MINE, ROUNDS, SCOPE, type Extra } from '../shared/scope';
import { NO_CREDIT, SEO_ONCE } from '../site/pricing';
import { money } from './api';
import './prices.css';
import { Icon, Sheet } from './ui';

const short = (x: Extra) => (x.short ?? x.name[0].toLowerCase() + x.name.slice(1)), mark = DECIDED ? '' : ', suggested';
/** Everything to talk somebody through on the phone: what is in a package, what costs extra, what comes after launch. It asks the server nothing, so it also opens with a bad connection. */
export default function Prices({ rest, close }: { rest: string[]; close: () => void }) {
  const [want, setWant] = useState(() => wanted(rest)), { pack, keys, more } = want, q = quote(want), one = EXTRAS.filter((x) => x.one?.includes(pack)), chosen = [...(q.free ? [q.free] : []), ...q.paid], lost = EXTRAS.filter((x) => keys.includes(x.key) && !x.in.includes(pack));
  const body = useRef<HTMLDivElement>(null), jump = (id: string) => { const h = body.current!.querySelector<HTMLElement>(`#${id}`)!; h.focus({ preventScroll: true }); h.parentElement!.scrollIntoView({ block: 'start' }); };
  const tap = (key: string) => setWant({ ...want, keys: keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key] });
  const row = (x: Extra) => {
    const on = chosen.some((y) => y.key === x.key), free = q.free?.key === x.key;
    if (x.key === 'pages') return <li key={x.key} className={on ? 'on' : ''}><div className="rate-pages"><span><b>{x.name}</b><small>{money(x.price)} each. {x.detail}</small></span><div role="group" aria-label={x.name}><button type="button" className="ico" aria-label="One page less" disabled={!more} onClick={() => setWant({ ...want, more: more - 1 })}>−</button><b aria-live="polite">{more}</b><button type="button" className="ico" aria-label="One page more" disabled={more >= MOST} onClick={() => setWant({ ...want, more: more + 1 })}><Icon n="plus" s={18} /></button></div></div>{on && <p><b>Careful:</b> {x.trap}</p>}</li>;
    return <li key={x.key} className={on ? 'on' : ''}><button type="button" role="checkbox" aria-checked={on} onClick={() => tap(x.key)}><i><Icon n="check" s={15} /></i><span><b>{x.name}</b><small>{x.detail}</small></span><em>{free ? 'In the price' : money(x.price)}</em></button>{on && <p><b>Careful:</b> {x.trap}</p>}</li>;
  };
  return (
    <Sheet title="Price list" close={close}><div className="rates" ref={body}>
      <div className="rate-packs" role="group" aria-label="Package">{LIST.map(([k, p]) => <button type="button" key={k} aria-pressed={k === pack} {...(k === pack ? { 'data-first': true } : {})} onClick={() => setWant({ ...want, pack: k })}><b>{money(p.from)}</b><span>{p.name}</span></button>)}</div>
      <section className="rate-in"><h3 id="rate-in" tabIndex={-1}>What's in it</h3><ul>{SCOPE[pack].first.map((x) => <li key={x.text}><b>{x.text}.</b> {x.detail}</li>)}</ul>
        <p>One fixed price. Half to start, half at launch. {['One round', 'Two rounds', 'Three rounds'][ROUNDS - 1]} of changes to the design {ROUNDS > 1 ? 'are' : 'is'} in it. After that you hear what each change costs, and you decide.</p>
        <p className="soft">Only for you: about {q.weeks} weeks{mark}, if their answers come within two days. {SCOPE[pack].note} All prices are without sales tax.</p></section>
      <section className="rate-more"><h3 id="rate-more" tabIndex={-1}>What costs extra</h3><p className="soft">Tap what they want. The sum is at the bottom.{!DECIDED && ' These prices are suggested, until you decide them.'}</p>
        {one.length > 0 && <p className="rate-one"><b>One of these is in the price:</b> {one.map(short).join(', ')}. A second one costs extra.</p>}
        {lost.length > 0 && <p className="rate-one"><b>Not in this package:</b> {lost.map(short).join(', ')}.</p>}
        {groupsOf(pack).map(([name, l]) => <div key={name} role="group" aria-label={name}><h4>{name}</h4><ul>{l.map(row)}</ul></div>)}
        <p>They have a site and only want to be found on Google? That help is {money(SEO_ONCE)}, once.</p></section>
      <section className="rate-after"><h3 id="rate-after" tabIndex={-1}>After launch</h3><dl className="rate-bills">{bills(q.thing).map((b) => <div key={b.what}><dt>{b.what}</dt><dd>{b.amount}</dd></div>)}<div><dt>If I look after it<small>{CARE.map(([x], i) => (i ? x.toLowerCase() : x)).join(', ')}. Their choice.</small></dt><dd>{money(q.of.care)} a month</dd></div><div><dt>Without the gerz.dev line</dt><dd>{money(NO_CREDIT)} a month</dd></div></dl>
        <div className="rate-say"><h4>Say it like this</h4>{spoken(q.thing, q.of.care).map((x) => <p key={x}>{x}</p>)}</div></section>
      <section className="rate-no"><h3 id="rate-no" tabIndex={-1}>Say no, or wait with a price</h3><dl>{[...CALL.filter((x) => x.in.includes(pack)).map((x) => [x.what, inCall(x.say)]), ...NOT_MINE].map(([what, say]) => <div key={what}><dt>{what}</dt><dd>{say}</dd></div>)}</dl></section>
      <section className="rate-ask"><h3 id="rate-ask" tabIndex={-1}>If they ask</h3><dl>{[[EVERYTHING, everything(q.thing)], ...AWKWARD].map(([ask, say]) => <div key={ask}><dt>{ask}</dt><dd>{say}</dd></div>)}</dl></section>
      <footer><div className="rate-sum"><p role="status"><b>{chosen.length ? '' : 'From '}{money(q.total)}</b> <span>half to start: {money(q.start)}</span></p>{chosen.length > 0 && <button type="button" className="txt" onClick={() => setWant({ ...want, keys: [], more: 0 })}>Clear</button>}<button type="button" className="ico" aria-label="Close the price list" onClick={close}><Icon n="x" /></button></div>
        {chosen.length > 0 && <p className="rate-parts">{money(q.of.from)}{q.paid.map((x) => ` + ${short(x)} ${money(x.price)}`).join('')}{q.free && `, with ${short(q.free)}`}</p>}
        <nav aria-label="Jump to">{[['rate-more', 'Extras'], ['rate-after', 'After launch'], ['rate-no', 'Say no'], ['rate-ask', 'If they ask']].map(([id, l]) => <button type="button" key={id} onClick={() => jump(id)}>{l}</button>)}</nav></footer>
    </div></Sheet>
  );
}
