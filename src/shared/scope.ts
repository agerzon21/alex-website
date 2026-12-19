import { APPLE, dollars, GOOGLE, PACKAGES, RUNS } from '../site/pricing.js';

/**
 * What fits into each package, what is extra, and what to be careful with. The proposals begin with it, the assistant reads it, and the proposal editor offers it: one place to change a number.
 * For Alex only. Never import it from src/site, src/pages or src/portal: clients see nothing but a finished proposal. This repository is public, so why a part costs what it costs stays in the private notes (docs/redesign/SCOPE.md).
 */
export type Pack = 'website' | 'brain' | 'runs' | 'app';
/** Alex hasn't decided the limits, the prices of the extra parts and the weeks yet, so the admin calls them suggested. After a yes: true. */
export const DECIDED = false;
/** A longer job takes longer: a week more for each $1,000 of extra parts. */
export const weeksFor = (pack: Pack, extra: number) => SCOPE[pack].weeks + Math.ceil(extra / 1000);
/** Pages of a website that are in the price, without the privacy page. */
export const PAGES = 6;

/** What the AI company charges for the assistant that drafts replies, as clients are told (Alex, December 17, 2026). */
export const AI_COST = 'a couple of dollars a month or less, depending on use';
export interface Extra {
  key: string; name: string; /** Inside a sentence, where the name doesn't fit. */ short?: string; price: number; /** For the client. */ detail: string; /** For Alex: what it brings along. */ trap: string;
  in: Pack[]; /** Packages that already hold one part of this kind. The second one costs extra. */ one?: Pack[]; /** What somebody else charges for it every month, once it runs. */ later?: [who: string, how: string]; /** When a client wants it, going by what they wrote. */ heard?: RegExp;
}
export const EXTRAS: Extra[] = [
  { key: 'pages', name: 'More pages', price: 50, detail: `Beyond the ${PAGES} that are in the price.`, trap: 'This is for one page. Each one needs its own words and pictures.', in: ['website', 'brain', 'runs'] },
  { key: 'texts', name: 'Texts written for you', price: 200, detail: 'We ask you questions and write the pages. You check that everything is true.', trap: 'Waiting for their answers takes longer than writing.', in: ['website', 'brain', 'runs'], heard: /\b((need|want|like) (you|help|someone|somebody)[^.]{0,30}\b(writ(e|ing)|texts?|copy|words)|write (all |our |my )?(the )?(texts?|copy|words))\b/i },
  { key: 'moved', name: 'Old posts and pages moved over', short: 'moving old posts and pages', price: 200, detail: 'Up to about 50, with their pictures.', trap: 'Look at the old site first. The redirects of their main pages are in every price.', in: ['website', 'brain', 'runs'], heard: /\b(old|existing) (blog|posts|articles)\b|\bmove (my|our|the) (blog|posts|articles)\b/i },
  { key: 'language', name: 'A second language', price: 300, detail: 'Every page in both, with a switch. Somebody on your side reads it once.', trap: 'Every later change is made twice, also in care.', in: ['website', 'brain', 'runs', 'app'], one: ['brain'], heard: /\b(bilingual|multilingual|(two|both|several|many|other|second) languages?|translat\w+|(and|in) (spanish|french|german|russian|chinese|portuguese|italian|korean|arabic))\b/i },
  { key: 'map', name: 'A map', price: 300, detail: 'People see where things are, and filter them there.', trap: 'Google bills big use. Following people in the background: no, or a price of its own.', later: ['Google Maps', 'only with big use'], in: ['brain', 'app'], one: ['brain'], heard: /\b(maps?|near (me|them|you)|nearby)\b/i },
  { key: 'chart', name: 'A chart people can play with', price: 200, detail: 'One chart that changes with what they choose.', trap: 'One chart. Each further one is the same again.', in: ['brain'], one: ['brain'], heard: /\b(charts?|graphs?|calculators?)\b/i },
  { key: 'ratings', name: 'Ratings and reviews by visitors', price: 600, detail: 'Nothing shows before you say yes to it.', trap: 'Spam and false reviews. Somebody at the client reads them every day, forever.', in: ['brain'], heard: /\b(ratings?|rate (them|it|each)|reviews? (by|from|of) (visitors|customers|users|people)|leave (a )?reviews?)\b/i },
  { key: 'contracts', name: 'Contracts signed on the screen', price: 500, detail: 'They sign with a finger, and both of you get a copy.', trap: 'They bring the text. I never write or judge a contract. In the $1,490 package it is in the price (Alex, December 17, 2026): it is built already.', in: [], heard: /\b(contracts?|waivers?)\b/i },
  { key: 'room', name: 'A private page for every client', short: 'a private page for every client', price: 600, detail: 'They sign in and see their own dates, files and messages.', trap: 'Sign-in, files and who may see what. Every booking already has a link of its own, and that is often enough. In the $1,490 package it is in the price (Alex, December 17, 2026).', in: [], heard: /\b(client (portal|area|login)|private (page|area)|(clients|customers|people|members) (can )?(sign|log) ?in)\b/i },
  { key: 'inbox', name: 'Every message in one inbox', short: 'one inbox for all messages', price: 600, detail: 'Email, Instagram, WhatsApp and the form on your site, with your answers next to their bookings.', trap: "In the $1,490 package it is in the price (Alex, December 17, 2026): mostly connecting their accounts. Instagram and WhatsApp need a yes from Meta, which takes days to weeks. Email needs a change at their mail provider.", in: [], heard: /\b(one|single|same) inbox\b|\bmessages in one place\b/i },
  { key: 'drafts', name: 'An assistant that drafts your replies', short: 'an assistant that drafts replies', price: 600, detail: `It sums up what people write and drafts an answer that sounds like you. You read it, change it and send it. The AI company charges you ${AI_COST}.`, trap: `In the $1,490 booking package it is in the price, together with the one inbox (Alex, December 18, 2026). With a website or a brain site, offer it in every call: the inbox and the assistant together are one extra, name its price in the consultation, it never stands on the site (Alex, December 17, 2026). It never sends by itself. Their own key at the AI company, which bills them ${AI_COST}, with a monthly limit.`, later: ['The AI company', AI_COST], in: ['website', 'brain', 'runs'], heard: /\b(ai assistant|assistant that)\b[^.]{0,40}\b(repl(y|ies)|drafts?|e-?mails|inbox)\b|\bdrafts? (my |our |the )?(replies|answers)\b/i },
  { key: 'visits', name: 'See what brings people in', price: 200, detail: 'A simple page with visits, and where they came from.', trap: 'Changes the privacy page. In the $1,490 package it is in the price (Alex, December 17, 2026).', in: ['website', 'brain'], heard: /\b(where (visitors|people|customers|they) come from|visitor (numbers|statistics)|analytics)\b/i },
  { key: 'classes', name: 'Classes with several places', price: 600, detail: 'People take one place in a class, until it is full.', trap: "The ready part only knows one person at a time, so this is a real change. Repeating weekly places aren't in it.", in: ['runs'], heard: /\b(classes|(an?|one|each|every|the) (?!(first|high|world|middle|working|upper|business|top)\b)([a-z]+ )?class|workshops?|courses?|group lessons?)\b/i },
  { key: 'packs', name: 'Packs and memberships', price: 500, detail: 'Ten visits paid at once, or a price every month.', trap: 'Needs a sign-in or a code, and rules for what is left over.', in: ['runs'], heard: /\b(memberships?|packs? of|pass(es)? (for|of)|subscriptions?|every month)\b/i },
  { key: 'calendar', name: 'Bookings in your Google Calendar', short: 'a connection to your Google Calendar', price: 400, detail: 'New bookings appear there, and what you block there is closed here.', trap: 'Google has to allow it for their account, and it can break on its own.', in: ['runs'], heard: /\b(google|outlook|apple|ical) ?calendar\b|\bsync/i },
  { key: 'sms', name: 'Reminders by text message', price: 300, detail: 'The phone company charges a little for each one.', trap: 'In the US the sender has to be registered first, which takes days to weeks. Email is in the price.', later: ['Text messages', 'a little for each'], in: ['runs'], heard: /\b(remind\w*|confirm\w*)[^.]{0,30}\b(sms|texts?|text messages?)\b|\bsms\b/i },
  { key: 'gifts', name: 'Gift cards', price: 400, detail: 'Bought on the site, and used with a code.', trap: 'State laws say how long they have to stay good.', in: ['runs'], heard: /\bgift (cards?|certificates?|vouchers?)\b/i },
  { key: 'import', name: 'Old bookings and clients moved over', price: 200, detail: 'From one table that your old system can save.', trap: "See the table before you promise it. Cards and passwords can't come along.", in: ['runs'], heard: /\b(move|import|transfer|bring)[^.]{0,30}\b(bookings|clients|customers|appointments)\b/i },
  { key: 'tidy', name: 'Your table put in order', price: 400, detail: 'Up to about 500 rows, with a list of what we could not decide.', trap: 'Look at 20 rows before you send the price. The state of a table decides the work, not its length.', in: ['brain'], heard: /\b(messy|all over the place|several (spreadsheets|lists|files)|different (spreadsheets|lists|files))\b/i },
  { key: 'desk', name: 'An admin for the list', price: 500, detail: 'You change every item on the site itself, on your phone.', trap: 'A table they send is cheaper. Start with that.', in: ['brain'], heard: /\b(change|edit|update|add) (it|them|items|products|the list|things)[^.]{0,20}\b(myself|ourselves)\b/i },
  { key: 'booking', name: 'Bookings with reminders', price: 500, detail: 'People pick a service and a free time, and you see the day on your phone.', trap: 'The ready part, set up and redrawn for this site.', in: ['brain'], heard: /\b(book(s|ing|ings)?|appointments?|reservations?)\b/i },
  { key: 'helper', name: 'An assistant that answers questions', price: 600, detail: 'It answers from your facts, and gives your phone number when it does not know.', trap: 'Their own key at the AI company, with a monthly limit. It can still be wrong.', later: ['The AI company', 'by use, with a limit'], in: ['brain', 'runs'], heard: /\b(chat ?bots?|ai (chat|answers)|(ai assistant|assistant that)(?![^.]{0,40}\b(repl(y|ies)|drafts?|e-?mails|inbox)\b))\b/i },
  { key: 'accounts', name: 'People can sign in', short: 'a sign-in for people', price: 600, detail: 'With a code by email. They can delete their account themselves.', trap: 'Ask first: does anybody need one? In an app it also needs a sign-in for the reviewers.', in: ['brain', 'app'], heard: /\b((user|own|an|have|need|create) accounts?|sign(ing)?[- ]?(in|up)s?|log ?ins?|(?<!google )profiles?|like instagram)\b/i },
  { key: 'pay', name: 'Payments for real things', price: 600, detail: 'For a table, a haircut or bread. By card, to your own Stripe account.', trap: "The client's own Stripe. The app stores take no share of this.", in: ['brain', 'app'], heard: /\b(pay (online|in|with|for (a|the|their))|online payments?|take payments?|deposits?|buy tickets?)\b/i },
  { key: 'digital', name: 'Premium and other digital things', short: 'selling premium or other digital things', price: 1000, detail: 'Sold through Apple and Google, as they demand.', trap: 'Tax and bank forms, refunds, "restore". Apple keeps 15 or 30%.', in: ['app'], heard: /\b(premium|subscriptions?|in[- ]app purchases?|coins|unlock)\b/i },
  { key: 'live', name: 'People together, live', short: 'anything live between people', price: 1400, detail: 'What one person does, the others see at once.', trap: 'Two phones at the same second, lost connections, and who may see what.', in: ['app'], heard: /\b(live (together|game|chat|scores?|updates?|map)|real[- ]?time|multiplayer|play together|find each other)\b/i },
  { key: 'posts', name: 'Chat, photos and comments by people', price: 1400, detail: 'With reporting and blocking, which both stores demand.', trap: 'Somebody has to read the reports every day, forever. Try to launch without it.', in: ['app'], heard: /\b(chat(s|ting)?|messag(es|ing) each other|comments?|(share|post|upload)(ing)? (their |your |our )?(photos?|pictures?|videos?)|posts|followers?|news ?feed|like instagram)\b/i },
  { key: 'push', name: 'Notifications', price: 400, detail: 'Only the ones people want, and they can turn each kind off.', trap: 'Easy to send, hard to make welcome. A reminder that the phone sets by itself is cheaper.', in: ['app'], heard: /\b(notif\w+|push messages?)\b/i },
  { key: 'offline', name: 'Changing things without a connection', price: 1200, detail: 'What was changed is sent when the phone is online again.', trap: 'Two people change the same thing. Reading offline is in the price.', in: ['app'], heard: /\b(offline|no (signal|reception|internet)|without (a )?(signal|connection|internet))\b/i },
  { key: 'admin', name: 'An admin for you', price: 1000, detail: 'You run everything from your own page.', trap: 'It is a second app. Start with a simple table.', in: ['app'], heard: /\b(admin|dashboard|back ?office)\b/i },
  { key: 'shop', name: 'A shop', price: 1000, detail: 'Things in a basket, paid by card, with shipping or pickup.', trap: 'Stock, shipping, tax and returns. For an app, the website is often the better place.', in: ['brain', 'runs', 'app'], heard: /\b((online|web) ?(shop|store)|e-?commerce|sell [^.]{0,30}online|sell (our |my |the )?(products?|things|goods|merch\w*)|merch|shopping cart)\b/i },
  { key: 'rewards', name: 'Rewards, levels and badges', price: 600, detail: 'Something that grows when people come back.', trap: 'Never finished. Better after launch, when people do come back.', in: ['app'], heard: /\b(rewards?|badges?|streaks?|loyalty|reward points)\b/i },
  { key: 'stores', name: 'Your app in the App Store and Google Play', short: 'your app in the App Store and Google Play', price: 500, detail: 'The website or app you already have, made into an app for both stores and sent in under your own developer accounts. Apple and Google decide.', trap: `Nothing new is built: what they have is made into an app for both stores (Alex, December 18, 2026, #180: charge $500 to see just how difficult this is, and price it again after the first one). Their own developer accounts: Apple bills them ${dollars(APPLE)} a year, Google ${dollars(GOOGLE)} once, and a new personal account at Google needs 12 testers for 14 days. Apple turns down an app that is only a website, so it needs something of an app: an icon, a start screen, working without a connection for what was loaded. Look at their code before the call ends.`, in: ['website', 'brain', 'runs'] },
  { key: 'ipad', name: 'Made for the iPad too', short: 'an iPad version', price: 400, detail: 'Every screen drawn for the large size.', trap: 'Apple wants pictures of its own for it.', in: ['app'], heard: /\b(ipads?|tablets?)\b/i },
];

