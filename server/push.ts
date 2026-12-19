import { createCipheriv, createECDH, createHmac, createPrivateKey, sign, randomBytes, type ECDH } from 'node:crypto';
import { one, q, tx, type Row } from './db.js';
import { Fail, limit, sha, str, UNREF } from './util.js';
import { nameOf } from '../src/shared/names.js';
import { codeMail, HOLD, judged, judgingNow, MOVABLE } from './sort.js';
import { dueReminders } from './deadlines.js';
import { clocks } from './clocks.js';
import { WARN } from './reply.js';

/**
 * Notifications on Alex's own phone and computers, through the browser's push service (Web Push: RFC 8030, 8291, 8292), with Node's own crypto and no package.
 * Off and invisible until the keys are in Vercel (docs/redesign/push-keys.sh makes them): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
 * Nothing is told from where things happen. After every call from outside (app.ts) and after the site's own check (watch.ts), `pushes` looks at what is new in the database,
 * the way Today's "Lately" does, and tells what nobody told yet. So a webhook's answer never waits for it, and nothing that came in is missed when a push fails once.
 * The push service gets only the encrypted words, the endpoint's own address and our public key. The log only ever says "a push failed", never who or what.
 */

/* ---------- Keys ---------- */
const b64 = (b: Buffer) => b.toString('base64url'), raw = (s: string) => Buffer.from(s, 'base64url');
/** A base64url text of exactly `n` bytes; `first` is the first byte, when it has to be one. */
const bytes = (s: unknown, n: number, first?: number) => typeof s === 'string' && /^[A-Za-z0-9_-]+={0,2}$/.test(s) && raw(s).length === n && (first === undefined || raw(s)[0] === first);
export function keys() {
  const pub = (process.env.VAPID_PUBLIC_KEY ?? '').trim(), priv = (process.env.VAPID_PRIVATE_KEY ?? '').trim(), sub = (process.env.VAPID_SUBJECT ?? '').trim();
  // A private key with zeros in front may come shorter (Node's ECDH leaves them off): they are put back.
  const d = /^[A-Za-z0-9_-]+$/.test(priv) && raw(priv).length >= 28 && raw(priv).length <= 32 ? Buffer.concat([Buffer.alloc(32 - raw(priv).length), raw(priv)]) : null;
  if (!bytes(pub, 65, 4) || !d) return null;
  // Apple refuses a subject that is no real address or web address.
  return { pub: b64(raw(pub)), p: raw(pub), d, subject: /^(mailto:[^\s@]+@[^\s@]+\.[a-z]{2,}|https:\/\/[^\s/]+\.[a-z]{2,}\S*)$/i.test(sub) ? sub : 'mailto:alex@gerz.dev' };
}
export type Keys = NonNullable<ReturnType<typeof keys>>;

/** RFC 8292: who sends, signed with ES256, for the push service's own origin only. Twelve hours, as the usual libraries do. */
export function vapid(endpoint: string, k: Keys, now = Date.now()) {
  const part = (o: object) => b64(Buffer.from(JSON.stringify(o))), head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: k.subject })}`;
  const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: b64(k.d), x: b64(k.p.subarray(1, 33)), y: b64(k.p.subarray(33)) }, format: 'jwk' });
  return `vapid t=${head}.${b64(sign('sha256', Buffer.from(head), { key, dsaEncoding: 'ieee-p1363' }))}, k=${k.pub}`;
}

/** RFC 8291 with aes128gcm (RFC 8188), one record. `mine` and `salt` are only given by the test with the RFC's own example. */
export function encrypt(text: Buffer, p256dh: Buffer, auth: Buffer, mine?: Buffer, salt = randomBytes(16)) {
  const ecdh: ECDH = createECDH('prime256v1'); if (mine) ecdh.setPrivateKey(mine); else ecdh.generateKeys();
  const ours = ecdh.getPublicKey(), mac = (k: Buffer, ...d: (Buffer | string)[]) => createHmac('sha256', k).update(Buffer.concat(d.map((x) => (typeof x === 'string' ? Buffer.from(x, 'binary') : x)))).digest();
  const ikm = mac(mac(auth, ecdh.computeSecret(p256dh)), 'WebPush: info\0', p256dh, ours, '\x01'), prk = mac(salt, ikm);
  const cek = mac(prk, 'Content-Encoding: aes128gcm\0\x01').subarray(0, 16), nonce = mac(prk, 'Content-Encoding: nonce\0\x01').subarray(0, 12);
  const c = createCipheriv('aes-128-gcm', cek, nonce), sealed = Buffer.concat([c.update(Buffer.concat([text, Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21); salt.copy(head); head.writeUInt32BE(4096, 16); head[20] = ours.length;
  return Buffer.concat([head, ours, sealed]);
}

/**
 * Only the push services of Apple, Google, Mozilla and Microsoft, over https, on their usual port, with nothing odd in the address.
 * So nobody can make this server send to any other address (SSRF), even with Alex's session.
 */
const HOSTS = [/^web\.push\.apple\.com$/, /^(fcm|android)\.googleapis\.com$/, /^([a-z0-9-]+\.)?push\.services\.mozilla\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];
export function pushHost(endpoint: unknown) {
  if (typeof endpoint !== 'string' || endpoint.length > 1024) return false;
  let u: URL; try { u = new URL(endpoint); } catch { return false; }
  return u.protocol === 'https:' && !u.username && !u.password && !u.port && u.href === endpoint && HOSTS.some((h) => h.test(u.hostname));
}

/* ---------- What Alex chose ---------- */
export const KINDS = ['messages', 'leads', 'requests', 'deals', 'money', 'alarm', 'calls'] as const;
type Kind = (typeof KINDS)[number];
export interface Settings { kinds: Record<Kind, boolean>; /** Message text on the lock screen. */ text: boolean; /** Prices and amounts in what is shown. */ amounts: boolean; quiet: { on: boolean; from: number; to: number; /** The site alarm comes all the same. */ alarm: boolean }; since: string | null }
const hourOr = (v: unknown, d: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 23 ? (v as number) : d);
const yes = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
function settingsOf(v: any): Settings {
  v = v && typeof v === 'object' ? v : {}; const k = v.kinds ?? {}, s = v.quiet ?? {};
  return { kinds: Object.fromEntries(KINDS.map((x) => [x, yes(k[x], true)])) as Settings['kinds'], text: yes(v.text, true), amounts: yes(v.amounts, false), quiet: { on: yes(s.on, false), from: hourOr(s.from, 22), to: hourOr(s.to, 8), alarm: yes(s.alarm, true) }, since: typeof v.since === 'string' ? v.since : null };
}
const settings = async () => settingsOf((await one(`SELECT value FROM settings WHERE key = 'push'`))?.value);
const TZ = 'America/New_York', hourIn = (t: Date | number) => Number(new Date(t).toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: TZ }));
const quietAt = (h: number, s: Settings['quiet']) => s.on && s.from !== s.to && (s.from < s.to ? h >= s.from && h < s.to : h >= s.from || h < s.to);

/* ---------- What happened ---------- */
interface Thing { key: string; kind: Kind; tag: string; go: string; at: Date; title: string; body: string; /** The title without what they wrote, for a locked screen. */ bare: string; first: string; amount?: number; label?: string; chat?: boolean; /** The conversation of a message. */ thread?: number; /** Rings at once, like a message. */ loud?: boolean }
const WINDOW = 16 * 3600_000, BURST = '3 minutes';
/** The inbox's own names for each channel (CHAN in src/admin/chan.tsx). */
const CHANNEL: Record<string, string> = { email: 'Email', site: 'The form on your site', whatsapp: 'WhatsApp', instagram: 'Instagram', portal: 'Client portal', care: 'Care' };
const NAME = `COALESCE(NULLIF(h.name, ''), h.email, h.phone, 'Somebody')`, flat = (s: string) => s.replace(/\s+/g, ' ').trim();
const firstOf = (r: Row) => (r.real ? String(r.real).trim().split(/\s+/)[0] : '');
/** Cut at a word. A number cut off from the rest of it goes too: "budget 1 500" or "1.2 million" must never end in "budget 1…" or "1.2…". */
export const short = (s: string, n = 140) => {
  const t = flat(s); if (t.length <= n) return t;
  const cut = t.slice(0, n).replace(/\s+\S*$/, '').replace(/[\s.,;:!?-]+$/, ''), more = /^[\s.,-]*(?:\d|[kKmM]\b|thousand|million|grand|dollars?\b|bucks|usd|eur|тыс|млн|mil\b)/i.test(t.slice(cut.length));
  return `${more ? cut.replace(/\s*[$€£]?\d(?:[\d.,]|\s(?=\d))*$/, '') : cut}…`;
};
const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 })}`;
/** Amounts out of what is shown: "$1,490", "$1.5k", "900 dollars", "USD 300". A number never starts inside another one, so a long row of digits and commas costs no more than once. */
const SEP = String.raw`[ \u00a0\u202f]`, NUM = String.raw`(?<![\d.,])\d(?:(?:[\d,.]|${SEP}(?=\d{3}(?!\d)))*\d)?`, PRICE = new RegExp(String.raw`(?:[$€£]\s?${NUM}(?:\s?k\b)?|\b(?:usd|eur)\s?${NUM}|\b${NUM}\s?k?\s?(?:dollars?|bucks|usd|eur(?:os?)?)\b)`, 'gi');
/*
 * What a client wrote also names amounts without a sign: "budget 1500", "1,500", "1.5k", "500-800". Those go too (a bare number as "…", see `unpriced`), but a number that is clearly no money stays:
 * a phone number, a date, a time, a year, a zip code, a street number, an order or error number, and a count of things ("1,500 visitors", "200 photos").
 * One regex, read from the left: what starts first wins, and at the same place the first kind listed. The regex has no "i" flag, because zip codes and streets need capitals; W() writes a list of words in any case.
 */
