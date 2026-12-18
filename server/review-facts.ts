import { get, openable, Refused, type Got, type Why } from './review-get.js';

/**
 * What we measure on the first page of a stranger's website, for review.ts. Only facts that can be counted in the HTML and in the answers of their server:
 * nothing is guessed, and nothing in the page is ever run. The HTML is read by a small tokenizer that only goes forward, so no page can keep it busy (no regular expression walks over the whole page).
 */
export interface Facts {
  /** The name, as people say it: example.com. */ site: string;
  reached: boolean; /** Why it couldn't be opened. */ why?: Why;
  https: boolean; /** We tried https first and it didn't work. */ httpsFailed?: 'cert' | 'silent';
  status: number; /** Until their server began to answer, in seconds. */ seconds: number; htmlKB: number; /** Over 2 MB: we read only that much. */ cut: boolean; packed: boolean; redirects: number;
  viewport: boolean; fitsPhones: boolean; zoomOff: boolean;
  title: string; titleLength: number; description: string; descriptionLength: number; noindex: boolean; h1: number; h1Text: string; h2: number; lang: boolean; shareImage: boolean;
  data: string[]; localBusiness: boolean; googleLink: boolean; mapEmbed: boolean;
  phonesInText: number; telLinks: number; mailLinks: number; forms: number; booking: string; bookingButton: boolean; whatsapp: boolean;
  images: number; noAlt: number; noSize: number; lazy: number; modern: number; checkedImages: { name: string; kb: number }[];
  scripts: number; blocking: number; styles: number; otherHosts: number; mixed: number;
  year: number | null; checkedLinks: number; broken: number; brokenPaths: string[];
  lightText: string; tinyText: number; platform: string; words: number;
}

/* ---------- Reading HTML ---------- */
interface Tag { name: string; a: Record<string, string>; close: boolean; /** For script, style and title: what stands inside. */ text?: string }
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };
export const entities = (s: string) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e: string) => {
  if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m;
  const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return n > 0 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : '';
});
const RAW = new Set(['script', 'style', 'title', 'textarea', 'template', 'noscript', 'xmp', 'iframe', 'noembed', 'noframes']);
/** The tags and the text between them, in order: a string is text. Every character is looked at about once. An unclosed quote takes the rest of the page, as in a browser. */
export function read(html: string): (Tag | string)[] {
  const low = html.toLowerCase(), out: (Tag | string)[] = [], n = html.length;
  let i = 0;
  while (i < n && out.length < 100_000) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { out.push(html.slice(i)); break; }
    if (lt > i) out.push(html.slice(i, lt));
    const c = html[lt + 1] ?? '';
    if (html.startsWith('<!--', lt)) { const e = html.indexOf('-->', lt + 4); i = e < 0 ? n : e + 3; continue; }
    if (c === '!' || c === '?') { const e = html.indexOf('>', lt); i = e < 0 ? n : e + 1; continue; }
    const close = c === '/', from = lt + (close ? 2 : 1);
    let j = from;
    while (j < n && /[a-zA-Z0-9-]/.test(html[j])) j++;
    if (j === from || !/[a-zA-Z]/.test(html[from])) { out.push('<'); i = lt + 1; continue; }
    const name = low.slice(from, j), a: Record<string, string> = {};
    // Attributes: name, maybe = and a value in quotes or without.
    while (j < n && html[j] !== '>') {
      if (/[\s/]/.test(html[j])) { j++; continue; }
      const k0 = j; while (j < n && !/[\s/>=]/.test(html[j])) j++;
      const key = low.slice(k0, j); while (j < n && /\s/.test(html[j])) j++;
      let v = '';
      if (html[j] === '=') {
        j++; while (j < n && /\s/.test(html[j])) j++;
        const q = html[j];
        if (q === '"' || q === "'") { const e = html.indexOf(q, j + 1); v = html.slice(j + 1, e < 0 ? n : e); j = e < 0 ? n : e + 1; }
        else { const v0 = j; while (j < n && !/[\s>]/.test(html[j])) j++; v = html.slice(v0, j); }
      }
      if (key && !(key in a) && Object.keys(a).length < 60) a[key] = entities(v.slice(0, 4000));
      if (j === k0) j++;
    }
    i = j + 1;
    const tag: Tag = { name, a, close };
    if (!close && RAW.has(name)) { const e = low.indexOf(`</${name}`, i), end = e < 0 ? n : e; tag.text = html.slice(i, Math.min(end, i + 200_000)); i = e < 0 ? n : (low.indexOf('>', e) + 1 || n); }
    out.push(tag);
  }
  return out;
}

