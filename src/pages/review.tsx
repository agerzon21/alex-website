import type { Page } from './types';
import Book from '../site/Book';
import { Free } from '../site/Free';
import { dollars, PACKAGES } from '../site/pricing';
import { EMAIL } from '../shared/contact';
import { LISTS, promise, STAGES } from '../shared/review';
import { Arrow, Ask, Go, Part, Points } from './parts';
import css from './review.css?inline';

const DAY = '2026-12-18', WEB = dollars(PACKAGES[0].from), END = promise();

/**
 * A made-up old website on a phone: its menu lies over the phone number. One tap anywhere on it puts it right.
 * It is a checkbox, so it works before any script is there, and without one. Everything on the screen is drawn; nothing in it can be pressed.
 */
const Fix = () => (
  <div className="fix">
    <input type="checkbox" role="switch" id="fix" className="sr" aria-label="Put the made-up website right" />
    <div className="fix-say"><p className="was">Where's the phone number?</p><p className="is">There it is. One tap calls.</p>
      <label htmlFor="fix" className="fix-go"><span className="was">Tap to put it right</span><span className="is">Show the old one</span></label><small>Made-up business</small></div>
    <p className="sr"><span className="was">A phone with an old website. The menu is open and covers the phone number.</span><span className="is">The same business with a new website. The phone number is one large button.</span></p>
    <label htmlFor="fix" className="dev" aria-hidden><span className="scr">
      <i className="bar">bumblebrook-plumbing.example</i>
      <span className="old"><b className="o-top">Bumblebrook Plumbing</b><span className="o-nav">MENU &#9660;<span className="o-menu">{['Home', 'About Us', 'Our Services', 'Photo Gallery', 'Coupons', 'Links'].map((x) => <i key={x}>{x}</i>)}</span></span>
        <span className="o-call">For fast service call us today at<b>(555) 010-0142</b></span>
        <span className="o-text">Welcome to our web site!! We are a full service plumbing company serving the area for all of your plumbing needs. Please use a computer with a screen of 1024 x 768 to view this page.</span><span className="o-upd">You are visitor number 004127. Last updated: 03/12/2014</span></span>
      <span className="new"><span className="n-in"><b className="n-top">Bumblebrook<br />Plumbing</b><span className="n-line">Leaks, drains and water heaters.</span>
        <span className="n-call"><svg viewBox="0 0 24 24"><path d="M6.500 3.500h3l1.500 4.500-2 1.500a12 12 0 0 0 5.500 5.500l1.500-2 4.500 1.500v3a2 2 0 0 1-2 2A16 16 0 0 1 4.500 5.500a2 2 0 0 1 2-2Z" /></svg><span><small>Call now</small>(555) 010-0142</span></span>
        <span className="n-open">Open today until 6 PM</span>
        <span className="n-list">{['A leak', 'A blocked drain', 'No hot water', 'Something else'].map((x) => <i key={x}>{x}</i>)}</span></span></span>
      <span className="edge" /></span></label>
  </div>
);

/**
 * The address, an email, and two optional lines. src/site/review.ts sends them and shows the review in its place; without JavaScript it gives way to an email.
 * The template holds what the script fills in, drawn here so the button at its end is the same as everywhere.
 */
const Form = () => (
  <>
    <noscript><style>{'#send form{display:none}'}</style><p><a className="cta" href={`mailto:${EMAIL}?subject=${encodeURIComponent('Please review my website')}`}>Send it as an email<Arrow /></a></p><small>Write the address of your website into it. {EMAIL}</small></noscript>
    <form data-slot="gerz.review" aria-label="Free website review">
      <input data-field="site" type="text" inputMode="url" autoComplete="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="next" aria-label="The address of your website" placeholder="Your website, such as yourbusiness.com" required maxLength={600} />
      <p className="slip" role="alert" hidden />
      <input data-field="email" type="email" autoComplete="email" enterKeyHint="next" aria-label="Your email, for a copy of the review" placeholder="Your email, for a copy" required maxLength={254} />
      <input data-field="name" type="text" autoComplete="name" enterKeyHint="next" aria-label="Your name. Optional" placeholder="Your name (optional)" maxLength={100} />
      <input data-field="business" type="text" autoComplete="off" enterKeyHint="send" aria-label="What does your business do? Optional" placeholder="What your business does (optional)" maxLength={300} />
      <input data-field="website" className="trap" tabIndex={-1} autoComplete="off" aria-hidden name="more" />
      <button className="cta" type="submit"><span>Get my <Free /> review</span><Arrow /></button>
      <small>Our server opens your page once, like a visitor. No password, nothing to install.</small>
    </form>
    <template id="rv-tpl">
      <div className="rv">
        <div className="rv-wait"><p className="rv-head">Looking at <b className="rv-site" /></p><ol className="rv-steps">{STAGES.map(([k, t]) => <li key={k} data-s={k}>{t}</li>)}</ol><p className="rv-soft">This takes about half a minute.</p></div>
        <div className="rv-report" hidden>
          <h2 tabIndex={-1}>Your review of <span className="rv-site" /></h2><p className="rv-sent" />
          {LISTS.map(([k, t]) => <section key={k} data-k={k}><h3>{t}</h3><ul /></section>)}
          <div className="rv-end"><p><b>{END.ask}</b> <span className="rv-line">{END.line}</span></p><Go to="/build#start"><Book /></Go></div>
        </div>
      </div>
    </template>
  </>
);

