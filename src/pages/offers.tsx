import type { Page } from './types';
import { ADDRESS, APPLE, dollars, GOOGLE, HOSTING, NO_CREDIT, PACKAGES, RUNS, SEO_ONCE } from '../site/pricing';
import { VERO } from '../site/numbers';
import { Ask, Facts, Go, Out, Part, Phone, Points, Price, Show, Table, Window } from './parts';

const DAY = '2026-12-16', [SITE, BRAIN, APP] = PACKAGES, WEB = dollars(SITE.from), BOOK = dollars(RUNS.from), PHONE_APP = dollars(APP.from);
const items = (l: { text: string }[]) => <ul className="ticks">{l.map((x) => <li key={x.text}>{x.text}</li>)}</ul>;
/** The same small print as under the prices on the home page. */
const Small = ({ a }: { a?: typeof SITE }) => <p className="fine">After launch you can run it without me, and then you only pay the companies it runs on. If you would rather not look after it, I can, {a ? `for ${dollars(a.care)}` : `from ${dollars(SITE.care)}`} a month. That is optional, and you can stop any month. Every price includes a small gerz.dev line at the bottom of your site; leaving it out is {dollars(NO_CREDIT)} a month.</p>;
const How = () => <ol className="how"><li><b>Tell me what you need.</b> A sentence is enough. I answer within 24 hours.</li><li><b>We talk.</b> The first call is free. You get one fixed price before I start.</li><li><b>I build it.</b> You pay half to start. You see it grow and tell me what to change.</li><li><b>It goes live.</b> You pay the other half at launch, and everything is yours.</li></ol>;

export const PHOTOGRAPHERS: Page = {
  path: '/photographers', name: 'Websites for photographers', kind: 'offer', color: '#5f6e43', project: 'vero', published: DAY, changed: DAY, about: ['Vero Photography', 'https://vero.photography'],
  title: 'Photographer website with contracts, payments and galleries',
  description: `I built Vero Photography's website: galleries, contracts signed online, card payments and photo delivery in one place. What it does, and what yours costs.`,
  image: '/shots/share-photographers-2.jpg', imageAlt: "Vero Photography's website: photos, contracts and payments in one place",
  tap: "My wife's photography business runs on it. See what it does all day, and what yours would cost.",
  teaser: 'Photos, contracts and payments in one place', h1: "A photographer's website that handles contracts, payments and galleries.",
  lead: <p>I built this one for Vero Photography, my wife's wedding and portrait business. Here is what it does all day, what yours would cost, and when you don't need me.</p>,
  actions: <><Go>Ask about yours</Go><a className="plain" href="https://vero.photography">See vero.photography</a></>, sideKind: 'win',
  side: <><Window host="vero.photography" src="/play/vcam-p.webp" first alt="The home page of Vero Photography: one wedding photo fills the window" /><Phone src="/play/va-portal.webp" first alt="The private page of a couple on a phone, with the next step and the balance. Made-up client" /></>,
  body: <>
    <Facts list={[[VERO.photos, 'photos in five galleries'], [VERO.contracts, 'contracts signed online'], [VERO.galleries, 'galleries delivered'], [VERO.updates, 'code updates since April 2025']]} />
    <Part h="What she needed">
      <p>Two things that usually come from separate places. A site beautiful enough to sell her photographs, and a way to run the work that follows once somebody says yes.</p>
      <p>Now the request, the contract, the payment and the gallery belong to the same booking. Clients see one look from the first visit to the last photo, and she doesn't type the same details twice.</p>
    </Part>
    <Show k="win" note="The home page opens inside a photo. Scroll, and you were looking through her camera."><Window host="vero.photography" src="/shots/vero-photography-camera.webp" alt="The home page after scrolling: the photo turns out to be on the screen of a camera, under the words Wedding and Portrait Photographer" /></Show>
    <Part h="What visitors see">
      <Points list={[
        ['Photos first.', 'Five galleries in neat rows, nothing cropped. Every screen gets the size it needs, so it stays quick on a phone.'],
        ['A request, not a riddle.', 'The form asks for the session, the date and the place, and says what it takes to reserve the day: a signed contract and a retainer.'],
        ['Something Google can read.', 'Every public photo has its own page, title and description.'],
      ]} />
    </Part>
    <Show k="mix" note="What a couple sees: one clear next step, then their photos. The clients and amounts are made up."><Window host="vero.photography" src="/play/vw-portal.webp" alt="The client portal: contract signed, retainer received, event, balance, photos" /><Phone src="/play/va-contract.webp" alt="A wedding contract on a phone, ready to read and sign" /></Show>
    <Part h="What clients get">
      <Points list={[
        ['A client portal.', 'One private page each. It shows where they are: contract, retainer, event, balance, photos.'],
        ['A contract on the screen.', 'It fills itself in from the booking. They sign with a finger, and both sides get the PDF with a record of who signed and when.'],
        ['Payments.', 'By card through Stripe, or another way that she records by hand.'],
        ['Their photos, on the same page.', 'They mark favorites, download everything, and share a separate link with family. Nothing shows until she sends it.'],
      ]} />
    </Part>
    <Show k="wins" note="What she sees: every message in one inbox, and the bookings that need her first. Made-up clients."><Window host="vero.photography" src="/play/vw-inbox.webp" alt="One inbox for email, Instagram and the contact form, with a summary of the conversation" /><Window host="vero.photography" src="/play/vw-clients.webp" alt="All bookings in one list, with contract, deposit and balance for each" /></Show>
    <Part h="What she gets">
      <p>Email, Instagram and the contact form arrive in one inbox. An assistant sums up each conversation, says what is still missing and drafts a reply. She edits it and sends it. Nothing goes out without her.</p>
      <p>New photos go into a Google Drive folder, the way she already worked. The site picks them up, and she decides which ones go public.</p>
    </Part>
    <Part h="HoneyBook, or your own?" id="compare">
      <p>If contracts, invoices and photo delivery are all you need, take HoneyBook or something like it. It is ready today, it has galleries with a print store now, and you don't need me. Your own site makes sense when the website should be part of it too, in your look, and when you want to own the whole thing.</p>
      <Table head={['', 'HoneyBook', 'Your own site']} rows={[
        ['Price', '$36, $59 or $129 a month, paid monthly', `From ${BOOK} once`],
        ['Three years', '$1,296 to $4,644', `From ${BOOK}, plus hosting and your web address`],
        ['Your website', 'Comes from somewhere else', 'Part of it'],
        ['Galleries', 'Part of it. Unlimited storage from the $59 plan', 'Part of it. You pay for the storage you use'],
        ['Card fees', 'Yes', 'Yes. Stripe takes 2.9% and 30 cents'],
        ['If you leave', 'Your account ends with the plan', 'Nothing to leave: site, code and accounts are yours'],
      ]} note={<>Prices from HoneyBook (<Out to="https://www.honeybook.com/pricing">plans</Out>, <Out to="https://www.honeybook.com/blog/the-new-honeybook-for-photographers-is-here">galleries</Out>) and <Out to="https://stripe.com/pricing">stripe.com</Out>, December 2026. They change, so look again before you decide.</>} />
    </Part>
    <Part h="What yours would cost">
      <Price from={BOOK} name={RUNS.name}>{items(RUNS.features)}</Price>
      <p>To be fair: Vero's site grew over more than 800 updates. {BOOK} is where yours starts, not the price of everything on this page. You tell me what you need first, and you get one fixed price for that before I begin.</p>
      <p>Only need the public part, with galleries and a form? That is <a href="/prices">a website from {WEB}</a>.</p>
      <Small a={RUNS} />
    </Part>
  </>,
  start: 'A website for my photography business',
  end: 'How do you book clients today?', next: ['/prices', '/booking', '/yours'],
};

