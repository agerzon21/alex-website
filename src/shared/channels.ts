/**
 * The ways people find Alex, for the page "Where clients come from" (server/channels.ts, src/admin/Channels.tsx).
 * A visit gets its channel once, when it begins (server/stats.ts), from what its address and the page before it said. Later nothing changes it.
 * The last five are for people who never came through the site before they wrote.
 */
export const CHANNELS = {
  'google-ads': 'Google Ads', 'youtube-ads': 'YouTube ads', 'instagram-ads': 'Instagram ads', 'facebook-ads': 'Facebook ads', 'microsoft-ads': 'Microsoft Ads', 'reddit-ads': 'Reddit ads', 'other-ads': 'Other ads and lead sites',
  google: 'Google search', youtube: 'YouTube, not paid', instagram: 'Instagram, not paid', facebook: 'Facebook, not paid', sites: 'Other sites', projects: 'Your projects', mail: 'Links in your emails', direct: 'Typed the address',
  email: 'Email, without a visit', whatsapp: 'WhatsApp, without a visit', 'instagram-dm': 'Instagram messages, without a visit', hand: 'Added by you', unknown: 'Visit not counted',
} as const;
export type Channel = keyof typeof CHANNELS;
/**
 * Channels that cost money. Google sends its own costs, YouTube's too: YouTube ads run in Google Ads, and their campaigns are told apart by their type or name (server/channels.ts).
 * For the others Alex writes down what a week cost (server/spend.ts).
 */
export const PAID: Channel[] = ['google-ads', 'youtube-ads', 'instagram-ads', 'facebook-ads', 'microsoft-ads', 'reddit-ads', 'other-ads'];
export const BY_HAND: Channel[] = ['instagram-ads', 'facebook-ads', 'microsoft-ads', 'reddit-ads', 'other-ads'];
/** A Google Ads campaign that shows on YouTube only: a Video or Demand Gen campaign (its type, as the Google Ads script sends it), or one named so. Performance Max shows there too, but mostly elsewhere, so it stays Google's. */
export const onYouTube = (campaign: string, kind?: string | null) => /^(VIDEO|DEMAND_GEN)$/.test(kind ?? '') || /youtube/i.test(campaign) || campaignKey(campaign) === 'video-ads';
/**
 * Campaigns known by two names: YouTube-ads is what Video-ads' links say until they say utm_campaign=Video-ads (Alex, December 18, 2026).
 * Costs, plans and visits are joined by campaignKey: without capitals, spaces, dashes and underscores as one (Booking sites is Booking-sites), and through these.
 */
export const ALIASES: Record<string, string> = { 'youtube-ads': 'Video-ads' };
export const campaignKey = (name: unknown) => { const k = String(name ?? '').trim().toLowerCase().replace(/[\s_-]+/g, '-'); return ALIASES[k]?.toLowerCase() ?? k; };
/** The same in SQL, for an expression that gives a campaign's name. NULL stays NULL. */
export const campaignKeySql = (e: string) => { const k = `regexp_replace(lower(btrim(${e})), '[\\s_-]+', '-', 'g')`; return `CASE ${k} ${Object.entries(ALIASES).map(([a, b]) => `WHEN '${a}' THEN '${b.toLowerCase()}'`).join(' ')} ELSE ${k} END`; };
/** Kinds of click numbers that only an ad adds. Meta's fbclid isn't one: Meta puts it on every link, also on posts that cost nothing. */
export const AD_CLICKS = ['gclid', 'msclkid', 'rdt_cid'];

/** Alex's own projects, as their links say it (?from=spysocial) or their address. */
const PROJECTS: [RegExp, string][] = [[/spysocial/, 'SpySocial'], [/(^|\.)vero\.photography$|^vero( photography)?$/, 'Vero Photography'], [/wellinhaled/, 'Well Inhaled'], [/whathelped/, 'What Helped'], [/neptolab/, 'NeptoLab'], [/duotrackr/, 'DuoTrackr'], [/grumpyshib/, 'GrumpyShib']];
const SITES: [RegExp, string][] = [[/(^|\.)bing\.|^bing$/, 'Bing'], [/duckduckgo/, 'DuckDuckGo'], [/yahoo\./, 'Yahoo'], [/ecosia/, 'Ecosia'], [/reddit|^redd\.it/, 'Reddit'], [/upwork/, 'Upwork'], [/fiverr/, 'Fiverr'], [/linkedin|lnkd/, 'LinkedIn'], [/nextdoor/, 'Nextdoor'], [/chatgpt|openai|perplexity|claude\.ai|gemini\.google/, 'AI assistants'], [/github/, 'GitHub']];
/** utm_medium of a paid visit. `lead`: lead sites such as Thumbtack, where every request costs. */
export const PAID_MEDIUM = /^(cpc|ppc|paid.*|ads?|lead)$/i;
const name = (l: [RegExp, string][], s: string) => l.find(([r]) => r.test(s))?.[1];
const nice = (s: string) => s.replace(/^partner-/, 'Partner ').replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase()).slice(0, 60);

