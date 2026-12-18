import { useEffect, useRef, useState } from 'react';
import { Blank, Btn, Browser, Field, Lnk, Phone, STUDIO, Said, Seg, Toast, Two, cx, money, useTimers } from '../bits';
import './shop.css';

/** Clayhouse, the made-up pottery studio: things in a basket, shipping or pickup, a made-up card, and the owner's packing list. */
const ITEMS = [
  { id: 'mug', name: 'Speckled mug', price: 28, hue: 28 },
  { id: 'bowl', name: 'Ramen bowl', price: 36, hue: 195 },
  { id: 'vase', name: 'Tall vase', price: 64, hue: 340 },
  { id: 'plates', name: 'Side plates, set of 2', price: 42, hue: 95 },
] as const;
const SHIP = 8.5, NO = 1047;
type Way = 'ship' | 'pick';
type Lines = Record<string, number>;

const Qty = ({ n, set, label }: { n: number; set: (n: number) => void; label: string }) => (
  <div className="w-shop-qty" role="group" aria-label={`How many: ${label}`}>
    <button type="button" onClick={() => set(n - 1)} disabled={n <= 1} aria-label={`One less ${label}`}>−</button>
    <output aria-live="polite">{n}</output>
    <button type="button" onClick={() => set(n + 1)} disabled={n >= 9} aria-label={`One more ${label}`}>+</button>
  </div>
);