interface Scope { /** The first version, in the words of the proposal. */ first: { text: string; detail: string }[]; /** Extra parts that are in this first version, at no charge: they stand in `first` by their own name and never cost extra here, also not from an old address. To put one more in, add its key. */ has?: string[]; /** Extra parts that the proposal names as not in it, unless they are. */ not: string[]; weeks: number; note?: string }
const AROUND = `Up to ${PAGES} pages`, MAIL = 'contact with a form that lands in your inbox';
/**
 * Parts of the $1,490 package that are extras elsewhere: every line of its card on the site (Alex, December 17, 2026), and since December 18 the assistant that drafts replies too.
 * Alex: the $490 is a basic website; the $1,490 one is that, plus one place for every message, the assistant and the whole admin. Everything else has a price here, never on the site.
 */
const RUNS_HAS = ['inbox', 'drafts', 'contracts', 'room', 'visits'];
const lines = (keys: string[]) => keys.map((k) => { const x = EXTRAS.find((y) => y.key === k)!; return { text: x.name, detail: x.detail }; });
export const SCOPE: Record<Pack, Scope> = {
  website: { weeks: 3, not: ['language', 'moved'], first: [
    { text: AROUND, detail: 'Such as home, one for each main thing you offer, about you, and contact. The privacy page comes on top.' },
    { text: 'A first screen people remember', detail: 'Made from your business and your photos, for phones first.' },
    { text: 'Galleries that load fast', detail: 'Also on a phone with a bad connection.' },
    { text: 'A form that lands in your inbox', detail: 'You answer from your usual email.' },
    { text: 'On your own address, ready for Google', detail: 'With a title and a description for every page.' },
  ] },
  brain: { weeks: 4, not: ['map', 'language', 'ratings', 'accounts', 'booking', 'desk'], first: [
    { text: 'One list, found in seconds', detail: 'Search, filters and sorting, also with a few thousand items, from one tidy table that you send us.' },
    { text: 'A page for every item', detail: 'With its picture, its facts in plain words, and a link to share.' },
    { text: 'Compare side by side', detail: 'Up to three items next to each other, with the differences easy to see.' },
    { text: `${AROUND} around it`, detail: `Such as home, about you, and ${MAIL}.` },
    { text: 'Light and dark, made for phones first', detail: 'On your own address, ready for Google.' },
  ] },
  runs: { weeks: 4, has: RUNS_HAS, not: ['classes', 'calendar', 'sms', 'gifts'], first: [
    { text: 'Clients book online', detail: 'They pick a service, a person and a free time, on their phone.' },
    { text: 'Reminders by email, sent for you', detail: 'With a calendar entry, and a link to move or cancel.' },
    { text: 'All your bookings at a glance', detail: 'You sign in on your phone and see today and the week. You can add bookings from calls, too.' },
    { text: 'Your admin on your phone, like an app', detail: 'One tap on your Home Screen opens it, full screen, with your name and your icon. On iPhone and Android, nothing to download from a store.' },
    ...lines(RUNS_HAS),
    { text: 'You change it yourself', detail: 'Services, prices, hours, days off, and the texts and pictures we agree on.' },
    { text: `${AROUND} around it`, detail: `Such as home, your services, about you, and ${MAIL}.` },
  ] },
  app: { weeks: 6, note: `With a new personal account at Google it takes two weeks more, because 12 people have to test it for 14 days. Apple costs them ${dollars(APPLE)} a year, Google ${dollars(GOOGLE)} once.`, not: ['accounts', 'posts', 'digital', 'shop', 'live', 'push', 'ipad'], first: [
    { text: 'One clear job, in up to six screens', detail: 'Everything else can wait until people use it.' },
    { text: 'On iPhone and Android', detail: 'Made for phones, in one language, light and dark.' },
    { text: 'Works with a bad connection', detail: 'What was loaded once can still be read.' },
    { text: 'You change the content in one place', detail: 'A simple table, or a part of your website.' },
    { text: 'A small website for it', detail: 'Three pages: what it does, help and privacy.' },
    { text: 'Sent to both stores', detail: 'We prepare the texts and pictures, send it in, and answer the reviewers. Apple and Google decide.' },
  ] },
};

