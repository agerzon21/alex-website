import { useState } from 'react';
import { Btn, Browser, Face, Phone, STUDIO, Said, Seg, Toast, Two, cx, money, useTimers } from '../bits';
import './packs.css';

/** Clayhouse, the made-up pottery studio: ten open-studio visits paid at once, or a membership by the month. Each visit is taken off by itself. */
const PACK = 180, MONTH = 85, SIZE = 10;
const SLOTS = ['Mon, June 14 · 18:00', 'Wed, June 16 · 18:00', 'Sat, June 19 · 10:00', 'Mon, June 21 · 18:00', 'Wed, June 23 · 18:00', 'Sat, June 26 · 10:00', 'Mon, June 28 · 18:00', 'Wed, June 30 · 18:00', 'Sat, July 3 · 10:00', 'Mon, July 5 · 18:00', 'Wed, July 7 · 18:00', 'Sat, July 10 · 10:00', 'Mon, July 12 · 18:00', 'Wed, July 14 · 18:00'];
const ME = 'Sam Ortiz';
const OTHERS = [['Lena P.', 'Member · renews July 1'], ['Joe K.', 'Pack · 2 of 10 left'], ['Ada W.', 'Pack · 6 of 10 left']] as const;
type Plan = 'pack' | 'member';

export default function Demo() {
  const [pick, setPick] = useState<Plan>('pack'), [plan, setPlan] = useState<Plan | ''>(''), [left, setLeft] = useState(SIZE), [visits, setVisits] = useState<string[]>([]);
  const [packs, setPacks] = useState(0), [side, setSide] = useState<0 | 1>(0), [ping, setPing] = useState(''), later = useTimers();
  const next = SLOTS[visits.length], tell = (s: string) => { setPing(''); later(() => setPing(s), 400); };

  const buy = (p: Plan) => {
    setPlan(p);
    if (p === 'pack') { setLeft(SIZE); setPacks((n) => n + 1); tell(`${ME} bought a pack of ${SIZE} visits: ${money(PACK)}.`); }
    else tell(`${ME} started a membership: ${money(MONTH)} a month.`);
  };
  const book = () => {
    if (!next) return;
    setVisits((v) => [...v, next]);
    if (plan === 'pack') { setLeft((n) => n - 1); tell(`${ME} booked ${next}. ${left - 1} of ${SIZE} left.`); }
    else tell(`${ME} booked ${next}. Unlimited with the membership.`);
  };

  const dots = <div className="w-packs-dots" aria-hidden>{Array.from({ length: SIZE }, (_, i) => <i key={i} className={cx(i < left && 'on')} />)}</div>;
  const client = (
    <Browser host={STUDIO.host} path="/visits">
      <div className="w-packs-site">
        <p className="w-packs-brand">{STUDIO.name}</p>
        {!plan ? <>
          <h3>Open studio</h3>
          <p className="w-packs-soft">Come in, use a wheel and the kiln, and work on your own pieces.</p>
          <Seg label="How to pay" options={[['pack', 'A pack of 10 visits'], ['member', 'A membership']] as const} value={pick} set={setPick} />
          <div className="w-packs-offer">
            {pick === 'pack'
              ? <><p className="w-packs-price">{money(PACK)} <small>for {SIZE} visits</small></p><p className="w-packs-soft">{money(PACK / SIZE)} a visit. Use them within six months.</p><Btn onClick={() => buy('pack')}>Buy a pack of 10 visits</Btn></>
              : <><p className="w-packs-price">{money(MONTH)} <small>a month</small></p><p className="w-packs-soft">Come as often as you like. Cancel any time.</p><Btn onClick={() => buy('member')}>Start the membership</Btn></>}
          </div>
        </> : <>
          <h3>Hello, Sam</h3>
          {plan === 'pack' ? (
            <div className="w-packs-card">
              <p className="w-packs-big" role="status"><b>{left} of {SIZE}</b> visits left</p>
              {dots}
              {left === 0 && <p className="w-packs-soft">Your pack is used up.</p>}
            </div>
          ) : (
            <div className="w-packs-card member">
              <p className="w-packs-big"><b>Unlimited</b> visits</p>
              <p className="w-packs-soft">Membership, {money(MONTH)} a month. <b>Renews July 1.</b></p>
              {left > 0 && left < SIZE && <p className="w-packs-soft">Your {left} pack visits are kept for later.</p>}
            </div>
          )}
          <div className="w-packs-row">
            {plan === 'pack' && left === 0
              ? <Btn onClick={() => buy('pack')}>Buy another pack</Btn>
              : <Btn onClick={book} disabled={!next}>{next ? `Book a visit: ${next}` : 'No more open studios this month'}</Btn>}
            {plan === 'pack' && <Btn quiet onClick={() => buy('member')}>Switch to a membership</Btn>}
          </div>
          {visits.length > 0 && <>
            <p className="w-packs-sub">Your visits</p>
            <ul className="w-packs-visits">{visits.slice(-4).reverse().map((v) => <li key={v}>✓ {v}</li>)}</ul>
          </>}
        </>}
        <Btn quiet className="two-only" onClick={() => { setPing(''); setSide(1); }}>See what {STUDIO.owner} sees</Btn>
      </div>
    </Browser>
  );
  const owner = (
    <Phone label={`${STUDIO.owner}'s phone`}>
      <div className="w-packs-own">
        {ping && <Toast gone={() => setPing('')}>{ping}</Toast>}
        <p className="w-packs-brand">Your clients</p>
        <div className="w-packs-me">
          <div className="w-packs-who"><Face name={ME} size={40} /><div><b>{ME}</b><br /><span className="w-packs-soft">{plan === 'pack' ? `Pack · ${left} of ${SIZE} left` : plan === 'member' ? 'Member · renews July 1' : 'No pack or membership yet'}</span></div></div>
          {plan === 'pack' && dots}
          {plan && <dl className="w-packs-facts">
            {packs > 0 && <><dt>Paid</dt><dd>{packs > 1 ? `${packs} packs, ${money(PACK * packs)}` : `${money(PACK)} for the pack`}</dd></>}
            {plan === 'member' && <><dt>Membership</dt><dd>{money(MONTH)} a month, paid by card</dd></>}
            {plan === 'member' && left > 0 && left < SIZE && <><dt>Kept</dt><dd>{left} pack visits</dd></>}
            <dt>Visits</dt><dd>{visits.length ? `${visits.length}, last ${visits[visits.length - 1]}` : 'None booked yet'}</dd>
          </dl>}
          {plan === 'pack' && left > 0 && left <= 2 && <p className="w-packs-low">Running low. The site offers a new pack after the last visit.</p>}
        </div>
        <ul className="w-packs-others">{OTHERS.map(([n, s]) => <li key={n}><Face name={n} size={32} /><span><b>{n}</b><br />{s}</span></li>)}</ul>
        <Said>Every booking takes one visit off by itself. Nobody counts on paper.</Said>
        <Btn quiet className="two-only" onClick={() => setSide(0)}>See the site</Btn>
      </div>
    </Phone>
  );
  return <div className="w-packs"><Two a={client} b={owner} labels={['The client', `What ${STUDIO.owner} sees`]} at={side} set={setSide} /></div>;
}
