/** The packages shown on the site, without what looking after them costs a month: that is for the call and the proposal only, so it lives in src/shared/careplan.ts (`PACK_CARE`), which the public site never loads. The admin's assistant quotes from this file too, so there is one place to change a price. Only the picture for links to /prices has to be made again then (scripts/share.mjs). */
/** `extra`: never in the price, so it says so wherever the list stands: a part in the package's `not` in src/shared/scope.ts. The $1,490 card has none (Alex, December 17, 2026). */
export interface Feature { text: string; slide: string; extra?: true }
export interface Package { name: string; from: number; line: string; example: string; seen: string; note?: string; features: Feature[] }
const f = (text: string, slide: string, extra?: true): Feature => ({ text, slide, ...(extra && { extra }) });
export const PACKAGES: Package[] = [
  {
    name: 'A website', from: 490, line: 'Look like the business people hope to find.', example: 'vero', seen: 'The public side of Vero Photography',
    features: [f('A first screen people remember', 'first'), f('A page for each thing you offer', 'pages'), f('Galleries that load fast', 'wall'), f('A form that lands in your inbox', 'inbox'), f('Made for phones first', 'pocket'), f('On your own address, ready for Google', 'address')],
  },
  {
    name: 'A website with a brain', from: 1490, line: 'It searches, compares and explains, day and night.', example: 'wellinhaled', seen: 'Well Inhaled', note: 'For adults 21 and over',
    features: [f('Thousands of items, found in seconds', 'find'), f('Ratings and reviews', 'rate', true), f('Complicated data made simple', 'simple'), f('Interactive maps and charts', 'map'), f('Many languages, light and dark', 'tongues'), f('Accounts, bookings or payments', 'pay')],
  },
  {
    name: 'An app and everything around it', from: 3900, line: 'In the App Store, on Google Play, and on the web.', example: 'spysocial', seen: 'SpySocial',
    features: [f('One app for iPhone and Android', 'phones'), f('People together, live', 'table', true), f('Its own website, news and all', 'site'), f('A shop, when you want one', 'shop', true), f('Rewards that bring people back', 'prize', true), f('Store listing and review handled', 'stores')],
  },
];
/** The $1,490 package on the site: the home page, the pages ads lead to (ads.ts) and /prices, shown through Vero's private side. The brain site above stays for proposals. */
export const RUNS: Package = {
  name: 'A website that runs your business', from: 1490, line: 'Bookings, contracts and payments, in one place.', example: 'vero', seen: 'The private side of Vero Photography, with made-up clients',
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