export const PRICES: Page = {
  path: '/prices', name: 'Prices', kind: 'offer', color: '#ffb938', on: '#191204', published: DAY, changed: DAY,
  title: `What a small business website costs: from ${WEB}, paid once`,
  description: `A website from ${WEB}, one with booking and payments from ${BOOK}, an app from ${PHONE_APP}. What you get, what others charge, and what you pay each year after.`,
  image: '/shots/share-prices-2.jpg', imageAlt: `Three prices: ${WEB}, ${BOOK} and ${PHONE_APP}`,
  tap: 'What you get for it, what others charge, and what you pay each year after.',
  teaser: 'What you get, and what it costs each year', h1: `A small business website from ${WEB}, paid once.`,
  lead: <p>One fixed price before I start, half to begin and half at launch. Here is what is in it, when it isn't enough, and what you will pay other companies each year.</p>,
  actions: <Go>Ask for your price</Go>, sideKind: 'prices',
  side: <ul className="tags">{([[SITE.from, 'A website', '#6f7f4e', '#fff', 3], [RUNS.from, 'With booking, payments or search', '#3a3580', '#fff', 4], [APP.from, 'An app and everything around it', '#f39a1d', '#10131c', 5]] as const).map(([n, t, c, on, w]) => <li key={t} style={{ background: c, color: on, flexGrow: w }}><span>from</span><b>{dollars(n)}</b><em>{t}</em></li>)}</ul>,
  body: <>
    <Part h="What you get">
      <Price from={WEB} name={SITE.name}><p>{SITE.line}</p>{items(SITE.features)}</Price>
      <Price from={BOOK} name="A website that does more"><p>{BRAIN.line} Or it runs your bookings, contracts and payments. The price starts at the same place.</p>{items([BRAIN.features[0], BRAIN.features[2], BRAIN.features[4], ...RUNS.features.slice(0, 4)])}</Price>
      <Price from={PHONE_APP} name={APP.name}><p>{APP.line}</p>{items(APP.features)}</Price>
    </Part>
    <Show k="mix" note="The public side of Vero Photography, a website I designed and built."><Window host="vero.photography" src="/play/vw-gallery.webp" alt="A gallery of portraits on Vero Photography" /><Phone src="/play/va-gallery.webp" alt="The galleries of Vero Photography on a phone" /></Show>
    <Part h={`When ${WEB} is enough`}>
      <p>When people should find you, see what you do, and write or call. A page for each thing you offer, your photos, your hours, and a form that lands in your inbox. For many small businesses that is all a website has to do.</p>
      <p><b>It isn't enough when</b> people should book, sign or pay on the site, sign in to something of their own, or search through a lot of items. That starts at {BOOK}. Read <a href="/booking">when your own booking site makes sense</a>, or <a href="/examples/salon">try one that I made up</a>.</p>
    </Part>
    <Part h="What others charge" id="compare">
      <p>Ask three people what a small business website costs and you get three very different numbers. They are selling different things.</p>
      <Table head={['', 'To build it', 'What you get for it']} rows={[
        ['You, with a website builder', 'Your own time', `You start from a template and fill it in. Squarespace is $19 a month paid yearly, or $25 paid monthly, for as long as the site is up`],
        ['A freelancer', '$500 to $5,000 and more', 'One person. Ask what is included, and who owns it'],
        ['An agency', '$5,000 to $15,000 and more', 'A team, with people for design, code and the project itself'],
        ['Me', `From ${WEB}, or from ${BOOK} with booking and payments`, 'One person who designs and builds it, at a fixed price. It is yours'],
      ]} note={<>Freelancers and agencies: <Out to="https://wpengine.com/blog/how-much-does-a-small-business-website-cost-in-2026/">WP Engine</Out>, a hosting company. Builder: <Out to="https://www.squarespace.com/pricing">Squarespace</Out>. Both looked up in December 2026.</>} />
      <p>If you have more time than money and like doing it yourself, a builder is a good start. If you want it done, compare what is in the price, not only the number.</p>
    </Part>
    <Part h="What moves the price">
      <Points list={[
        ['How many pages.', 'On a simple site, this matters most.'],
        ['Words and pictures.', 'Do you have texts, photos and a logo, or should I help with those?'],
        ['Rules around booking.', 'Who can book what, with whom, and what happens when they cancel. The rules are more work than the calendar.'],
        ['Payments and sign-ins.', 'Both need setup, testing and safety.'],
        ['Who changes things later.', 'If you want to edit it yourself, it needs a place to do that.'],
        ['Other tools.', 'A calendar, a mailing list, a till. Each connection is extra work.'],
      ]} />
      <p>You don't have to know any of this before you write. These are the things I will ask about.</p>
    </Part>
    <Part h="What you pay others" id="yearly">
      <p>A website runs on other companies' services, and they charge you directly. Ask every designer for this list.</p>
      <Table head={['', 'What it costs', 'Who needs it']} rows={[
        ['Web address (.com)', `About ${dollars(ADDRESS)} a year`, 'Everybody'],
        ['Hosting', `Depends on the site. As a guide: ${dollars(HOSTING)} a month at Vercel, where my own sites run`, 'Everybody'],
        ['Card payments', '2.9% and 30 cents per payment at Stripe', 'If people pay on your site'],
        ['App Store', `${dollars(APPLE)} a year`, 'Only apps'],
        ['Google Play', `${dollars(GOOGLE)}, once`, 'Only apps'],
      ]} note={<>Checked in December 2026 at <Out to="https://porkbun.com/tld/com">Porkbun</Out>, <Out to="https://vercel.com/pricing">Vercel</Out>, <Out to="https://stripe.com/pricing">Stripe</Out>, <Out to="https://developer.apple.com/programs/whats-included/">Apple</Out> and <Out to="https://support.google.com/googleplay/android-developer/answer/6112435?hl=en">Google</Out>. Before we start, you get this list for your own project.</>} />
    </Part>
    <Part h="How paying works" id="pay"><How /><Small /></Part>
    <Part h="Questions people ask">
      <Ask q="Can I get a website for under $500?"><p>Yes. A website starts at {WEB}. You hear the fixed price before I start, and it doesn't change unless you change the plan.</p></Ask>
      <Ask q="Do I have to pay every month?"><p>Not to me. You pay once. After that there is your web address and hosting, which you pay to those companies directly.</p></Ask>
      <Ask q="Who owns the website?"><p>You do: the site, the code and the accounts. Here is <a href="/yours">what to check with any designer</a>, me included.</p></Ask>
      <Ask q="How long does it take?"><p>That depends on what it has to do, so I won't give you a number that sounds good. I work it out for your project before I name a date.</p></Ask>
      <Ask q="Will people find it on Google?"><p>The basics are in every price: titles, a sitemap, redirects and Search Console in your name. If you want more, here is <a href="/seo">what I do beyond that, and what nobody can promise</a>.</p></Ask>
      <Ask q="Who does the work?"><p>I do. You talk to the person who designs it and builds it.</p></Ask>
    </Part>
  </>,
  start: 'A website for my business',
  end: 'What should yours do?', next: ['/yours', '/booking', '/photographers'],
};

