import { useState } from 'react';
import { Blank, Btn, Browser, Chip, Field, Lnk, NURSERY, Phone, Said, Two, useTimers } from '../bits';
import './stores.css';

/**
 * Fernway, the made-up plant nursery: the website it already has becomes an app for both stores, sent in under Theo's own developer accounts.
 * Three steps on the owner's side (the app, the store page, sending it in), and a phone that shows the icon, the app and the store page. No price of ours stands here.
 */
const HUES = [['green', '#2f7d4f'], ['clay', '#b5653a'], ['night', '#24304a']] as const;
type Hue = (typeof HUES)[number][0];
type Store = 'apple' | 'google';
type State = 'ready' | 'review' | 'live';
const PLANTS = [['Monstera', 'Big leaves, easy indoors'], ['Fiddle fig', 'Bright window, little water'], ['Snake plant', 'Forgets you forgot it']] as const;
const STORE: Record<Store, { name: string; live: string; who: string }> = { apple: { name: 'App Store', live: 'Ready for sale', who: 'Apple' }, google: { name: 'Google Play', live: 'Live on Google Play', who: 'Google' } };

const Icon = ({ hue, s = 56 }: { hue: Hue; s?: number; name?: string }) => (
  <span className="w-stores-icon" style={{ width: s, height: s, background: HUES.find(([k]) => k === hue)![1] }} aria-hidden>
    <svg width={s * 0.6} height={s * 0.6} viewBox="0 0 32 32"><path d="M16 28V14M16 14c0-6 4-10 10-10 0 6-4 10-10 10zM16 18c0-5-3-8-9-8 0 5 3 8 9 8z" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </span>
);