/** When Alex leaves the price of a part out: what to say with it, and what goes for reviews. Google forbids giving anything for one. */
export const FIRST_CLIENT = "Say it's a price for first clients, only for this project, and write down what is included.", REVIEWS = 'Never tie it to a review, Google forbids that. Ask everybody for an honest review afterwards.';
/** Such a part in a proposal, in front of its details. */
export const NO_CHARGE = 'Included at no charge, for this project.';
/** Rounds of changes to the design that are in every price. */
export const ROUNDS = 2;
/** What isn't Alex's to do or to promise, whatever the package, with the answer for the phone. */
export const NOT_MINE: [what: string, say: string][] = [
  ['A place on Google', 'Nobody can honestly promise that. The basics are in every price.'],
  ['A fixed day', 'I look at what it has to do before I name a date.'],
  ['Taking photos, collecting data', 'I work with what you send me.'],
  ['Writing contracts', 'You bring the text, and I put it on the screen.'],
  ['A live connection to a till or a warehouse', "That isn't in any of these prices. I have to look at it first."],
];
/** What to say no to, or to talk about before any price. */
export const CALL: { /** In a few words, for the price list. */ what: string; /** Its demo, /demo/<slug> (src/shared/demos.ts). */ slug: string; in: Pack[]; heard: RegExp; say: string }[] = [
  { what: 'Something like Instagram, Uber or Airbnb', slug: 'like-big-apps', in: ['website', 'brain', 'runs', 'app'], heard: /\b(like|similar to|clone of|version of) (an? |the )?(instagram|facebook|tiktok|uber|airbnb|tinder|doordash|amazon|ebay|etsy|snapchat|whatsapp|youtube|netflix|spotify)\b/i, say: "Call them before you send a price. Something like the big ones is years of work by many people. Find the one thing their people need, and offer only that." },
  { what: 'Health, money, gambling, cannabis, dating, children', slug: 'strict-apps', in: ['app'], heard: /\b(dating|gambl\w*|casino|betting|cannabis|loans?|banking|crypto|medical|diagnos\w+|(for|with) (kids|children|toddlers)|track (people|my kids|employees))\b/i, say: 'Say no, or call them first. The stores have strict rules for health, money, gambling, cannabis, dating, children and following people.' },
  { what: 'Patients, loans, gambling, cannabis', slug: 'strict-sites', in: ['website', 'brain', 'runs'], heard: /\b(patients?|medical records?|hipaa|insurance claims?|loans?|gambl\w*|casino|cannabis)\b/i, say: 'Call them first. Health records, loans, gambling and cannabis come with laws of their own. A website that only shows what they offer is fine.' },
  { what: 'A marketplace', slug: 'marketplace', in: ['brain', 'runs'], heard: /\b(marketplace|(vendors|sellers|hosts) (can|could|who|list|get)|pay ?outs?)\b/i, say: 'Call them first. A marketplace pays out money to others, and that is a business of its own, not a part.' },
  { what: 'Booking, paying or signing in', slug: 'website-plus', in: ['website'], heard: /\b(book(ing|ings)?|appointments?|reservations?|order online|pay online|online (payments?|orders?)|(sign|log) ?in)\b/i, say: `They also mention booking, paying or signing in. That isn't an extra part of this one, it is ${dollars(RUNS.from)} and up.` },
];