const CHECKS: [string, string, string][] = [
  ['Is the web address, the domain, registered in my name?', 'Whoever holds the account holds the address. It should be your name, your email and your card.', 'Yes. It is registered to you.'],
  ['Can I sign in to the hosting myself?', 'If only the designer can, you depend on them for everything, also for leaving.', 'Yes, the account is yours. If you choose my monthly care, hosting is part of it and runs in my account. When you stop, I move it to yours.'],
  ['Do I get the code, and does the contract say so?', 'Paying for a website doesn\'t make its code yours by itself. In the US, copyright only changes hands in writing.', 'Yes. The code is part of what you pay for.'],
  ['Can another developer take over?', 'Ask what it is built with, and whether others work with that too.', 'Yes. I use common tools such as React, and you have the code.'],
  ['What happens if I stop the monthly plan?', 'Some plans include the website itself. When you stop, it is gone.', 'Your site keeps running. I move it to a hosting account in your name, and from then on you pay that company directly.'],
  ['Is it one price, or does the clock run?', 'Ask what would make it more expensive, and who decides that.', 'One fixed price before I start. It only changes if you change the plan.'],
  ['What will I pay each year, and to whom?', 'Get the list before you sign: address, hosting, email, card fees.', 'You get the list first. Here is what is usually on it: see the prices page.'],
  ['Whose account do card payments go to?', 'It should be your own account, so the money never passes through someone else.', 'Yours. I connect it, and the money goes to you.'],
  ['Is there a line with the designer\'s name on my site?', 'Many put one in the footer. Ask whether it can go, and what that costs.', `Yes, a small gerz.dev line. Leaving it out is ${dollars(NO_CREDIT)} a month.`],
];
export const YOURS: Page = {
  path: '/yours', name: 'Who owns your website?', kind: 'offer', color: '#131828', published: DAY, changed: DAY,
  title: 'Who owns your website and domain? Check before you pay',
  description: 'Nine questions to ask a web designer before you pay: who owns the domain, the code and the hosting, and what happens when you cancel. With my own answers.',
  image: '/shots/share-yours-2.jpg', imageAlt: 'A checklist: who owns the address, the design, the code and the accounts of your website?',
  tap: 'Nine questions to ask before you pay anyone. My own answers are there too.',
  teaser: 'Nine questions before you pay anyone', h1: 'Who owns your website? Check before you pay.',
  lead: <p>You can pay for a website and still not own it. These nine questions tell you where you stand. Ask them to anyone you want to hire, me included.</p>,
  actions: <a className="cta" href="#list">Go to the list<svg viewBox="0 0 24 24" aria-hidden><path d="M12 4v15M6 13l6 6 6-6" /></svg></a>, sideKind: 'list',
  side: <div className="own" aria-hidden><p>Yours</p><ul>{['The address', 'The design', 'The code', 'The accounts'].map((x) => <li key={x}>{x}</li>)}</ul></div>,
  body: <>
    <Part h="The short answer">
      <p>A website is four things: <b>the address</b> people type in, also called the domain, <b>the hosting</b> it runs on, <b>the code and design</b>, and <b>your words and pictures</b>. Each can belong to someone else. You own your website when all four are in your name, or written down as yours.</p>
      <p>The web address matters most. A lost site can be built again. A lost address takes your email, your links and your place on Google with it.</p>
    </Part>
    <section className="checks" id="list"><header><h2>Nine questions to ask</h2><p>Tick what the person you're talking to can answer with a clear yes or a clear number. Nothing you tick is saved or sent.</p></header>
      <ol>{CHECKS.map(([q, why, me], i) => <li key={q}><input type="checkbox" id={`c${i}`} /><label htmlFor={`c${i}`}>{q}</label><p>{why}</p><p className="mine"><b>My answer</b> {me}</p></li>)}</ol>
      <p className="score" aria-hidden><b /> of 9 answered</p>
    </section>
    <Part h="Can I cancel and keep the site?">
      <p><b>With me, yes.</b> You pay once for the site, and it is yours. The monthly care is optional, and when you stop it, I move the site to a hosting account in your name.</p>
      <p><b>With anyone else, read the plan.</b> If you pay a low monthly price for "a website", you may be renting it. Ask for one sentence in writing: what exactly do I keep on the day I cancel?</p>
      <p><b>With a website builder,</b> your words, your pictures and usually your address can come with you. The site itself is made for their system. Here is <a href="/leave-wix">what you can take from Wix and Squarespace</a>.</p>
    </Part>
    <Part h="My designer is gone. What now?">
      <p>Find the domain first, then the hosting, then the files. In that order, because only the first one can be lost for good. Here is <a href="/designer-gone">what to do, step by step</a>, with an email you can send your designer.</p>
    </Part>
    <Part h="Where this comes from">
      <p>I build websites and apps, so I have an interest here. That is why my own answers are in the list. The rule about copyright is in <Out to="https://www.copyright.gov/title17/92chap2.html#204">section 204 of the US copyright law</Out>. This is practical advice from a developer, not legal advice.</p>
      <p>Want to know what you would pay? Here are <a href="/prices">my prices, and what you pay others each year</a>.</p>
    </Part>
  </>,
  start: 'A website that really belongs to me',
  end: 'Not sure what you own? Ask me.', next: ['/prices', '/photographers', '/booking'],
};

