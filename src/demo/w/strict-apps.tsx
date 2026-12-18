import { useEffect, useRef, useState } from 'react';
import { Btn, Chip, Lnk, Phone, Said, cx } from '../bits';
import './strict-apps.css';

/** Topics the app stores watch closely: what they usually ask for, and a small age check to try. General, not legal advice. */
type T = 'health' | 'money' | 'gambling' | 'cannabis' | 'dating' | 'children';
const TOPICS: Record<T, { name: string; asks: string[]; gate?: number; app: string; inside: string; why?: string }> = {
  health: { name: 'Health', app: 'Steady Steps', inside: 'Your walks this week',
    asks: ['A clear privacy page that says what health data is kept and who sees it', 'Care with claims: an app that says it diagnoses or treats may be checked much more closely', 'Sometimes proof that a licensed person or clinic stands behind it'],
    why: 'Most health apps have no age gate like this. The stores usually look at the privacy page and at what the app claims instead.' },
  money: { name: 'Money', app: 'Penny Jar', inside: 'Your savings goals',
    asks: ['The real company behind the app, named in the store', 'Sometimes a license for lending, payments or investing, depending on where you offer it', 'A clear privacy page, and care with how money data is kept'],
    why: 'A budgeting app usually needs no age gate. Opening a real account is different: there the bank or payment partner checks who people are, not a year on a screen.' },
  gambling: { name: 'Gambling', app: 'Lucky Lane', inside: 'Tonight\'s games', gate: 21,
    asks: ['Proof of a license in each place the app works', 'An age check, and an adult age rating', 'Limits on where the app can be used'] },
  cannabis: { name: 'Cannabis', app: 'Green Shelf', inside: 'This week at the shop', gate: 21,
    asks: ['Proof of a license, and only in places where selling is allowed', 'An age check, and an adult age rating', 'Sometimes no ordering inside the app at all, only a menu and pickup'] },
  dating: { name: 'Dating', app: 'Kindred', inside: 'People near you', gate: 18,
    asks: ['An 18+ age check and a matching age rating', 'A way to report and block people, and someone who reads the reports', 'Clear rules for what people may post'] },
  children: { name: 'Children', app: 'Little Sprouts', inside: 'Today\'s garden game',
    asks: ['A strict privacy page, and a parent\'s say before any data is collected', 'No ads that follow a child around, and care with links out of the app', 'A parent check before any purchase'],
    why: 'An app for children doesn\'t ask a child for a birth year. It asks a grown-up instead, with a small task a child can\'t easily solve, before purchases or links out.' },
};
const YEARS = Array.from({ length: 2027 - 1930 + 1 }, (_, i) => 2027 - i);

export default function Demo() {
  const [t, setT] = useState<T>('cannabis'), [tried, setTried] = useState(false), [year, setYear] = useState(''), [res, setRes] = useState<'' | 'in' | 'out'>(''), phone = useRef<HTMLDivElement>(null);
  const d = TOPICS[t];
  const pick = (x: T) => { setT(x); setYear(''); setRes(''); };
  const go = () => setRes(2027 - Number(year) >= d.gate! ? 'in' : 'out');
  useEffect(() => { if (tried) phone.current?.scrollIntoView({ block: 'nearest' }); }, [tried]);

  return (
    <div className="w-strict-apps">
      <div className="w-strict-apps-in">
        <div className="w-strict-apps-card">
          <div className="seg" role="group" aria-label="Pick a topic">{(Object.keys(TOPICS) as T[]).map((k) => <Chip key={k} on={k === t} onClick={() => pick(k)}>{TOPICS[k].name}</Chip>)}</div>
          <h3>{d.name}: what the stores usually ask for</h3>
          <ul className="w-strict-apps-asks">{d.asks.map((a) => <li key={a}>{a}</li>)}</ul>
          <p className="w-strict-apps-all">For every one of these: an age rating, a clear privacy page, and sometimes proof of a license. The rules change, so <b>we check the current rules together before any price.</b></p>
          <Btn quiet={tried} onClick={() => setTried(!tried)} aria-expanded={tried}>{tried ? 'Close the age check' : 'Try an age check'}</Btn>
          <p className="w-strict-apps-fine">A general picture, not legal advice.</p>
        </div>
        {tried ? <div className="w-strict-apps-try" ref={phone}>
          <Phone label={`An age check for a ${d.name.toLowerCase()} app`}>
            <div className="w-strict-apps-app">
              <p className="w-strict-apps-brand">{d.app}</p>
              {!d.gate ? <>
                <h4>No age gate here</h4>
                <p>{d.why}</p>
                <p className="w-strict-apps-try-one">Try one with an age gate:</p>
                <div className="w-strict-apps-links">{(['gambling', 'cannabis', 'dating'] as T[]).map((x) => <Lnk key={x} onClick={() => pick(x)}>{TOPICS[x].name}</Lnk>)}</div>
              </> : res === 'in' ? <>
                <div className="w-strict-apps-ok" aria-hidden>✓</div>
                <h4>Welcome in</h4>
                <p className="w-strict-apps-home">{d.inside}</p>
                <Said>Born in {year}: {d.gate} or older this year, so the app opens. A real app may also ask for an ID.</Said>
                <Lnk onClick={() => { setRes(''); setYear(''); }}>Try another year</Lnk>
              </> : res === 'out' ? <>
                <div className="w-strict-apps-no" aria-hidden>!</div>
                <h4>Sorry, not yet</h4>
                <Said>{d.app} is only for people {d.gate} and older. Born in {year}, you can't come in.</Said>
                <Lnk onClick={() => { setRes(''); setYear(''); }}>Try another year</Lnk>
              </> : <>
                <h4>How old are you?</h4>
                <p>{d.app} is for people {d.gate} and older.</p>
                <label className={cx('field', 'w-strict-apps-year')}><span>Year you were born</span>
                  <select value={year} onChange={(e) => setYear(e.target.value)}>
                    <option value="">Pick a year</option>
                    {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
                  </select>
                </label>
                <Btn disabled={!year} onClick={go}>Continue</Btn>
              </>}
            </div>
          </Phone>
        </div> : <div className="w-strict-apps-wait" aria-hidden><p>The age check opens here.</p></div>}
      </div>
    </div>
  );
}