const PACK: [string, Pack][] = [[PACKAGES[0].name, 'website'], [PACKAGES[1].name, 'brain'], [RUNS.name, 'runs'], [PACKAGES[2].name, 'app']];
export const packOf = (name: string) => PACK.find(([n]) => n === name)?.[1];
/** Extra parts that are in the first version of this package. */
export const hasIn = (pack: Pack) => SCOPE[pack].has ?? [];
export const extrasOf = (pack: Pack) => EXTRAS.filter((x) => x.in.includes(pack) && !hasIn(pack).includes(x.key));
/** The parts that were chosen, as lines of a proposal. One of those marked `one` is in the price: the dearest, so the client gets the better deal. `pages`: how many they named. */
export function linesOf(pack: Pack, keys: string[], pages = 0): { items: { text: string; detail: string; price: number }[]; free: Extra | undefined; paid: Extra[]; more: number; sum: number } {
  const more = pack === 'app' ? 0 : Math.max(0, pages - PAGES), all = extrasOf(pack).filter((x) => (x.key === 'pages' ? more > 0 : keys.includes(x.key)));
  const free = all.filter((x) => x.one?.includes(pack)).sort((a, b) => b.price - a.price)[0], paid = all.filter((x) => x !== free).map((x) => (x.key === 'pages' ? { ...x, price: x.price * more, name: `${more} more ${more === 1 ? 'page' : 'pages'}`, trap: `They named ${pages}. ${dollars(x.price)} each.` } : x));
  return { free, paid, more, sum: paid.reduce((t, x) => t + x.price, 0), items: [...(free ? [free] : []), ...paid].map((x) => ({ text: x.name, detail: x.detail, price: x === free ? 0 : x.price })) };
}
/** What the proposal says isn't in it, without the parts that are. */
export const notIn = (pack: Pack, keys: string[]) => { const l = SCOPE[pack].not.filter((k) => !keys.includes(k) && !hasIn(pack).includes(k)).map((k) => { const x = EXTRAS.find((y) => y.key === k)!; return x.short ?? x.name[0].toLowerCase() + x.name.slice(1); }); return l.length ? [`Not in this version: ${l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l.at(-1)}` : l[0]}. We can add any of it, and you see the price first.`] : []; };
/** Which extra parts stand in a proposal, by their names. */
const PAGE = /^(\d+) more pages?$/;
export const keysIn = (items: { text: string }[]) => EXTRAS.filter((x) => items.some((i) => i.text.trim() === x.name || (x.key === 'pages' && PAGE.test(i.text.trim())))).map((x) => x.key);
/** Whether this price is still ours and not Alex's. */
export const isSuggested = (i: { text: string; price: number }) => !DECIDED && i.price > 0 && EXTRAS.some((x) => (x.name === i.text.trim() && x.price === i.price) || (x.key === 'pages' && Number(i.text.trim().match(PAGE)?.[1]) * x.price === i.price));
/** Alex offers it in every call and every proposal, and it costs nothing until they want it (Alex, December 17, 2026). */
export const OFFER = 'drafts';
/** That part, when this package can have it and it isn't chosen yet. */
export const toOffer = (pack: Pack, keys: string[]) => (keys.includes(OFFER) ? undefined : extrasOf(pack).find((x) => x.key === OFFER));
/** The reminder, for Alex. */
export const offerSay = (x: Extra) => `Offer it in every call: ${x.short ?? x.name} for ${dollars(x.price)}${DECIDED ? '' : ', suggested'}. The AI company charges them ${AI_COST}. It is not in the price until they want it. With a website or a brain site the inbox comes along with it: name one price for both in the call.`;
/** For Alex, above everything else: say no, or talk first. */
export const callFirst = (pack: Pack, text: string) => CALL.filter((x) => x.in.includes(pack) && x.heard.test(text)).map((x) => x.say);
/** For Alex, beside a draft: what to check about the parts, their prices and the time. */
export function checks(pack: Pack, l: ReturnType<typeof linesOf>, free: string[] = []): string[] {
  const mark = DECIDED ? '' : ', suggested';
  return [...l.paid.map((x) => `${x.name}: ${free.includes(x.key) ? 'no charge' : dollars(x.price) + mark}. ${x.trap}`),
    ...(l.free ? [`"${l.free.name}" is in the price. One part of that size fits, a second one costs extra${mark}.`] : []),
    `${weeksFor(pack, l.sum)} weeks${mark}, if their answers come within two days.${SCOPE[pack].note ? ` ${SCOPE[pack].note}` : ''}`,
    ...[toOffer(pack, [...l.paid, ...(l.free ? [l.free] : [])].map((x) => x.key))].flatMap((x) => (x ? [offerSay(x)] : []))];
}
/** For the assistants: the same as plain text. */
export const scopeText = () => PACK.map(([name, p]) => `## "${name}", ${SCOPE[p].weeks} weeks
In the first version: ${SCOPE[p].first.map((x) => x.text).join('; ')}.
Extra parts: ${extrasOf(p).map((x) => `${x.key} = ${x.name} (${x.one?.includes(p) ? 'one of these is in the price, otherwise ' : ''}${dollars(x.price)}${x.key === 'pages' ? ' each' : ''})`).join('; ')}.${toOffer(p, []) ? `
Offer in every call and proposal, but only as a choice: ${toOffer(p, [])!.name}. The AI company charges them ${AI_COST}.` : ''}`).join('\n\n');