export default function Demo() {
  const [step, setStep] = useState<1 | 2 | 3>(1), [name, setName] = useState(NURSERY.name), [hue, setHue] = useState<Hue>('green'), [line, setLine] = useState('Plants, care tips and pickup times');
  const [state, setState] = useState<Record<Store, State>>({ apple: 'ready', google: 'ready' }), [screen, setScreen] = useState<'home' | 'app' | 'store'>('home'), [side, setSide] = useState<0 | 1>(0), later = useTimers();
  const built = step > 1, sent = state.apple !== 'ready', shown = name.trim() || NURSERY.name;
  const send = () => {
    setState({ apple: 'review', google: 'review' });
    later(() => setState((s) => ({ ...s, google: 'live' })), 1400);
    later(() => setState({ apple: 'live', google: 'live' }), 2600);
    later(() => setSide(1), 2900);
  };
  const again = () => { setState({ apple: 'ready', google: 'ready' }); setStep(1); setScreen('home'); };

  const site = (
    <div className="w-stores-site">
      <p className="w-stores-brand">{NURSERY.name}</p>
      <h3>Houseplants that survive you</h3>
      <ul className="w-stores-plants">{PLANTS.map(([n, why]) => <li key={n}><Blank label={n} hue={110} ratio="1 / 1" /><span><b>{n}</b><small>{why}</small></span></li>)}</ul>
    </div>
  );
  const owner = (
    <div className="w-stores-own">
      <Browser host={NURSERY.host}>{site}</Browser>
      <ol className="w-stores-steps" aria-label="Three steps">
        {(['The app', 'The store page', 'Send it in'] as const).map((t, i) => <li key={t} aria-current={step === i + 1 ? 'step' : undefined} className={step > i + 1 ? 'done' : ''}><i aria-hidden>{step > i + 1 ? '✓' : i + 1}</i>{t}</li>)}
      </ol>
      {step === 1 && <section className="w-stores-box" aria-label="The app">
        <h4>Your website, as an app</h4>
        <p className="w-stores-soft">The same pages and the same content. It opens full screen from an icon, and works in both stores.</p>
        <Field label="Name under the icon" value={name} set={(v) => setName(v.slice(0, 18))} autoComplete="off" />
        <div className="w-stores-hues" role="group" aria-label="Color of the icon">{HUES.map(([k]) => <Chip key={k} on={hue === k} onClick={() => setHue(k)} aria-label={`Icon color: ${k}`}><Icon hue={k} s={26} name={k} /></Chip>)}</div>
        <Btn onClick={() => setStep(2)}>Make it an app</Btn>
      </section>}
      {step === 2 && <section className="w-stores-box" aria-label="The store page">
        <h4>The page in the stores</h4>
        <p className="w-stores-soft">Both stores want a short line, pictures of the screens, a privacy page and a way to reach you. We prepare all of it.</p>
        <Field label="One line under the name" value={line} set={(v) => setLine(v.slice(0, 30))} autoComplete="off" />
        <div className="w-stores-shots" aria-label="Pictures of the screens">{['Home', 'A plant', 'Pickup'].map((s, i) => <Blank key={s} label={s} hue={100 + i * 15} ratio="9 / 16" />)}</div>
        <div className="w-stores-row"><Lnk onClick={() => setStep(1)}>Back</Lnk><Btn onClick={() => setStep(3)}>Looks right</Btn></div>
      </section>}
      {step === 3 && <section className="w-stores-box" aria-label="Send it in">
        <h4>Under your own accounts</h4>
        <p className="w-stores-soft">It is sent in under {NURSERY.owner}'s own developer accounts at Apple and Google, so the app stays his. We answer the reviewers.</p>
        <ul className="w-stores-state">{(['apple', 'google'] as Store[]).map((k) => <li key={k} className={state[k]}><b>{STORE[k].name}</b><span role="status">{state[k] === 'ready' ? 'Ready to send' : state[k] === 'review' ? `In review at ${STORE[k].who}` : STORE[k].live}</span></li>)}</ul>
        {!sent ? <div className="w-stores-row"><Lnk onClick={() => setStep(2)}>Back</Lnk><Btn onClick={send}>Send to both stores</Btn></div>
          : <div className="w-stores-row"><Lnk onClick={again}>Try it again</Lnk>{state.apple === 'live' && <Btn quiet className="two-only" onClick={() => setSide(1)}>See it on the phone</Btn>}</div>}
        <p className="w-stores-soft">Apple and Google decide, usually within a few days.</p>
      </section>}
    </div>
  );

  const live = state.apple === 'live' && state.google === 'live';
  const phone = (
    <Phone label="A customer's phone">
      {screen === 'home' && <div className="w-stores-home">
        <p className="w-stores-time">9:41</p>
        <ul className="w-stores-grid">
          {['Photos', 'Maps', 'Mail', 'Notes', 'Music', 'Weather'].map((n, i) => <li key={n}><span className="w-stores-other" style={{ background: `hsl(${i * 55} 35% 72%)` }} aria-hidden /><small>{n}</small></li>)}
          {built && <li><button type="button" className="w-stores-mine" onClick={() => setScreen('app')} aria-label={`Open ${shown}`}><Icon hue={hue} name={shown} /></button><small>{shown}</small></li>}
        </ul>
        {!built && <Said>No {NURSERY.name} app yet. Make it on the other side.</Said>}
        {built && <Lnk className="w-stores-open" onClick={() => setScreen('store')}>{live ? `Find ${shown} in the store` : 'See the store page'}</Lnk>}
      </div>}
      {screen === 'app' && <div className="w-stores-app">
        <div className="w-stores-bar"><Icon hue={hue} s={30} name={shown} /><b>{shown}</b></div>
        {site}
        <Lnk onClick={() => setScreen('home')}>Home Screen</Lnk>
      </div>}
      {screen === 'store' && <div className="w-stores-listing">
        <div className="w-stores-top"><Icon hue={hue} s={74} name={shown} /><div><h4>{shown}</h4><p className="w-stores-soft">{line || 'One line under the name'}</p>
          <span className={live ? 'w-stores-get' : 'w-stores-get off'}>{live ? 'Get' : 'Not out yet'}</span></div></div>
        <div className="w-stores-shots">{['Home', 'A plant', 'Pickup'].map((s, i) => <Blank key={s} label={s} hue={100 + i * 15} ratio="9 / 16" />)}</div>
        <p className="w-stores-soft">{live ? `In the App Store and on Google Play, by ${NURSERY.name}.` : sent ? 'In review at Apple and Google.' : 'Waits until it is sent in.'}</p>
        <Lnk onClick={() => setScreen('home')}>Home Screen</Lnk>
      </div>}
    </Phone>
  );
  return <div className="w-stores"><Two a={owner} b={phone} labels={['The owner, with us', "A customer's phone"]} at={side} set={setSide} /></div>;
}