export const BOOKING: Page = {
  path: '/booking', name: 'Booking websites', kind: 'offer', color: '#1d6b52', project: 'vero', published: DAY, changed: DAY,
  title: 'Booking website with deposits: your own, or Booksy or Square?',
  description: `When an app like Booksy, Vagaro or Square is enough, when your own booking website pays off, and what each costs over three years. Mine start at ${BOOK}.`,
  image: '/shots/share-booking-2.jpg', imageAlt: 'The booking of an example salon on two phones: the first screen, and choosing a day',
  tap: 'When an app like Booksy or Square is enough, when your own site pays off, and what each costs over three years.',
  teaser: 'Or is an app like Booksy enough?', h1: 'Your own booking website, or an app like Booksy?',
  lead: <p>Often the app is enough, and I'd rather tell you now than after you've paid me. Here is how to decide, with the prices next to each other.</p>,
  actions: <><Go>Tell me how you book</Go><a className="plain" href="/examples/salon">Try a booking site</a></>, sideKind: 'win',
  side: <><Window host="vero.photography" src="/play/vw-booking.webp" first alt="One booking in the admin I built for Vero Photography: contract signed, retainer paid. Made-up client" /><Phone src="/play/va-contact.webp" first alt="The booking request form on a phone" /></>,
  body: <>
    <Part h="The short answer">
      <p><b>Take an app</b> if you work alone or in a small team, people book fixed services by the hour, and you are happy to look like everyone else on it. It runs today.</p>
      <p><b>Get your own site</b> if a booking is more than a time: a deposit, a contract, questions to answer first, several steps, a private page for the client. Or if your website and your bookings should finally be one thing.</p>
    </Part>
    <Part h="What it costs over three years" id="cost">
      <Table head={['', 'Each month', 'Three years', 'Good to know']} rows={[
        ['Square Appointments, Free', '$0', '$0', 'Online payments cost 3.3% and 30 cents. Fees for no-shows need the $49 plan'],
        ['Booksy', '$34.99, and $20 for each extra person', '$1,260 for one person', 'New clients through its Boost cost 30% of the first visit, once, up to $100'],
        ['Vagaro', '$23.99 for six months, then $30', '$1,044 for one calendar', 'Can drop to $0 if you take enough payments through it. Its website is $20 a month more'],
        ['Your own site', `Hosting, about ${dollars(HOSTING)} as a guide`, `From about ${dollars(RUNS.from + 36 * HOSTING + 3 * ADDRESS)}: ${BOOK} once, ${dollars(36 * HOSTING)} hosting, ${dollars(3 * ADDRESS)} for the address`, 'Online payments cost 2.9% and 30 cents at Stripe'],
      ]} note={<>List prices without tax, December 2026: <Out to="https://squareup.com/us/en/appointments/pricing">Square</Out>, <Out to="https://biz.booksy.com/en-us/pricing">Booksy</Out>, <Out to="https://www.vagaro.com/pro/pricing">Vagaro</Out>, <Out to="https://vercel.com/pricing">Vercel</Out>, <Out to="https://stripe.com/pricing">Stripe</Out>. They change, so look again before you decide.</>} />
      <p>So your own site isn't the cheapest way to take a booking. It pays off through what the apps don't do, or when you pay for three tools that should be one.</p>
    </Part>
    <Part h="Deposits and no-shows" id="deposits">
      <p>A deposit is the plainest answer to people who book and don't come. It holds the time, and it comes off the bill. On your own site you make the rule, and the site keeps to it.</p>
      <Points list={[
        ['How much, and for what.', 'The same for everything, or more for the long appointments. It can also be the first part of a bigger sum, as with a wedding.'],
        ['Until when they can cancel.', 'Say it before they pay, in one sentence. Then nobody is surprised, and you don\'t have to argue.'],
        ['Where the money goes.', 'To your own Stripe account. It doesn\'t pass through me.'],
        ['What a refund costs you.', 'Stripe keeps its fee when you give money back. On a $25 deposit that is about $1.'],
      ]} />
      <p>The apps can do this too, so a deposit alone is no reason to hire me. You can <a href="/examples/salon">go through one in a made-up salon</a>, from the first tap to the owner's list. Nothing is charged.</p>
      <p className="fine">Source: Stripe on <Out to="https://docs.stripe.com/refunds">refunds</Out>, December 2026.</p>
    </Part>
    <Show k="mix" note="Vero Photography: the steps of a booking, and the page where the couple follows them. Made-up client."><Window host="vero.photography" src="/play/vw-portal.webp" alt="A couple's private page with contract, retainer, event, balance and photos" /><Phone src="/play/va-contract.webp" alt="The contract on a phone, ready to sign" /></Show>
    <Part h="What I can build for you">
      <Price from={BOOK} name={RUNS.name}><p>{RUNS.line}</p>{items(RUNS.features)}</Price>
      <p>The pictures are from <a href="/photographers">the site I built for Vero Photography</a>. There, couples ask for a date, and she says yes. Yours can work like that, or let people pick a free time themselves. For that kind, <a href="/examples/salon">try the booking of a made-up salon</a>, then see the same day as its owner.</p>
      <Small a={RUNS} />
    </Part>
    <Part h="Five questions to decide">
      <ol className="how"><li><b>What do people book?</b> A haircut at ten is easy. A wedding, a renovation or a class with ten seats has rules.</li><li><b>When do they pay?</b> Afterwards, in advance, or a deposit?</li><li><b>What happens when they cancel?</b> This rule decides more about the work than the calendar does.</li><li><b>Where do new clients come from?</b> If the app's marketplace brings them, keep the app. A website of your own doesn't have one.</li><li><b>How many tools do you pay for now?</b> Add them up for a year, then compare.</li></ol>
    </Part>
    <Part h="You can also do both"><p>Keep the app for the calendar and put a good website in front of it, with a button that leads there. That is <a href="/prices">a website from {WEB}</a>. If you outgrow the app one day, your site stays.</p></Part>
  </>,
  start: 'Online booking for my business',
  end: 'How do people book with you today?', next: ['/photographers', '/prices', '/yours'],
};