const W = (l: string) => `(?:${l.replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`).replace(/ /g, String.raw`\s+`)})`;
const MONTH = W('january|february|march|april|may|june|july|august|september|october|november|december|sept|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec');
const UNITS = String.raw`(?:%|${W('sq')}\.?\s?${W('ft|feet|m')}\b\.?|${W('percent|sq ft|sqft|square feet|square foot|square meters|feet|foot|ft|miles|mile|km|meters|lbs|kg|people|persons|visitors|visits|views|users|customers|clients|patients|members|followers|subscribers|employees|staff|students|guests|products|items|pages|page|photos|pictures|images|videos|posts|words|reviews|orders|units|pieces|copies|downloads|emails|messages|calls|times|rooms|seats|beds|tables|locations|stores|shops|listings|skus|kinds|types|colors|sizes|hours|hrs|minutes|mins|seconds|secs|days|weeks|months|years|yrs|nights|errors|error|steps|gb|mb|tb|px')}\b)`;
const NOT_MONEY = [
  String.raw`\+\d[\d\s().-]{6,}\d`, // +1 610 555 0142
  String.raw`\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b|\b[2-9]\d\d-\d\d(?!00)\d\d\b`, // (610) 555-0142, 610.555.0142, 555-0142 (but 500-1000 is a range)
  String.raw`\b\d{7,}\b`, // too long for a price: a phone, an order, a card's last digits and more
  String.raw`\b\d{4}-\d\d?-\d\d?\b|\b\d\d?[/.-]\d\d?[/.-]\d{2,4}\b|\b\d\d?/\d\d?\b`, // 2026-12-18, 12/18/2026, 18.12.2026, 12/18
  String.raw`\b\d\d?(?::\d\d){1,2}(?:\s?[aApP]\.?[mM]\b\.?)?|\b\d{1,4}\s?[aApP]\.?[mM]\b\.?`, // 10:30, 3pm, 1030am
  String.raw`\b${MONTH}\b\.?\s+\d\d?(?:st|nd|rd|th)?(?:,?\s+\d{4})?\b|\b\d\d?(?:st|nd|rd|th)?\s+(?:of\s+)?${MONTH}\b\.?(?:,?\s+\d{4}\b)?|\b${MONTH}\b\.?,?\s+\d{4}\b`, // December 18, 2026; 18th of Dec; Dec 2026
  String.raw`\b20[23]\d\b(?![.,]\d)|\b${W('in|since|from|by|until|till|before|after|of|early|mid|late|spring|summer|fall|autumn|winter|year|founded|opened|established|est')}\.?\s+(?:the\s+)?(?:19|20)\d\d\b|\b(?:19|20)\d0s\b`, // 2027; since 1998; the 1990s
  String.raw`\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\b`, // PA 19063
  // #1500, Suite 200, order 1500, error 503, "Code: 482 913", "Zoom ID 845 2231 9087"
  String.raw`(?:#\s?|\b${W('number|suite|ste|apt|unit|room|order|ticket|case|ref|box|route|highway|hwy|exit|flight|version|model|item|lot|id|zip|code|pin|passcode|otp|invoice|inv|acct|account|policy|claim|tracking|confirmation|booking|reservation|meeting|zoom|error|status|http')}[.:]?\s?#?\s?|\b${W('no|nr')}\.\s?)\d+(?:[\s-]\d+)*`,
  String.raw`(?<![\d-])\b\d[\d-]*\s+(?:[NSEW]\.?\s+)?(?:[A-Z][a-z]+\s+){1,3}${W('street|st|avenue|ave|road|rd|boulevard|blvd|lane|ln|drive|dr|way|pike|court|ct|place|pl|parkway|pkwy|highway|hwy|circle|cir|terrace|ter')}\b`, // 1500 West Chester Pike
  String.raw`(?<![\d.,])\b\d[\d,.]*(?:${SEP}\d{3})*\+?(?:\s?[kK])?\+?\s?${UNITS}`, // 1,500 visitors, 2 500 visitors, 300+ reviews, 1.5k followers, 30%
].join('|');
/** A word just before it that makes even a small number an amount: "budget 80", "pay about 50", "the price is 1999". */
const SAID = String.raw`\b${W('budget|budgeted|price|priced|cost|costs|costing|pay|paying|paid|spend|spent|afford|charge|charged|quote|quoted|deposit|fee|fees|total|owe|salary|offered|offer')}\b(?:\s*(?:[:=~-]|${W('is|was|of|be|would|will|could|can|around|about|roughly|approximately|approx|max|maximum|up to|under|over|below|above|only|just|me|you|us|them|it|like|at|a|the|my|our|your|between|from|total')}\b\.?)){0,4}\s*~?`;
/** What may not follow it either: "pay at 10:30", "budget 80%", "pay 3pm", "the 5th". A unit ("pay 2 people") is ruled out together with the next two, below. */
const AFTER = String.raw`(?![\d:/%]|[.,]\d|-\d|\s?[aApP]\.?[mM]\b|(?:st|nd|rd|th)\b)`;
/** Thousands and millions in words, after a number ("1.2 million", "15 тыс", "15 mil dólares") or alone ("fifteen hundred", "two grand"); currencies in words. */
const MW = String.raw`(?:${W('thousand|million|mil|grand|mln')}\b|(?:тыс|тысяч[а-я]*|млн)\.?(?![а-яё]))`, MULT = String.raw`(?:\s?(?:[kKmM]\b|${MW}))`;
const CUR = String.raw`(?:${W('dollars|dollar|bucks|usd|euros|euro|eur|grand|pesos|cad|gbp|dólares|dolares')}|долл[а-я]*|руб[а-я]*|грн|гривен[а-я]*|евро)(?![\wа-яё])`;
const TO = String.raw`(?:\s?(?:[-–]|${W('to')})\s?[$€£]?\s?${NUM}${MULT}?)`;
const SPOKEN = W('one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|an|a|few|couple|several');
const SPELLED = String.raw`\b(?:${SPOKEN}[\s-]+(?:and\s+)?){1,4}${W('hundred|thousand|grand|million')}\b(?:[\s-]+(?:and\s+)?(?:${SPOKEN}|${W('hundred|thousand')})\b)*`;
const BARE = String.raw`(?:\d{1,3}(?:,\d{3})+(?:\.\d\d)?|\d{1,3}(?:\.\d{3})+(?:,\d\d)?|\d{1,3}(?:${SEP}\d{3})+(?:[.,]\d\d)?|\d{3,6}(?:\.\d\d)?)`;
const NOT_K = String.raw`(?!\s?(?:${UNITS}|${W('run|race|walk|video|videos|tv|monitor|monitors|display|screen|resolution|camera|footage|gold|uhd')}\b))`;
/*
 * V8 optimizes a regex only up to 20 KB of source (kRegExpTooLargeToOptimize); past that, long digit-heavy text is read about four times slower.
 * So UNITS, 2 KB with every letter as "[aA]", stands in it three times, not six: the three that start at a word or a number share one look after them, and "2-3k" and "15k" are one branch.
 */
