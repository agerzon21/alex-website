import { campaign, PARTS, place, SOMEWHERE, up } from './journey';
import { ALIASES, campaignKey } from '../shared/channels';

/** What server/stats.ts and server/money.ts send for one period. */
export interface Scope { scope: string; name: string | null; /** Where a campaign ran. */ by?: string | null; clicks: number; people: number; stayed: number; started: number; sent: number }
export interface Stats {
  days: number; step: number; now: Totals; was: Totals; scopes: Scope[]; saw: Spot[]; left: Spot[]; sources: { source: string; people: number; came_back: number; ideas: number }[]; daily: { day: string; people: number; ideas: number }[];
  pages: { path: string; people: number; seconds: number; left: number }[]; projects: { id: string; people: number }[]; devices: { device: string; people: number; stayed: number; ideas: number }[]; /** Who ticked parts on the phone beside the form. */ ticked: { scope: string; people: number; sent: number }[]; /** Who tapped or copied a way to reach Alex besides the form. No `way`: all of them together. */ reached: { scope: string; way: string | null; people: number }[];
  ads: { rows: { campaign: string; clicks: number; views: number; cents: number }[]; words: { words: string; clicks: number; cents: number }[]; seen: string | null;
    /** Costs other networks' scripts sent, by campaign (Microsoft's: net 'Bing'), and each campaign's plan for a day from the ad budget. Older servers send neither. */
    other?: { net: string; campaign: string; clicks: number; views: number; cents: number }[]; plans?: { net: string; campaign: string; daily: number; state: string }[] };
  /** Where they were, as two-letter codes. Older servers send none. */ countries?: { country: string; people: number; ideas: number }[];
  /** Google's own checks of the ads, left out of every number, for each campaign (server/checks.ts). Older servers send none. */ checks?: { camp: string; by: string | null; n: number }[];
}
interface Totals { people: number; visits: number; came_back: number; ideas: number; seconds: number }
interface Spot { scope: string; place: string; n: number }
export interface Ad { key: string; name: string; /** Where it runs. Google and Microsoft send what their ads cost. */ by: string; /** Its budget for a day in the ad budget's plan, and whether it waits (for its first lead). */ daily?: number; waits?: boolean; cents: number; google: number; /** How often Google showed it. */ views: number; /** Google's own checks of it, left out. */ checks: number; clicks: number; people: number; started: number; sent: number; /** Tapped the number, a text, an email address. */ reached: number }
export interface Tip { kind: 'check' | 'act' | 'good' | 'wait'; title: string; text: string; meter?: [have: number, need: number] }

/** What was left out as Google's own checks of the ads, and in one line who did them. */
export function checked(d: Stats) {
  const l = d.checks ?? [], n = l.reduce((s, c) => s + c.n, 0), by = [...new Set(l.map((c) => c.by ?? ''))];
  return { n, who: by.length === 1 && by[0] === 'Google' ? ' by Google' : by.length === 1 && by[0] === 'Bing' ? ' by Microsoft' : '', of: (key: string) => l.filter((c) => c.camp === key).reduce((s, c) => s + c.n, 0) };
}
export const usd = (cents: number) => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 && cents < 10_000 ? 2 : 0, maximumFractionDigits: cents < 10_000 ? 2 : 0 });
const none: Omit<Scope, 'scope'> = { name: null, clicks: 0, people: 0, stayed: 0, started: 0, sent: 0 };
export const scope = (d: Stats, k: string): Scope => d.scopes.find((s) => s.scope === k) ?? { scope: k, ...none };
const WAY: Record<string, string> = { tel: 'your number', text: 'a text', whatsapp: 'WhatsApp', instagram: 'Instagram', linkedin: 'LinkedIn', mail: 'your email address' };
/** Who tapped a way to reach Alex besides the form, and which: '3 your number, 1 a text'. */
export const contacts = (d: Stats, k: string) => { const l = (d.reached ?? []).filter((x) => x.scope === k); return { people: l.find((x) => !x.way)?.people ?? 0, ways: l.filter((x) => x.way).map((x) => `${x.people} ${WAY[x.way!] ?? x.way}`).join(', ') }; };
/** A campaign outside Google says where it ran. */
const titled = (name: string, by: string) => (by === 'Google' ? (name ? campaign(name) : 'Without a campaign name') : by === SOMEWHERE ? (name ? `${campaign(name)}, not known where` : 'An ad without a name') : name ? `${campaign(name)} on ${by}` : `${by}, without a campaign name`);
/** Every campaign once: what Google says about it beside what this site counted. The key is empty for Google's ads without a name. */
export function campaigns(d: Stats): Ad[] {
  const all = new Map<string, Ad>(), at = (key: string, name: string, by = 'Google') => all.get(key) ?? all.set(key, { key, name, by, cents: 0, google: 0, views: 0, checks: 0, clicks: 0, people: 0, started: 0, sent: 0, reached: 0 }).get(key)!;
  // Every campaign once, by its name without capitals and through its other names (YouTube-ads is Video-ads): what it cost, its plan, who came.
  const own = (n: string) => campaign(ALIASES[n.trim().toLowerCase()] ?? n), key = (n: string, by: string) => `${campaignKey(n)}${by === 'Google' ? '' : `|${by}`}`;
  for (const r of d.ads.rows) { const a = at(key(r.campaign, 'Google'), own(r.campaign)); a.cents += r.cents; a.google += r.clicks; a.views += r.views ?? 0; }
  for (const r of d.ads.other ?? []) { const a = at(key(r.campaign, r.net), titled(own(r.campaign), r.net), r.net); a.cents += r.cents; a.google += r.clicks; a.views += r.views ?? 0; }
  for (const p of d.ads.plans ?? []) { const a = at(key(p.campaign, p.net), p.net === 'Google' ? own(p.campaign) : titled(own(p.campaign), p.net), p.net); a.daily = (a.daily ?? 0) + (p.state === 'on' ? p.daily : 0); a.waits = p.state === 'wait' && !a.daily; }
  // A campaign that only Google's own checks came from still shows, so the page can say why Google counted nothing.
  for (const c of d.checks ?? []) { const by = c.by ?? 'Google', a = at(by === 'Google' ? c.camp : `${c.camp}|${by}`, titled(c.camp, by), by); a.checks += c.n; }
  for (const s of d.scopes) if (s.scope.startsWith('c:')) { const k = s.scope.slice(2), by = s.by ?? 'Google', a = at(k, titled(s.name ?? (by === 'Google' ? k : ''), by), by); a.clicks = s.clicks; a.people = s.people; a.started = s.started; a.sent = s.sent; a.reached = contacts(d, s.scope).people; }
  return [...all.values()].sort((a, b) => b.cents - a.cents || b.people - a.people);
}