export const APPS: Page = {
  path: '/apps', name: 'Apps for iPhone and Android', kind: 'offer', color: '#b9460f', project: 'spysocial', published: DAY, changed: DAY,
  title: `App for a small business: what it costs, from ${PHONE_APP}`,
  description: `An app for iPhone and Android from ${PHONE_APP}, built by one person. What that buys, what others paid, what the stores charge, and when a website is enough.`,
  image: '/shots/share-apps-2.jpg', imageAlt: 'Two phones with an app on them',
  tap: 'What it buys, what others paid, what the stores charge, and when a website is enough.',
  teaser: 'One app for iPhone and Android', h1: 'What a small app costs when one person builds it.',
  lead: <p>From {PHONE_APP}, for iPhone and Android together. I design it, build it, and take it through both stores. SpySocial, the game in the pictures, is one I built from the first sketch.</p>,
  actions: <><Go>Tell me your app idea</Go><a className="plain" href="/work/spysocial">How I built SpySocial</a></>, sideKind: 'phones',
  side: <><Phone src="/play/a-online.webp" first alt="SpySocial on an iPhone, looking for a public table" /><Phone src="/play/b-item.webp" first alt="SpySocial on an Android phone, opening an item" /></>,
  body: <>
    <Part h={`What ${PHONE_APP} buys`}>
      <Price from={PHONE_APP} name={APP.name}><p>{APP.line}</p>{items(APP.features)}</Price>
      <p>That is where an app starts: one clear job, done well, on both phones. SpySocial has grown through more than 5,300 updates since April 2025, so don't read this price as "SpySocial for {PHONE_APP}". Read it as the first version of yours.</p>
      <p>You hear one fixed price before I start, for exactly what we agreed. You pay half to begin and half at launch.</p>
    </Part>
    <Part h="Do you need an app at all?">
      <p>I ask this first, because a website is often cheaper, quicker, and opens without a download. An app is worth it when people use it often, when it needs the phone itself, or when it should work without a connection and send a notification.</p>
      <p>There is also a middle way. <a href="/work/what-helped">What Helped</a> is a website that can sit on the Home Screen and works offline.</p>
    </Part>
    <Show k="trio" note="SpySocial: the same room on an iPhone and on Android, and the website that belongs to it."><Phone src="/play/a-lobby.webp" alt="A room in SpySocial on an iPhone" /><Phone src="/play/b-lobby.webp" alt="The same room on an Android phone" /><Phone src="/play/a-shop.webp" alt="The shop on SpySocial's website" /></Show>
    <Part h="What the stores charge" id="fees">
      <Table head={['', 'Apple', 'Google']} rows={[
        ['Account', `${dollars(APPLE)} a year`, `${dollars(GOOGLE)}, once`],
        ['When you sell digital things in the app', '30%, or 15% in the program for small businesses', 'Google takes a share too'],
        ['When you sell real things or services', 'No share for the store. Your card company takes its fee', 'The same'],
        ['Before it goes live', 'A review of every app', 'A review. Newer personal accounts first need a test with 12 people for 14 days'],
      ]} note={<>From <Out to="https://developer.apple.com/programs/whats-included/">Apple</Out> and Google (<Out to="https://support.google.com/googleplay/android-developer/answer/6112435?hl=en">fee</Out>, <Out to="https://support.google.com/googleplay/android-developer/answer/14151465?hl=en">test</Out>), December 2026. Rules differ in some countries.</>} />
      <p>Both accounts are in your name, so the app is yours in the stores too. I handle the listing and the review.</p>
    </Part>
    <Part h="One person, or an agency?">
      <p>With me, you talk to the person who draws it and writes the code. Nothing gets lost between a salesperson, a designer and a developer, and you don't pay for all three.</p>
      <p>To compare: Clutch, a directory of agencies, asked 158 small businesses in the US what their app had cost. One in three paid $10,000 or less. Another third paid more than $50,000.</p>
      <p>The honest other side: I am one person. If you need a team that works on your app full time, or someone on duty around the clock, an agency is the better choice, and it will cost more.</p>
      <p className="fine">Source: <Out to="https://clutch.co/resources/app-development-cost-breakdown">Clutch</Out>, read in December 2026. It doesn't say when it asked.</p>
    </Part>
    <Part h="After launch">
      <p>Phones change every year, so an app needs a little care to stay in the stores. You can do that yourself, hand the code to another developer, or leave it to me.</p>
      <Small a={APP} />
    </Part>
    <Part h="How we get there"><How /></Part>
  </>,
  start: 'An app that ',
  end: 'What should your app do?', next: ['/work/spysocial', '/work/what-helped', '/prices'],
};

