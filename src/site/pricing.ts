/** The packages shown on the site, without `care`: what looking after it costs a month is for the call and the proposal (src/shared/after.ts). The admin's assistant quotes from this file too, so there is one place to change a price. Only the picture for links to /prices has to be made again then (scripts/share.mjs). */
/** `extra`: never in the price, so it says so wherever the list stands: a part in the package's `not` in src/shared/scope.ts. The $1,490 card has none (Alex, December 17, 2026). */
export interface Feature { text: string; slide: string; extra?: true }
export interface Package { name: string; from: number; line: string; example: string; seen: string; note?: string; care: number; /** The care size such a project usually has (CARE_SIZES below): a suggestion in the proposal editor, never a rule. */ size: CareSize; features: Feature[] }
const f = (text: string, slide: string, extra?: true): Feature => ({ text, slide, ...(extra && { extra }) });
export const PACKAGES: Package[] = [
  {
    name: 'A website', from: 490, line: 'Look like the business people hope to find.', example: 'vero', seen: 'The public side of Vero Photography', care: 49, size: 'S',
    features: [f('A first screen people remember', 'first'), f('A page for each thing you offer', 'pages'), f('Galleries that load fast', 'wall'), f('A form that lands in your inbox', 'inbox'), f('Made for phones first', 'pocket'), f('On your own address, ready for Google', 'address')],
  },
  {
    name: 'A website with a brain', from: 1490, line: 'It searches, compares and explains, day and night.', example: 'wellinhaled', seen: 'Well Inhaled', note: 'For adults 21 and over', care: 99, size: 'M',
    features: [f('Thousands of items, found in seconds', 'find'), f('Ratings and reviews', 'rate', true), f('Complicated data made simple', 'simple'), f('Interactive maps and charts', 'map'), f('Many languages, light and dark', 'tongues'), f('Accounts, bookings or payments', 'pay')],
  },
  {
    name: 'An app and everything around it', from: 3900, line: 'In the App Store, on Google Play, and on the web.', example: 'spysocial', seen: 'SpySocial', care: 149, size: 'L',
    features: [f('One app for iPhone and Android', 'phones'), f('People together, live', 'table', true), f('Its own website, news and all', 'site'), f('A shop, when you want one', 'shop', true), f('Rewards that bring people back', 'prize', true), f('Store listing and review handled', 'stores')],
  },
];
/** The $1,490 package on the site: the home page, the pages ads lead to (ads.ts) and /prices, shown through Vero's private side. The brain site above stays for proposals. */
export const RUNS: Package = {
  name: 'A website that runs your business', from: 1490, line: 'Bookings, contracts and payments, in one place.', example: 'vero', seen: 'The private side of Vero Photography, with made-up clients', care: 99, size: 'M',
  features: [f('Clients book and pay online', 'pay'), f('Contracts signed on the screen', 'sign'), f('A private page for every client', 'portal'), f('Every message in one inbox, with AI drafts', 'messages'), f('All your bookings at a glance', 'clients'), f('See what brings people in', 'visits')],
};
/** Help with getting found on Google, done once. For the admin and proposals only: the page /seo names no price, because the site shows the three above and nothing else (Alex, December 17, 2026). */
export const SEO_ONCE = 350, SEO_NAME = 'SEO, once';
/** What clients pay other companies, in dollars: the web address for a year, and hosting for a month, as a guide. */
export const ADDRESS = 12, HOSTING = 20;
/** Only apps: Apple's developer account for a year, and Google's, paid once. */
export const APPLE = 99, GOOGLE = 25;
/** What Stripe keeps when somebody pays a client by card. */
export const CARD_FEE = '2.9% plus 30 cents';
/** The small gerz.dev line in the footer is part of every price. Leaving it out adds this much to a month of care, and costs nothing without care (Alex, December 18, 2026). */
export const NO_CREDIT = 10;
export const dollars = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0 })}`;

/**
 * Care after launch, by the size of the project (docs/redesign/CARE-PLAN.md; the sizes and prices are Alex's, December 18, 2026). The rubric that sets the size is in src/shared/careplan.ts.
 * Only the admin, proposals and the client's page name these: the public site shows the three project prices and nothing else.
 * `month`: the chart price in dollars. A client's own price ("your price") is the project's or proposal's `monthly`. `minutes`: small changes included a month; unused minutes aren't saved up (Alex, December 18, 2026).
 */
export type CareSize = 'XS' | 'S' | 'M' | 'L' | 'XL';
export interface CareSizeRow { size: CareSize; month: number; minutes: number; /** What such a project usually is, for the chart. */ typical: string }
export const CARE_SIZES: CareSizeRow[] = [
  { size: 'XS', month: 19, minutes: 15, typical: 'A few pages and a contact form' },
  { size: 'S', month: 39, minutes: 30, typical: 'More pages, galleries, forms, one outside service' },
  { size: 'M', month: 69, minutes: 45, typical: 'A database with logins, bookings, payments or AI' },
  { size: 'L', month: 129, minutes: 45, typical: 'An app in the stores, or many kinds of users' },
  { size: 'XL', month: 249, minutes: 60, typical: 'Apps and a web app together, many integrations' },
];
/** The reply every size includes: within 24 hours, every day, with an away notice for planned days off (Alex, December 18, 2026). */
export const CARE_REPLY = { hours: 24, when: 'every day' };
/** Optional monthly services on top of care, each off until a client asks for it. These three come first (Alex, December 18, 2026); the prices are the suggested ones of CARE-PLAN.md. `per`: the price is for one of these a month. */
export interface CareExtra { key: string; name: string; month: number; per?: string; what: string; more: string }
export const CARE_EXTRAS: CareExtra[] = [
  { key: 'posts', name: 'Google Business Profile posts', month: 69, what: 'One post a week from the photos and notes you send.', more: 'You send 2 to 5 photos and a line or two about your week by Thursday. We write one post in your voice, publish it on your Google profile, and keep your hours and holidays right. Not included: ads, or a promise of rankings.' },
  { key: 'report', name: 'Monthly report', month: 19, what: 'One page: visits, leads, speed, uptime and what changed.', more: 'Early each month: how many people came and from where, how many wrote to you or booked, how fast the site was, whether it was ever down, and what we changed.' },
  { key: 'hour', name: 'Extra change time', month: 60, per: 'hour', what: "More small changes each month. Unused time isn't saved up.", more: "One more hour of small changes each month, on top of what your care includes. Unused time isn't saved up. Bigger work still gets its own price first." },
];