const MONEY = new RegExp([
  String.raw`\b\d{2,}(?:[.,]\d\d)?\s?(?:\/\s?|${W('per|an|a')}\s+)${W('hour|hr|h|month|mo|year|yr')}\b`, // 80/hr, 99 a month
  // Signed: "$1,500", "$1.2M", "$2-3k", "USD 1 500", "1.2 million dollars", "5-10 thousand dollars", "50€".
  String.raw`[$€£¥₹]\s?${NUM}${MULT}?${TO}?`, String.raw`\b${W('usd|eur|cad|gbp')}\s?${NUM}${MULT}?${TO}?`, String.raw`\b${NUM}${TO}?${MULT}?\s?${CUR}`, String.raw`\b${NUM}\s?[$€£](?!\s?\d)`,
  // "budget 80", "3 thousand", "15 тыс", "fifteen hundred". The first and the last start at a word, the middle one at a digit, so no two of them start at the same place.
  String.raw`(?:(?<said>${SAID})\d(?:[\d,.]|${SEP}(?=\d{3}(?!\d)))*\d${MULT}?${AFTER}|\b${NUM}${TO}?\s?${MW}|(?<spelled>${SPELLED})(?:\s+${CUR})?)(?!\s?${UNITS})`,
  String.raw`\b\d{1,3}(?:[.,]\d{1,2})?(?:(?:\s?[kK])?\s?(?:[-–]|${W('to')})\s?\d{1,3}(?:[.,]\d{1,2})?)?\s?[kK]\b${NOT_K}`, // 2-3k, 5 to 10k, 1.5k, 15k
  String.raw`(?<keep>${NOT_MONEY})`,
  // Bare: 1500, 1,500, 1 500, 2.500, 1500.00, 500-800, and a row of groups like "555 0142" in one piece. Each group ends at a space, so a long row is read once, never split two ways.
  String.raw`(?<bare>(?<![A-Za-z\d.,/:-])(?:(?<row>\d{3,6}(?:${SEP}\d{2,6})+)|${BARE}(?:\s?[-–]\s?${BARE})?)\b(?![/:-]\d|[.,]\d))`,
].join('|'), 'g');
/** A money word right after a bare number makes it an amount after all: "1500 total", "2000 budget". */
const THEN = new RegExp(String.raw`^\s?${W('total|budget|price|cost|fee|fees|deposit|quote|payment|tops|flat|max|maximum|each|upfront|up front')}\b`);
/** Digits of other scripts ("１５００", "١٥٠٠") count as theirs, and nothing invisible hides inside a number ("15\u200b00"). */
const digitOf = (c: string) => { const n = c.codePointAt(0)!; let z = n; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1))) z--; return String((n - z) % 10); };
const plain = (s: string) => s.replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/(?![0-9])\p{Nd}/gu, digitOf)
  .replace(/[\u00ad\u200b-\u200f\u2060-\u2064\ufeff]+(?=[\d.,$€£])|(?<=[\d.,$€£])[\u00ad\u200b-\u200f\u2060-\u2064\ufeff]+/g, '');
/** The same regex, read at one place only. */
const AT = new RegExp(MONEY.source, 'y');
/*
 * A number may still start after a space inside a row that reads as one number, like "111 111,1 111 111,1", and each start reads to the row's end: 100 KB of it took 20 seconds.
 * So a row longer than any amount ("1 000 000 000 000 000 000" has 25 characters) goes first, whole, as "…": then no start reads further than 28 characters.
 * LONG finds each row once, from its own start: never after a digit, nor at three digits after a digit, a dot or a comma and a space. What goes on after a dash, a slash or a colon ("-2000") goes with it.
 */
const ROW = String.raw`\d(?:[\d,.]|${SEP}(?=\d{3}(?!\d)))*`, LONG = new RegExp(String.raw`(?<!\d)(?!(?<=[\d.,]${SEP})\d{3}(?!\d))(?<row>${ROW})(?<to>\s?[-–/:]\s?${ROW})?`, 'g');
const long = (s: string): string => s.replace(LONG, (x, row: string, to?: string): string => (row.length > 28 ? '…' : to && to.length > 28 ? row + long(to) : x));
/** A number in groups of three: "150 000". */
const GROUPED = new RegExp(String.raw`^\d{1,3}(?:${SEP}\d{3})+$`);
/** What one match shows instead. */
const instead = (m: RegExpExecArray, t: string) => {
  const g = m.groups!, end = m.index + m[0].length;
  if (g.keep !== undefined || /^an?\s+(?:hundred|thousand|million)$/i.test(g.spelled ?? '')) return m[0];
  return g.bare !== undefined && !THEN.test(t.slice(end, end + 16)) ? '…' : `${g.said ?? ''}$…`;
};
/** Amounts out of what is shown. `bare` (all but the site alarm, whose "2,900 of 3,000 emails" is no money): numbers without a sign too, as above.
 * A bare number with no money word next to it may as well be a year, a zip code, a room or a card's last digits ("2019", "West Chester 19380", "ending in 4242"): hidden all the same, but as "…", without a "$" that would call it a price. */