export const SEO: Page = {
  path: '/seo', name: 'Help with getting found', kind: 'offer', color: '#3768d4', published: DAY, changed: DAY,
  title: `SEO for a small business: ${dollars(SEO_ONCE)} once, no contract`,
  description: `SEO without a monthly contract: your Google profile and up to five pages put in order for ${dollars(SEO_ONCE)}, once. And an honest list of what nobody can promise.`,
  image: '/shots/share-seo-2.jpg', imageAlt: 'Can people find you? A search for somebody who can fix a roof',
  tap: 'Your Google profile and up to five pages put in order, once. And what nobody can promise.',
  teaser: `Once for ${dollars(SEO_ONCE)}, no contract`, h1: 'Getting found on Google, without a contract.',
  lead: <p>People call it SEO. For most small businesses it means clear pages, a correct Google profile and a fast site. That is work you can finish. You don't have to pay for it every month for years.</p>,
  actions: <Go>Ask if you need it</Go>, sideKind: 'list',
  side: <div className="found" aria-hidden><p><svg viewBox="0 0 24 24"><circle cx="10.500" cy="10.500" r="6.500" /><path d="m15.500 15.500 5 5" /></svg>who can fix my roof today</p><ul><li><b>A page that answers it</b><i /><i /></li><li><b>A profile that is right</b><i /><i /></li><li><b>A site that opens fast</b><i /><i /></li></ul></div>,
  body: <>
    <Part h="Already in every website I build">
      <p>You don't pay extra for the basics. If I build your site, it comes with them:</p>
      <Points list={[
        ['A title and a description for each page,', 'written for the person who searches.'],
        ['A sitemap,', 'so Google knows which pages there are.'],
        ['Redirects,', 'if you had a website before, so old links still lead somewhere.'],
        ['Google Search Console in your name,', 'where you can see which searches show your site.'],
      ]} />
      <p>That is part of <a href="/prices">a website from {WEB}</a>.</p>
    </Part>
    <Part h="What you can add">
      <aside className="price"><p className="cost"><small>once</small>{dollars(SEO_ONCE)}</p><div><h3>Get found</h3><p>A cleanup for a website you already have, or a head start for a new one.</p>{items([{ text: 'Your Google profile, checked and cleaned up' }, { text: 'Up to five pages rewritten' }, { text: 'A message you can send to ask customers for a review' }, { text: 'A report: before and after' }])}</div></aside>
      <aside className="price"><p className="cost"><small>a month, optional</small>$150</p><div><h3>Keep going</h3><p>About two hours of work each month. Cancel anytime.</p>{items([{ text: 'One useful page, or one improvement' }, { text: 'One post on your Google profile' }, { text: 'One page that tells you what happened' }])}</div></aside>
      <p>When there is nothing useful left to do, I'll tell you to stop the monthly part.</p>
    </Part>
    <Part h="What nobody can promise">
      <p>I can't promise you a place on Google, a number of customers, a date, or a mention in ChatGPT. Nobody can. Google says so itself: <Out to="https://developers.google.com/search/docs/fundamentals/do-i-need-seo">"No one can guarantee a #1 ranking on Google."</Out></p>
      <p>What I can promise is the work on this page, and a report you can read. Google says changes can take from hours to several months to show.</p>
    </Part>
    <Part h="What I won't do">
      <Points list={[
        ['Buy links or reviews.', 'It breaks Google\'s rules, and your business pays for it, not the person who sold them.'],
        ['Copy one page for every town.', 'Google calls that doorway abuse. One honest page about where you work is better.'],
        ['Keep your accounts.', 'The profile and Search Console belong to you. I only get access, and you can take it back.'],
      ]} />
    </Part>
    <Part h="Do you need this at all?">
      <p>Try it first. Search for what you do and your town in a private window. Are you there, and is everything correct: hours, phone number, pictures? Then you may not need me.</p>
      <p>If you aren't there, or it shows the wrong things, send me your address. I'll tell you what I would do, and whether it's worth {dollars(SEO_ONCE)}.</p>
    </Part>
  </>,
  start: 'Help people find my business on Google',
  end: 'Can people find you?', next: ['/prices', '/yours', '/booking'],
};

