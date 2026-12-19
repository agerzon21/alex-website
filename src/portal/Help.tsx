import { CARE } from '../shared/after';
import { careSized, minutesOf } from '../shared/carewords';
import { IN_A_DAY, IN_AN_HOUR } from '../shared/files';
import { monthly } from '../shared/parts';
import { careTax, plusTax } from '../shared/tax';
import { NO_CREDIT } from '../site/pricing';
import { money, setDraft, web } from './api';
import { isLive, onCare, soon, thing } from './logic';
import { Face, Go, Icon, Top, usePortal } from './ui';

export default function Help() {
  const { home, project: p } = usePortal(), name = thing(p), live = isLive(p), admin = web(p?.admin_url), offers = home.proposals.filter((o) => o.status !== 'declined'), own = p?.plan?.what === 'care' && p.plan.amount || p?.monthly || offers.find((o) => o.status === 'sent')?.monthly || 0, offer = offers.find((o) => o.monthly === own), care = offer ? monthly(offer, NO_CREDIT).care : own, tax = p?.plan?.tax ?? careTax(care, p?.plan ? null : offer?.tax),
    // Only their own price: somebody whose project or proposal names none for care gets none here either (Alex, December 18, 2026).
    cost = care ? `${money(care)}${plusTax(tax)} a month` : '';
  // Alex let them leave the line out at no charge (proposals.line_free): no word about the $10 then. Their plan says it once it is live, their proposal before.
  const freeLine = p?.plan ? !!p.plan.free_line : offers.some((o) => !o.credit_line && !!o.line_free && (!p || o.project_id === p.id));
  const minutes = minutesOf(p ? p.care_size : offers.find((o) => o.care_size)?.care_size);
  const ask: [string, JSX.Element][] = [
    ...(p ? [['How do I send you photos or files?', <p>Go to <a href="#files">Files</a> and choose them, up to {IN_AN_HOUR} at once. If you have more, send the next ones an hour later, up to {IN_A_DAY} a day. That works better than email, which often refuses more than a few photos.</p>] as [string, JSX.Element],
      ['How do I change something?', <p>Go to <a href="#changes">Changes</a> and write what should be different, in your own words. You can add a picture.{admin && live && <> Texts, prices and pictures you can also change yourself in <a href={admin} target="_blank" rel="noreferrer">your admin</a>.</>}</p>] as [string, JSX.Element],
      ['How long does a change take?', <p>We answer {soon(home, onCare(home))} and tell you then how long it takes. You can follow each change until it's done.</p>] as [string, JSX.Element],
      ['Does a change cost something?', <p>{p.care ? 'Small ones are included: new texts, pictures, prices or opening hours. If something is bigger' : 'If it does'}, we tell you the price before we start, and you decide.</p>] as [string, JSX.Element],
      [`My ${name} doesn't work. What now?`, <><p>Write to us right away and say what you see. A photo of the screen helps a lot.</p><p><a className="link" href="#changes" onClick={() => setDraft(`change${p.id}`, "This doesn't work: ")}>Tell us what's wrong</a></p></>] as [string, JSX.Element]] : []),
    ...(p && !live ? [['Can I stop halfway?', <p>Yes. Write to us, and we settle it together: what is done so far, and what you have paid.</p>] as [string, JSX.Element]] : []),
    ...(p && live ? [['What if I want to stop?', <p>Then you stop, and it goes on without us. The site, the code and the accounts are yours. We hand over the code with a short guide and remove our access.{p.plan && ['active', 'late', 'hand'].includes(p.plan.state) && <> You end the monthly plan yourself, any month, under <a href="#payments">Payments</a>.</>}</p>] as [string, JSX.Element]] : []),
    ['Who looks after it once it is live?', <p>You decide. Everything is in your own accounts, and you pay the services directly, at their price. You can run it yourself, or we look after it for you. You can stop any month.</p>],
    ['What is the small gerz.dev line?', <p>{freeLine ? "It's a small line at the bottom of a site that says who made it. Yours leaves it out, as you asked, at no extra charge, also while we look after it." : <>It's a small line at the bottom of your site that says who made it, and it's part of every price. It's tiny, and it helps us. While we look after your site, leaving it out adds {money(NO_CREDIT)} a month to care. Without care the site is yours, line and all: keep it or take it off, at no cost.</>}</p>],
    ['How do I send you a login?', <p>Invites are best: most services let you invite us, and the steps are under <a href="#access">Access</a>. For an account that can't invite us, like a test login for the app stores, use <a href="#send-login">Send us a login</a>. It's locked on your device before it's sent, only Alex can open it, and it deletes itself after reading. Never type a password into a message.</p>],
    ['Why is there no password?', <p>So there is none to forget or to steal. Each time you sign in, we send a fresh code to your email.</p>],
  ];
  return <>
    <Top title="Help" sub="Quick answers, and a person when you need one." />
    <div className="wide body two">
      <div>
        <section className="group"><h2>Questions people ask</h2>{ask.map(([q, a]) => <details className="fold" key={q}><summary><span>{q}</span><Icon n="down" /></summary><div className="words">{a}</div></details>)}</section>
      </div>
      <aside>
        <section className="sheet reach"><Face /><h2>Talk to me</h2><p>I'm Alex. I build your {name}, and I answer every message myself, {soon(home, onCare(home))}.</p><div className="acts"><Go href="#messages">Write a message</Go></div><p className="soft">Or email <a href="mailto:alex@gerz.dev">alex@gerz.dev</a></p></section>
        <section className="group"><h2>{p?.care ? 'Your care plan' : 'The care plan'}</h2><ul className="items small">{(minutes ? careSized(minutes) : CARE).map(([t, d]) => <li key={t}><Icon n="check" /><div><h3>{t}</h3><p>{d}</p></div></li>)}</ul><p className="soft">{p?.care ? `${cost && `${cost}. `}Stop any month you like.` : cost ? `${cost}, only if you want it${live ? '' : ', and only once your project is live'}.` : 'Only if you want it. Ask us, and we tell you the price.'}</p></section>
      </aside>
    </div>
  </>;
}