export const unpriced = (s: string, bare = true) => {
  if (!bare) return long(s).replace(PRICE, '$…');
  const t = long(plain(s)); let out = '', i = 0, m: RegExpExecArray | null;
  for (MONEY.lastIndex = 0; (m = MONEY.exec(t)); ) {
    const end = m.index + m[0].length;
    if (m.groups!.row !== undefined) {
      // A row whose last group starts more than itself: an amount ("1500 dollars", "80/hr", "1500 total"), or a range ("2000 -3000"). A count or a time stays in the row ("150 000 pm" shows no "000").
      const last = end - /\d+$/.exec(m[0])![0].length; AT.lastIndex = last; const n = AT.exec(t);
      if (n && n.groups!.keep === undefined && (AT.lastIndex > end || n.groups!.bare === undefined || THEN.test(t.slice(end, end + 16)))) {
        // One number in groups of three goes as one with it: "150 000 -200 000" and "150 000/mo" are "…" and "$…", never "… -200 …".
        if (GROUPED.test(m[0])) { if (AT.lastIndex > end) { out += t.slice(i, m.index) + instead(n, t); i = MONEY.lastIndex = AT.lastIndex; continue; } }
        // Any other row ends before it: "call 555 0142 1500 dollars" is "call … $…" and "555 0142 1500 total" "… $… total", never one "…" that makes a phone number and a price one thing.
        else { out += `${t.slice(i, m.index)}…${t.slice(last - 1, last)}`; i = MONEY.lastIndex = last; continue; }
      }
    }
    out += t.slice(i, m.index) + instead(m, t); i = end;
  }
  return out + t.slice(i);
};