/** The free review: the page that promises it, the form, and room for the lists. */
export const REVIEW: Page = {
  path: '/review', name: 'Free website review', kind: 'offer', color: '#a8432f', published: DAY, changed: DAY, css,
  title: "Free website review: what's wrong and what we'd fix",
  description: "Type your website and see in about half a minute what's wrong on phones, in speed and on Google, what we'd fix, and get a free mock-up within 24 hours.",
  image: '/shots/share-review-2.jpg', imageAlt: 'A free website review: phone, speed, Google and contact, with what we would fix',
  tap: "See what's wrong, what we'd fix and what we'd make better. Then a free mock-up within 24 hours.",
  teaser: "What's wrong with your site, in a minute", h1: 'Send us your website. Get a free review in a minute.',
  // Safari would turn the drawn phone number into a real link.
  preload: '<meta name="format-detection" content="telephone=no" />',
  lead: <p><Free>FREE</Free>. In about half a minute you see what's wrong on phones, in speed and on Google, what we'd fix, and what we'd make better. You get it by email too.</p>,
  form: '#send', ask: <Form />, side: <Fix />, sideKind: 'fix', endAct: <span>Get my <Free /> review</span>,
  body: <>
    <Part h="What we check" id="check">
      <Ask q="Does it work on a phone?"><p>Whether the page is made for a phone screen, or shows a shrunken desktop page, and whether people can zoom.</p></Ask>
      <Ask q="Is it quick?"><p>How long your server takes to answer, how heavy the page and its first pictures are, what has to load before anything shows, and whether it is secure (HTTPS).</p></Ask>
      <Ask q="Can Google find it?"><p>The title and description people see in search, the headings, the business details Google reads directly, and a link to your Google Business Profile.</p></Ask>
      <Ask q="Can people reach you?"><p>Whether a tap on your phone number calls, and whether there is an email, a form or a way to book.</p></Ask>
      <Ask q="Can everybody use it?"><p>Descriptions on pictures for people who can't see them, the page's language, and text that is too light or too small.</p></Ask>
      <Ask q="Does it look cared for?"><p>An old year in the footer, and links on the first page that lead nowhere.</p></Ask>
    </Part>
    <Part h="What happens next" id="next">
      <ol className="how">
        <li><b>Our server opens your page once.</b> Like any visitor, without a password, and only the first page.</li>
        <li><b>You see the review here.</b> Three short lists in plain words: what's wrong, what we'd fix, what we'd make better. A copy goes to your email, once.</li>
        <li><b>We make a mock-up within 24 hours.</b> How your first screen could look. A person makes it, not a program. Free, no strings.</li>
        <li><b>You decide.</b> Do it yourself, give the list to whoever looks after your site, or ask us. You keep it either way.</li>
      </ol>
    </Part>
    <Part h="Good to know" id="know">
      <Points list={[
        ['A first look, not an audit.', "The program only reports what it measured. It doesn't guess, and if your site is fine, it says so."],
        ['Your email gets the review, once.', "No newsletter, no list, no tracking in the email. We write again only about your mock-up."],
        ['No password, ever.', "We only look at what everybody can see. If somebody asks for your password to check your website, don't send it."],
        ['No website yet?', <>Then there is nothing to review. <a href="/#start">Tell us your idea</a> instead.</>],
      ]} />
    </Part>
    <Part h="If you want us to do it" id="do">
      <p>A new website from us starts at {WEB}, paid once, and it belongs to you. <a href="/prices">See what is in it</a>. You get one fixed price before we start. If a small repair is enough, we say so.</p>
      <p>Not sure if your site is really yours? <a href="/yours">Nine questions</a> tell you. If it is on Wix or Squarespace, read <a href="/leave-wix">what comes along when you leave</a>.</p>
    </Part>
  </>,
  end: 'Send us your website.', endLine: "In about half a minute you see what's wrong and what we'd fix. Then a mock-up within 24 hours, free.",
  next: ['/yours', '/prices', '/leave-wix'],
};
