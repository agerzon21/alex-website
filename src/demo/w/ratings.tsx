import { useState } from 'react';
import { Blank, Btn, Browser, Field, Lnk, NURSERY, Phone, Said, Toast, Two, cx, money, useTimers } from '../bits';
import './ratings.css';

/** Fernway, the made-up plant nursery: visitors rate and review a plant, and nothing shows before the owner says yes. The reviews are made up. */
interface Review { id: number; name: string; stars: number; text: string; when: string; state: 'shown' | 'waiting' | 'hidden'; mine?: boolean }
const START: Review[] = [
  { id: 1, name: 'Maya L.', stars: 4, text: 'Arrived healthy and bigger than I expected. Packed with real care.', when: 'May 2027', state: 'shown' },
  { id: 2, name: 'Tom R.', stars: 3, text: 'Lovely plant. One leaf was torn on arrival, but it is growing fast.', when: 'April 2027', state: 'shown' },
  { id: 3, name: 'Priya S.', stars: 4, text: 'Good advice from Theo on watering. Two new leaves already.', when: 'March 2027', state: 'shown' },
  { id: 4, name: 'Deals4U', stars: 5, text: 'Cheap watches at best-watchz dot shop!!! Click now, 90% off!!!', when: 'Today', state: 'waiting' },
];
const Stars = ({ n, big }: { n: number; big?: boolean }) => <span className={cx('w-ratings-stars', big && 'big')} aria-label={`${n.toFixed(1).replace('.0', '')} of 5 stars`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={cx(n >= i - .25 ? 'on' : n >= i - .75 && 'half')} aria-hidden>★</i>)}</span>;

export default function Demo() {
  const [revs, setRevs] = useState(START), [writing, setWriting] = useState(false), [stars, setStars] = useState(0), [name, setName] = useState('Jamie C.'), [text, setText] = useState('Healthy plant and quick delivery. It loves the light in my kitchen.');
  const [thanks, setThanks] = useState(false), [side, setSide] = useState<0 | 1>(0), [ping, setPing] = useState(''), [news, setNews] = useState(''), later = useTimers();
  const shown = revs.filter((r) => r.state === 'shown'), avg = shown.reduce((a, r) => a + r.stars, 0) / shown.length, waiting = revs.filter((r) => r.state === 'waiting');
  const send = () => {
    setRevs((l) => [...l, { id: l.length + 1, name: name.trim() || 'A visitor', stars, text: text.trim(), when: 'Today', state: 'waiting', mine: true }]);
    setWriting(false); setThanks(true); setStars(0);
    later(() => setPing(`New review, ${stars} stars, waiting for your OK`), 600);
  };
  const decide = (id: number, state: 'shown' | 'hidden') => {
    const r = revs.find((x) => x.id === id)!, next = revs.map((x) => x.id === id ? { ...x, state } : x), s = next.filter((x) => x.state === 'shown');
    setRevs(next);
    setNews(state === 'shown' ? `Approved. It shows on the page now, and the average is ${(s.reduce((a, x) => a + x.stars, 0) / s.length).toFixed(1)}.` : `Hidden. Nobody sees “${r.text.slice(0, 24)}…”.`);
  };

  const page = (
    <Browser host={NURSERY.host} path="/plants/monstera">
      <div className="w-ratings-site">
        <p className="w-ratings-brand">{NURSERY.name}</p>
        <div className="w-ratings-hero">
          <Blank label="Monstera" hue={120} ratio="1 / 1" className="w-ratings-pic" />
          <div>
            <h3>Monstera, 10-inch pot</h3>
            <p className="w-ratings-price">{money(46)}</p>
            <p className="w-ratings-avg"><Stars n={avg} big /> <b>{avg.toFixed(1)}</b> <span>({shown.length} reviews)</span></p>
          </div>
        </div>
        {writing ? (
          <div className="w-ratings-form">
            <div className="w-ratings-pick" role="radiogroup" aria-label="Your stars">
              {[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" role="radio" aria-checked={stars === i} aria-label={`${i} star${i > 1 ? 's' : ''}`} className={cx(stars >= i && 'on')} onClick={() => setStars(i)}>★</button>)}
            </div>
            <Field label="Your name" value={name} set={setName} autoComplete="off" />
            <Field label="Your review" value={text} set={setText} area />
            <div className="w-ratings-row"><Lnk onClick={() => setWriting(false)}>Not now</Lnk><Btn onClick={send} disabled={!stars || !text.trim()}>{stars ? 'Send the review' : 'Pick the stars first'}</Btn></div>
          </div>
        ) : (
          <div className="w-ratings-row">
            <Btn quiet onClick={() => { setWriting(true); setThanks(false); }}>Write a review</Btn>
            {thanks && <Btn quiet className="two-only" onClick={() => { setPing(''); setSide(1); }}>See it as the owner</Btn>}
          </div>
        )}
        {thanks && <Said>Thank you! Your review shows once {NURSERY.owner} has read it.</Said>}
        {!writing && <ul className="w-ratings-list">
          {[...shown].reverse().map((r) => <li key={r.id} className={cx(r.mine && 'mine')}><p><b>{r.name}</b> <Stars n={r.stars} /> <small>{r.when}</small></p><p>{r.text}</p></li>)}
        </ul>}
      </div>
    </Browser>
  );
  const owner = (
    <Phone label={`${NURSERY.owner}'s phone`}>
      <div className="w-ratings-own">
        {ping && <Toast gone={() => setPing('')}>{ping}</Toast>}
        <p className="w-ratings-brand">Reviews</p>
        <h3>Waiting for your OK{waiting.length ? ` (${waiting.length})` : ''}</h3>
        {waiting.length ? (
          <ul className="w-ratings-wait">
            {waiting.map((r) => (
              <li key={r.id} className={cx(r.mine && 'mine')}>
                <p><b>{r.name}</b> <Stars n={r.stars} /></p>
                <p>{r.text}</p>
                <p className="w-ratings-on">On: Monstera, 10-inch pot · {r.when}</p>
                <div className="w-ratings-row"><Btn onClick={() => decide(r.id, 'shown')}>Approve</Btn><Btn quiet onClick={() => decide(r.id, 'hidden')}>Hide</Btn></div>
              </li>
            ))}
          </ul>
        ) : <p className="w-ratings-soft">Nothing waiting. New reviews land here first.</p>}
        {news && <Said>{news}</Said>}
        <p className="w-ratings-soft">On the page: {shown.length} reviews, {avg.toFixed(1)} stars on average.{revs.some((r) => r.state === 'hidden') ? ` Hidden: ${revs.filter((r) => r.state === 'hidden').length}.` : ''}</p>
        <Btn quiet className="two-only" onClick={() => setSide(0)}>See the page</Btn>
      </div>
    </Phone>
  );
  return <div className="w-ratings"><Two a={page} b={owner} labels={['The plant page', `${NURSERY.owner} approves`]} at={side} set={setSide} /></div>;
}