async function happened(since: Date, now = new Date()): Promise<Thing[]> {
  const out: Thing[] = [], at = since.toISOString(); // Newest first, so a busy day never hides what is new behind what was told.
  // Words from anybody, on every channel. Never Junk, never what a robot or a newsletter sent. Somebody's very first message is a new lead.
  for (const m of await q(`SELECT m.id::int, t.id::int AS thread, t.channel, m.subject, m.from_email, m.from_name, ${NAME} AS name, NULLIF(h.name, '') AS real, h.email AS address, m.created_at AS at, left(${UNREF('m.body')}, 600) AS body, m.headers->>'note' LIKE '%Book your free consultation%' AS book, EXISTS (SELECT 1 FROM google_leads g WHERE g.thread_id = t.id) AS google,
      NOT h.by_hand AND NOT EXISTS (SELECT 1 FROM messages o JOIN threads x ON x.id = o.thread_id WHERE x.person_id = h.id AND o.id < m.id) AS first
      FROM messages m JOIN threads t ON t.id = m.thread_id JOIN people h ON h.id = t.person_id
      WHERE m.direction = 'in' AND m.created_at > $1 AND t.folder <> 'junk' AND NOT m.headers ? 'robot' AND NOT m.headers ? 'bulk' AND NOT m.headers ? 'booked' AND COALESCE(m.headers->>'auto', '') <> 'true' ORDER BY m.id DESC LIMIT 100`, [at])) {
    if (m.channel === 'email' && codeMail(m.from_email, m.from_name, m.subject)) continue; // A code or an activation link from a service is no news, wherever it landed. A person's words about a code still ring (sort.ts codeMail).
    if (!m.real && m.address) m.name = nameOf(m.address)[0] || m.name; // The name the inbox shows (Add.tsx called): the short form asks for none, so dana.whitfield@… is Dana Whitfield.
    const where = m.google ? 'Google lead form' : CHANNEL[m.channel] ?? 'Message', said = short(m.body) || (m.channel === 'site' ? (m.book ? 'Asked for a free consultation' : 'Asked what it would cost') : 'Sent a photo or a file'), first = firstOf(m);
    out.push({ key: `m:${m.id}`, thread: m.thread, kind: m.first ? 'leads' : 'messages', tag: `thread-${m.thread}`, go: `#${m.thread}`, at: m.at, title: `${m.first ? 'New lead: ' : ''}${m.name} · ${where}`, body: said, chat: true, first,
      bare: m.first ? `New lead${first ? `: ${first}` : ''} · ${where}` : first ? `New message from ${first}` : `New message · ${where}` });
  }
  const who = `JOIN projects p ON p.id = r.project_id JOIN people h ON h.id = p.person_id`;
  for (const r of await q(`SELECT r.id::int, r.title, r.status, r.level, r."by", r.message_id, r.approved_at, r.created_at, r.updated_at, COALESCE(r.commit, r.preview_url, '') AS version, ${NAME} AS name, NULLIF(h.name, '') AS real FROM requests r ${who} WHERE r.created_at > $1 OR r.updated_at > $1 ORDER BY r.id DESC LIMIT 100`, [at])) {
    const base = { kind: 'requests' as const, tag: `request-${r.id}`, go: `#requests/${r.id}`, first: firstOf(r) };
    if (r.by === 'client' && !r.message_id && +new Date(r.created_at) > +since) out.push({ ...base, key: `r:${r.id}`, at: r.created_at, title: `${r.name} asked for a change`, body: short(r.title), bare: `${r.name} asked for a change` });
    if (r.status === 'new' && (r.level === 'alex' || r.level === 'flagged')) { const t = r.level === 'flagged' ? 'Be careful with this request' : 'A request needs you'; out.push({ ...base, key: `rl:${r.id}:${r.level}`, at: r.updated_at, title: t, body: short(`${r.name}: ${r.title}`), bare: t }); }
    if (r.status === 'ready' && !r.approved_at) out.push({ ...base, key: `ra:${r.id}:${sha(String(r.version)).slice(0, 12)}`, at: r.updated_at, title: 'A change is ready for your OK', body: short(`${r.name}: ${r.title}`), bare: 'A change is ready for your OK' });
  }
  // A client writing in the client area about a request.
  for (const n of await q(`SELECT n.id::int, n.request_id::int AS request, left(n.text, 600) AS text, n.created_at AS at, ${NAME} AS name, NULLIF(h.name, '') AS real FROM request_notes n JOIN requests r ON r.id = n.request_id ${who} WHERE n.who = 'client' AND n.created_at > $1 ORDER BY n.id DESC LIMIT 100`, [at])) {
    const first = firstOf(n);
    out.push({ key: `n:${n.id}`, kind: 'messages', tag: `request-${n.request}`, go: `#requests/${n.request}`, at: n.at, title: `${n.name} · Client portal`, body: short(n.text), chat: true, first, bare: first ? `New message from ${first}` : 'New message · Client portal' });
  }
  for (const o of await q(`SELECT o.id::int, o.title, o.status, o.answered_at AS at, ${NAME} AS name, NULLIF(h.name, '') AS real FROM proposals o JOIN people h ON h.id = o.person_id WHERE o.status IN ('accepted','declined') AND o.answered_at > $1 ORDER BY o.id DESC LIMIT 50`, [at])) {
    const t = o.status === 'accepted' ? `${o.name} accepted and signed` : `${o.name} said no to the proposal`;
    out.push({ key: `p:${o.id}:${o.status}`, kind: 'deals', tag: `proposal-${o.id}`, go: `#proposal/${o.id}`, at: o.at, title: t, body: short(o.title), bare: t, first: firstOf(o) });
  }
  for (const d of await q(`SELECT d.id::int, d.project_id::int AS project, d.title, d.status, d.answered_at AS at, ${NAME} AS name, NULLIF(h.name, '') AS real FROM deliverables d JOIN projects p ON p.id = d.project_id JOIN people h ON h.id = p.person_id WHERE d.status IN ('accepted','changes') AND d.answered_at > $1 ORDER BY d.id DESC LIMIT 50`, [at])) {
    const t = d.status === 'accepted' ? `${d.name} approved it` : `${d.name} asked for changes`;
    out.push({ key: `d:${d.id}:${d.status}:${+new Date(d.at)}`, kind: 'deals', tag: `project-${d.project}`, go: `#project/${d.project}`, at: d.at, title: t, body: short(d.title), bare: t, first: firstOf(d) });
  }
  // A check-in they sent (inputdocs.ts): what Alex waited for.
  for (const d of await q(`SELECT d.id::int, d.project_id::int AS project, d.title, d.sent_at AS at, ${NAME} AS name, NULLIF(h.name, '') AS real FROM input_docs d JOIN projects p ON p.id = d.project_id JOIN people h ON h.id = p.person_id WHERE d.status = 'done' AND d.sent_at > $1 ORDER BY d.id DESC LIMIT 50`, [at]).catch(() => [] as Row[])) {
    const t = `${d.name} sent their answers`;
    out.push({ key: `in:${d.id}`, kind: 'deals', tag: `project-${d.project}`, go: `#project/${d.project}`, at: d.at, title: t, body: short(d.title), bare: t, first: firstOf(d) });
  }
  // Paid on Stripe's page, by card, Affirm or Klarna (a payment Alex notes himself needs no notice), or a payment that was declined (by a card, or by Klarna or Affirm: `failed_by`).
  for (const y of await q(`SELECT y.id::int, y.project_id::int AS project, y.label, (y.amount + y.tax_cents / 100.0)::float8 AS total, y.paid_at, y.failed_at, y.paid_on, y.method, y.failed_by, ${NAME} AS name, NULLIF(h.name, '') AS real FROM payments y JOIN projects p ON p.id = y.project_id JOIN people h ON h.id = p.person_id
      WHERE (y.paid_at > $1 AND y.method IN ('Card','Affirm','Klarna')) OR (y.failed_at > $1 AND y.paid_on IS NULL) ORDER BY y.id DESC LIMIT 50`, [at])) {
    const base = { kind: 'money' as const, tag: `pay-${y.id}`, go: `#project/${y.project}`, first: firstOf(y), amount: y.total, label: short(y.label, 80) };
    if (y.paid_on && y.paid_at && +new Date(y.paid_at) > +since) out.push({ ...base, key: `y:${y.id}:paid`, at: y.paid_at, title: `${y.name} paid`, body: '', bare: `${y.name} paid` });
    else if (y.failed_at && !y.paid_on) out.push({ ...base, key: `y:${y.id}:failed:${+new Date(y.failed_at)}`, at: y.failed_at, title: `The payment of ${y.name} was declined${y.failed_by ? ` by ${y.failed_by}` : ''}`, body: '', bare: `The payment of ${y.name} was declined${y.failed_by ? ` by ${y.failed_by}` : ''}` });
  }
  for (const l of await q(`SELECT l.id, l.project_id::int AS project, l.cents, l.failed_at AS at, ${NAME} AS name, NULLIF(h.name, '') AS real FROM plans l JOIN projects p ON p.id = l.project_id JOIN people h ON h.id = p.person_id WHERE l.failed_at > $1 ORDER BY l.failed_at DESC LIMIT 50`, [at])) {
    out.push({ key: `pl:${sha(String(l.id)).slice(0, 16)}:${+new Date(l.at)}`, kind: 'money', tag: `plan-${l.project}`, go: `#project/${l.project}`, at: l.at, title: `The monthly payment of ${l.name} didn't go through`, body: '', bare: `The monthly payment of ${l.name} didn't go through`, first: firstOf(l), amount: l.cents / 100, label: 'Monthly payment' });
  }
  // A client on care waits for an answer, and WARN hours of the promised 24 are left (clocks.ts, reply.ts). Its arrival rang above, as a message or a request; this rings once more.
  // A look comes when something happens, not on the minute, so it can be later than WARN: the title says the hours that are really left. A fault here never stops the other pushes.
  for (const c of await clocks(now).catch((e) => { console.error('push: the 24-hour clocks', e); return []; })) {
    if (+new Date(c.warn) <= +since || +new Date(c.warn) > +now || c.late) continue;
    const h = Math.max(1, Math.min(WARN, Math.round((+new Date(c.by) - +now) / 3_600_000))), left = `${h} ${h === 1 ? 'hour' : 'hours'} left`;
    const first = /@|^\+?\d/.test(c.name) ? '' : c.name.trim().split(/\s+/)[0] ?? '', t = `${left} to answer ${c.name}`;
    out.push({ key: `c6:${c.place}:${c.id}:${+new Date(c.arrived)}`, kind: c.place === 'request' && !c.note ? 'requests' : 'messages', tag: `clock-${c.place}-${c.id}`, go: c.place === 'thread' ? `#${c.id}` : `#requests/${c.id}`, at: new Date(c.warn), title: t, body: short(c.words), bare: `${left} to answer ${first || 'a client'}`, first, loud: true });
  }
  // Calls booked, moved or cancelled at gerz.dev/call (booking.ts). The booking's own message in the inbox doesn't ring as well (above).
  const when = (t: string) => new Date(t).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: TZ });
  for (const b of await q(`SELECT b.id::int, b.name, b.idea, b.starts_at, b.created_at, b.moved_at, b.moves, b.cancelled_at, b.cancelled_by, b.person_id::int AS person, NULLIF(b.name, '') AS real FROM call_bookings b
      WHERE b.created_at > $1 OR b.moved_at > $1 OR (b.cancelled_at > $1 AND b.cancelled_by = 'them') ORDER BY b.id DESC LIMIT 50`, [at])) {
    const base = { kind: 'calls' as const, tag: `call-${b.id}`, go: b.person ? `#client/${b.person}` : '#calendar', first: firstOf(b) }, name = short(b.name, 60), t = when(b.starts_at);
    if (+new Date(b.created_at) > +since) out.push({ ...base, key: `cb:${b.id}`, at: b.created_at, title: `Call booked: ${name} · ${t}`, body: short(b.idea), bare: `Call booked · ${t}` });
    if (b.moved_at && +new Date(b.moved_at) > +since) out.push({ ...base, key: `cm:${b.id}:${b.moves}`, at: b.moved_at, title: `Call moved: ${name} · ${t}`, body: '', bare: `A call moved · ${t}` });
    if (b.cancelled_at && b.cancelled_by === 'them' && +new Date(b.cancelled_at) > +since) out.push({ ...base, key: `cc:${b.id}`, at: b.cancelled_at, title: `Call cancelled: ${name} · ${t}`, body: '', bare: `A call was cancelled · ${t}` });
  }
  // Sunday evening: fill in next week, so nobody books a time Alex is busy (#193). Once a week, and not after Alex looked.
  const wk = await (await import('./booking.js')).weekNote().catch(() => null);
  if (wk && +wk.at > +since) out.push({ key: wk.key, kind: 'calls', tag: 'week', go: '#calendar/week', at: wk.at, title: "Fill in next week's calendar", body: 'Add your work and personal times, so nobody books them.', bare: "Fill in next week's calendar", first: '' });
  // A login a client sent (secretbox.ts): what it is for and who, never anything of the login itself, which this server can't read anyway.
  for (const s of await q(`SELECT s.id::int, s.label, s.created_at AS at, h.id::int AS person, ${NAME} AS name, NULLIF(h.name, '') AS real FROM secret_box s JOIN projects p ON p.id = s.project_id JOIN people h ON h.id = p.person_id WHERE s.created_at > $1 AND s.secret IS NOT NULL ORDER BY s.id DESC LIMIT 50`, [at])) {
    const first = firstOf(s);
    out.push({ key: `sb:${s.id}`, kind: 'messages', tag: `login-${s.person}`, go: '#today', at: s.at, title: `A login arrived: ${short(s.label, 80)}`, body: `From ${s.name}. Open it in the admin with your passphrase.`, bare: first ? `A login arrived from ${first}` : 'A login arrived', first });
  }
  // The site's own check (watch.ts): something is broken, here or on a client's site in care.
  for (const w of await q(`SELECT key, title, means, since AS at FROM watch_problems WHERE open AND bad AND since > $1 ORDER BY since DESC LIMIT 20`, [at])) {
    out.push({ key: `w:${w.key}:${+new Date(w.at)}`, kind: 'alarm', tag: `alarm-${sha(w.key).slice(0, 12)}`, go: '#today', at: w.at, title: `Site alarm: ${short(w.title, 90)}`, body: short(w.means ?? ''), bare: `Site alarm: ${short(w.title, 90)}`, first: '' });
  }
  return out.sort((a, b) => +new Date(a.at) - +new Date(b.at));
}