export default function Demo() {
  const [pick, setPick] = useState<Lines>({}), [basket, setBasket] = useState<Lines>({}), [open, setOpen] = useState(false), [way, setWay] = useState<Way>('ship'), [step, setStep] = useState<'basket' | 'pay' | 'done'>('basket');
  const [order, setOrder] = useState<{ lines: Lines; way: Way; total: number } | null>(null), [checks, setChecks] = useState<Record<string, boolean>>({}), [sent, setSent] = useState(false);
  const [side, setSide] = useState<0 | 1>(0), [ping, setPing] = useState(false), [added, setAdded] = useState(''), later = useTimers();
  const drawer = useRef<HTMLDivElement>(null);
  /** The basket takes the keyboard focus when it opens, so Tab stays in it. */
  useEffect(() => { if (open) drawer.current?.querySelector('button')?.focus({ preventScroll: true }); }, [open]);
  const count = Object.values(basket).reduce((a, b) => a + b, 0), sub = ITEMS.reduce((a, i) => a + (basket[i.id] ?? 0) * i.price, 0), total = sub + (way === 'ship' ? SHIP : 0);
  const add = (id: string, name: string) => { setBasket((b) => ({ ...b, [id]: Math.min(9, (b[id] ?? 0) + (pick[id] ?? 1)) })); setPick((p) => ({ ...p, [id]: 1 })); setAdded(`${pick[id] ?? 1} × ${name} in the basket`); };
  const setLine = (id: string, n: number) => setBasket((b) => { const c = { ...b }; if (n <= 0) delete c[id]; else c[id] = n; return c; });
  const pay = () => { setOrder({ lines: basket, way, total }); setChecks({}); setSent(false); setStep('done'); setBasket({}); setAdded(''); later(() => setPing(true), 700); };

  const tasks = order ? [...ITEMS.filter((i) => order.lines[i.id]).map((i) => [i.id, `Pack ${order.lines[i.id]} × ${i.name}`] as const), order.way === 'ship' ? ['label', 'Print the shipping label'] as const : ['shelf', 'Put it on the pickup shelf'] as const] : [];
  const all = tasks.length > 0 && tasks.every(([k]) => checks[k]);

  const shop = (
    <Browser host={STUDIO.host} path="/shop">
      <div className="w-shop-site">
        <div className="w-shop-top">
          <p className="w-shop-brand">{STUDIO.name} shop</p>
          <Btn quiet onClick={() => { setOpen(true); if (step === 'done') setStep('basket'); }}>Basket{count ? ` (${count})` : ''}</Btn>
        </div>
        <ul className="w-shop-grid">
          {ITEMS.map((i) => (
            <li key={i.id} className="w-shop-item">
              <Blank label={i.name} hue={i.hue} ratio="16 / 10" />
              <p className="w-shop-name"><b>{i.name}</b><span>{money(i.price)}</span></p>
              <div className="w-shop-buy"><Qty n={pick[i.id] ?? 1} set={(n) => setPick((p) => ({ ...p, [i.id]: n }))} label={i.name} /><Btn onClick={() => add(i.id, i.name)}>Add</Btn></div>
            </li>
          ))}
        </ul>
        {added && !open && <Said>{added}.</Said>}
        {open && <>
          <div className="w-shop-shade" aria-hidden onClick={() => setOpen(false)} />
          <div className="w-shop-drawer" role="dialog" aria-label="Basket" ref={drawer} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
            <div className="w-shop-top"><h3>{step === 'done' ? 'Thank you!' : step === 'pay' ? 'Pay' : 'Your basket'}</h3><Lnk onClick={() => setOpen(false)}>Close</Lnk></div>
            {step === 'done' && order ? <>
              <div className="w-shop-ok" aria-hidden>✓</div>
              <p><b>Order #{NO} is paid: {money(order.total)}.</b></p>
              <p className="w-shop-soft">{order.way === 'ship' ? 'We pack it this week and email you the tracking number.' : 'We email you when it is ready to pick up at the studio.'}</p>
              <Btn quiet className="two-only" onClick={() => { setPing(false); setSide(1); }}>See the new order</Btn>
            </> : !count ? <p className="w-shop-soft">The basket is empty. Add a mug or two.</p> : <>
              <ul className="w-shop-lines">
                {ITEMS.filter((i) => basket[i.id]).map((i) => (
                  <li key={i.id}><span><b>{i.name}</b><br />{money(i.price)} each</span>
                    {step === 'basket' ? <><Qty n={basket[i.id]} set={(n) => setLine(i.id, n)} label={i.name} /><Lnk onClick={() => setLine(i.id, 0)}>Remove</Lnk></> : <span className="w-shop-n">× {basket[i.id]}</span>}
                  </li>
                ))}
              </ul>
              {step === 'basket' && <Seg label="Delivery" options={[['ship', `Shipping · ${money(SHIP)}`], ['pick', 'Pickup · free']] as const} value={way} set={setWay} />}
              <dl className="w-shop-sum">
                <dt>Things</dt><dd>{money(sub)}</dd>
                <dt>{way === 'ship' ? 'Shipping' : 'Pickup at the studio'}</dt><dd>{way === 'ship' ? money(SHIP) : 'Free'}</dd>
                <dt className="tot">Total</dt><dd className="tot">{money(total)}</dd>
              </dl>
              {step === 'basket' ? <Btn onClick={() => setStep('pay')}>Go to payment</Btn> : <>
                <Field label="Card (made up)" value="4242 4242 4242 4242" set={() => {}} readOnly />
                <div className="w-shop-two"><Field label="Expires" value="08 / 29" set={() => {}} readOnly /><Field label="CVC" value="123" set={() => {}} readOnly /></div>
                <div className="w-shop-row"><Lnk onClick={() => setStep('basket')}>Back</Lnk><Btn onClick={pay}>Pay {money(total)}</Btn></div>
              </>}
            </>}
          </div>
        </>}
      </div>
    </Browser>
  );
  const owner = (
    <Phone label={`${STUDIO.owner}'s phone`}>
      <div className="w-shop-own">
        {ping && order && <Toast onTap={() => setPing(false)} gone={() => setPing(false)}><b>New order #{NO}</b><br />{money(order.total)} · {order.way === 'ship' ? 'to ship' : 'pickup'}</Toast>}
        <p className="w-shop-brand">Orders</p>
        {order ? (
          <div className="w-shop-order">
            <p className="w-shop-new">{sent ? (order.way === 'ship' ? 'Shipped' : 'Ready') : 'New order'}</p>
            <h3>#{NO} · Sam Ortiz</h3>
            <p className="w-shop-soft">{money(order.total)} paid by card · {order.way === 'ship' ? 'Ship to 14 Elm Street, Easton' : 'Pickup at the studio'}</p>
            <ul className="w-shop-checks">
              {tasks.map(([k, l]) => <li key={k}><label className={cx(checks[k] && 'on')}><input type="checkbox" checked={!!checks[k]} disabled={sent} onChange={(e) => setChecks((c) => ({ ...c, [k]: e.target.checked }))} /><span>{l}</span></label></li>)}
            </ul>
            {sent ? <Said>{order.way === 'ship' ? 'Sam got an email with the tracking number.' : 'Sam got an email: ready to pick up.'}</Said>
              : <Btn onClick={() => setSent(true)} disabled={!all}>{order.way === 'ship' ? 'Mark as shipped' : 'Tell Sam it is ready'}</Btn>}
          </div>
        ) : <p className="w-shop-soft">No new orders. Pay on the site, and it lands here.</p>}
        <ul className="w-shop-old">
          <li><span><b>#1046 · Lena P.</b><br />2 × Speckled mug</span><small>Shipped</small></li>
          <li><span><b>#1045 · Joe K.</b><br />Tall vase</span><small>Picked up</small></li>
        </ul>
        <Btn quiet className="two-only" onClick={() => setSide(0)}>See the shop</Btn>
      </div>
    </Phone>
  );
  return <div className="w-shop"><Two a={shop} b={owner} labels={['The shop', `${STUDIO.owner}'s orders`]} at={side} set={setSide} /></div>;
}