/* ---------- Small helpers ---------- */
const kb = (bytes: number) => Math.round(bytes / 1024);
const clean = (s: string, max = 160) => { const t = entities(s).replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max - 1)}…` : t; };
const hostOf = (u: URL) => u.hostname.replace(/^www\./, '').replace(/\.$/, '');
const at = (s: string, base: URL) => { try { return new URL(s.trim(), base); } catch { return null; } };
/** Relative brightness of a CSS color, 0 to 1, or null when it isn't one we can read. */
function bright(c: string): number | null {
  const s = c.trim().toLowerCase(); let r: number, g: number, b: number;
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/), rgb = s.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/);
  if (hex) { const h = hex[1].length === 3 ? [...hex[1]].map((x) => x + x).join('') : hex[1]; [r, g, b] = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16)); }
  else if (rgb) [r, g, b] = [rgb[1], rgb[2], rgb[3]].map(Number);
  else if (s === 'white') [r, g, b] = [255, 255, 255]; else if (s === 'black') [r, g, b] = [0, 0, 0]; else return null;
  const lin = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
/** A color bright() could read, in our own words: #abc, #aabbcc, rgb(1, 2, 3) or white. Nothing else of the page's text. */
const colorOf = (c: string) => { const s = c.trim().toLowerCase(), hex = s.match(/^#(?:[0-9a-f]{3}){1,2}$/), rgb = s.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/); return hex ? hex[0] : rgb ? `rgb(${rgb[1]}, ${rgb[2]}, ${rgb[3]})` : s === 'white' || s === 'black' ? s : ''; };
const BOOKING: [RegExp, string][] = [[/calendly\.com/, 'Calendly'], [/acuityscheduling\.com|\.as\.me\b/, 'Acuity'], [/squareup\.com\/appointments|square\.site|book\.squareup/, 'Square Appointments'], [/setmore\.com/, 'Setmore'], [/vagaro\.com/, 'Vagaro'], [/booksy\.com/, 'Booksy'], [/fresha\.com/, 'Fresha'], [/schedulicity\.com/, 'Schedulicity'], [/opentable\.com/, 'OpenTable'], [/resy\.com/, 'Resy'], [/exploretock\.com/, 'Tock'], [/mindbodyonline\.com|mindbody\.io/, 'Mindbody'], [/simplybook\./, 'SimplyBook'], [/zocdoc\.com/, 'Zocdoc'], [/styleseat\.com/, 'StyleSeat'], [/glossgenius\.com/, 'GlossGenius'], [/housecallpro\.com/, 'Housecall Pro'], [/getjobber\.com/, 'Jobber'], [/booker\.com/, 'Booker'], [/honeybook\.com/, 'HoneyBook'], [/dubsado\.com/, 'Dubsado'], [/tidycal\.com/, 'TidyCal'], [/youcanbook\.me/, 'YouCanBookMe'], [/cal\.com\//, 'Cal.com']];
const GOOGLE = /(^|\/\/|\.)g\.page\/|maps\.app\.goo\.gl|goo\.gl\/maps|google\.[a-z.]{2,6}\/maps|maps\.google\.|business\.google\.com|search\.google\.com\/local|g\.co\/kgs/i;
const PLATFORMS: [RegExp, string][] = [[/wordpress/i, 'WordPress'], [/wix\.com/i, 'Wix'], [/squarespace/i, 'Squarespace'], [/shopify/i, 'Shopify'], [/weebly/i, 'Weebly'], [/godaddy|website builder/i, 'GoDaddy'], [/webflow/i, 'Webflow'], [/joomla/i, 'Joomla'], [/drupal/i, 'Drupal'], [/duda/i, 'Duda']];
/** US and many other phone numbers, as people write them. */
const PHONE = /(?:\+?1[\s.-]?)?\(?\b[2-9]\d{2}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g;

/** Everything that can be measured in the page itself. */
export function measure(got: Got, site: string): Facts {
  const tokens = read(got.body), tags = tokens.filter((x): x is Tag => typeof x !== 'string'), base = got.url, https = base.protocol === 'https:';
  // A <base href> changes where links lead, but only to a web address: anything else is ignored, as by a browser.
  const baseTag = tags.find((t) => t.name === 'base' && !t.close && t.a.href), root = (baseTag && at(baseTag.a.href, base)) || base;
  const meta = (k: string) => tags.find((t) => t.name === 'meta' && (t.a.name ?? t.a.property ?? '').toLowerCase() === k)?.a.content ?? '';
  const viewport = meta('viewport').toLowerCase(), robots = `${meta('robots')} ${meta('googlebot')} ${String(got.headers['x-robots-tag'] ?? '')}`.toLowerCase();
  const head = tags.slice(0, Math.max(0, tags.findIndex((t) => t.name === 'body' && !t.close)) || tags.length);
  const title = clean(tags.find((t) => t.name === 'title' && !t.close)?.text ?? '', 120), description = clean(meta('description'), 200);

  // Headings, links, buttons and forms, with the words inside them.
  let h1 = 0, h2 = 0, h1Text = '', forms = 0, fields = -1, bookingButton = false, inH1 = false, inButton = false, skip = 0;
  const anchors: { href: string; words: string }[] = [], pieces: string[] = [];
  let open: { href: string; words: string } | null = null;
  for (const x of tokens) {
    if (typeof x === 'string') {
      if (skip) continue;
      pieces.push(x);
      if (open && open.words.length < 300) open.words += x;
      if (inH1 && h1 === 1 && h1Text.length < 200) h1Text += x;
      if (inButton && /\b(book|schedule|appointment|reserve)/i.test(x)) bookingButton = true;
      continue;
    }
    if (x.name === 'svg' || x.name === 'head') { skip = Math.max(0, skip + (x.close ? -1 : 1)); continue; }
    if (x.name === 'h1') { if (!x.close) { h1++; inH1 = true; } else inH1 = false; }
    if (x.name === 'h2' && !x.close) h2++;
    if (x.name === 'a') { if (open) anchors.push(open); open = x.close ? null : { href: x.a.href ?? '', words: '' }; }
    if (x.name === 'button') inButton = !x.close;
    // A form counts when somebody can write into it: not a search box alone.
    if (x.name === 'form') { if (!x.close) fields = 0; else { if (fields > 0) forms++; fields = -1; } }
    if (fields >= 0 && !x.close && (x.name === 'textarea' || (x.name === 'input' && !/^(hidden|submit|button|search|image|reset|checkbox|radio)$/i.test(x.a.type ?? 'text') && !/^(q|s|search)$/i.test(x.a.name ?? '')))) fields++;
  }
  if (open) anchors.push(open);
  if (fields > 0) forms++;
  const words = pieces.join(' ').replace(/\s+/g, ' ').slice(0, 400_000);

  // Contact.
  const hrefs = anchors.map((x) => x.href.trim()), tel = hrefs.filter((h) => /^tel:/i.test(h)).length, mail = hrefs.filter((h) => /^mailto:/i.test(h)).length;
  const phones = new Set((entities(words).match(PHONE) ?? []).map((p) => p.replace(/\D/g, '').slice(-10))).size;
  const all = [...hrefs, ...tags.filter((x) => (x.name === 'iframe' || x.name === 'script') && x.a.src).map((x) => x.a.src)];
  const booking = BOOKING.find(([re]) => all.some((h) => re.test(h)))?.[1] ?? '';
  if (anchors.some((x) => /\b(book|schedule|appointment|reserve)/i.test(x.words) && !/^(tel|mailto):/i.test(x.href))) bookingButton = true;

  // Being found.
  const data = new Set<string>(); let local = false;
  const types = (o: unknown, depth = 0): void => {
    if (depth > 6 || data.size > 40) return;
    if (Array.isArray(o)) { o.slice(0, 100).forEach((x) => types(x, depth + 1)); return; }
    if (!o || typeof o !== 'object') return;
    const ty = (o as Record<string, unknown>)['@type'];
    for (const v of [ty].flat()) if (typeof v === 'string' && /^[A-Za-z]{2,40}$/.test(v)) data.add(v);
    for (const v of Object.values(o as object).slice(0, 60)) types(v, depth + 1);
  };
  for (const s of tags.filter((x) => x.name === 'script' && /ld\+json/i.test(x.a.type ?? ''))) { try { types(JSON.parse((s.text ?? '').slice(0, 100_000))); } catch { /* not readable: counts as none */ } }
  for (const x of tags) if (x.a.itemtype) { const ty = x.a.itemtype.split(/[\s/]/).filter(Boolean).pop() ?? ''; if (/^[A-Za-z]{2,40}$/.test(ty)) data.add(ty); }
  for (const d of data) if (/LocalBusiness|Store|Restaurant|Salon|Dentist|Physician|Plumber|Electrician|Contractor|Attorney|Shop|Spa|Clinic|Bakery|Cafe|Studio|Agency|Service$/.test(d)) local = true;

  // Pictures.
  const imgs = tags.filter((x) => x.name === 'img' && !x.close), sources = tags.filter((x) => x.name === 'source' && /image\/(webp|avif)/i.test(x.a.type ?? ''));
  const srcOf = (x: Tag) => x.a.src && !/^data:/i.test(x.a.src) ? x.a.src : x.a['data-src'] ?? x.a['data-lazy-src'] ?? '';
  const modern = imgs.filter((x) => /\.(webp|avif)(\?|$)/i.test(srcOf(x))).length + sources.length;

  // Speed: what has to load before anything shows.
  const scripts = tags.filter((x) => x.name === 'script' && !x.close && x.a.src), styles = head.filter((x) => x.name === 'link' && /\bstylesheet\b/i.test(x.a.rel ?? ''));
  const blocking = head.filter((x) => x.name === 'script' && !x.close && x.a.src && !('async' in x.a) && !('defer' in x.a) && !/module/i.test(x.a.type ?? '')).length + styles.filter((x) => !x.a.media || /^(all|screen)$/i.test(x.a.media)).length;
  const other = new Set(scripts.map((x) => at(x.a.src, root)).filter((u): u is URL => !!u && hostOf(u) !== hostOf(base)).map(hostOf)).size;
  const mixed = https ? tags.filter((x) => (['img', 'script', 'iframe', 'source', 'audio', 'video'].includes(x.name) && /^http:\/\//i.test(x.a.src ?? '')) || (x.name === 'link' && /stylesheet/i.test(x.a.rel ?? '') && /^http:\/\//i.test(x.a.href ?? ''))).length : 0;

  // Light text on the body or paragraphs, in the page's own styles. Only a hint: we read what the styles say, we don't see the page.
  let lightText = '', tiny = 0;
  const css = [...tags.filter((x) => x.name === 'style').map((x) => x.text ?? ''), ...tags.filter((x) => ['body', 'p', 'main'].includes(x.name) && x.a.style).map((x) => `body{${x.a.style}}`)].join('}').slice(0, 300_000);
  for (const rule of css.split('}')) {
    const [sel = '', body = ''] = rule.split('{');
    if (!sel.split(',').some((s) => /^(html|body|p|main|article)$/i.test(s.trim()))) continue;
    const color = body.match(/(?:^|;)\s*color\s*:\s*([^;!]+)/i)?.[1], bg = body.match(/background(?:-color)?\s*:\s*([^;!]+)/i)?.[1], size = body.match(/font-size\s*:\s*(\d+(?:\.\d+)?)px/i)?.[1];
    const c = color ? bright(color) : null, b = bg ? bright(bg.trim().split(/\s+/)[0]) : null;
    // Written the way bright() read it, never as the page wrote it: "rgb(255,255,255) visit evil.example" would otherwise carry their words into our review and email.
    if (!lightText && c !== null && c > 0.35 && (b === null || b > 0.6)) lightText = colorOf(color!);
    if (size && Number(size) < 13) tiny++;
  }

  // Trust: the year at the bottom, the platform it runs on.
  const years = [...entities(words).matchAll(/(?:©|\(c\)|copyright)\s*(?:\d{4}\s*[-–]\s*)?((?:19|20)\d{2})/gi)].map((m) => Number(m[1]));
  const generator = `${meta('generator')} ${String(got.headers['x-powered-by'] ?? '')} ${all.slice(0, 200).join(' ')}`;

  return {
    site, reached: true, https, status: got.status, seconds: Math.round(got.ms / 100) / 10, htmlKB: kb(got.bytes), cut: got.cut, packed: !!got.headers['content-encoding'], redirects: got.hops.length - 1,
    viewport: !!viewport, fitsPhones: /width\s*=\s*device-width/.test(viewport), zoomOff: /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/.test(viewport),
    title, titleLength: title.length, description, descriptionLength: description.length, noindex: /noindex/.test(robots), h1, h1Text: clean(h1Text, 120), h2,
    lang: !!tags.find((x) => x.name === 'html' && !x.close)?.a.lang, shareImage: !!meta('og:image'),
    data: [...data].slice(0, 12), localBusiness: local, googleLink: all.some((h) => GOOGLE.test(h)), mapEmbed: tags.some((x) => x.name === 'iframe' && /google\.[a-z.]+\/maps/i.test(x.a.src ?? '')),
    phonesInText: phones, telLinks: tel, mailLinks: mail, forms, booking, bookingButton, whatsapp: hrefs.some((h) => /wa\.me\/|api\.whatsapp\.com/i.test(h)),
    images: imgs.length, noAlt: imgs.filter((x) => !('alt' in x.a)).length, noSize: imgs.filter((x) => !x.a.width || !x.a.height).length, lazy: imgs.filter((x) => /lazy/i.test(x.a.loading ?? '') || 'data-src' in x.a).length, modern, checkedImages: [],
    scripts: scripts.length, blocking, styles: styles.length, otherHosts: other, mixed,
    year: years.length ? Math.max(...years) : null, checkedLinks: 0, broken: 0, brokenPaths: [],
    lightText, tinyText: tiny, platform: PLATFORMS.find(([re]) => re.test(generator))?.[1] ?? '', words: words ? words.split(' ').filter(Boolean).length : 0,
  };
}

/** What we know when the page didn't open at all. */
export const unreached = (site: string, why: Why, https: boolean): Facts => ({
  site, reached: false, why, https, status: 0, seconds: 0, htmlKB: 0, cut: false, packed: false, redirects: 0, viewport: false, fitsPhones: false, zoomOff: false, title: '', titleLength: 0, description: '', descriptionLength: 0, noindex: false,
  h1: 0, h1Text: '', h2: 0, lang: false, shareImage: false, data: [], localBusiness: false, googleLink: false, mapEmbed: false, phonesInText: 0, telLinks: 0, mailLinks: 0, forms: 0, booking: '', bookingButton: false, whatsapp: false,
  images: 0, noAlt: 0, noSize: 0, lazy: 0, modern: 0, checkedImages: [], scripts: 0, blocking: 0, styles: 0, otherHosts: 0, mixed: 0, year: null, checkedLinks: 0, broken: 0, brokenPaths: [], lightText: '', tinyText: 0, platform: '', words: 0,
});

/**
 * Opens the page and measures it, then a few of its pictures (their size) and links on the same site (whether they lead anywhere), all through the same guard.
 * Links only get HEAD, and only plain paths without a query, so nothing on their site can change because we looked. `typed`: whether they wrote https themselves.
 */
export async function look(address: string, site: string, typed: boolean, /** Once the page itself is here. */ step: () => Promise<unknown> = async () => {}): Promise<Facts> {
  let got: Got, httpsFailed: Facts['httpsFailed'];
  const t0 = Date.now();
  try { got = await get(address); }
  catch (e) {
    if (!(e instanceof Refused)) throw e;
    // Without https of its own, many an old site still opens on http. That is a finding, not a dead end. Only when they didn't type https themselves.
    const plain = !typed && address.startsWith('https://') && (e.why === 'cert' || e.why === 'silent') ? address.replace(/^https:/, 'http:') : '';
    if (!plain) return unreached(site, e.why, address.startsWith('https:'));
    try { got = await get(plain, { ms: Math.max(2500, 10_000 - (Date.now() - t0)) }); httpsFailed = e.why === 'cert' ? 'cert' : 'silent'; }
    catch (x) { if (x instanceof Refused) return unreached(site, e.why, true); throw x; }
  }
  await step();
  const f = { ...measure(got, site), ...(httpsFailed ? { httpsFailed } : {}) }, base = got.url, here = hostOf(base);
  if (got.status >= 400) return f;
  const tokens = read(got.body).filter((x): x is Tag => typeof x !== 'string');
  const baseTag = tokens.find((t) => t.name === 'base' && !t.close && t.a.href), root = (baseTag && at(baseTag.a.href, base)) || base;
  // The first six pictures: those people see first.
  const pics = [...new Set(tokens.filter((x) => x.name === 'img' && !x.close).map((x) => (x.a.src && !/^data:/i.test(x.a.src) ? x.a.src : x.a['data-src'] ?? '')).filter(Boolean)
    .map((s) => openable(at(s, root)?.href ?? ''))).values()].filter((u): u is URL => !!u).map((u) => u.href).filter((h, i, l) => l.indexOf(h) === i).slice(0, 6);
  const links = tokens.filter((x) => x.name === 'a' && !x.close && x.a.href && !/^(#|mailto:|tel:|sms:|javascript:)/i.test(x.a.href.trim()))
    .map((x) => openable(at(x.a.href, root)?.href ?? '')).filter((u): u is URL => !!u && hostOf(u) === here && !u.search && u.pathname !== base.pathname && !/\.(pdf|zip|jpe?g|png|gif|webp|mp4|mov|docx?)$/i.test(u.pathname))
    .map((u) => u.href).filter((h, i, l) => l.indexOf(h) === i).slice(0, 8);
  const size = async (src: string) => {
    try {
      const h = await get(src, { ms: 4000, method: 'HEAD', html: false });
      const n = h.status < 400 && h.bytes ? h.bytes : h.status < 400 ? (await get(src, { ms: 4000, max: 3_000_000, html: false })).bytes : 0;
      return n ? { name: decodeURIComponent(new URL(src).pathname.split('/').pop() ?? '').slice(0, 60) || 'a picture', kb: kb(n) } : null;
    } catch { return null; }
  };
  const alive = async (href: string) => { try { const r = await get(href, { ms: 4000, method: 'HEAD', html: false }); return r.status === 404 || r.status === 410 ? new URL(href).pathname : r.status >= 400 ? null : ''; } catch { return null; } };
  const [sizes, dead] = await Promise.all([Promise.all(pics.map(size)), Promise.all(links.map(alive))]);
  f.checkedImages = sizes.filter((x): x is { name: string; kb: number } => !!x).sort((a, b) => b.kb - a.kb);
  f.checkedLinks = dead.filter((x) => x !== null).length;
  f.brokenPaths = dead.filter((x): x is string => !!x).slice(0, 3).map((p) => p.slice(0, 60));
  f.broken = dead.filter((x) => !!x).length;
  return f;
}