export interface Came {
  /** utm_source, or ?from= when there is no utm_source. */ source?: string | null; medium?: string | null; campaign?: string | null;
  /** Only the name of the page before, never its path. */ host?: string | null;
  /** The kind of click number in the address: gclid (also gbraid and wbraid), msclkid, rdt_cid or fbclid. */ click?: string | null;
}
/** Where one visit came from: its channel, and the campaign or the site within it. Never a guess: what nothing says is "Typed the address". */
export function channelOf(c: Came): { channel: Channel; detail: string | null } {
  const s = (c.source ?? '').trim().toLowerCase().slice(0, 60), host = (c.host ?? '').toLowerCase().replace(/^(www|m|l|lm|out)\./, ''), camp = (c.campaign ?? '').trim().slice(0, 80) || null;
  const paid = AD_CLICKS.includes(c.click ?? '') || PAID_MEDIUM.test(c.medium ?? '');
  if (paid) {
    if (c.click === 'msclkid' || /bing|microsoft/.test(s)) return { channel: 'microsoft-ads', detail: camp };
    if (c.click === 'rdt_cid' || /reddit/.test(s)) return { channel: 'reddit-ads', detail: camp };
    // YouTube ads are Google Ads with Google's click number; only their own utm_source or the campaign's name (YouTube-ads, Video-ads) tells them apart, so it comes before the number.
    if (/youtube|^yt$/.test(s) || onYouTube(camp ?? '')) return { channel: 'youtube-ads', detail: camp };
    if (c.click === 'gclid' || /google|^adwords$/.test(s)) return { channel: 'google-ads', detail: camp };
    // "Facebook or Instagram" is what an old visit says when Meta's number alone told it: Facebook, as the visitors page says.
    if (/facebook|^fb$|^meta$/.test(s)) return { channel: 'facebook-ads', detail: camp };
    if (/instagram|^ig$/.test(s)) return { channel: 'instagram-ads', detail: camp };
    return { channel: 'other-ads', detail: camp ?? (s ? nice(s) : null) };
  }
  const project = name(PROJECTS, s) ?? (host ? name(PROJECTS, host) : undefined);
  if (project) return { channel: 'projects', detail: project };
  if (s === 'email' || s === 'mail') return { channel: 'mail', detail: camp };
  if (/instagram|^ig$/.test(s) || /(^|\.)instagram\.com$/.test(host)) return { channel: 'instagram', detail: camp ?? (s ? 'Link' : 'Profile or post') };
  if (/facebook|^fb$/.test(s) || /(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(host)) return { channel: 'facebook', detail: camp };
  if (c.click === 'fbclid') return { channel: 'facebook', detail: 'Facebook or Instagram, unclear which' };
  if (/youtube|^yt$/.test(s) || /(^|\.)(youtube\.com|youtu\.be)$/.test(host)) return { channel: 'youtube', detail: camp };
  if (s === 'google' || /(^|\.)google\.[a-z.]+$/.test(host)) return { channel: 'google', detail: camp ?? (s ? null : 'Search') };
  if (s) return { channel: 'sites', detail: name(SITES, s) ?? nice(s) };
  if (host && !/(^|\.)gerz\.dev$|^localhost$/.test(host)) return { channel: 'sites', detail: name(SITES, host) ?? host.slice(0, 60) };
  return { channel: 'direct', detail: null };
}

/**
 * A short code that a link to WhatsApp, a text or an email carries in its words (src/site/track.ts), so that a message can be linked to the visit it came from.
 * It is a piece of the visit's random number and says nothing else. Visits that early.js began start with "early".
 */
export const refOf = (visit: string) => visit.replace(/^early/, '').slice(0, 8).toUpperCase();
/** Finds the code in what somebody wrote: only as the link wrote it, so that no ordinary word after "ref" counts as one (server/channels.ts). */
export const REF = /\(ref ([A-Z2-7]{8})\)/;
/** Their words without the code, for previews, notifications and the assistant's prompts. The stored message keeps it, for the reports. */
export const unref = (s: string) => s.replace(/[ \t]*\(ref [A-Z2-7]{8}\)/g, '').trim();

/**
 * The plan for each paid place, as Alex approved it (docs/redesign/ads: PLAN.md, META-PLAN.md, CHANNELS-TEST.md, YOUTUBE-PLAN.md). Days in New York, money in cents.
 * `half`: the check at half its money. With no idea by then and under 1 in 100 visitors starting the form, it stops.
 * `campaign`: Google's rule instead, for each campaign: at that much without an idea, that campaign stops.
 */
export interface Test { from: string; to: string; daily: number; most: number; half?: number; campaign?: number; note?: string }
export const TESTS: Partial<Record<Channel, Test>> = {
  'google-ads': { from: '2026-12-17', to: '2027-02-14', daily: 3000, most: 155000, campaign: 40000, note: 'YouTube’s $9 a day comes out of these $30 from Jan 18' },
  'youtube-ads': { from: '2027-01-18', to: '2027-02-16', daily: 900, most: 27000, half: 13500 },
  'instagram-ads': { from: '2026-12-19', to: '2027-01-17', daily: 1000, most: 31000, half: 15000 },
  'microsoft-ads': { from: '2026-12-28', to: '2027-01-26', daily: 900, most: 27000, half: 13500 },
  'reddit-ads': { from: '2027-01-18', to: '2027-02-14', daily: 1000, most: 28000, half: 14000 },
};
/** What a place has done since its test began. parts: its campaigns, for Google's rule. */
export interface Done { cost: number; visitors: number; started: number; ideas: number; calls: number; won: number; parts?: { name: string; cost: number | null; ideas: number }[];
  /** Instagram ads only: new people who wrote an Instagram DM since the test began, without a code or a visit. A DM from an ad carries no code unless Meta sends the ad along, so they may be its ideas. */ dms?: number }
export type Tone = 'wait' | 'run' | 'good' | 'stop' | 'end';
const dollars = (c: number) => `$${Math.round(c / 100).toLocaleString('en-US')}`;
const dayName = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
/** "$9 a day, Jan 18 to Feb 16, $270 in all". */
export const planLine = (t: Test) => `${dollars(t.daily)} a day, ${dayName(t.from)} to ${dayName(t.to)}, ${dollars(t.most)} in all`;
/**
 * Where a place stands against its plan, in one line (CHANNELS-TEST.md, "Stop rule, for every test"). `today` in New York, as 2027-01-02.
 * Ideas are people who wrote, without Junk, by the last ad they clicked. Whether an idea is real is still Alex's to say.
 */
export function verdict(t: Test, d: Done, today: string): { tone: Tone; say: string } {
  const few = d.visitors > 0 ? d.started / d.visitors < 0.01 : true, ideas = `${d.ideas} ${d.ideas === 1 ? 'idea' : 'ideas'}`;
  if (today < t.from && !d.cost) return { tone: 'wait', say: `Starts ${dayName(t.from)}` };
  if (t.campaign != null) {
    const bad = (d.parts ?? []).filter((p) => (p.cost ?? 0) >= t.campaign! && !p.ideas).map((p) => p.name || 'A campaign without a name');
    if (bad.length) return { tone: 'stop', say: `Stop ${bad.join(', ')}: ${dollars(t.campaign)} or more and no idea` };
    if (today > t.to) return { tone: 'end', say: `Its plan ended ${dayName(t.to)}: ${dollars(d.cost)}, ${ideas}` };
    return { tone: 'run', say: `${dollars(d.cost)} of ${dollars(t.most)}. A campaign stops at ${dollars(t.campaign)} without an idea` };
  }
  const half = t.half ?? Math.round(t.most / 2);
  const dms = d.dms ? `${d.dms} new Instagram ${d.dms === 1 ? 'DM' : 'DMs'} during the campaign` : '';
  // An Instagram ad can bring DMs that no code links to it: never "stop" on the ideas alone while they came (the rehearsal of December 18, 2026).
  if (d.cost >= half && !d.ideas && few && dms) return { tone: 'run', say: `${dollars(d.cost)} spent, half its money, and no idea from a visit, but ${dms}. Read them before you stop it` };
  if (d.cost >= half && !d.ideas && few) return { tone: 'stop', say: `Stop it: ${dollars(d.cost)} spent, half its money, and no idea` };
  if (today > t.to || d.cost >= t.most) {
    const keep = d.won > 0 || (d.ideas >= 2 && d.cost / d.ideas <= 15000);
    return keep ? { tone: 'good', say: `Ended. Keep it: ${d.won ? `${d.won} ${d.won === 1 ? 'client' : 'clients'}` : `${ideas} at ${dollars(d.cost / d.ideas)} each`}` }
      : dms && !d.ideas ? { tone: 'end', say: `Ended: no idea from a visit, but ${dms}. Read them before you decide` }
      : { tone: 'end', say: `Ended. Let it go: ${d.ideas ? `${ideas}, ${dollars(d.cost / d.ideas)} each` : 'no idea'} and no client` };
  }
  if (d.cost >= half) return { tone: 'good', say: `Past its halfway check: ${d.ideas ? ideas : `no idea yet, but ${Math.round((d.started / d.visitors) * 100)} in 100 visitors started the form`}` };
  return { tone: 'run', say: `${dollars(d.cost)} of ${dollars(t.most)}. Checked at ${dollars(half)}: stops then if no idea came` };
}
