/**
 * The free website review at gerz.dev/review: somebody types the address of their site, our server opens it once (server/review-get.ts), measures it (server/review-facts.ts)
 * and writes three lists (server/review.ts). The page, the email and the admin read the words here.
 */
export interface Site { /** Always http or https, safe to open. */ url: string; /** For reading: example.com/shop. */ shown: string; /** They wrote http or https themselves. */ typed: boolean }

/** Names that only mean something inside somebody's own network, and the places we can't review (an Instagram page needs a sign-in). */
const INSIDE = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|arpa|onion|invalid)$/;
const SOCIAL = /(^|\.)(instagram\.com|facebook\.com|fb\.com|fb\.me|tiktok\.com|linktr\.ee|x\.com|twitter\.com|linkedin\.com|youtube\.com|yelp\.com)$/;
function read(s: string): Omit<Site, 'typed'> | 'social' | 'number' | null {
  // "https:/x", "http//x" and "HTTPS:\\x" are how it looks after a slip on a phone.
  const t = s.replace(/^["'“”‘’<([]+|["'“”‘’>)\],;.!?]+$/g, '').replace(/^(https?)(?::[/\\]*|[;,]?[/\\]{1,3})/i, (_, p) => `${p.toLowerCase()}://`);
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[\w-]+(\.[\w-]+)+:\d+/.test(t) ? t : `https://${t}`), host = u.hostname;
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.href.length > 600) return null;
    if (/^[\d.]+$|^\[.*\]$/.test(host)) return 'number';
    if (u.port || INSIDE.test(host) || !/^([a-z0-9_-]+\.)+([a-z]{2,24}|xn--[a-z0-9-]{1,59})$/.test(host)) return null;
    if (SOCIAL.test(host)) return 'social';
    u.hash = '';
    const shown = `${host.replace(/^www\./, '')}${u.pathname}${u.search}`.replace(/\/$/, '');
    return { url: u.href, shown: shown.length > 80 ? `${shown.slice(0, 79)}…` : shown };
  } catch { return null; }
}
/** Reads an address however it was typed: without https, with www, with a space after a dot. What can't be one gets a kind sentence back. */
export function siteOf(raw: string): Site | { say: string; /** What they may have meant. */ guess?: string } {
  const s = raw.normalize('NFKC').replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').trim(), words = s.split(' '), all = s.replace(/ /g, '');
  if (!s) return { say: 'Please add the address of your website.' };
  if (/^@[\w.]{2,30}$/.test(s) || /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(s)) return { say: s.startsWith('@') ? 'We can only review a website, not an Instagram page. If you only have Instagram, tell us your idea instead.' : "That's an email address. Here we need the address of your website, such as yourbusiness.com." };
  const typed = /^https?:/i.test(s), first = read(words[0]);
  if (first === 'social') return { say: 'We can only review a website, not a page on Instagram, Facebook or the like. If that is all you have, tell us your idea instead.' };
  if (first === 'number') return { say: 'Please type the name of your website, such as yourbusiness.com, not a number.' };
  if (first) return { ...first, typed };
  // Phone keyboards put a space after a dot.
  const near = /\. | \./.test(s) ? read(s.replace(/ ?\. ?/g, '.')) : null;
  if (near && typeof near === 'object') return { ...near, typed };
  const guess = words.length < 5 ? read(all) ?? (/^[\p{L}\d-]{3,40}$/u.test(all) ? read(`${all}.com`) : null) : null;
  if (guess && typeof guess === 'object') return { say: `${/\./.test(all) ? 'A web address has no spaces.' : 'The end is missing, such as .com.'} Is it ${guess.shown}?`, guess: guess.shown };
  return { say: "We can't read that as a web address. It looks like yourbusiness.com." };
}

/** The three lists, in this order, with their headings. */
export const LISTS = [['wrong', "What's wrong"], ['fix', "What we'd fix"], ['better', "What we'd make better"]] as const;
export type Report = Record<(typeof LISTS)[number][0], string[]>;
/** The end of every review, on the page and in the email. `back`: the day Alex is back, while away. */
export const promise = (back = '') => ({ ask: 'Want to see it better?', line: back ? `We'll send you a mock-up on ${back}, when we're back. Free, no strings.` : "We'll send you a mock-up within 24 hours. Free, no strings." });
/** What the page says while it waits, one line per step of server/review.ts. */
export const STAGES = [['open', 'Opening your site'], ['read', 'Checking phone layout, speed and Google'], ['write', 'Writing it up']] as const;
