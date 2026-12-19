import type { Page } from './types';
import { Free } from '../site/Free';
import { Ways } from '../site/Ways';
import { EMAIL, TEL_SHOWN } from '../shared/contact';
import { AHEAD_DAYS, LONG, RECORD } from '../shared/slots';
import { Arrow, Ask, Part, Points } from './parts';
import css from './call.css?inline';

const DAY = '2026-12-18';

/**
 * The calendar on /call. The page draws only its frame: src/site/call.ts asks /api/book/slots for the free times and fills in the days and times in the visitor's own time zone,
 * then the four fields, then the confirmation in the same place. Without a script the ways to call, WhatsApp or write stand here instead.
 * A link from our emails ends in #manage=<token>: the same place then shows that call, to move or cancel. The token stays in the browser; it never reaches a server log.
 */
const Booker = () => (
  <div className="bk" data-booker>
    <noscript><style>{'.bk-live{display:none}'}</style><p className="bk-say">Picking a time needs JavaScript. Call or WhatsApp Alex at <b>{TEL_SHOWN}</b>, or write to <a href={`mailto:${EMAIL}?subject=${encodeURIComponent('A free call')}`}>{EMAIL}</a>, and we find a time together.</p></noscript>
    <div className="bk-live">
      <p className="bk-zone" id="bk-zone">Times are shown in New York time (Eastern).</p>
      {/* Empty tiles hold the room the days and times take once they load, so nothing under them jumps (Lighthouse saw a layout shift of 0.31 on phones). */}
      <div className="bk-days" role="group" aria-label="Pick a day">{Array.from({ length: 7 }, (_, i) => <span key={i} className="bk-ghost bk-gday" aria-hidden="true" />)}</div>
      <h2 className="bk-head" id="bk-head" tabIndex={-1}>Loading the free times</h2>
      <ul className="bk-times" aria-labelledby="bk-head">{Array.from({ length: 12 }, (_, i) => <li key={i} className="bk-ghost" aria-hidden="true"><span className="bk-gtime" /></li>)}</ul>
      <form className="bk-form" aria-labelledby="bk-chosen" hidden noValidate>
        <p className="bk-chosen" id="bk-chosen" tabIndex={-1} />
        <button type="button" className="bk-other">Pick another time</button>
        <label>Your name<input data-field="name" type="text" autoComplete="name" enterKeyHint="next" required maxLength={100} /></label>
        <label>Your email<input data-field="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} enterKeyHint="next" required maxLength={254} /></label>
        <label>Your phone <span>(optional, if you'd like a phone call)</span><input data-field="phone" type="tel" autoComplete="tel" inputMode="tel" enterKeyHint="next" maxLength={40} /></label>
        <label>Your idea in one line<input data-field="idea" type="text" autoComplete="off" enterKeyHint="send" required maxLength={300} placeholder="Such as: a booking site for my salon" /></label>
        <label className="bk-rec"><input data-field="record" type="checkbox" /><span>{RECORD.ask} <small>Optional. You can still say no on the call.</small></span></label>
        <input data-field="website" className="trap" tabIndex={-1} autoComplete="off" aria-hidden name="website" />
        <p className="bk-slip" role="alert" hidden />
        <button className="cta" type="submit"><span>Book this time</span><Arrow /></button>
        <small className="bk-fine">One email with the time and a calendar file, and reminders a day and an hour before. Nothing else. <a href="/privacy">Privacy</a></small>
      </form>
      <div className="bk-done" hidden tabIndex={-1} />
      <p className="sr" aria-live="polite" id="bk-live" />
    </div>
    <div className="bk-any" role="group" aria-label="Or call or WhatsApp Alex any time"><p><b>Or call or WhatsApp Alex any time.</b> No time fits? Write and we find one.</p><Ways only={['whatsapp']} rows /></div>
  </div>
);

/** The free consultation: pick a time in the next week, four fields, done. Ads and the form's confirmation lead here (Stage.tsx, Sent.tsx). */
export const CALL: Page = {
  path: '/call', name: 'Free consultation', kind: 'offer', color: '#2f5fa8', published: DAY, changed: DAY, css,
  title: 'Book a free 30-minute consultation about your website or app',
  description: `Pick a time for a free ${LONG}-minute consultation with Alex about your website or app idea. Times in your own time zone, up to ${AHEAD_DAYS} days ahead.`,
  image: '/shots/share-build-3.jpg', imageAlt: 'gerz.dev: websites and apps for small businesses',
  tap: `A free ${LONG}-minute consultation about your idea. Pick a time that suits you.`,
  teaser: 'Talk it through with Alex', h1: 'Pick a time for your free consultation.',
  lead: <p><Free>FREE</Free>, {LONG} minutes, by video or phone. You tell us your idea; we tell you how we would build it, what it costs and how long it takes.</p>,
  form: '#pick', ask: <Booker />,
  body: <>
    <Part h="How the call goes" id="how">
      <ol className="how">
        <li><b>You pick a time.</b> The times are in your own time zone, with New York time beside them, because that is where Alex is.</li>
        <li><b>You get an email</b> with the time and a calendar file. The link to join follows before the call. If you gave a phone number and prefer that, Alex calls you instead.</li>
        <li><b>We talk for {LONG} minutes.</b> What you need, who it is for, what you have already. Bring a screenshot or a website you like, if you have one.</li>
        <li><b>You get an estimate in writing.</b> What we would make, the price and the timeline, usually within two days. <Free>Free</Free> and no strings.</li>
      </ol>
    </Part>
    <Part h="Good to know" id="know">
      <Points list={[
        ['Recording only with a yes.', "If you tick the box, we record and transcribe the call so the estimate holds what you said. Untick it, or tell us at the start, and we take notes instead. Pennsylvania law asks everybody on a call to agree before it is recorded, and so do we."],
        ['Move or cancel any time.', 'Our email has a link for it. No account, no password.'],
        ['A day and an hour before,', 'we send a short reminder. No newsletter, no list.'],
        ['No time fits?', <>Call or WhatsApp {TEL_SHOWN}, or write to <a href={`mailto:${EMAIL}`}>{EMAIL}</a>. If nobody picks up, leave a message; we answer within 24 hours.</>],
      ]} />
    </Part>
    <Part h="Questions" id="questions">
      <Ask q="Is it really free?"><p>Yes. The call and the written estimate cost nothing. You pay only if you decide to go ahead, and you get one fixed price before we start. <a href="/prices">See our prices</a>.</p></Ask>
      <Ask q="Do I need to prepare anything?"><p>No. A sentence about your idea is enough. If you already have a website, have its address ready.</p></Ask>
      <Ask q="Would you rather write?"><p>That works too. <a href="/build#start">Tell us your idea in a sentence</a> and we answer within 24 hours.</p></Ask>
    </Part>
  </>,
  end: 'Pick a time that suits you.', endLine: `${LONG} minutes, free, by video or phone. Then an estimate in writing.`, endAct: <span>Pick a time</span>,
  next: ['/prices', '/review', '/yours'],
};
