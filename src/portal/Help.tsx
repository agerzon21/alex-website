import { NO_CREDIT, PACKAGES } from '../site/pricing';
import { money, setDraft, web } from './api';
import { isLive, thing } from './logic';
import { Face, Go, Icon, Top, usePortal } from './ui';

const CARE: [string, string][] = [['Hosting', 'Your site stays online, and you get one bill.'], ['Updates', 'Everything behind it stays current and safe.'], ['Backups', 'A copy is kept, so nothing is lost.'], ['Small changes', 'New texts, pictures, prices or opening hours.']];
export default function Help() {
  const { project: p } = usePortal(), name = thing(p), live = isLive(p), admin = web(p?.admin_url), cost = p?.monthly || PACKAGES[0].care;
  const ask: [string, JSX.Element][] = [
    ...(p ? [['How do I change something?', <p>Go to <a href="#changes">Changes</a> and write what should be different, in your own words. You can add a picture.{admin && live && <> Texts, prices and pictures you can also change yourself in <a href={admin} target="_blank" rel="noreferrer">your admin</a>.</>}</p>] as [string, JSX.Element],
      ['How long does a change take?', <p>I answer within a day and tell you then how long it takes. You can follow each change until it's done.</p>] as [string, JSX.Element],
      ['What counts as a small change?', <p>New texts, pictures, prices or opening hours, for example. If something is bigger, I tell you the price before I start.</p>] as [string, JSX.Element],
      [`My ${name} doesn't work. What now?`, <><p>Write to me right away and say what you see. A photo of the screen helps a lot.</p><p><a className="link" href="#changes" onClick={() => setDraft(`change${p.id}`, "This doesn't work: ")}>Tell me what's wrong</a></p></>] as [string, JSX.Element]] : []),
    ['Can I stop the care plan?', <p>Yes, any month. Then you run everything yourself: it's all in your name, and you pay the hosting companies directly.</p>],
    ['What is the small gerz.dev line?', <p>It's a small line at the bottom of your site that says who made it, and it's part of every price. Leaving it out costs {money(NO_CREDIT)} a month.</p>],
    ['Why is there no password?', <p>So there is none to forget or to steal. Each time you sign in, I send a fresh code to your email.</p>],
  ];
  return <>
    <Top title="Help" sub="Quick answers, and a person when you need one." />
    <div className="wide body two">
      <div>
        <section className="group"><h2>Questions people ask</h2>{ask.map(([q, a]) => <details className="fold" key={q}><summary><span>{q}</span><Icon n="down" /></summary><div className="words">{a}</div></details>)}</section>
      </div>
      <aside>
        <section className="sheet reach"><Face /><h2>Talk to me</h2><p>I'm Alex. I build your {name}, and I answer every message myself, within a day.</p><div className="acts"><Go href="#messages">Write a message</Go></div><p className="soft">Or email <a href="mailto:alex@gerz.dev">alex@gerz.dev</a></p></section>
        <section className="group"><h2>{p?.care ? 'Your care plan' : 'The care plan'}</h2><ul className="items small">{CARE.map(([t, d]) => <li key={t}><Icon n="check" /><div><h3>{t}</h3><p>{d}</p></div></li>)}</ul><p className="soft">{p?.care ? `${money(cost)} a month. Stop any month you like.` : p && !p.care && live ? <>From {money(PACKAGES[0].care)} a month. <a href="#messages" onClick={() => setDraft('message', "I'd like to know more about the care plan. ")}>Ask me about it</a></> : `From ${money(PACKAGES[0].care)} a month, once your project is live.`}</p></section>
      </aside>
    </div>
  </>;
}
