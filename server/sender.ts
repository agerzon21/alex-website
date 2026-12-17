import { domainToASCII } from 'node:url';

type Headers = Record<string, unknown>;
/** Every value of a header, however its name is spelled. */
export const values = (h: Headers, name: string) => Object.entries(h).filter(([k]) => k.toLowerCase() === name).flatMap(([, v]) => (Array.isArray(v) ? v : [v])).filter((v) => v != null).slice(0, 20).map((v) => String(v).slice(0, 4000));
/** The domain in an address, with letters such as é in the spelling of the internet (xn--). Nothing is ever dropped from the middle: "cliéent.com" without its é would be somebody else's. */
const domain = (s: string) => { const d = domainToASCII(s.slice(s.lastIndexOf('@') + 1).replace(/^[<\s]+|[>,.\s]+$/g, '')); return /^[a-z0-9.-]+$/.test(d) ? d : ''; };
/** The same domain, or one inside the other: bounces.example.com speaks for example.com. */
const kin = (a: string, b: string) => !!a && !!b && (a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`));
/**
 * A return address that a forwarding service put there: Gmail's me+caf_=you=gerz.dev@gmail.com, and SRS everywhere else. It only says who passed the email on.
 * Anybody can send their own mailbox a forged email from somebody with the same provider and have it passed on from there. Then only the sender's signature counts.
 */
const passedOn = (path: string) => /\+caf_=|(^|\+)srs\d?[=+-]/i.test(path);
/** Remarks in brackets can hold text chosen by the sender. */
const bare = (s: string) => { let out = '', deep = 0; for (const c of s) { if (c === '(') deep++; else if (c === ')') deep = Math.max(0, deep - 1); else if (!deep) out += c; } return out; };

/**
 * Whether an email really comes from the domain it names. Only what our own receiving service noted counts, because anybody can write such a line into their own email;
 * two notes under its name mean that one is forged. ImprovMX adds one "Authentication-Results: mx1.improvmx.com; spf=... smtp.mailfrom=...; dkim=..." and one "Received-SPF".
 */
export function verified(from: string, h: Headers, path: string, service: RegExp): boolean {
  const own = domain(from), notes = values(h, 'authentication-results').filter((v) => service.test(v.trimStart().split(/[\s;]/, 1)[0])), spf = values(h, 'received-spf').filter((v) => /\breceiver=([\w.-]+)/.test(v) && service.test(v.match(/\breceiver=([\w.-]+)/)![1].replace(/\.$/, '')));
  if (notes.length > 1 || spf.length > 1 || /[()";\\\s]/.test(path)) return false; // The return address is repeated inside these notes, so it must not be able to imitate one.
  if (!notes.length) return spf.length === 1 && !passedOn(path) && /^\s*pass\b/i.test(spf[0]) && kin(domain(path), own);
  if (/["\\]/.test(notes[0])) return false;
  const found = bare(notes[0]).split(';').slice(1).map((p) => { const m = p.trim().match(/^(spf|dkim|dmarc)\s*=\s*([a-z]+)/i), raw = (k: string) => p.match(new RegExp(`\\b${k}\\s*=\\s*([^\\s;]+)`, 'i'))?.[1] ?? '', of = (k: string) => domain(raw(k)); return { how: m?.[1].toLowerCase(), pass: m?.[2].toLowerCase() === 'pass', of, raw }; });
  const all = (how: string) => found.filter((f) => f.how === how), dmarc = all('dmarc'), direct = !(passedOn(path) && kin(domain(path), own)) && !all('spf').some((f) => passedOn(f.raw('smtp\\.mailfrom')));
  if (dmarc.length > 1 || all('spf').length > 1) return false;
  if (dmarc.length && direct && dmarc[0].pass) return kin(dmarc[0].of('header\\.from'), own);
  // A DMARC result that isn't a pass ("none": the domain has no rule) leaves it to the other two.
  return (direct && all('spf').some((f) => f.pass && kin(f.of('smtp\\.mailfrom') || domain(path), own))) || all('dkim').some((f) => f.pass && (kin(f.of('header\\.d'), own) || kin(f.of('header\\.i'), own)));
}