/**
 * The business's own tax and filing dates (deadlines.ts), 14 and 3 days before each: under Payments, as money that is owed. Each counts for its day and the next,
 * and is claimed in push_sent like everything else, so it comes once. Its moment is now: in quiet hours it waits for the end of them, as it isn't news that came in then.
 */
async function reminded(now: Date): Promise<Thing[]> {
  return (await dueReminders(now).catch(() => [])).map((d) => ({ key: d.id, kind: 'money' as const, tag: `deadline-${d.key}`, go: '#money/deadlines', at: now, title: d.title, body: d.body, bare: d.title, first: '', label: d.body }));
}

/** The number on the app's icon: what Today calls "Needs you" (src/admin/Today.tsx counts it the same way). */
async function needsYou(): Promise<number | undefined> {
  try {
    const { today } = await import('./platform.js'), d: any = await today(), same = (a: Row, b: Row) => a.where === b.where && a.id === b.id;
    return d.waiting.length + d.next.filter((n: Row) => (n.card || !d.waiting.some((w: Row) => same(w, n))) && n.urgent).length + (d.deadlines ?? []).filter((x: Row) => x.urgent).length;
  } catch { return undefined; }
}

/* ---------- Sending ---------- */
export interface Note { title: string; body: string; tag: string; go: string; renotify: boolean; urgent: boolean; ttl: number }
const MAX = 10, EACH = 6, LOUD = 30, GAP = 1000;
/** Alex's devices, or a client's (client-push.ts): two tables, so neither ever gets what is meant for the other. */
type Table = 'push_devices' | 'client_push_devices';
/** One message to one device. Apple and Google take 4 KB; ours stays far below. Gone (404, 410): the device is forgotten. Never says more than that a push failed. */
async function deliver(d: Row, n: Note, badge: number | undefined, k: Keys, table: Table = 'push_devices'): Promise<boolean> {
  if (table !== 'push_devices' && table !== 'client_push_devices') return false;
  try {
    if (!pushHost(d.endpoint)) throw new Error('odd address');
    const text = Buffer.from(JSON.stringify({ title: n.title.slice(0, 120), body: n.body.slice(0, 240), tag: n.tag, go: n.go, renotify: n.renotify, ...(badge !== undefined && { badge }) }));
    if (text.length > 3000) throw new Error('too long');
    const r = await fetch(d.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(5000), body: encrypt(text, raw(d.p256dh), raw(d.auth)),
      headers: { authorization: vapid(d.endpoint, k), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(n.ttl), urgency: n.urgent ? 'high' : 'normal', topic: sha(n.tag).slice(0, 32) } });
    await r.body?.cancel().catch(() => {});
    if (r.status === 404 || r.status === 410) { await q(`DELETE FROM ${table} WHERE id = $1`, [d.id]); console.error('a push failed: the device is gone'); return false; }
    if (r.status < 200 || r.status > 299) throw new Error(String(r.status));
    await q(`UPDATE ${table} SET used_at = now(), failed = 0 WHERE id = $1`, [d.id]);
    return true;
  } catch (e) {
    console.error(`a push failed${/^\d{3}$/.test((e as Error).message) ? ` (${(e as Error).message})` : (e as Error).name === 'TimeoutError' ? ' (no answer)' : ''}`);
    await q(`UPDATE ${table} SET failed = failed + 1 WHERE id = $1`, [d.id]).catch(() => {});
    return false;
  }
}
/** For a client's own device (client-push.ts): the same sender, its own table, and no number on the icon, which on Alex's devices counts what needs him. */
export const deliverClient = (d: Row, n: Note, k: Keys) => deliver(d, n, undefined, k, 'client_push_devices');
async function send(all: Row[], notes: Note[], k: Keys) {
  const devices = all.filter((d) => pushHost(d.endpoint)); // An address that got into the database some other way is never called (deliver checks again).
  if (!notes.length || !devices.length) return 0;
  const badge = await needsYou();
  const done = await Promise.all(devices.map(async (d) => { let n = 0; for (const x of notes) if (await deliver(d, x, badge, k)) n++; return n; }));
  return done.reduce((a, b) => a + b, 0);
}

