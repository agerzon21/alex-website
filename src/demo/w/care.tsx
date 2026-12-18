import { useCallback, useState } from 'react';
import { Browser, Btn, Field, Lnk, PHOTOS, Photo, Said, Toast, Two, VERO, cx, useTimers } from '../bits';
import './care.css';

export const photos = true;

/** Looking after Vero's site: she asks for a change on her own page, checks it, approves it, and it goes live. Updates and backups happen on their own. */
const STEPS = ['Requested', 'In progress', 'Ready for you to check', 'Live on the site'] as const;
const WHEN = ['Jan 18, 9:40', 'Jan 18, 10:15', 'Jan 18, 2:30', 'Jan 18, 2:41'];
const MONTH: [string, string][] = [['Updates installed', 'Jan 4, 2027'], ['Site checked: fast, safe, every link works', 'Jan 15, 2027'], ['Backup made', 'Every night, last on Jan 18, 2027']];
const PACKS = [['Full day', 'From getting ready to the first dance'], ['Half day', 'The ceremony, portraits and the first hour after'], ['Elopement', 'Just the two of you, anywhere you go']] as const;
interface Ask { text: string; prices: boolean }

export default function Demo() {
  const [text, setText] = useState('Please change my wedding prices for 2027'), [step, setStep] = useState(-1), [ask, setAsk] = useState<Ask | null>(null);
  const [live, setLive] = useState<Ask | null>(null), [side, setSide] = useState<0 | 1>(0), [ping, setPing] = useState(false), [flash, setFlash] = useState(false), later = useTimers();
  const unping = useCallback(() => setPing(false), []);
  const request = () => {
    const a = { text: text.trim(), prices: /price|2027|rate/i.test(text) };
    setAsk(a); setStep(0); later(() => setStep(1), 1300); later(() => setStep(2), 3000);
  };
  const approve = () => { setStep(3); setLive(ask); setFlash(true); setPing(true); later(() => setFlash(false), 2200); };
  const again = () => { setStep(-1); setAsk(null); setText(''); };

  const preview = (a: Ask) => a.prices ? (
    <div className="w-care-prev">
      <p className="w-care-k">Preview: your weddings page</p>
      <p className="w-care-ph">Weddings <mark>in 2027</mark></p>
      <ul>{PACKS.map(([n]) => <li key={n}><span>{n}</span><mark>New 2027 price</mark></li>)}</ul>
      <p className="w-care-was">Was: the 2026 prices. Nothing else on the page changed.</p>
    </div>
  ) : (
    <div className="w-care-prev"><p className="w-care-k">Preview</p><p>Changed as you asked: <mark>{a.text}</mark></p><p className="w-care-was">Nothing else on the page changed.</p></div>
  );

  const client = (
    <Browser host="gerz.dev" path="/your-site">
      <div className="w-care-app">
        <p className="w-care-brand">{VERO.name} · Looking after it</p>
        {step < 0 ? (
          <form className="w-care-ask" onSubmit={(e) => { e.preventDefault(); if (text.trim()) request(); }}>
            <Field label="What should change?" value={text} set={setText} area placeholder="Please change my wedding prices for 2027" />
            <Btn type="submit" disabled={!text.trim()}>Ask for a change</Btn>
          </form>
        ) : <>
          <p className="w-care-q">“{ask?.text}”</p>
          <ol className="w-care-steps">{STEPS.map((s, i) => (
            <li key={s} className={cx(i < step && 'done', i === step && 'now')} aria-current={i === step ? 'step' : undefined}>
              <i aria-hidden>{i < step || step === 3 ? '✓' : i + 1}</i><span><b>{s}</b>{i <= step && <small>{WHEN[i]}{i === 1 && step === 1 ? '. Alex is making the change.' : ''}</small>}</span>
            </li>
          ))}</ol>
          {step === 2 && ask && <>{preview(ask)}<div className="w-care-row"><Btn onClick={approve}>Approve</Btn><span className="w-care-note">It goes live only when you approve.</span></div></>}
          {step === 3 && <div className="w-care-row"><Btn quiet className="two-only" onClick={() => { setSide(1); setPing(false); setFlash(true); later(() => setFlash(false), 2200); }}>See it on the site</Btn><Lnk onClick={again}>Ask for another change</Lnk></div>}
        </>}
        <section className="w-care-month" aria-labelledby="w-care-m"><h4 id="w-care-m">This month, on its own</h4>
          <ul>{MONTH.map(([k, v]) => <li key={k}><i aria-hidden>✓</i><span>{k}<small>{v}</small></span></li>)}</ul>
        </section>
      </div>
    </Browser>
  );
  const site = (
    <Browser host={VERO.host} path="/weddings">
      <div className="w-care-site">
        {ping && <Toast gone={unping}><b>Live on the site</b><br />Your change is on {VERO.host}.</Toast>}
        <Photo p={PHOTOS.running} className="w-care-pic" sizes="(max-width: 700px) 90vw, 420px" />
        <div className={cx('w-care-body', flash && 'flash')}>
          <h3>Weddings {live?.prices ? 'in 2027' : 'in 2026'}</h3>
          <ul>{PACKS.map(([n, d]) => <li key={n}><b>{n}</b><span>{d}</span><small>{live?.prices ? '2027 prices' : '2026 prices'}</small></li>)}</ul>
          {live && !live.prices && <p className="w-care-new"><small>Changed here, as you asked:</small> “{live.text}”</p>}
        </div>
        <Said>{live ? 'Approved and live. Nothing went up before you said yes.' : 'This is the site people see now.'}</Said>
      </div>
    </Browser>
  );
  return <div className="w-care"><Two a={client} b={site} labels={['Your page', 'The site']} at={side} set={setSide} /></div>;
}