export const LEAVE: Page = {
  path: '/leave-wix', name: 'Leaving Wix', kind: 'offer', color: '#7b2d52', published: DAY, changed: DAY,
  title: 'Leaving Wix: keep your domain and your place on Google',
  description: 'What you can take from Wix or Squarespace, what stays behind, how to move your domain without losing email, and when staying is the better choice.',
  image: '/shots/share-leave-wix-2.jpg', imageAlt: 'A moving list: your address, your words and your photos come along, the design stays',
  tap: 'What comes along, what stays behind, and how to move your domain without losing email.',
  teaser: 'What comes along, what stays behind', h1: 'Leaving Wix without losing your address or your place on Google.',
  lead: <p>Your web address (your domain), words and pictures can come with you. The design usually can't. Here is how the move works, for Squarespace too, and when I'd tell you to stay.</p>,
  actions: <><Go>Ask about your move</Go><a className="plain" href="#stay">When to stay</a></>, sideKind: 'list',
  side: <div className="own" aria-hidden><p>Take</p><ul>{['Your address', 'Your words', 'Your photos', 'Your customers'].map((x) => <li key={x}>{x}</li>)}<li className="no">The design</li></ul></div>,
  body: <>
    <Part h="When to stay" id="stay">
      <p>Wix and Squarespace are good at what they do. Stay if one of these is you:</p>
      <Points list={[
        ['It works.', 'People find you, they write or buy, and nothing about the site is in your way.'],
        ['You change it yourself every week,', 'and you like doing that.'],
        ['You mainly want to save money.', `Squarespace starts at $19 a month, paid yearly, so $684 over three years. A website from me starts at ${WEB}. With hosting at about ${dollars(HOSTING)} a month and the address, that comes to about ${dollars(SITE.from + 36 * HOSTING + 3 * ADDRESS)}.`],
      ]} />
      <p><b>Leaving makes sense when</b> the site can't do what you need, when you pay for several tools that should be one, or when you want to own the design and the code too.</p>
    </Part>
    <Part h="What comes with you" id="export">
      <Table head={['', 'Wix', 'Squarespace']} rows={[
        ['Your web address', 'Yes', 'Yes'],
        ['Pages', 'No file for ordinary pages, so they are copied. Collections in its CMS export as a table', 'Layout pages with their texts and images, as a file made for WordPress'],
        ['Blog', 'I found no export in its help pages, so plan to copy it', 'One blog, with its posts. Drafts stay behind'],
        ['Products', 'As a table, up to 5,000 rows a file. Not digital products', 'As a table'],
        ['Design', 'Only for sites made in Studio Two, as code, and still in beta. That copy keeps using Wix for pictures, fonts and things like bookings', 'No. Style settings and your own CSS stay behind'],
      ]} note={<>From their own help pages, December 2026. Wix: <Out to="https://support.wix.com/en/article/exporting-or-embedding-your-wix-site-elsewhere">moving a site</Out>, <Out to="https://support.wix.com/en/article/exporting-your-content-from-a-collection">collections</Out>, <Out to="https://support.wix.com/en/article/wix-stores-exporting-your-product-list">products</Out>, <Out to="https://dev.wix.com/docs/studio-two/code-your-site/export-your-site/about-exporting-your-site-to-code">code</Out>. Squarespace: <Out to="https://support.squarespace.com/hc/en-us/articles/206566687-Exporting-your-site">export</Out>.</>} />
      <p>Wix says it plainly: the content you build there belongs to you. And if you are leaving, you may want a new design anyway.</p>
    </Part>
    <Part h="Your address" id="address">
      <p>You don't have to transfer your domain to leave. You can <b>point</b> it to the new site and keep paying Wix or Squarespace for the address only. Or you <b>transfer</b> it to another company. Pointing first and transferring later is the calm way.</p>
      <Points list={[
        ['There is a 60-day lock.', 'You can\'t transfer an address in the first 60 days after you bought or last transferred it. You can still point it.'],
        ['Don\'t tidy up your contact details first.', 'Changing the owner\'s details can lock the address for another 60 days.'],
        ['Give it time.', 'Wix says a transfer usually takes up to 7 days, Squarespace up to 15. Pointing can take up to 48 hours to reach everyone.'],
        ['Look after your email.', 'If your email runs on the same address, its settings have to move too. Write all of them down before you change anything, or email stops arriving.'],
      ]} />
      <p className="fine">Sources: Wix on <Out to="https://support.wix.com/en/article/transferring-your-wix-domain-away-from-wix-2477749">transferring</Out> and <Out to="https://support.wix.com/en/article/connecting-a-wix-domain-to-an-external-site">pointing</Out>, Squarespace on <Out to="https://support.squarespace.com/hc/en-us/articles/205812338-Transferring-a-domain-away-from-Squarespace">transferring</Out>.</p>
    </Part>
    <Show k="mix" note="Vero Photography, a website I designed and built. She had another website before this one."><Window host="vero.photography" src="/play/vw-gallery.webp" alt="A gallery of portraits on Vero Photography" /><Phone src="/play/va-photos.webp" alt="A couple's delivered photos on a phone" /></Show>
    <Part h="Your place on Google" id="google">
      <p>Google knows each page by its address. So the rule is simple: every old address has to lead somewhere sensible.</p>
      <Points list={[
        ['Keep the same addresses where you can.', 'If your page is at /services today, it stays at /services.'],
        ['Redirect the rest.', 'An old address that changes gets a permanent redirect to the page that replaces it. Google says these don\'t cost you ranking value, and asks you to keep them for at least a year.'],
        ['Don\'t rewrite everything on moving day.', 'Look in Search Console first: which pages bring people? Keep their words and headings close to what they were.'],
        ['Tell Google.', 'The new sitemap goes into Search Console, and you watch it for a few weeks.'],
      ]} />
      <p>Will your place stay exactly the same? Nobody can promise that. Google itself says to <Out to="https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes">expect temporary ups and downs</Out> when page addresses change, and that it can take a few weeks to settle.</p>
    </Part>
    <Part h="The move, in order">
      <ol className="how">
        <li><b>Save everything.</b> Pages, photos in full size, products and customers. Wix lets the owner export up to 50,000 contacts as a table. In Squarespace, look through your account for exports before you cancel.</li>
        <li><b>Write down every page address</b> and every setting of your web address.</li>
        <li><b>Build the new site beside the old one.</b> Nobody notices anything yet.</li>
        <li><b>Check it on a phone,</b> with the list of old addresses next to you.</li>
        <li><b>Point the address to the new site.</b> Pick a quiet day.</li>
        <li><b>Cancel last.</b> Keep the old plan until the new site and your email have run well for a few weeks.</li>
      </ol>
    </Part>
    <Part h="What it costs with me">
      <Price from={WEB} name={SITE.name}><p>{SITE.line}</p>{items(SITE.features)}</Price>
      <p>Redirects and Search Console are part of it. If people book, pay or sign in on your site today, the new one starts at {BOOK}. Tell me how many pages you have, and you get one fixed price before I start.</p>
      <p>And so that you never have to ask this question again: <a href="/yours">here is what you should own</a> at the end, whoever builds it.</p>
      <Small />
    </Part>
  </>,
  start: 'Move my website to one of my own',
  end: 'What does your site do today?', next: ['/yours', '/booking', '/prices'],
};