const WORDS: Record<Kind, [string, string]> = { messages: ['message', 'messages'], leads: ['new lead', 'new leads'], requests: ['request', 'requests'], deals: ['answer from a client', 'answers from clients'], money: ['payment', 'payments'], alarm: ['site alarm', 'site alarms'], calls: ['call', 'calls'] };
/** One notification for all that came in one conversation: the newest, with how many there were in the last few minutes. */
function compose(group: Thing[], before: { n: number; chats: number }, s: Settings): Note {
  const t = group.at(-1)!, n = group.length + before.n, chats = group.filter((x) => x.chat).length + before.chats, many = t.chat && chats > 1;
  // Amounts go before the count is added: "120 new messages" is no price. The site alarm's own numbers are no money either, so there only a sign makes one.
  const hide = (x = '') => (s.amounts ? x : unpriced(x.slice(0, 1000), t.kind !== 'alarm')); // Never more than is shown: the regex has no long text to chew on.
  let title = hide(s.text ? t.title : t.bare), body = hide(s.text ? t.body : '');
  if (t.kind === 'money') body = [hide(t.label), s.amounts && t.amount ? usd(t.amount) : ''].filter(Boolean).join(', ');
  if (many) { if (s.text) body = `${chats} new messages. The last: ${body}`; else title = t.first ? `${chats} new messages from ${hide(t.first)}` : `${chats} new messages`; }
  return { title, body, tag: t.tag, go: t.go, renotify: n === group.length, urgent: t.kind === 'alarm' || !!t.chat || !!t.loud, ttl: t.kind === 'alarm' ? 6 * 3600 : 86_400 };
}

/** Looks at what is new and tells it. Two at once never tell the same thing: each thing is claimed in push_sent first. */
export async function scan(now = new Date()) {
  const k = keys(); if (!k) return;
  const devices = await q(`SELECT id, endpoint, p256dh, auth FROM push_devices WHERE vapid = $1 ORDER BY id`, [k.pub]); if (!devices.length) return;
  const s = await settings(), since = new Date(Math.max(+now - WINDOW, +new Date(s.since ?? 0)));
  if (Math.random() < 0.05) await q(`DELETE FROM push_sent WHERE at < now() - interval '3 days'`);
  const all = [...(await happened(since, now)), ...(await reminded(now))].filter((t) => s.kinds[t.kind] || (t.kind === 'leads' && s.kinds.messages)); // A new lead is a message too.
  if (!all.length) return;
  const told = new Set((await q(`SELECT key FROM push_sent WHERE key = ANY($1)`, [all.map((t) => t.key)])).map((r) => r.key)), wait = await waits(all.filter((t) => !told.has(t.key))), fresh = all.filter((t) => !told.has(t.key) && !wait.has(t.key));
  if (wait.size) again2();
  if (!fresh.length) return;
  // Quiet hours: only the alarm, if Alex wants it. Afterwards, what waited comes as one notification.
  const quiet = quietAt(hourIn(now), s.quiet), held = quiet ? [] : fresh.filter((t) => quietAt(hourIn(t.at), s.quiet) && !(t.kind === 'alarm' && s.quiet.alarm));
  const go = fresh.filter((t) => (quiet ? t.kind === 'alarm' && s.quiet.alarm : !held.includes(t)));
  const list = [...go, ...held]; if (!list.length) return;
  const mine = new Set((await q(`INSERT INTO push_sent (key, tag) SELECT * FROM unnest($1::text[], $2::text[]) ON CONFLICT (key) DO NOTHING RETURNING key`, [list.map((t) => t.key), list.map((t) => (held.includes(t) ? 'quiet' : t.tag))])).map((r) => r.key));
  const ours = go.filter((t) => mine.has(t.key)), waited = held.filter((t) => mine.has(t.key)), groups = new Map<string, Thing[]>();
  for (const t of ours) groups.set(t.tag, [...(groups.get(t.tag) ?? []), t]);
  // Messages have keys m: and n:. The rest counts for "quietly" but not for "3 new messages".
  const before = new Map((await q(`SELECT tag, count(*)::int AS n, count(*) FILTER (WHERE key ~ '^[mn]:')::int AS chats FROM push_sent WHERE tag = ANY($1) AND at > now() - interval '${BURST}' AND NOT key = ANY($2) GROUP BY tag`, [[...groups.keys()], [...mine]])).map((r) => [r.tag, { n: r.n as number, chats: r.chats as number }]));
  // A flood, such as a robot sending the form from many addresses, rings at most EACH times in one look and LOUD times in ten minutes.
  // The rest, oldest first, goes into one notification that only counts it and changes quietly. The site alarm always rings.
  const rung = (await one(`SELECT count(DISTINCT tag)::int AS n FROM push_sent WHERE at > now() - interval '10 minutes' AND tag NOT IN ('quiet', 'more') AND NOT key = ANY($1)`, [[...mine]]))!.n;
  const gs = [...groups.values()].sort((x, y) => +new Date(x.at(-1)!.at) - +new Date(y.at(-1)!.at)), calm = gs.filter((g) => g[0].kind !== 'alarm');
  const extra = calm.slice(0, Math.max(0, calm.length - Math.max(0, Math.min(EACH, LOUD - rung))));
  const notes = gs.filter((g) => !extra.includes(g)).map((g) => compose(g, before.get(g[0].tag) ?? { n: 0, chats: 0 }, s));
  if (extra.length) {
    await q(`UPDATE push_sent SET tag = 'more' WHERE key = ANY($1)`, [extra.flat().map((t) => t.key)]);
    const n = (await one(`SELECT count(*)::int AS n FROM push_sent WHERE tag = 'more' AND at > now() - interval '10 minutes'`))!.n;
    notes.push({ title: 'More came in', body: `${n} more in the last ten minutes. Open the admin to see ${n === 1 ? 'it' : 'them'}.`, tag: 'more', go: '#today', renotify: false, urgent: false, ttl: 86_400 });
  }
  if (waited.length) {
    const count = new Map<Kind, number>(); for (const t of waited) count.set(t.kind, (count.get(t.kind) ?? 0) + 1);
    notes.unshift({ title: 'While it was quiet', body: `${[...count].map(([x, n]) => `${n} ${WORDS[x][n === 1 ? 0 : 1]}`).join(', ')}.`, tag: 'quiet', go: '#today', renotify: true, urgent: false, ttl: 86_400 });
  }
  await send(devices, notes, k);
}

/**
 * While the assistant decides whether a stranger's new message is obvious spam (sort.ts judge), only that message waits, at most HOLD from when it was first held here: what it moves to Unrelated rings nobody.
 * Nothing else ever waits for it: a site alarm, a payment, a client, somebody Alex knows, or a message whose conversation it can't move. They go in this look; the held one in a look of its own afterwards.
 */
const heldSince = new Map<string, number>();
async function waits(fresh: Thing[]): Promise<Set<string>> {
  const t0 = Date.now(); for (const [x, at] of heldSince) if (t0 - at > 4 * HOLD) heldSince.delete(x);
  const young = fresh.filter((t) => t.key.startsWith('m:') && t.thread && t0 - (heldSince.get(t.key) ?? t0) < HOLD);
  if (!young.length || !judgingNow()) return new Set();
  const can = new Set((await q(`SELECT t.id::int FROM threads t JOIN people h ON h.id = t.person_id WHERE t.id = ANY($1) AND ${MOVABLE('t', 'h')}`, [[...new Set(young.map((t) => t.thread))]])).map((r) => r.id as number));
  const held = young.filter((t) => can.has(t.thread!)); for (const t of held) if (!heldSince.has(t.key)) heldSince.set(t.key, t0);
  return new Set(held.map((t) => t.key));
}
/** The look for what was held: once the deciding is over, or HOLD has passed. Never inside `busy`, so no other look waits for it. */
let after: Promise<void> | null = null;
function again2() { if (!after) after = judged(HOLD).then(() => { after = null; return look(0).then(() => after ?? undefined); }); }

