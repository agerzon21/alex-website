import { safe } from './outside.js';
import { amounts, daysIn, unbacked } from './promises.js';

/**
 * Takes out of a text who it was about, by fixed rules: names, addresses, numbers, days, and prices that stand in no price list. Each becomes a word in square brackets, such as [name].
 * Should one ever be copied into a reply, the reply box says that there is a gap to fill in.
 */
export interface Who { /** Names of people, as written. */ names: string[]; /** Names of businesses and projects. */ firms: string[]; emails: string[]; phones: string[] }
export interface Clean { text: string; /** What was taken out, as it stood there. */ out: string[]; /** The names among them that nobody told us. */ names: string[] }

const B = '(?<![\\p{L}\\p{N}])', E = '(?![\\p{L}\\p{N}])', esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
/** Without accents and with plain quotes, and exactly as long as before, so a place in one is the same place in the other. */
const fold = (s: string) => s.replace(/[’‘ʼ`´]/g, "'").replace(/[^\x00-\x7f]/g, (c) => { const n = c.normalize('NFD')[0]; return n.length === 1 ? n : c; });
/** What is written in one way only: no look-alike signs, nothing invisible. */
const even = (s: string) => s.normalize('NFKC').replace(/\r\n?/g, '\n').replace(/(?![\n\t])[\p{Cc}\p{Cf}͏︀-️]/gu, '').replace(/[  -  ]/g, ' ');

/* ---------- Addresses and numbers ---------- */
const AT = '(?:at|arroba|собака|@)', DOT = '(?:dot|punto|точка|\\.)', WORD = '[\\p{L}\\p{N}_+-]+', ROUND = (w: string) => `\\s*[(\\[{]\\s*${w}\\s*[)\\]}]\\s*`, APART = '\\s+(?:dot|punto|точка)\\s+';
const EMAIL = [/[^\s@<>()[\]",;:]+ ?@ ?[\p{L}\p{N}-]+(?:(?:\.| \. ?)[\p{L}\p{N}-]+)+/gu, new RegExp(`${B}${WORD}(?:(?:${ROUND(DOT)}|${APART}|\\.)${WORD})*${ROUND(AT)}${WORD}(?:(?:${ROUND(DOT)}|${APART}|\\.)${WORD})*`, 'giu'), new RegExp(`${B}${WORD}(?:(?:${APART}|\\.)${WORD})*\\s+(?:at|arroba|собака)\\s+${WORD}(?:${APART}${WORD})+`, 'giu')];
const ENDS = 'com|net|org|io|app|dev|co|us|biz|info|shop|store|site|online|studio|salon|photography|photo|design|art|me|tv|ai|test|example|edu|gov|ru|ua|es|mx|uk|ca|de|br|pt|eu|рф|укр';
const LINK = [/(?:https?:\/\/|www\.)[^\s<>()\]]+(?<![.,;:!?])/giu, new RegExp(`${B}www\\s+(?:${WORD}\\s+){1,4}(?:dot|punto|точка)\\s+(?:${ENDS})${E}`, 'giu'), new RegExp(`${B}${WORD}(?:\\s+(?:dot|punto|точка)\\s+|\\s*[(\\[]\\s*(?:dot|punto|точка)\\s*[)\\]]\\s*)(?:${ENDS})${E}`, 'giu'), new RegExp(`${B}(?:[\\p{L}\\p{N}-]+\\.)+(?:${ENDS})${E}(?:/[^\\s<>()\\]]*(?<![.,;:!?]))?`, 'giu')];
const HANDLE = [/(?<![\p{L}\p{N}])@[\p{L}\p{N}_.]+[\p{L}\p{N}_]/gu, /(?<=(?<!\p{L})(?:instagram|insta|ig|facebook|fb|tiktok|telegram|whatsapp|snapchat)(?:(?: is| name is| handle is)? ?[:=] ?| (?:is|handle|name|user) ))[\p{L}\p{N}_.]{2,}[\p{L}\p{N}_]/giu];
const DIGIT = 'zero|oh|one|two|three|four|five|six|seven|eight|nine|cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|ноль|один|два|три|четыре|пять|шесть|семь|восемь|девять|double|doble|\\d{1,4}';
const PHONE = [/(?<![\p{L}\p{N}$€£])\+?\(?\d(?:[ \t().\-–/·]{0,3}\d){6,14}(?!\d)/gu, new RegExp(`${B}(?:(?:${DIGIT})[ ,.-]{1,2}){6,}(?:${DIGIT})${E}`, 'giu')];
const STATES = 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming|Puerto Rico|Mexico|México|Canada|España|Spain|Ukraine|Украин\\p{L}+|Росси\\p{L}+';
const CODES = 'A[KLRZ]|C[AOT]|D[CE]|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY]', CAP = "\\p{Lu}[\\p{L}'.-]*";
const PLACE = [
  new RegExp(`${B}\\d{1,6}\\p{L}? (?:[NSEW]\\.? |(?:North|South|East|West) )?(?:(?:${CAP}|\\d+(?:st|nd|rd|th)) ){1,4}(?:Street|St|Avenue|Ave|Road|Rd|Lane|Ln|Drive|Dr|Boulevard|Blvd|Way|Court|Ct|Place|Pl|Highway|Hwy|Pike|Circle|Terrace|Parkway|Pkwy|Square|Sq)${E}\\.?(?:,? (?:Apt|Suite|Ste|Unit|Floor|#)\\.? ?[\\p{L}\\p{N}-]+)?`, 'gu'),
  /(?<![\p{L}\p{N}])(?:(?:calle|avenida|av\.|plaza|carrera|улиц[аеуы]|проспект\p{L}?|вулиц[яі]) |(?:ул|просп|вул)\. ?)[^\n,.;!?]{2,40}(?:,? ?(?:n[º°o]?\.? ?|д\. ?|дом )?\d+\p{L}?)?/giu,
  new RegExp(`${B}(?:${CAP} ){0,2}${CAP}, ?(?:${CODES}|${STATES})${E}(?: \\d{5}(?:-\\d{4})?)?`, 'gu'), new RegExp(`${B}(?:${STATES}|(?:${CODES}) \\d{5}(?:-\\d{4})?)${E}`, 'gu'),
];
const CLOCK = /(?<![\p{L}\p{N}$])(?:\d{1,2}(?::\d\d)? ?(?:[ap]\. ?m\.|[ap]m(?!\p{L}))|\d{1,2}:\d\d)(?: (?:Eastern|Central|Mountain|Pacific|E[SD]?T|C[SD]?T|P[SD]?T)(?!\p{L}))?/giu;
const ONES = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety';
const SPELLED = [new RegExp(`${B}(?:(?:${ONES}|a|\\d+)[ -])+(?:hundred|thousand|grand)(?:(?: and)?[ -](?:${ONES}|hundred))*(?: (?:dollars|bucks))?${E}`, 'giu'), /(?<![\p{L}\p{N}])\$?\d+(?:[.,]\d+)? ?k(?![\p{L}\p{N}])/giu,
  /(?<!\p{L})(?:(?:dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez) )?mil(?: (?:cien|ciento|doscientos|trescientos|cuatrocientos|quinientos|seiscientos|setecientos|ochocientos|novecientos)(?: \p{L}+(?: y \p{L}+)?)?)? dólares|(?<!\p{L})(?:doscient|trescient|cuatrocient|quinient|seiscient|setecient|ochocient|novecient)[oa]s(?: (?:\p{L}+ y )?\p{L}+)?(?: dólares)?(?!\p{L})/giu, /(?<!\p{L})(?:(?:одн\p{L}+|две|три|четыре|пять|шесть|семь|восемь|девять|десять|\d+) )?тысяч\p{L}*(?: (?:сто|двести|\p{L}+(?:ста|сот)))?(?: \p{L}+десят)?(?: доллар\p{L}*)?(?!\p{L})/giu];
const YEAR = /^(?:19|20)\d\d$/;

/* ---------- Names ---------- */
/** Names that are words too. They only count with a capital, and the second kind not at the beginning of a sentence either. */
const WORDS = new Set('will may mark hope grace faith joy april june rose art grant bill chase drew frank gene guy jack pat rob sue ray miles dale dean chip penny sunny summer autumn olive ivy iris lily daisy violet ruby pearl crystal amber ginger rich page cook baker mason hunter carter porter fisher bishop king knight prince young long short white black brown green gray grey stone wood woods forest rivers lake hill field marsh fox wolf bird rosa flor luz sol mar paz cruz reyes santos blanco rubio dolores mercedes consuelo linda bella вера надежда любовь роза лев мир'.split(' '));
const STARTS = new Set(['will', 'may', 'hope', 'mark', 'grant', 'chase', 'long', 'young', 'short']), SMALL = new Set(['de', 'la', 'del', 'los', 'las', 'van', 'von', 'der', 'and', 'the', 'for', 'our', 'your', 'jr', 'mrs', 'miss', 'llc', 'inc', 'ltd']), FREE = /^(?:gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|icloud|me|mac|aol|proton|protonmail|gmx|mail|yandex|ukr|bk|list|inbox|rambler|comcast|verizon|att|web|example|test)$/i;
const OWNER = /^(?:alex|gerzon|alex gerzon|gerz(?:\.dev)?)$/i, ROLE = /^(?:info|hello|hola|contact|office|mail|email|admin|sales|booking|bookings|team|support|service|shop|store|studio|me|the|my)$/i;
/** Cyrillic names change their ends: Анна, Анне, Анной. */
const forms = (w: string) => { const c = /\p{Script=Cyrillic}/u.test(w); return c && w.length > 3 ? `${esc(w.replace(/[аяйьеоиіїы]+$/iu, ''))}\\p{L}{0,3}` : c && w.length === 3 ? `${esc(w.replace(/[аяйь]$/iu, ''))}\\p{L}{0,2}` : esc(w); };
/** Also with spaces, dots or dashes between the letters, as people write what a robot shouldn't read. */
const spread = (w: string) => (w.length > 3 ? `|${[...w].map(esc).join('[ ._-]')}` : '');
/** "rosassalon" from an address is "Rosa's Salon" in a text. */
const loose = (w: string) => [...w.replace(/[^\p{L}\p{N}]/gu, '')].map(esc).join("[ '&.-]{0,3}");
const begins = (s: string, at: number) => /(?:^|[\n.!?:¿¡"“(•-])\s*$/u.test(s.slice(0, at));

function names(who: Who, vocab: Set<string>, hit: (re: RegExp, as: string, ok?: (m: string, at: number, whole: string) => boolean) => void) {
  const people = new Set<string>(), firms = new Set(who.firms.map((f) => fold(even(f)).trim()).filter((f) => f.replace(/[^\p{L}\p{N}]/gu, '').length > 2 && !OWNER.test(f)));
  for (const n of who.names.map((x) => fold(even(x)).trim())) { if (n && !OWNER.test(n)) people.add(n); for (const t of n.split(/[\s,.()"]+/)) { people.add(t); for (const x of t.split('-')) people.add(x); } }
  for (const e of who.emails) { const [own, at = ''] = e.toLowerCase().split('@'), host = at.split('.').slice(0, -1).at(-1) ?? ''; for (const t of own.split(/[^\p{L}]+/u)) if (t.length > 3 && !ROLE.test(t) && !vocab.has(t)) people.add(t); if (host.length > 4 && !FREE.test(host) && !vocab.has(host)) firms.add(host); }
  const upper = (m: string) => /^\p{Lu}/u.test(m);
  for (const f of [...firms].sort((a, b) => b.length - a.length)) {
    const plain = f.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase(), one = !/[\s-]/.test(f) && (vocab.has(plain) || WORDS.has(plain));
    hit(new RegExp(`${B}(?:${loose(f)})${E}`, 'giu'), '[company]', one ? (m) => upper(m) : undefined);
  }
  for (const p of [...people].sort((a, b) => b.length - a.length)) {
    const low = p.toLowerCase(); if (p.length < 2 || (p.length < 3 && !/\p{Script=Cyrillic}|\p{Lo}/u.test(p) && !/^\p{Lu}/u.test(p)) || SMALL.has(low) || OWNER.test(p) || !/\p{L}{2}/u.test(p)) continue;
    const word = p.length < 4 || WORDS.has(low) || vocab.has(low);
    hit(new RegExp(`${B}(?:${p.split(/\s+/).map(forms).join('\\s+')}${/\s/.test(p) ? '' : spread(p)})${E}`, 'giu'), '[name]', (m, at, whole) => (!word || upper(m) || (m.length > p.length && !/\s/.test(p) && p.length * 2 - 1 === m.length)) && !(STARTS.has(low) && begins(whole, at) && !/^\s*(?:[,.!?\n]|$)/.test(whole.slice(at + m.length))));
  }
  for (const f of firms) for (const t of f.split(/[^\p{L}\p{N}]+/u)) if (t.length > 3 && !vocab.has(t.toLowerCase()) && !SMALL.has(t.toLowerCase())) hit(new RegExp(`${B}${forms(t)}${E}`, 'giu'), '[company]', (m) => upper(m));
}

/* ---------- Names nobody told us ---------- */
const KNOWN = `I I'm I've I'd I'll Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December English Spanish Russian Ukrainian Portuguese American Mexican Italian French Christmas Easter Thanksgiving Halloween New Year Eastern Alex Gerzon Hi Hello Hey Dear Hola Thanks Thank Best Regards Sincerely Cheers Yes No OK Okay Sorry Sure Well Package When Kind
 Instagram Facebook WhatsApp TikTok YouTube Google Gmail Outlook Excel Word Shopify WordPress GoDaddy PayPal Venmo Zelle Stripe Square Apple Android iPhone iPad Windows Wix Squarespace Booksy Vagaro Etsy Amazon Yelp Uber Zoom Mr Mrs Ms Dr Привет Здравствуйте Добрый Спасибо`.split(/\s+/);
const GREET = /(?<=^[ \t>]*(?:hi|hello|hey|dear|hola|buenos días|buenas tardes|buenas|estimad[oa]|olá|привет|здравствуйте|добрый день|добрый вечер|уважаем\p{L}{2}|вітаю|привіт)[ ,]+)(?!(?:there|all|team|everyone|alex|again|and|sir|madam)(?!\p{L}))[\p{L}'’.-]+(?: [\p{Lu}][\p{L}'’.-]*){0,3}(?=[ \t]*[,.!:\n]|[ \t]*$)/gimu;
const SAYS = /(?<=(?<!\p{L})(?:my name is|my name's|name is|this is|i am called|me llamo|mi nombre es|soy|меня зовут|мене звати|это) )(?!(?:the|a|an|my|our|your|what|why|how|not|all|just|one|la|el|un|una|de|mi|su)(?!\p{L}))\p{L}[\p{L}'’-]+(?: (?!(?:and|i|my|from|with|the|of|in|we|at|here|y|de|del|en|con|tengo|mi|и|у|из|в|я|мне)(?!\p{L}))\p{L}[\p{L}'’-]+){0,2}/giu;
const CALLED = /(?<=(?<!\p{L})(?:called|named|is called|se llama|llamad[oa]|называется|называется) ["“«]?)(?!(?:a|an|the|it|me|them|you|him|her|us|back|for|to|un|una|el|la)(?!\p{L}))[\p{L}\p{N}'’&-]+(?: (?!(?:and|in|on|with|that|which|for|but|is|at|y|en|con|que|и|в)(?!\p{L}))[\p{L}\p{N}'’&-]+){0,3}/giu;
const IN = /(?<!\p{L})(?:in|near|from|around|outside|downtown|en|desde|cerca de|в|из|под|около|у|біля)(?: the| downtown| north| south| east| west| New| San| Los| La| El)? $/iu;
/** Words with a capital in the middle of a sentence, which in English, Spanish and Russian are names. */
function guessed(s: string, vocab: Set<string>): [number, number, string][] {
  const tokens = [...s.matchAll(/(?<![\p{L}\p{N}[])\p{L}[\p{L}'’-]*/gu)], allow = new Set(KNOWN.map((x) => x.toLowerCase())), caps = tokens.filter((t) => /^\p{Lu}/u.test(t[0]) && !begins(s, t.index));
  if (tokens.length > 6 && caps.length > tokens.length * 0.45) return []; // Everything Has A Capital Here, so it says nothing.
  const bare = (w: string) => fold(w).toLowerCase().replace(/'s$|s'$/, ''), odd = (w: string) => /^\p{Lu}/u.test(w) && !allow.has(bare(w)) && !allow.has(bare(w).replace(/s$/, '')) && !allow.has(w.toLowerCase()) && !vocab.has(bare(w)) && !(w.length < 5 && w === w.toUpperCase());
  const hit = tokens.map((t) => odd(t[0]) && !begins(s, t.index));
  // "Maria Lopez is my sister" and "Maria and I run it": the first word belongs to it.
  tokens.forEach((t, i) => { if (hit[i] || !odd(t[0]) || t[0].length < 3) return; const next = s.slice(t.index + t[0].length); if ((hit[i + 1] && /^ $/.test(s.slice(t.index + t[0].length, tokens[i + 1].index))) || /^(?:'s| and I | and my | is my | y yo | и я )/i.test(next)) hit[i] = true; });
  const all = new Set(tokens.filter((_, i) => hit[i]).map((t) => bare(t[0])));
  const out: [number, number, string][] = [];
  tokens.forEach((t, i) => {
    if (!hit[i] && !(odd(t[0]) && all.has(bare(t[0])))) return;
    const p = out.at(-1), before = s.slice(0, t.index), place = IN.test(before) || (p?.[2] === '[place]' && /^[ -]$/.test(s.slice(p[1], t.index)));
    out.push([t.index, t.index + t[0].length - (/['’]s$/.test(t[0]) ? 2 : 0), place ? '[place]' : '[name]']);
  });
  return out;
}

/** "What happens today when somebody cancels?" names no day. */
const day = (x: string) => !/^(?:today|tonight|hoy|esta noche|сегодня|сьогодні|hoje)$/i.test(x);
/** `guess`: also what only looks like a name. That is for the first look, which Alex checks; what Alex writes afterwards only loses what is known to belong to somebody. */
const GAP = /\[(?:name|company|place|amount|share|day|time|number|email|phone|web address|left out)\]/;
export function scrub(raw: string, who: Who, o: { prices: string[]; vocab: Set<string>; guess?: boolean }): Clean {
  let s = safe(even(raw)); const out: string[] = [], found: string[] = [];
  // Every change leaves brackets that the next rule doesn't look into.
  const swap = (list: [number, number, string][]) => { for (const [a, z, as] of list.sort((x, y) => y[0] - x[0])) { const was = s.slice(a, z).trim(); if (!was || GAP.test(was)) continue; out.push(was); const t = s.slice(a, z), l = t.length - t.trimStart().length, r = t.length - t.trimEnd().length; s = s.slice(0, a + l) + as + s.slice(z - r); } };
  const hit = (re: RegExp, as: string, ok?: (m: string, at: number, whole: string) => boolean, like = s) => { swap([...like.matchAll(re)].filter((m) => m[0] && !inside(s, m.index) && (!ok || ok(s.slice(m.index, m.index + m[0].length), m.index, s))).map((m) => [m.index, m.index + m[0].length, as])); };
  const inside = (f: string, at: number) => { const a = f.lastIndexOf('[', at); return a >= 0 && GAP.exec(f.slice(a))?.index === 0 && a + f.slice(a).indexOf(']') >= at; };
  const exact = (list: string[], as: string) => { for (const x of [...new Set(list)].filter(Boolean).sort((a, b) => b.length - a.length)) hit(new RegExp(`(?<![\\p{L}\\p{N}$.,])${esc(x)}(?![.,]?\\d)`, 'gu'), as); };
  for (const e of who.emails) exact([e], '[email]');
  for (const r of EMAIL) hit(r, '[email]', (m) => !/^look\b/i.test(m));
  for (const r of LINK) hit(r, '[web address]', (m) => !/^(?:https?:\/\/)?(?:www\.)?gerz\.dev(?:\/|$|\.)/i.test(m));
  hit(HANDLE[0], '[name]', (m) => !/^@gerz\.dev/i.test(m)); hit(HANDLE[1], '[name]', (m) => !/^(?:gerz|not|the|where|how|only|just|page|account)/i.test(m));
  for (const r of PLACE) hit(r, '[place]');
  const days = (only: (x: string) => boolean) => { const f = s; swap(daysIn(f).filter((d) => day(d.text) && only(d.text) && !inside(f, d.at)).map((d) => [d.at, d.at + d.text.length, '[day]'])); };
  days((x) => /\d/.test(x)); // A date is no phone number.
  for (const p of who.phones) { const d = p.replace(/\D/g, ''); if (d.length > 6) hit(new RegExp([...d.slice(-10)].join('[ ().\\-–/·]{0,3}'), 'gu'), '[phone]'); }
  for (const r of PHONE) hit(r, '[phone]', (m) => /\p{L}/u.test(m) || m.replace(/\D/g, '').length > 6);
  days(() => true); hit(CLOCK, '[time]');
  for (const r of SPELLED) hit(r, '[amount]', (m) => !/^a (?:hundred|thousand)$/i.test(m) && unbacked(/\d/.test(m) ? `$${m.replace(/\D/g, '')}` : '$1', o.prices).length > 0);
  for (const x of unbacked(s, o.prices)) exact([x], x.includes('%') ? '[share]' : /[$€£]|doll|buck|usd|dólar|доллар/i.test(x) ? '[amount]' : '[time]');
  const list = new Set(amounts(o.prices.join('\n')).map(([, k]) => k)); hit(/(?<![\p{L}\p{N}$.,])\d[\d.,]*\d(?![\p{L}\d%])/gu, '[number]', (m) => { const d = m.replace(/\D/g, ''); return d.length > 2 && !YEAR.test(m) && !list.has(`$${d}`); });
  names(who, o.vocab, (re, as, ok) => hit(re, as, ok, fold(s)));
  if (o.guess) {
    hit(GREET, '[name]'); hit(SAYS, '[name]', (m) => /\p{Lu}/u.test(m[0]) || !o.vocab.has(m.toLowerCase())); hit(CALLED, '[name]', (m) => !o.vocab.has(m.toLowerCase()));
    const l = guessed(s, o.vocab); found.push(...l.filter(([, , as]) => as === '[name]').map(([x, z]) => s.slice(x, z))); swap(l); // A line that is only a name is a signature.
    hit(/(?<=\n)[ \t]*\p{Lu}[\p{L}'’.-]+(?: \p{Lu}[\p{L}'’.-]*){0,3}[ \t]*$/gu, '[name]', (m) => !KNOWN.includes(m.trim()) && !o.vocab.has(m.trim().toLowerCase()));
  }
  s = s.replace(/(\[(?:name|company|place)\])(?:[ ,-]+(?:(?:de|del|la|los|van|von|of|&) )?\1)+/g, '$1').replace(/\[day\](?:,? (?:at |a las |в )?\[(?:day|time)\])+/g, '[day]');
  return { text: s.trim(), out: [...new Set(out)], names: [...new Set(found)] };
}

/** Every amount, share, length of time and day, also those from the price list: an example shows how Alex says a price, never which. */
export function mask(text: string): string {
  let s = text.normalize('NFC'); for (const d of daysIn(s).filter((x) => day(x.text)).reverse()) s = `${s.slice(0, d.at)}[day]${s.slice(d.at + d.text.length)}`;
  for (const [x] of amounts(s).sort((a, b) => b[0].length - a[0].length)) s = s.replace(new RegExp(`(?<![\\p{L}\\p{N}$])${esc(x)}(?![.,]?\\d)`, 'gu'), x.includes('%') ? '[share]' : /^\d+ ?\p{L}|^\p{L}/u.test(x) && !/doll|buck|usd|dólar|доллар/i.test(x) ? '[time]' : '[amount]');
  return s;
}