const LETTER: (string | string[])[] = [
  'Hi [name],', 'I need to look after my website [address] myself from now on. Please send me these by [date]:',
  ['The domain: move it to an account in my name, or send me the transfer code.', 'The hosting: which company it is, and how I get in.', 'The files of the website, and its database if it has one.', 'Owner access to my Google Business Profile, Search Console and Analytics.'],
  'Is there anything I still owe you? If so, please send me the bill with it.', 'Thank you for your work on it.',
];
export const GONE: Page = {
  path: '/designer-gone', name: 'When your designer is gone', kind: 'offer', color: '#3f5a6b', published: DAY, changed: DAY,
  title: 'Web designer disappeared? How to get your website back',
  description: 'Your web designer stopped answering? How to get your domain, hosting, files and Google profile back, in the right order, with an email you can send today.',
  image: '/shots/share-designer-gone-2.jpg', imageAlt: 'A list of what to find, in this order: the domain, the hosting, the files, the Google profile',
  tap: 'How to get your domain, files and Google profile back, in the right order. With an email you can send today.',
  teaser: 'Get your domain and your site back', h1: 'Your web designer disappeared. How to get your website back.',
  lead: <p>A website doesn't switch itself off when somebody stops answering. What usually ends it is a bill that nobody pays. So start with your domain, the address people type in, and you may not need a new website at all.</p>,
  actions: <><a className="cta" href="#steps">Go to the steps<svg viewBox="0 0 24 24" aria-hidden><path d="M12 4v15M6 13l6 6 6-6" /></svg></a><a className="plain" href="#email">The email to send</a></>, sideKind: 'list',
  side: <div className="own" aria-hidden><p>Find</p><ul>{['The domain', 'The hosting', 'The files', 'The Google profile'].map((x) => <li key={x}>{x}</li>)}</ul></div>,
  body: <>
    <Part h="What to do today" id="steps">
      <ol className="how">
        <li><b>Look up your domain.</b> Type it in at <Out to="https://lookup.icann.org/">lookup.icann.org</Out>. It shows the registrar, which is the company where it is registered, and the day it runs out. The owner's name is often hidden. That is normal.</li>
        <li><b>Search your email for that company.</b> If its bills or reminders came to you, the account is probably yours. Use "forgot password" with that address.</li>
        <li><b>Look at the date.</b> If it runs out soon and you can get in, renew it now, with your own card.</li>
        <li><b>Save what you can see.</b> Copy the texts and pictures from your site while it is up, and write down the address of every page. If it is down already, the <Out to="https://web.archive.org/">Wayback Machine</Out> may have kept a copy.</li>
        <li><b>Write to your designer once more.</b> Calmly, with a list and a date. People get sick, change jobs or forget an inbox. The email below asks for everything at once.</li>
      </ol>
    </Part>
    <Part h="The email to send" id="email">
      <blockquote className="letter">
        {LETTER.map((x, i) => typeof x === 'string' ? <p key={i}>{x}</p> : <ul key={i}>{x.map((y) => <li key={y}>{y}</li>)}</ul>)}
      </blockquote>
      <p><a href={`mailto:?subject=${encodeURIComponent('My website')}&body=${encodeURIComponent(LETTER.map((x) => typeof x === 'string' ? x : x.map((y) => `- ${y}`).join('\r\n')).join('\r\n\r\n'))}`}>Open it in your email app</a>, and fill in the parts in brackets.</p>
      <p>Keep your old invoices with it. They show that you paid.</p>
    </Part>
    <Part h="Who has the domain?" id="domain">
      <Points list={[
        ['You, but you can\'t get in.', 'Ask the registrar\'s support, not the designer. They can check who you are. Once you are in, you can move it to another company: the registrar has to let you make a transfer code yourself, or give you one within five days of asking.'],
        ['Your designer, in their own name.', 'Then the registrar sees them as the owner, and only they can hand it over. Ask in writing. If they refuse, or the domain is worth a lot to you, talk to a lawyer before you print a new address on anything.'],
        ['Nobody renewed it.', 'Be quick, it may not be lost. After a .com is deleted, there are 30 days in which the last owner can still get it back through the registrar, usually for an extra fee.'],
      ]} />
      <p className="fine">From ICANN, which makes the rules for addresses like .com: <Out to="https://www.icann.org/en/resources/compliance/complaints/transfer/auth">transfer codes</Out> and <Out to="https://www.icann.org/resources/pages/errp-2013-02-28-en">expired domains</Out>. Read in December 2026. Country addresses such as .us have their own rules.</p>
    </Part>
    <Part h="And the Google profile?" id="google">
      <p>If your designer set up your Business Profile, find it on Google Maps and ask for ownership there. Google writes to the person who has it, and they get three days to answer. If they don't, you may be able to claim it yourself. Google says that isn't always possible.</p>
      <p>Search Console is simpler. As soon as the website is in your hands, you can prove that it is yours and see its numbers again.</p>
      <p className="fine">From Google's help pages on <Out to="https://support.google.com/business/answer/4566671?hl=en">profiles</Out> and <Out to="https://support.google.com/webmasters/answer/7687615?hl=en">Search Console</Out>, December 2026.</p>
    </Part>
    <Part h="Repair it, or build it again?" id="next">
      <Table head={['What you got back', 'What that means']} rows={[
        ['Domain, hosting and files', 'Another developer can carry on. There may be nothing to rebuild'],
        ['Only the domain', 'A new site on the same address, with the words and pictures you saved. If the pages keep their addresses, people and Google still find them'],
        ['Files, but no domain', 'Keep trying for the domain first. A new one means new cards, new email addresses and starting over on Google'],
        ['Nothing', 'A new domain, this time in your name, and a new site. Tell your customers, and change the link on every profile you have'],
      ]} />
      <p>If you do change the addresses of your pages, <a href="/leave-wix#google">here is how to keep your place on Google</a>.</p>
    </Part>
    <Part h="If you want help">
      <p>Send me your address and what you still have. I'll tell you what I see from the outside, and whether I'd repair it or build it again. If you don't need me, I'll say so.</p>
      <p>A new website starts at {WEB}, at one fixed price you know before I start. The domain, the code and the accounts are in your name, so you never have to read this page again. Here is <a href="/yours">what to ask the next designer</a>, me included, and <a href="/prices">what is in the price</a>.</p>
      <p className="fine">This is practical advice from a developer, not legal advice.</p>
    </Part>
  </>,
  start: 'My web designer is gone, and my website is ',
  end: 'What do you still have?', next: ['/yours', '/leave-wix', '/prices'],
};

export const NOT_FOUND: Page = {
  path: '/404', name: 'Not found', kind: 'none', color: '#131828', published: DAY, changed: DAY, title: 'Page not found · gerz.dev', description: 'This page does not exist.', image: '', imageAlt: '', tap: '', teaser: '',
  h1: "There's nothing here. Yet.",
  lead: <p>The address may have a typo, or the page is gone. If you were hoping for something in particular, tell me. I might build it.</p>,
  actions: <><Go to="/">Go to the home page</Go><a className="plain" href="/#start">Tell me your idea</a></>,
  body: null, next: ['/prices', '/photographers', '/work/spysocial', '/apps'],
};