let busy: Promise<void> | null = null, again = -1, began = 0, looked = 0;
/**
 * Tells what is new. A call while one runs makes it look once more afterwards, so nothing waits for the next one. Never throws.
 * `gap`: a look that a call from outside starts waits until GAP after the last one began. A robot's form gets "thanks" all the same (app.ts), so a flood of them starts at most one look a second here.
 */
export function pushes(gap = 0): Promise<void> {
  if (!keys()) return Promise.resolve();
  return look(gap).then(() => after ?? undefined); // What was held is told before the caller's work ends (later.ts keeps it running on Vercel).
}
function look(gap: number): Promise<void> {
  if (busy) { again = Math.max(again, gap); return busy; }
  let wait = gap;
  busy = (async () => {
    do { again = -1; const rest = began + wait - Date.now(); if (rest > 0) await new Promise((ok) => setTimeout(ok, rest)); began = Date.now(); await scan().catch(() => console.error('a push failed')); wait = again; } while (wait >= 0);
  })().finally(() => { busy = null; });
  return busy;
}
const ARRIVES = /^(whatsapp|instagram|mail\/(improvmx|resend)|lead|review|book|book\/(move|cancel)|google\/leads|worker\/report|stripe|portal\/.+|pay\/.+)$/, LOOKS = /^(t|ads|watch|trouble|tick)$/;
/**
 * For app.ts, after every call that was let in: what came from outside is told at once; visits and the hourly look only every ten minutes, for what waited for the end of quiet hours.
 * A stranger's POST that was turned away (a wrong signature or key) starts nothing. One that hears "thanks" all the same (a robot's form, a sign-in code) does, but never more than one look a second.
 */
export function pushAfter(req: Request, status: number): Promise<void> {
  if (!keys() || status >= 400) return Promise.resolve();
  const url = new URL(req.url), path = (url.searchParams.get('path') ?? url.pathname.replace(/^\/api\/?/, '')).replace(/^\/|\/$/g, ''); // As in app.ts.
  if (req.method === 'POST' && ARRIVES.test(path)) return pushes(GAP);
  if (LOOKS.test(path) && Date.now() - looked > 600_000) { looked = Date.now(); return pushes(GAP); }
  return Promise.resolve();
}

/* ---------- The admin: admin/push ---------- */
const device = (v: unknown) => { const d = str(v, 64); return /^[\w-]{16,64}$/.test(d) ? d : ''; };
async function page(k: Keys, me: string) {
  const s = await settings();
  const devices = await q(`SELECT id::int, name, created_at, used_at, failed, device = $1 AS this, vapid <> $2 AS old FROM push_devices ORDER BY created_at`, [me, k.pub]);
  return { ready: true, key: k.pub, most: MAX, settings: { kinds: s.kinds, text: s.text, amounts: s.amounts, quiet: s.quiet }, devices };
}
/** GET admin/push?device=: the settings and the devices. POST subscribe, remove, test, settings. Only Alex: app.ts calls it after requireOwner. Without keys, there is nothing here. */
export async function pushAdmin(what: string, post: boolean, b: Row, url: URL) {
  const k = keys(); if (!k) throw new Fail(404, 'Not found.');
  const me = device(post ? b.device : url.searchParams.get('device'));
  if (!post) return page(k, me);
  if (what === 'subscribe') {
    const sub = b.subscription && typeof b.subscription === 'object' ? b.subscription : {}, endpoint = sub.endpoint, p256dh = sub.keys?.p256dh, auth = sub.keys?.auth;
    if (!me) throw new Fail(400, 'This device has no name yet. Load the page again.');
    if (!pushHost(endpoint)) throw new Fail(400, "This browser's push service isn't one the admin knows (Apple, Google, Mozilla or Microsoft).");
    if (!bytes(p256dh, 65, 4) || !bytes(auth, 16)) throw new Fail(400, "This browser's keys could not be read.");
    const name = str(b.name, 60).replace(/[^\p{L}\p{N} ,.'()-]/gu, '') || 'A device';
    await tx(async () => {
      await q(`SELECT pg_advisory_xact_lock(hashtext('push_devices'))`);
      const n = (await one(`SELECT count(*)::int AS n, count(*) FILTER (WHERE device <> $1 AND endpoint <> $2)::int AS others FROM push_devices`, [me, endpoint]))!;
      if (n.others >= MAX) throw new Fail(409, `${MAX} devices get notifications already. Remove one first.`);
      // From the first device on: only what happens from now, not the last hours all at once.
      if (!n.n) await q(`INSERT INTO settings VALUES ('push', jsonb_build_object('since', now())) ON CONFLICT (key) DO UPDATE SET value = settings.value || jsonb_build_object('since', now())`);
      await q(`DELETE FROM push_devices WHERE endpoint = $1 AND device <> $2`, [endpoint, me]);
      await q(`INSERT INTO push_devices AS x (device, endpoint, p256dh, auth, vapid, name) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (device) DO UPDATE SET endpoint = EXCLUDED.endpoint, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, vapid = EXCLUDED.vapid, name = EXCLUDED.name, failed = 0`, [me, endpoint, b64(raw(p256dh)), b64(raw(auth)), k.pub, name]);
    });
    return page(k, me);
  }
  if (what === 'remove') {
    // Another device from the list by its number, or this one.
    const id = Number.isInteger(b.id) ? b.id : 0;
    if (!me && !id) throw new Fail(400, 'Which device?');
    await q(id ? `DELETE FROM push_devices WHERE id = $1` : `DELETE FROM push_devices WHERE device = $1`, [id || me]);
    return page(k, me);
  }
  if (what === 'test') {
    await limit('push:test', 30, 3600);
    const d = await q(`SELECT id, endpoint, p256dh, auth FROM push_devices WHERE device = $1 AND vapid = $2`, [me, k.pub]);
    if (!d.length) throw new Fail(404, 'Notifications are not on for this device. Turn them on first.');
    const sent = await send(d, [{ title: 'Notifications work', body: 'This is how gerz.dev tells you when somebody needs you.', tag: 'test', go: '#notifications', renotify: true, urgent: true, ttl: 300 }], k);
    if (!sent) throw new Fail(502, "The test didn't go out. Try again in a minute. If it keeps failing, turn notifications off and on again on this device.");
    return { ...(await page(k, me)), sent };
  }
  if (what === 'settings') {
    const old = await settings(), v = b.settings && typeof b.settings === 'object' ? b.settings : {}, next = settingsOf({ ...old, ...v, kinds: { ...old.kinds, ...(v.kinds ?? {}) }, quiet: { ...old.quiet, ...(v.quiet ?? {}) }, since: old.since });
    await q(`INSERT INTO settings VALUES ('push', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(next)]);
    return page(k, me);
  }
  throw new Fail(404, 'Not found.');
}