/** Between which shares the truth lies, nine times out of ten, when k of n did something. A few people prove nothing, and this is what says so. */
export function between(k: number, n: number): [number, number] {
  if (!n) return [0, 1];
  const z = 1.645, p = k / n, m = 1 + (z * z) / n, c = p + (z * z) / (2 * n), r = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - r) / m), Math.min(1, (c + r) / m)];
}
const ENOUGH = 100, count = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;

/** What to do about the numbers, the most important first. Only what they can carry; otherwise it says that it is too early. */
export function advise(d: Stats, now = Date.now()): Tip[] {
  const out: Tip[] = [], ads = campaigns(d), mine = ads.filter((a) => a.by === 'Google'), cents = mine.reduce((s, a) => s + a.cents, 0), google = mine.reduce((s, a) => s + a.google, 0), paid = scope(d, 'ads'), known = scope(d, 'google'), from = paid.people ? paid : scope(d, 'all'), who = paid.people ? 'people from your ads' : 'visitors', n = from.people;
  // Google's clicks and costs only: Microsoft's are on the list too, and its clicks never reach Google's count of visits (scope 'google').
  const nameless = ads.find((a) => !a.key);
  // Things to repair come first. They need no numbers.
  if (google >= 10 && known.clicks === 0) out.push({ kind: 'check', title: `Google counts ${count(google, 'click')}, but none arrived here`, text: 'Open one of your ads\' links with the Test button in Campaign URL options. If the page opens, ask Claude to check the counting. If it doesn\'t, pause the ads.' });
  if (nameless) out.push({ kind: 'check', title: `${count(nameless.people, 'person', 'people')} came from an ad without a campaign name`, text: 'They saw the general headline instead of the matching one. In Google Ads, open the campaign\'s settings, Campaign URL options, and check that the Final URL suffix ends with utm_campaign= and the campaign\'s exact name.' });
  if (known.people && !d.ads.seen) out.push({ kind: 'check', title: 'What the ads cost is missing', text: 'Google\'s numbers have never arrived. In Google Ads, open Tools, Bulk actions, Scripts, and run the gerz.dev script once. After that it runs every hour by itself.' });
  else if (d.ads.seen && known.people && now - +new Date(d.ads.seen) > 26 * 3_600_000) out.push({ kind: 'check', title: 'Google\'s numbers are more than a day old', text: 'The script in Google Ads has stopped. Open Tools, Bulk actions, Scripts, look at its last run, and run it again.' });
  if (google >= 40 && known.clicks > 0 && between(Math.min(known.clicks, google), google)[1] < 0.75) out.push({ kind: 'act', title: `${count(google - known.clicks, 'click')} never opened the page`, text: `Google counted ${google}, only ${known.clicks} arrived. A few are always lost. This many means that the page opens too slowly, or that people tap the ad by accident. Ask Claude to measure how fast it opens on a phone.` });

  const lost = n - from.stayed, spots = d.left.filter((l) => l.scope === from.scope), gone = spots.reduce((s, l) => s + l.n, 0), top = [...spots].sort((a, b) => b.n - a.n).find((l) => l.place !== 'stage');
  if (n >= 30 && between(from.stayed, n)[1] < 0.55) out.push({ kind: 'act', title: 'Most leave within ten seconds', text: `${lost} of ${n} ${who}. The first screen isn't what they searched for. Look at what they typed into Google, block the searches that don't fit, and bring the headline closer to the others.` });
  if (from.stayed >= 60 && between(from.started, from.stayed)[1] < 0.1) out.push({ kind: 'act', title: 'They look around, but few start the form', text: `${from.started} of ${from.stayed} who stayed.${top ? ` Apart from the first screen, most leave at ${place(top.place)} (${top.n} of ${gone} visits).` : ''} ${top?.place === 'pricing' ? 'So the price is the first thing to try: say more clearly what it includes, or show a smaller first step. Change one thing, then wait for another 100 people.' : 'Change one thing there, then wait for another 100 people.'}` });
  if (from.started >= 12 && between(from.sent, from.started)[1] < 0.6) out.push({ kind: 'act', title: `${from.started - from.sent} of ${from.started} started the form and didn't send it`, text: 'Send yourself a test idea from a phone. If it arrives, the form asks for too much or promises too little: try saying again, right beside the button, that the consultation is free and the answer comes within 24 hours.' });
  const best = [...ads].filter((a) => a.sent >= 3 && a.people >= 30).sort((a, b) => b.sent / b.people - a.sent / a.people)[0];
  for (const a of ads) if (a.key && a.sent === 0 && a.people > 0) {
    if (best && !a.reached && (1 - best.sent / best.people) ** a.people < 0.05) out.push({ kind: 'act', title: `Move money from ${a.name} to ${best.name}`, text: `${best.name} brought ${count(best.sent, 'idea')} from ${best.people} people, ${a.name} none from ${a.people}. That is more than bad luck.` });
    else if (a.cents >= 30_000) out.push({ kind: 'act', title: `${a.name} cost ${usd(a.cents)} and brought no idea`, text: a.reached ? `But ${count(a.reached, 'person', 'people')} tapped a way to reach you. Check who called, texted or emailed before you change anything.` : 'The plan expected one for every $120 to $250. Look at what people typed into Google. If the searches are right, ask Claude for a different offer on its page. If they are wrong, block them or pause it.' });
  }
  const group = (r: RegExp) => d.devices.filter((x) => r.test(x.device)).reduce((s, x) => ({ n: s.n + x.people, k: s.k + x.stayed }), { n: 0, k: 0 }), phone = group(/phone/i), desk = group(/computer|mac|chromebook/i);
  if (phone.n >= 60 && desk.n >= 60 && between(phone.k, phone.n)[1] < between(desk.k, desk.n)[0]) out.push({ kind: 'act', title: 'Phones lose more people than computers', text: `${Math.round((phone.k / phone.n) * 100)}% stay on a phone, ${Math.round((desk.k / desk.n) * 100)}% on a computer. Open the page on your own phone, away from your wifi, and watch what comes first.` });

  if (!out.some((t) => t.kind === 'act')) {
    if (n < ENOUGH) out.push({ kind: 'wait', title: 'Too early to change anything', text: `With fewer than ${ENOUGH} ${who}, one idea more or less changes everything. Until then, only block searches that clearly don't fit.`, meter: [n, ENOUGH] });
    else out.push({ kind: 'good', title: 'Nothing stands out', text: `${from.sent} of ${n} ${who} sent an idea${cents && known.sent ? (known.sent === from.sent ? `, at ${usd(cents / known.sent)} each` : `. On Google, one cost ${usd(cents / known.sent)}`) : ''}. Leave everything as it is, and answer new ideas fast: that helps more than any change here.` });
  }
  return out.slice(0, 4);
}

/** Where they left: the parts in the order of the page, then the other pages. */
export function spots(d: Stats, k: string): { place: string; name: string; saw: number; left: number }[] {
  const of = (l: Spot[]) => new Map(l.filter((x) => x.scope === k).map((x) => [x.place, x.n])), saw = of(d.saw), left = of(d.left), rank = (p: string) => (PARTS.includes(p) ? PARTS.indexOf(p) : 99);
  return [...new Set([...saw.keys(), ...left.keys()])].map((p) => ({ place: p, name: up(place(p)), saw: Math.max(saw.get(p) ?? 0, left.get(p) ?? 0), left: left.get(p) ?? 0 })).sort((a, b) => rank(a.place) - rank(b.place) || b.saw - a.saw).slice(0, 14);
}
