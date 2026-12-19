import { halves, letterOf, monthly, type Letter as Parts } from '../src/shared/parts.js';
import { NO_CREDIT } from '../src/site/pricing.js';
import { TEL, TEL_SHOWN } from '../src/shared/contact.js';
import { whenLive } from '../src/shared/groups.js';
import { cardsOf, clientWays } from '../src/shared/pay.js';
import { sums, type OfferTax } from '../src/shared/tax.js';
import { VALID_DAYS } from '../src/shared/estimate.js';
import type { Row } from './db.js';
import { clock, named, dayOf } from './next.js';
import { esc } from './util.js';
import { unref } from '../src/shared/channels.js';
import { nameOf } from '../src/shared/names.js';
import { phoneOf, shownPhone } from '../src/shared/typed.js';
import { toHtml, toPlain, updateLink, type May } from '../src/shared/markup.js';
import { withProject } from '../src/shared/inputdocs.js';

/**
 * Every email gerz.dev sends, in one look: a dark bar with the name, the projects' colors, then plain words on white.
 * Built from tables and inline styles, because mail programs ignore most of CSS. Few links, all of them to www.gerz.dev,
 * and never a link made from something a stranger typed. Each one has a plain-text twin.
 */
export interface Letter { subject: string; html: string; text: string }
const SITE = 'https://www.gerz.dev', SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const COLORS = ['#f39a1d', '#6f7f4e', '#3a3580', '#0a7784', '#7a5cf0', '#58b82c', '#0069b8'], WIDTHS = [23, 23, 15, 15, 8, 8, 8];
/** The seven colors under the arrow, as on the site's buttons (--seven in gold.css), in pixels of the 38 the tile is wide. It never moves in an email. */
const TIP: [string, number][] = [['#f39a1d', 9], ['#7fb046', 8], ['#7a70ff', 6], ['#14a5b5', 5], ['#a27bff', 3], ['#62c931', 3], ['#2e97ee', 4]];
const ribbon = (h: number) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${COLORS.map((c, i) => `<td width="${WIDTHS[i]}%" height="${h}" bgcolor="${c}" style="background-color:${c};font-size:0;line-height:${h}px">&nbsp;</td>`).join('')}</tr></table>`;
const lines = (s: string) => esc(s).replace(/\n/g, '<br>');
/**
 * What a stranger typed, safe to send back: the same words, but nothing in it that a mail program would turn into a link. Every kind of address is caught:
 * any ending, any case, numbers (185.10.2.3). Prices, times, "e.g." and files such as menu.pdf stay as they are, and so do sentences without a space after the dot: only the space is added.
 */
const DOT = '[.\u3002\uFF0E\uFF61]', PARTS = new RegExp(`(?<![\\p{L}\\p{N}_-])[\\p{L}\\p{N}_-]+(?:${DOT}[\\p{L}\\p{N}_-]+)+`, 'gu'), FILE = /^(pdf|jpe?g|png|gif|webp|svg|docx?|xlsx?|pptx?|csv|txt|html?|js|css|json|psd)$/i;
function plainWord(w: string): string {
  const end = w.match(/[.,;:!?)\]}"']*$/)![0], gone = (kind: string) => `(${kind})${end}`;
  if (/[a-z][a-z0-9+.-]{0,20}:\/\/./i.test(w) || /(^|[^\p{L}\p{N}])www\d?[.\u3002\uFF0E\uFF61]./iu.test(w)) return gone('link');
  if (/[^\s@]@[^\s@]+[.\u3002\uFF0E\uFF61][^\s@]/.test(w)) return gone('email');
  let link = false;
  const out = w.replace(PARTS, (d, at: number) => {
    const part = d.split(new RegExp(DOT)), last = part.at(-1)!, rest = w.slice(at + d.length);
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(d)) { link = true; return d; }
    if (!/^\p{L}[\p{L}\p{N}-]+$/u.test(last)) return d; // 3.50, 10.30am, e.g, Ph.D
    if (/^(:\d+)?\/./.test(rest)) { link = true; return d; }
    if (FILE.test(last)) return d;
    return part.reduce((a, b, i) => a + (/[\p{Ll}\d]$/u.test(part[i - 1]) && /^\p{Lu}(\p{Ll}|$)/u.test(b) ? '. ' : ' (dot) ') + b);
  });
  return link ? gone('link') : out;
}
export const tame = (s: string, max = 1500) => { const t = cut(s.slice(0, 12_000), 6000).replace(/[\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD]/g, '').replace(/\S+/g, plainWord).replace(/\n{3,}/g, '\n\n').trim(); return t.length > max ? `${cut(t, max).trimEnd()}...` : t; };
/** The first characters of a text, never half an emoji. */
export const cut = (s: string, max: number) => [...s].slice(0, max).join('');
/**
 * For Alex's eyes only (the notice of a new idea): what a stranger typed, with real links where that is safe. Everything is escaped first; then a web address becomes a link
 * only when it is http or https, has no name or password before the host, and names a host by its letters, not by an IP address. Its visible text is always the whole address
 * the link goes to, so no link can say one thing and go to another. A plain domain such as neptolab.com becomes https://neptolab.com. A host written with look-alike letters
 * (anything that is xn-- once a browser reads it) is shown in that xn-- form and never linked, and so is anything else that looks like an address but fails a rule:
 * with " (dot) " between its parts, so that no mail program links it by itself, and a short note why.
 */
const WEB = /^https?:\/\//i, OTHER = /^[a-z][a-z0-9+.-]{1,20}:\/\//i, DOTS = /[.\u3002\uFF0E\uFF61]/g;
const DOMAIN = /^(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?[.\u3002\uFF0E\uFF61])+(\p{L}{2,24})(?::\d{1,5})?(?:[/?#]\S*)?$/u;
type Piece = { link: string } | { warn: string; shown: string } | null;
function webAddress(word: string): Piece {
  if (word.length > 2000) return null;
  let full = word;
  if (OTHER.test(word) && !WEB.test(word)) return { warn: 'not a web link', shown: word };
  if (!WEB.test(word)) {
    if (!/[.\u3002\uFF0E\uFF61]/.test(word)) return null;
    if (word.includes('@')) return null; // An email address, as plain text.
    if (/^\d{1,3}(?:[.。．｡]\d{1,3}){3}(?:[:/?#]|$)/.test(word)) return { warn: 'an IP address instead of a name', shown: word }; // 185.10.2.3/admin, which mail programs link by themselves
    const m = word.match(DOMAIN);
    if (!m && !/^www[.\u3002\uFF0E\uFF61]/i.test(word)) return null;
    const labels = word.split(/[/?#:]/)[0].split(DOTS), last = labels.at(-1)!;
    if (m && FILE.test(last)) return null; // menu.pdf
    if (labels.some((b, i) => i && /[\p{Ll}\d]$/u.test(labels[i - 1]) && /^\p{Lu}(\p{Ll}|$)/u.test(b))) return null; // A sentence without a space: "done.Then"
    full = `https://${word}`;
  }
  let u: URL;
  try { u = new URL(full); } catch { return { warn: 'not a valid address', shown: word }; }
  // Shown without the scheme, the host as a browser reads it (xn-- for look-alike letters).
  const host = u.hostname, shown = `${u.username || u.password ? `${u.username}${u.password ? `:${u.password}` : ''}@` : ''}${u.host}${u.pathname === '/' && !/\/$/.test(word) ? '' : u.pathname}${u.search}${u.hash}`;
  if (!/^https?:$/.test(u.protocol)) return { warn: 'not a web link', shown };
  if (u.username || u.password || /@/.test(word.replace(/^https?:\/\//i, '').split(/[/?#]/)[0])) return { warn: 'a name or password before the address', shown };
  if (/^[\d.]+$/.test(host) || host.startsWith('[')) return { warn: 'an IP address instead of a name', shown };
  if (!host.includes('.') || !/^(?:[a-z]{2,24}|xn--[a-z0-9-]{1,59})$/.test(host.split('.').at(-1)!)) return { warn: 'not a public address', shown };
  // Names that only work inside a home or an office network, or never: a router at router.local is no place a stranger should send Alex.
  if (/\.(?:local|localhost|localdomain|internal|intranet|lan|home|corp|private|test|example|invalid|onion|arpa)$/.test(host)) return { warn: 'not a public address', shown };
  if (host.split('.').some((b) => b.startsWith('xn--'))) return { warn: 'look-alike letters, shown as the browser reads them', shown };
  // What it says is where it goes: the address as a browser reads it, without the slash a browser adds to a bare domain.
  const link = u.pathname === '/' && !u.search && !u.hash && !/\/$/.test(word) ? u.href.replace(/\/$/, '') : u.href;
  return { link };
}
/** Splits a word from the brackets and marks around it: "(see neptolab.com)." links neptolab.com only. A closing bracket that belongs to the address stays with it. */
function around(w: string): [string, string, string] {
  const head = w.match(/^[(<["'\u201C\u2018]*/)![0];
  let core = w.slice(head.length), tail = core.match(/[.,;:!?)\]}>"'\u201D\u2019]*$/)![0];
  core = core.slice(0, core.length - tail.length);
  while (tail.startsWith(')') && (core.match(/\(/g)?.length ?? 0) > (core.match(/\)/g)?.length ?? 0)) { core += ')'; tail = tail.slice(1); }
  return [head, core, tail];
}
export function safeLinks(s: string, max = 6000): { html: string; text: string } {
  const clean = cut(s.slice(0, 12_000), max).replace(/[\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD]/g, '').replace(/\n{3,}/g, '\n\n').trim();
  let html = '', text = '';
  for (const part of clean.split(/(\s+)/)) {
    if (!part || /^\s+$/.test(part)) { html += esc(part).replace(/\n/g, '<br>'); text += part; continue; }
    const [head, core, tail] = around(part), got = webAddress(core);
    // Not a link of ours. A mail program may still link it by itself (a.b_c.com, аpple.Com, an address over 2000 characters), so anything like an address
    // loses that look the way tame() does it. An email address alone stays whole: a mail program can only start a new email with it.
    if (!got) { const w = /^[^@:/\\?#]+@[^@:/\\?#]+$/.test(core) ? part : plainWord(part); html += esc(w); text += w; continue; }
    if ('link' in got) { html += `${esc(head)}<a class="k" href="${esc(got.link)}" style="color:#2b4fd8;text-decoration:underline">${esc(got.link)}</a>${esc(tail)}`; text += `${head}${got.link}${tail}`; continue; }
    const safe = got.shown.replace(DOTS, ' (dot) ');
    html += `${esc(head)}${esc(safe)}${esc(tail)} <span class="m" style="font-size:13px;font-weight:600;color:#b4232c">(not linked: ${esc(got.warn)})</span>`;
    text += `${head}${safe}${tail} (not linked: ${got.warn})`;
  }
  return { html, text };
}
/** A first name fit for a greeting, or nothing. */
export const first = (name: string) => { const n = cut(name.trim().split(/\s+/)[0]?.replace(/[^\p{L}\p{M}'’-]/gu, '') ?? '', 24); return n.length > 1 ? n : ''; };

/**
 * For single programs. Outlook on Windows draws with Word: it gets a font it has, and the line heights as written. iPhones turn dates, phone numbers and addresses into blue links: these keep the color around them.
 * The dark colors stand in a block of their own, so a program that drops them keeps the rest.
 */
const MSO = `<!--[if mso]><style>body,table,td,h1,p,a,b,span,div,li,img{font-family:'Segoe UI',Arial,sans-serif!important}td,h1,p{mso-line-height-rule:exactly}</style><![endif]-->`, APPLE = 'a[x-apple-data-detectors]{color:inherit!important;text-decoration:none!important}';
/** In the dark the button stays as it is. */
const DARK = '.gold{background-color:#ffb938!important}a.go{color:#191204!important}td.tip{background-color:#191204!important}a.tip{color:#ffb938!important}';
const page = (o: { label: string; body: string; foot: string; /** No picture from the internet and no link with a mark: for emails that promise no tracking. */ quiet?: boolean }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>gerz.dev</title>
<style>body{margin:0;padding:0;-webkit-text-size-adjust:100%}@media (max-width:600px){.px{padding-left:24px!important;padding-right:24px!important}.h{font-size:30px!important;line-height:34px!important}}</style>
<style>${APPLE}@media (prefers-color-scheme:dark){.bg{background-color:#070910!important}.card{background-color:#131828!important}.h,.b{color:#f2f4f9!important}.m{color:#aeb6c7!important}.box{background-color:#0b0e17!important}.n{background-color:#ffb938!important;color:#191204!important}.l{border-color:#2a3147!important}.k{color:#9db1ff!important}${DARK}}</style>${MSO}</head>
<body class="bg" style="margin:0;padding:0;background-color:#eef0f4">
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#eef0f4" style="background-color:#eef0f4"><tr><td align="center" style="padding:28px 12px 36px">
<!--[if mso]><table role="presentation" width="580" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;table-layout:fixed">
<tr><td class="px" bgcolor="#0b0e17" style="background-color:#0b0e17;padding:20px 40px 18px;border-radius:14px 14px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle">${o.quiet ? `<span style="font-family:${SANS};font-size:26px;line-height:45px;font-weight:800;letter-spacing:-.5px;color:#ffffff">gerz.dev</span>` : `<a href="${SITE}/?utm_source=email" style="text-decoration:none"><img src="${SITE}/mail/logo-light.png" width="117" height="45" alt="gerz.dev" style="display:block;border:0;width:117px;height:auto;font-family:${SANS};font-size:26px;line-height:45px;color:#ffffff"></a>`}</td>
<td valign="middle" align="right" style="font-family:${SANS};font-size:14px;line-height:18px;color:#b3bbcc">${esc(o.label)}</td></tr></table></td></tr>
<tr><td style="font-size:0;line-height:0">${ribbon(5)}</td></tr>
<tr><td class="card px" bgcolor="#ffffff" style="background-color:#ffffff;padding:36px 40px 34px;border-radius:0 0 14px 14px">${o.body}</td></tr>
${o.foot && `<tr><td class="px m" style="padding:20px 40px 0;font-family:${SANS};font-size:13px;line-height:19px;color:#5b6374">${o.foot}</td></tr>`}
</table>
<!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
/** Long addresses and words break instead of pushing the page wider than the screen. Yahoo only knows the old name, `word-wrap`. */
const WRAP = 'word-wrap:break-word;overflow-wrap:anywhere;word-break:break-word';
const h1 = (s: string) => `<h1 class="h" style="margin:0 0 14px;${WRAP};font-family:${SANS};font-size:36px;line-height:40px;font-weight:800;letter-spacing:-.8px;color:#10131c">${esc(s)}</h1>`;
const p = (s: string, more = '') => `<p class="b" style="margin:0 0 16px;${WRAP};font-family:${SANS};font-size:17px;line-height:27px;color:#2a3040;${more}">${s}</p>`;
const small = (s: string) => `<p class="m" style="margin:0 0 8px;font-family:${SANS};font-size:14px;line-height:20px;font-weight:600;color:#5b6374">${esc(s)}</p>`;
const box = (s: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 26px;table-layout:fixed"><tr><td class="box b" bgcolor="#f3f4f7" style="background-color:#f3f4f7;padding:18px 20px;border-radius:10px;${WRAP};font-family:${SANS};font-size:16px;line-height:25px;color:#2a3040">${s}</td></tr></table>`;
/** What was agreed, like a small bill: what it is, and what it costs. */
const bill = (title: string, rows: [string, string][], end: string) => box(`<b>${esc(title)}</b><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 8px">${rows.map(([what, sum]) => `<tr><td class="b l" style="padding:8px 12px 8px 0;border-top:1px solid #d9dde5;font-family:${SANS};font-size:16px;line-height:23px;color:#2a3040">${esc(what)}</td><td class="b l" align="right" valign="top" nowrap style="white-space:nowrap;padding:8px 0;border-top:1px solid #d9dde5;font-family:${SANS};font-size:16px;line-height:23px;font-weight:700;color:#2a3040">${esc(sum)}</td></tr>`).join('')}</table><span class="m" style="font-size:15px;color:#5b6374">${esc(end)}</span>`);
const steps = (list: string[]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px">${list.map((s, i) => `<tr><td width="42" valign="top" style="padding:0 0 14px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="n" width="28" height="28" align="center" bgcolor="#ffb938" style="background-color:#ffb938;border-radius:14px;font-family:${SANS};font-size:15px;line-height:28px;font-weight:700;color:#191204">${i + 1}</td></tr></table></td><td class="b" valign="top" style="padding:1px 0 14px;font-family:${SANS};font-size:16px;line-height:25px;color:#2a3040">${esc(s)}</td></tr>`).join('')}</table>`;
/**
 * The yellow button, as close to the one on the site as an email can be: across the whole width like "Start with this", with the seven colors under the arrow, still. A solid color, because Gmail's dark mode turns the words on a gradient white, and a dark tile with the arrow. Two cells, so that a long label
 * breaks beside the tile, and Outlook, which knows neither padding on links nor round corners, still draws a whole button. The arrow is only for the eye: screen readers hear one link.
 */
const button = (label: string, url: string) => { const to = `href="${esc(url)}"`, cell = 'mso-line-height-rule:exactly;text-decoration:none;display:block', line = TIP.map(([c, w]) => `<td width="${w}" height="3" bgcolor="${c}" style="width:${w}px;height:3px;background-color:${c};font-size:0;line-height:3px">&nbsp;</td>`).join(''); return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:10px 0 12px;border-collapse:separate"><tr><td class="gold" bgcolor="#ffb938" style="background-color:#ffb938;border-radius:13px;border-bottom:2px solid #d98f12"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%"><tr>
<td valign="middle" style="mso-padding-alt:14px 8px 14px 22px"><a class="go" ${to} style="${cell};padding:15px 10px 14px 22px;font-family:${SANS};font-size:17px;line-height:23px;font-weight:700;color:#191204">${esc(label)}</a></td>
<td width="54" align="right" valign="middle" style="width:54px;padding:7px 8px 7px 8px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate"><tr><td class="tip" width="38" align="center" valign="middle" bgcolor="#191204" style="width:38px;background-color:#191204;border-radius:9px;overflow:hidden"><table role="presentation" width="38" cellpadding="0" cellspacing="0" border="0" style="width:38px"><tr><td colspan="${TIP.length}" align="center" height="35" style="height:35px"><a class="tip" ${to} aria-hidden="true" tabindex="-1" style="${cell};font-family:${SANS};font-size:20px;line-height:35px;font-weight:700;color:#ffb938">&rarr;</a></td></tr><tr>${line}</tr></table></td></tr></table></td></tr></table></td></tr></table>`; };
/** The line under Alex's name, in every email with the photo (`me`, and the signature of Alex's own replies) and in its plain text. */
const SIGNED = 'We build websites and apps.';
const me = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 0"><tr><td valign="middle" style="padding-right:14px"><img src="${SITE}/mail/alex.png" width="56" height="56" alt="" style="display:block;border:0;width:56px;height:56px;border-radius:28px"></td><td class="b" valign="middle" style="font-family:${SANS};font-size:17px;line-height:23px;color:#10131c"><b>Alex Gerzon</b><br><span class="m" style="font-size:15px;color:#5b6374">${SIGNED}</span></td></tr></table>`;

/** A small picture for a way to reach somebody: PNG, because Gmail shows no SVG. It says what it is when pictures are off. */
const icon = (n: 'mail' | 'phone', alt: string, size = 18) => `<img src="${SITE}/mail/${n}.png" width="${size}" height="${size}" alt="${alt}" style="display:inline-block;border:0;width:${size}px;height:${size}px;vertical-align:middle">`;
/** One line with a picture and an address or a number, in a table so that Outlook keeps them side by side. */
const reach = (n: 'mail' | 'phone', alt: string, inner: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;table-layout:fixed;width:100%"><tr><td width="28" valign="middle" style="width:28px;padding:0 8px 0 0;font-size:0;line-height:0">${icon(n, alt)}</td><td class="b" valign="middle" style="${WRAP};font-family:${SANS};font-size:17px;line-height:25px;color:#2a3040">${inner}</td></tr></table>`;
/** gerz.dev's number in emails to clients: underlined, with a phone in front, so a tap calls. */
const OUR_TEL = TEL && `<a class="k" href="tel:${TEL}" style="color:#2b4fd8;text-decoration:none;white-space:nowrap">${icon('phone', 'Phone', 16)}&nbsp;<span style="text-decoration:underline">${esc(TEL_SHOWN)}</span></a>`;
/** Near the end of that first email. The number only while it is on (contact.ts). */
const ADD = `Want to add something? Just reply to this email${TEL && `, or call or message us on WhatsApp at ${TEL_SHOWN}`}.`;
const ADD_HTML = `Want to add something? Just reply to this email${TEL && `, or call or message us on WhatsApp at ${OUR_TEL}`}.`;
/** The subject of the first email a client gets. Later replies repeat it, so the whole conversation stays together in their mailbox. */
export const FIRST_SUBJECT = 'We got your idea';
/** Every subject that first email ever had: until December 19, 2026 it was "I got your idea". Replies to either still find their conversation, and Alex's answer repeats the one they got (mail.ts). */
export const FIRST_SUBJECTS = [FIRST_SUBJECT, 'I got your idea'];

/** Goes to the client as soon as an idea is saved. `idea` is empty when someone only asked for a price on the small card, or pressed "Book your free consultation" on the page for ads with their email alone (`book`). */
/** `back`: the day Alex is back, while the calendar says they are away. Then nobody is promised an answer within 24 hours. */
export function confirmation(name: string, idea: string, back = '', /** It came through the form inside a Google ad (leadform.ts). */ google = false, /** From the short form on the page for ads, whose button says "Book your free consultation". */ book = false): Letter {
  const why = `You get this email because this address was entered ${google ? 'into the gerz.dev form in a Google ad' : 'at gerz.dev'}. If that wasn't you, you can ignore it.`, who = first(name), said = tame(idea), next = ['Alex reads it and writes back, often with a question or two.', 'We talk. The consultation is free.', 'You get one fixed price before we start.'];
  // Who pressed "Book your free consultation" asked for a talk, not for a price.
  const opening = said ? "Thanks for telling us what you have in mind. It's in our inbox, and " + (back ? `we're away for a few days. We'll write back on ${back}.` : "we'll write back within 24 hours.")
    : book ? "You asked for a free consultation. Reply with a few words about your idea, and we'll write back " + (back ? `on ${back}, when we're back,` : 'within 24 hours') + ' to find a time to talk.'
    : "You asked what your idea would cost. Reply with a few words about it, and we'll write back with a price or a question " + (back ? `on ${back}, when we're back.` : 'within 24 hours.');
  return {
    subject: FIRST_SUBJECT,
    html: page({
      label: 'Your idea',
      body: h1(who ? `Got it, ${who}.` : 'Got it.') + p(esc(opening)) + (said ? small('What you wrote') + box(lines(said)) : '') + small('What happens next') + steps(next) + p(ADD_HTML, 'margin-bottom:0') + me,
      foot: why,
    }),
    text: `${who ? `Hi ${who},` : 'Hi,'}\n\n${opening}\n${said ? `\nWhat you wrote:\n${said.split('\n').map((l) => `> ${l}`).join('\n')}\n` : ''}\nWhat happens next:\n${next.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\n${ADD}\n\nAlex Gerzon\n${SIGNED}\n\n${why}`,
  };
}
/**
 * The free review from gerz.dev/review, once, to the address typed there (review.ts). Their site's name and our three lists as plain text: the only link is our own button,
 * there is no picture from the internet, and nothing in it counts who opened it.
 */
export function reviewLetter(o: { site: string; name: string; lists: { title: string; items: string[] }[]; ask: string; line: string; url: string }): Letter {
  const who = first(o.name), site = line(o.site, 80), why = `You get this email because this address was entered at gerz.dev/review to ask for a free review of ${site}. We send it once, it has no tracking, and your address isn't added to any list. If that wasn't you, you can ignore it.`;
  const hello = `${who ? `Hi ${who}, here` : 'Here'} is what we found on the first page of ${site}.`;
  return {
    subject: `Your free website review: ${site}`,
    html: page({ label: 'Website review', quiet: true, foot: esc(why),
      body: h1('Your website review') + p(esc(hello)) + o.lists.map((l) => small(l.title) + box(l.items.map((x) => `&bull;&nbsp;${esc(x)}`).join('<br><br>'))).join('') + p(`<b>${esc(o.ask)}</b> ${esc(o.line)}`) + button('Book your free consultation', o.url) + p('Or just reply to this email.', 'margin-bottom:0') }),
    text: `${hello}\n\n${o.lists.map((l) => `${l.title}:\n${l.items.map((x) => `- ${x}`).join('\n')}`).join('\n\n')}\n\n${o.ask} ${o.line}\nBook your free consultation: ${o.url}\nOr just reply to this email.\n\nGerz.dev LLC\ngerz.dev\n\n${why}`,
  };
}
/** Said under emails that a mail program could answer by itself. */
const ADMIN = 'Answer in the admin, not from your mailbox: it keeps the conversation together and sends from alex@gerz.dev.';
/**
 * Tells Alex about a new idea. `said`: their own words, whose beginning goes into the subject, so a glance at the locked phone says who and what.
 * Robots fill in the form too, and a notice full of their links teaches Gmail that gerz.dev sends spam. Since December 18 its safe web addresses are links all the same (safeLinks), because Alex wants to open them; the rest stays plain.
 */
export function notice(o: { name: string; email: string; phone: string; idea: string; said?: string; /** The ad that brought them, and the keyword it ran for. */ ad?: { campaign: string; term: string }; url: string; /** Their page in the admin, where a click on the address leads. */ profile?: string; /** It came as a booked call (booking.ts) or a website review (review.ts): they got that email, not the confirmation that promises an answer. */ got?: 'booked' | 'review' }): Letter {
  const name = tame(o.name, 100), said = tame(o.said ?? ''), idea = safeLinks(o.idea, 6000), tel = phoneOf(o.phone).dial, shown = shownPhone(o.phone);
  const from = o.ad ? `From your ad ${line(tame(o.ad.campaign, 60))}${o.ad.term ? `, keyword "${line(tame(o.ad.term, 100))}"` : ''}.` : '';
  // The address goes to their page in the admin, the number to the phone. The address itself was checked on the way in (typed.ts), and is escaped here all the same.
  const email = o.email && (o.profile ? `<a class="k" href="${esc(o.profile)}" style="color:#2b4fd8;text-decoration:underline">${esc(o.email)}</a>` : esc(o.email));
  const phone = o.phone && (tel ? `<a class="k" href="tel:${tel}" style="color:#2b4fd8;text-decoration:underline;white-space:nowrap">${esc(shown)}</a>` : esc(shown));
  // The link to their page comes after the one to answer in the plain text, and without a colon before it: programs that take the first link after a colon find the conversation.
  const after = o.got === 'booked' ? 'They booked a call and already got an email with the time. The call is on your calendar.' : o.got === 'review' ? 'They already got their website review by email.' : 'They already got a confirmation and expect an answer within 24 hours.';
  const contact = `${name ? `${name}\n` : ''}${o.email ? `Email: ${o.email}\n` : ''}${o.phone ? `Phone: ${shown}` : ''}`.trim(), page2 = o.profile ? `\n\nTheir page in the admin is ${o.profile}` : '';
  return {
    subject: `New idea from ${line(name || nameOf(o.email)[0] || o.email, 60)}${said.trim() ? `: ${line(said)}` : ''}`, // The name the admin shows for dana.whitfield@… (Dana Whitfield), not the address.
    html: page({ label: 'New idea', body: h1('Somebody has an idea.') + (name ? p(`<b>${esc(name)}</b>`, 'margin-bottom:8px') : '') + (email ? reach('mail', 'Email', email) : '') + (phone ? reach('phone', 'Phone', phone) : '') + `<div style="height:10px;line-height:10px;font-size:0">&nbsp;</div>` + box(idea.html) + (from && p(esc(from))) + button('Answer in the admin', o.url), foot: `${after} ${ADMIN}` }),
    text: `${contact}\n\n${idea.text}\n\n${from && `${from}\n\n`}Answer in the admin: ${o.url}${page2}\n\n${after} ${ADMIN}`,
  };
}
/** Reminds Alex of everybody who still waits, the one who waits longest first. `what` is the line from Today. */
export function stillWaiting(list: { id: number; name: string; phone: string; what: string; since: number; /** Emails to them don't arrive. */ bad?: boolean }[], now = new Date()): Letter {
  const at = (t: number) => { const d = dayOf(t), n = dayOf(now); return `${d === n ? 'today' : d === dayOf(+now - 86_400_000) ? 'yesterday' : `on ${named(d)}`} at ${clock(new Date(t).toISOString())}`; };
  const all = [...list].sort((a, b) => a.since - b.since).map((x) => ({ ...x, name: line(tame(x.name, 100) || 'Somebody', 60), what: tame(x.what.replace(/\.? They have waited \d+ days$/, ''), 300), over: +now - x.since > 86_400_000 })), one = all.length === 1;
  const subject = one ? `${all[0].name} still waits for your answer` : `${all.length} people still wait for your answer`, url = `${SITE}/admin#${one ? all[0].id : 'today'}`;
  const rows = all.slice(0, 10).map((x) => [x.name, x.what, `They wrote ${at(x.since)}. ${x.over ? 'The promised 24 hours are over.' : `The promised 24 hours end ${dayOf(x.since + 86_400_000) === dayOf(now) ? 'today' : 'tomorrow'} at ${clock(new Date(x.since + 86_400_000).toISOString())}.`}`, x.bad ? `Emails to them come back.${x.phone ? ` Call or text ${x.phone}.` : ' Check the address.'}` : x.phone].filter(Boolean)), more = all.length > 10 ? `And ${all.length - 10} more.` : '', foot = "Answered from your mailbox, or it needs no answer? Press Done in the conversation, or Junk if it is spam. Then this stops.";
  return {
    subject,
    html: page({ label: 'Waiting', body: h1(`${subject}.`) + rows.map(([n, ...r]) => p(`<b>${esc(n)}</b><br>${r.map(esc).join('<br>')}`)).join('') + (more && p(more)) + button(one ? 'Answer in the admin' : 'Open Today', url), foot }),
    text: `${rows.map((r) => r.join('\n')).join('\n\n')}${more && `\n\n${more}`}\n\n${one ? 'Answer in the admin' : 'Open Today'}: ${url}\n\n${foot}`,
  };
}
/** Tells Alex that somebody they are in touch with wrote an email, with the way to the right conversation. */
export function wroteBack(o: { name: string; email: string; text: string; files: number; warning: string | null; url: string }): Letter {
  if (o.warning) o = { ...o, name: tame(o.name, 100), text: tame(o.text, 3000) }; // As in `notice`: anybody can write to Alex.
  const who = line(o.name || o.email, 60), files = o.files ? `${o.files} ${o.files === 1 ? 'file' : 'files'}` : '', said = cut(unref(o.text), 3000);
  return {
    subject: `${who} wrote back: ${said ? line(said) : files || '(no text)'}`,
    html: page({ label: 'New email', body: h1(`${who} wrote back.`) + (o.name ? p(esc(o.email)) : '') + (o.warning ? p(esc(o.warning)) : '') + (said ? box(lines(said)) : '') + (files ? p(`With ${files}.`) : '') + button('Answer in the admin', o.url), foot: ADMIN }),
    text: `${who}\n${o.name ? `${o.email}\n` : ''}${o.warning ? `\n${o.warning}\n` : ''}${said ? `\n${said}\n` : ''}${files ? `\nWith ${files}.\n` : ''}\nAnswer in the admin: ${o.url}\n\n${ADMIN}`,
  };
}
/** Tells Alex about a message on WhatsApp or Instagram. An answer to this email would go nowhere, so it says where to answer. */
export function chatLetter(o: { on: string; name: string; phone: string; text: string; url: string }): Letter {
  const who = line(o.name, 60), said = cut(unref(o.text), 3000), phone = o.phone, foot = `Answer in the admin, not from your mailbox. ${o.on} allows an answer for 24 hours.`;
  return {
    subject: `${who} on ${o.on}: ${line(said) || '(no text)'}`,
    html: page({ label: o.on, body: h1(`${who} wrote on ${o.on}.`) + (phone ? p(esc(phone)) : '') + box(lines(said)) + button('Answer in the admin', o.url), foot }),
    text: `${who}\n${phone ? `${phone}\n` : ''}\n${said}\n\nAnswer in the admin: ${o.url}\n\n${foot}`,
  };
}
/** Six digits, or the long code for a day on which somebody asked for too many (door.ts). */
const digits = (code: string, long = code.length > 6) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px"><tr><td class="box ${long ? 'b' : 'h'}" align="center" bgcolor="#f3f4f7" style="background-color:#f3f4f7;padding:20px 8px;border-radius:10px;font-family:${SANS};${long ? 'font-size:19px;line-height:40px;font-weight:800;letter-spacing:.5px;white-space:nowrap' : 'font-size:42px;line-height:48px;font-weight:800;letter-spacing:8px;text-indent:8px'};color:#10131c">${code}</td></tr></table>`;
/** That one works in any browser, so it isn't in the subject, and two paragraphs stand before it: a locked phone shows the first lines of an email to everybody. */
const LONGER = ['A lot of codes were asked for with your address today, so this one is longer. It works once, in any browser, for 2 hours. After that, ask for a new one.', 'Whoever has this code can sign in as you. Never tell it to anybody, also not to somebody who says they are from gerz.dev, and don\'t forward this email.'],
  LATER = ['On the sign-in page, type your address and then choose "I have a longer code".', "You didn't ask for any? Then somebody else typed your address. They can't see this email, and nobody got in with it. You don't have to do anything."];
const longLetter = (code: string, foot: string, at: string): Letter => {
  const say = (l: string[]) => l.map((x) => p(esc(x))).join('');
  return { subject: 'Your longer gerz.dev code', html: page({ label: 'Sign in', body: h1('A longer code to sign in') + say(LONGER) + digits(code) + say(LATER) + button('Open the sign-in page', at), foot }), text: `${LONGER.join('\n\n')}\n\nYour code: ${code}\n\n${LATER.join('\n\n')}\n\nThe sign-in page: ${at}\n\n${foot}` };
};
export function codeLetter(code: string): Letter {
  if (code.length > 6) return longLetter(code, 'This is for www.gerz.dev/admin.', `${SITE}/admin`);
  return {
    subject: `${code} is your gerz.dev code`,
    html: page({ label: 'Sign in', body: h1('Your sign-in code') + digits(code) + p('Type it in the browser where you asked for it. It works once, for 10 minutes.', 'margin-bottom:0'), foot: "You asked for this code at www.gerz.dev/admin. If you didn't, you can ignore it: nobody can sign in without it." }),
    text: `Your sign-in code is ${code}. Type it in the browser where you asked for it. It works once, for 10 minutes.\n\nYou asked for it at www.gerz.dev/admin. If you didn't, you can ignore this email.`,
  };
}

/** What Alex typed, with its light formatting (src/shared/markup.ts): paragraphs, **bold**, *italic*, lists that keep their numbers, and https or mailto links. Everything else is escaped. */
/** Alex's words inside a grey box, with their formatting; the plain twin with numbers and bullets. */
const quoted = (text: string, may?: May) => (text.trim() ? { quote: toPlain(text, may), drawn: box(toHtml(text, { p: 'margin:0 0 10px', ul: 'margin:0 0 10px;padding-left:22px', ol: 'margin:0 0 10px;padding-left:26px', li: 'margin:0 0 4px', a: 'color:#2b4fd8' }, may)) } : {});
const letter = (text: string) => toHtml(text, { p: 'margin:0 0 16px', ul: 'margin:0 0 16px;padding-left:22px', ol: 'margin:0 0 16px;padding-left:26px', li: 'margin:0 0 6px', a: 'color:#2b4fd8' });
const day = (m: Row) => new Date(m.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' });
/**
 * A reply Alex wrote. It looks like a letter from a person, because it is one: white, no box, and a signature with a face.
 * The earlier message sits below it, the way mail programs do it.
 */
export function reply(text: string, before?: Row, portal = false): { html: string; text: string } {
  const sign = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px"><tr><td style="font-size:0;line-height:0">${ribbon(4)}</td></tr></table><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px"><tr><td valign="middle" style="padding-right:14px"><img src="${SITE}/mail/alex.png" width="56" height="56" alt="" style="display:block;border:0;width:56px;height:56px;border-radius:28px"></td><td valign="middle" style="font-family:${SANS};font-size:16px;line-height:22px"><b>Alex Gerzon</b><br>${SIGNED}<br><a href="${SITE}/?utm_source=email&amp;utm_medium=signature" style="color:#2b4fd8;text-decoration:none">gerz.dev</a></td></tr></table>`;
  const old = before ? `<div class="gmail_quote m" style="margin-top:28px;color:#5b6374;font-size:14px;line-height:21px">On ${day(before)}, ${esc(before.from_name || before.from_email || 'They')} wrote:<blockquote style="margin:8px 0 0;padding-left:14px;border-left:2px solid #c9ced7">${lines(cut(String(before.body), 6000))}</blockquote></div>` : '';
  return {
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><style>${APPLE}@media (prefers-color-scheme:dark){.m{color:#aeb6c7!important}a{color:#9db1ff!important}${DARK}}</style>${MSO}</head><body style="margin:0;padding:20px 16px"><!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]--><div style="max-width:600px;${WRAP};font-family:${SANS};font-size:16px;line-height:26px">${letter(text)}${portal ? button('Answer on your page', `${LOGIN}#messages`) : ''}${sign}${old}</div><!--[if mso]></td></tr></table><![endif]--></body></html>`,
    text: `${toPlain(text)}${portal ? `\n\nAnswer on your page: ${LOGIN}#messages` : ''}\n\nAlex Gerzon\n${SIGNED}\n${SITE}${before ? `\n\nOn ${day(before)}, ${before.from_name || before.from_email || 'They'} wrote:\n${cut(String(before.body), 6000).split('\n').map((l) => `> ${l}`).join('\n')}` : ''}`,
  };
}

/* ---------- The client platform ---------- */
const LOGIN = `${SITE}/login`, FILES = `${LOGIN}#files`, ACCESS = `${LOGIN}#access`, WHY = 'You get this email because of your project with Gerz.dev LLC at gerz.dev. Questions? Just reply.';
/** One line, for subjects and headings. */
const line = (s: string, max = 80) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > max ? `${cut(t, max).trimEnd()}...` : t; };
/** Everything a client hears from their portal: a greeting, a few plain words, sometimes a quote, and one button. `at` is the page it opens once they are signed in. */
function toClient(o: { subject: string; label: string; name: string; title: string; say: string[]; quote?: string; /** The same as `quote`, drawn. */ drawn?: string; /** Empty: no button, as for an estimate, which has nothing on their page yet. */ button: string; at?: string; /** The link to pay one payment, which works without signing in. Their page is then a second, small link. */ pay?: string }): Letter {
  const who = first(o.name), hi = who ? `Hi ${who},` : 'Hi,', to = o.pay ? `${SITE}/api/pay/${o.pay}` : `${LOGIN}${o.at ? `#${o.at}` : ''}`;
  return {
    subject: o.subject,
    html: page({ label: o.label, body: h1(o.title) + p(esc(hi)) + p(lines(o.say[0])) + (o.drawn ?? (o.quote ? box(lines(o.quote)) : '')) + o.say.slice(1).map((x) => p(lines(x).replace(/<br>- /g, '<br>&bull;&nbsp; ').replace(FILES, `<a class="k" href="${FILES}" style="color:#2b4fd8">gerz.dev/login#files</a>`))).join('') + (o.button ? button(o.button, to) : '') + (o.pay ? p(`<a class="k" href="${LOGIN}" style="color:#2b4fd8">Open your page</a>`, 'margin:14px 0 0') : '') + me, foot: WHY }),
    text: `${hi}\n\n${o.say[0]}\n${o.quote ? `\n${o.quote.split('\n').map((l) => `> ${l}`).join('\n')}\n` : ''}${o.say.slice(1).map((x) => `\n${x}\n`).join('')}${o.button ? `\n${o.button}: ${to}` : ''}${o.pay ? `\nOpen your page: ${LOGIN}` : ''}\n\nAlex Gerzon\n${SIGNED}\n\n${WHY}`,
  };
}
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** The first time somebody signs in, they wonder which address, and where the password is. */
const enter = (email: string) => `To sign in, type ${email}. There is no password: you get a code by email.`;
/** "Torres Hair: a new website" is their own name back at them, so a subject only says what it is. */
const what = (title: string) => { const t = line(title.replace(/\s+/g, ' ').trim().replace(/^[^:]{2,60}: (?=\S)/, '')); return t.charAt(0).toUpperCase() + t.slice(1); };
export const invitation = (name: string, email: string, /** They have a project, so there is a place for files. */ files = false): Letter => toClient({ subject: 'Your own page at gerz.dev', label: 'Your project', name, title: 'Your page is ready.', say: ['We made you a page where you can follow your project, send us files, ask for changes and write to us.', ...(files ? [`Photos, texts and your logo go here, straight from your phone: ${FILES}`] : []), enter(email)], button: 'Open your page' });
export const proposalLetter = (name: string, email: string, o: { id: number; title: string; weeks: number | null; valid_until?: string | null; /** Whether it says what it costs after launch. */ later?: boolean }): Letter => toClient({ subject: `Your proposal: ${what(o.title)}`, label: 'Your project', name, title: 'Your proposal is ready.', say: [`We wrote down what we would do for you${o.weeks ? `, what it costs${o.later ? ', now and after launch,' : ''} and how long it takes` : ` and what it costs${o.later ? ', now and after launch' : ''}`}.`, `Take your time with it.${o.valid_until ? ` The price is good until ${named(o.valid_until)}.` : ''} If something is unclear, just reply to this email.`, enter(email)], quote: what(o.title), drawn: box(`<b>${esc(what(o.title))}</b>`), button: 'Read the proposal', at: `proposal/${o.id}` });
/**
 * An estimate after a call (server/estimates.ts), with its PDF attached. Only what the client may see: the lines with their prices, a discount, the tax and the total.
 * No button: nothing of it is on their page until it becomes a proposal.
 */
export const estimateLetter = (name: string, o: { number: string; version: number; day: string; until: string; rows: [string, string][]; /** Lines without a price yet, and the day we come back on them. */ open?: number; back?: string }): Letter => {
  const title = `Estimate ${o.number}${o.version > 1 ? `, version ${o.version}` : ''}, ${o.day}`, end = `From Gerz.dev LLC. Good for ${VALID_DAYS} days, until ${o.until}.`;
  return toClient({ subject: `Your estimate from gerz.dev (${o.number})`, label: 'Your estimate', name, title: 'Your estimate.', say: ['Here is the estimate we talked about, with the prices. The PDF is attached, to keep or to share.', ...(o.open ? [`${o.open === 1 ? 'One part has' : `${o.open} parts have`} no price yet: we come back to you on ${o.open === 1 ? 'it' : 'them'}${o.back ? ` by ${o.back}` : ''}. The total is without ${o.open === 1 ? 'it' : 'them'} until then.`] : []), `It is good for ${VALID_DAYS} days, until ${o.until}. When you are happy with it, we turn it into a proposal that you read and accept on your own page at gerz.dev.`, 'Something you would like different? Just reply.'],
    quote: [title, ...o.rows.map(([a, b]) => `${a}: ${b}`), end].join('\n'), drawn: bill(title, o.rows, end), button: '' });
};
/** Right after their yes: the same facts in writing, how the first payment works, and what to get ready meanwhile. */
export const acceptedLetter = (name: string, o: { id: number; number: string; title: string; one_time: number; monthly?: number; /** Left out: the line stays, as in older callers. */ credit_line?: boolean; /** Left out without charge (proposals.line_free): all of monthly is care. */ line_free?: boolean; deposit: number; tax?: OfferTax | null; later?: boolean; card_pricing?: string | null; /** Their payments open soon: nothing to pay yet. */ soon?: boolean; /** The other ways to pay that are set up, by name (`waysNamed`). None: only the card price. */ others?: string; /** The invites they asked for are on their access list, with steps for each. */ access?: boolean; /** Its parts, which name its projects (groups.ts). */ items?: { text: string; detail: string; price: number; group?: string }[]; /** What was agreed about care on the call (src/shared/careflow.ts `agreedSaid`). Left out: a proposal from before. */ care?: string } & Partial<Parts>, cards: boolean, /** The day the first payment is due. */ due = '', pay = ''): Letter => {
  const rest = o.one_time - o.deposit, t = sums(o), c = cardsOf(o), half = halves(o).first.toLowerCase(), needs = letterOf(o).needs, end = o.care ?? `Nothing monthly.${monthly({ monthly: o.monthly ?? 0, credit_line: o.credit_line ?? true, line_free: o.line_free }, NO_CREDIT).care ? ' You choose that after launch.' : o.later ? ' What other companies charge after launch stands in the proposal.' : ''}`; // The words of the proposal.
  // With two prices, every sum is there twice: by card first, then the lower price for paying another way. With no other way set up, only the card price.
  // The agreed price first, as the price, and the card price beside it (src/shared/pay.ts). The other ways are named, or all three while none is set up.
  const ways = clientWays(o.others), two = (what: string, card: number | undefined, keep: number): [string, string][] => (c && card ? [[`${what}, by ${ways}`, usd(keep)], ['Or by card', usd(card)]] : [[what, usd(keep)]]);
  const rows: [string, string][] = o.deposit && rest ? [...two(o.soon ? 'Once payment opens' : 'Now, so that we can start', c?.first, t.first), ...two(o.items ? `W${whenLive({ title: o.title, items: o.items }).slice(1)}` : 'When it goes live', c?.rest, t.rest)] : two(o.deposit ? 'Once, before we start' : 'Once', c?.total, t.total);
  const all: [string, string][] = o.deposit && rest ? two('Together, once', c?.total, t.total) : [];
  // With tax, the sum comes right after what it adds up. With two prices, a card pays the tax on the card price, so both are stated.
  if (t.tax && c) rows.unshift(['The price', usd(o.one_time)], [`Sales tax, ${t.rate}%${o.tax?.on?.length ? ` on ${o.tax.on.join(' and ')}` : ''}`, usd(t.tax)], ['By card', `${usd(c.price.total)} and ${usd(c.tax.total)} sales tax`], ...all);
  else if (t.tax) rows.unshift(['The price', usd(o.one_time)], [`Sales tax, ${t.rate}%${o.tax?.on?.length ? ` on ${o.tax.on.join(' and ')}` : ''}`, usd(t.tax)], ...all); else rows.push(...all);
  const title = `${what(o.title)} (${o.number})`;
  return toClient({ subject: `What we agreed: ${what(o.title)}`, label: 'Your project', name, title: "Let's build it.", say: ['Thank you for saying yes. This is what we agreed:',
    o.soon ? `Payment opens on your page soon. Nothing to pay yet: we'll write to you when it opens.${!o.deposit ? " Meanwhile we'll write to you with the first questions." : ''}` : !o.deposit ? "We'll write to you with the first questions." : cards ? (c ? `You can pay the ${half}: ${usd(t.first)} by ${ways}, or ${usd(c.first)} by card${due && `. It is due by ${due}`}. ${pay ? 'The button below pays it by card without signing in, and your page' : 'Your page'} shows how to send it by ${ways}. Or just reply.` : `You can pay the ${half} by card${pay ? ', without signing in' : ', on your page'}${due && `. It is due by ${due}`}. Rather pay another way? Just reply.`) : `We'll write to you about how to pay the ${half}.`,
    ...(needs.length ? [`This is what we need from you:\n${needs.map((x) => `- ${x}`).join('\n')}`] : []), ...(o.access ? [`Each invite has short steps on your page: ${ACCESS}`] : []), `${needs.length ? 'Whatever you have already, send it here' : 'Photos, texts and your logo go here'}, straight from your phone: ${FILES}`],
  quote: [title, ...rows.map(([a, b]) => `${a}: ${b}`), end].join('\n'), drawn: bill(title, rows, end), button: cards && o.deposit && !o.soon ? `Pay the ${half}` : 'Open your page', at: cards && o.deposit && !o.soon ? 'payments' : '', pay: cards && o.deposit && !o.soon ? pay : '' }); // While payments open soon, their page is where the plan and the invites are.
};
/** Something to look at. `again`: they asked for changes, and this is the new version. */
export const deliverableLetter = (name: string, d: { id: number; title: string; note: string; kind: string }, again = false): Letter => toClient({ subject: `${again ? 'Changed for you' : 'Ready for you'}: ${line(d.title)}`, label: 'Your project', name, title: line(d.title),
  say: d.kind === 'guide' ? ['We wrote this down for you. It stays on your page, so you can look it up any time.'] : [again ? 'We changed what you asked for.' : 'This is ready for you to try.', "Open it on your phone, and then tell us: it looks good, or what you'd like changed."], ...(d.kind === 'guide' ? {} : quoted(cut(d.note.trim(), 1500))), button: d.kind === 'guide' ? 'Read it' : 'Have a look', at: `yours/${d.id}` });
/**
 * A check-in (server/inputdocs.ts, Alex #242-243): we need their input. Warm and short, with how long it takes, and one button that opens it once they are signed in.
 * `on`: the site's address or the project's name, as they know it. `again`: a reminder.
 */
export const checkInLetter = (name: string, o: { id: number; title: string; on: string; minutes: number; again?: boolean }): Letter => {
  const who = first(name), on = line(o.on, 60), about = `about ${o.minutes} ${o.minutes === 1 ? 'minute' : 'minutes'}`;
  return toClient({ subject: `${o.again ? 'Reminder: ' : ''}${who ? `${who}, a` : 'A'} quick check-in on ${on} (${about})`, label: 'Check-in', name, title: line(o.title),
    say: [o.again ? `Your check-in on ${on} is still open. It saves as you go, so you can pick up where you left off.` : `We need your input on ${on} before the next step.`, `One question per screen, mostly a tap each. It takes ${about}, and it saves as you go.`],
    button: o.again ? 'Continue the check-in' : 'Start the check-in', at: `checkin/${o.id}` });
};
/**
 * Several check-ins of one client, on their projects, in one email (Alex #254): each stays with its own project, but they get one email and one sitting.
 * "Georgii, two quick check-ins (about 4 minutes): QiQ Social · neptolab.com". The button opens the first; after its Send, their page leads straight into the next.
 */
export const checkInsLetter = (name: string, docs: { id: number; title: string; on: string; /** Its name, when `on` is its address: a title that starts with either isn't prefixed again. */ project?: string; minutes: number }[], again = false): Letter => {
  const who = first(name), n = docs.length, count = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n), all = docs.reduce((m, d) => m + d.minutes, 0);
  const mins = (m: number) => `about ${m} ${m === 1 ? 'minute' : 'minutes'}`, places = [...new Set(docs.map((d) => line(d.on, 40)))], on = line(places.join(' · '), 90);
  // Any number of check-ins on any number of projects: "three check-ins for you, on QiQ Social and neptolab.com", never "one for each project". The list below names each with its project.
  const onAll = line(places.length > 1 ? `${places.slice(0, -1).join(', ')} and ${places[places.length - 1]}` : places[0], 120);
  return toClient({ subject: `${again ? 'Reminder: ' : ''}${who ? `${who}, ${count}` : count[0].toUpperCase() + count.slice(1)} quick check-ins (${mins(all)}): ${on}`, label: 'Check-in', name, title: `${count[0].toUpperCase() + count.slice(1)} quick check-ins`,
    say: [again ? `Your ${count} check-ins are still open. They save as you go, so you can pick up where you left off:` : `Before the next step, we have ${count} check-ins for you, on ${onAll}:`, `One question per screen, mostly a tap each. Together they take ${mins(all)}. When you send the first, the next one opens right away.`],
    quote: docs.map((d) => `${withProject(line(d.on, 60), line(d.title), d.project)} (${mins(d.minutes)})`).join('\n'), button: again ? 'Continue the check-ins' : 'Start the check-ins', at: `checkin/${docs[0].id}` });
};
const bare = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
/** The day it goes live. With the second payment, because that is when it was agreed to be due. */
export const launchLetter = (name: string, p: { name: string; url: string | null }, owed: { label: string; amount: number; /** With two prices: what it costs by card. */ card?: number; /** The other ways set up, by name. */ others?: string; due: string; /** Only when nothing else is open. */ link?: string; /** Their payments open soon: nothing to pay yet. */ soon?: boolean } | null, cards: boolean, choice: boolean, /** Care agreed with the proposal: when it starts, or the handover (src/shared/careflow.ts). */ care = ''): Letter => toClient({ subject: `It's live: ${what(p.name)}`, label: 'Your project', name, title: "It's live.", say: ['Everybody can see it now:', "Please go through it once on your own phone today. If something isn't right, reply to this email and we'll fix it.",
  ...(owed ? [owed.soon ? `The ${owed.label.toLowerCase()} is ${owed.card ? `${usd(owed.amount)} by ${clientWays(owed.others)}, or ${usd(owed.card)} by card` : usd(owed.amount)}, as we agreed. Payment opens on your page soon, and we'll write to you when it does. Nothing to pay yet.` : `The ${owed.label.toLowerCase()}, ${owed.card ? `${usd(owed.amount)} by ${clientWays(owed.others)} or ${usd(owed.card)} by card` : usd(owed.amount)}, is due by ${owed.due}, as we agreed. ${cards ? `You can pay it by card, ${owed.link && !choice ? 'without signing in' : 'on your page'}.${owed.card && owed.others ? ' Your page also shows the other ways.' : ''}` : 'Just reply if you need the payment details again.'}`] : []), ...(choice ? [`${owed && cards ? 'There you also tell us' : 'On your page you tell us'} who looks after it from now on, you or us. Both are fine.`] : []), ...(care ? [care] : []), 'Thank you for trusting us with it.'],
  quote: p.url || what(p.name), drawn: box(`<b style="font-size:19px">${esc(p.url ? bare(p.url) : what(p.name))}</b>`), button: owed && cards && !owed.soon ? `Pay the ${owed.label.toLowerCase()}` : 'Open your page', at: (owed && cards) || choice || care ? 'payments' : '', pay: owed && cards && !choice && !owed.soon ? owed.link : '' });
/**
 * Alex opened their payments. The proposal and "What we agreed" said "I'll write to you when it opens", and this is that email: what is open, each sum the way their page shows it
 * (by card first, the lower price beside it only when another way is set up), and when each is due. One payment with a date: its button pays it without signing in.
 */
export const openedLetter = (name: string, open: { label: string; project: string; /** With tax, the lower price with two prices. */ amount: number; /** With two prices: the card price. */ card?: number; due: string | null; /** Its date is today or was due before the hold: it says "due now", never a day in the past. */ now?: boolean }[], o: { cards: boolean; others: string; ways: boolean; /** Several projects: each line names its own. */ several?: boolean; pay?: string }): Letter => {
  const named1 = (y: (typeof open)[number]) => `${o.several ? `${y.project}: ` : ''}${y.label}`;
  // As on their page: the agreed price first, the card price beside it.
  const rows: [string, string][] = open.flatMap((y): [string, string][] => (y.card && y.card !== y.amount ? [[`${named1(y)}, by ${clientWays(o.others)}`, usd(y.amount)], ['Or by card', usd(y.card)]] : [[named1(y), usd(y.amount)]]));
  const due = (y: (typeof open)[number]) => (y.now ? 'due now' : y.due ? `due by ${named(y.due)}` : `due when ${y.project} goes live`), dated = open.some((y) => y.due);
  const when = open.length === 1 ? `It is ${due(open[0])}.${dated ? '' : ' Nothing is due before then, but you can pay it earlier if you like.'}` : `When each is due:\n${open.map((y) => `- ${named1(y)}: ${due(y)}`).join('\n')}`;
  const how = o.cards ? `You can pay by card ${o.pay ? 'with the button below, without signing in' : 'on your page, under Payments'}.${o.ways && o.others ? ` Your page also shows how to send it by ${o.others}.` : ''}` : o.ways ? 'Your page shows the ways to send it, under Payments.' : "Reply to this email, and we'll send you the details.";
  return toClient({ subject: 'You can pay now', label: 'Your project', name, title: 'Payment is open.', say: ["As we promised, we're writing to you now that payment is open on your page. This is what you pay:", when, how],
    quote: rows.map(([a, b]) => `${a}: ${b}`).join('\n'), drawn: bill('What you pay', rows, ''), button: o.pay ? `Pay the ${open[0].label.toLowerCase()}` : 'Open your page', at: 'payments', pay: o.pay ?? '' });
};
export const noteLetter = (name: string, title: string, text: string, id = 0): Letter => toClient({ subject: `About your request: ${line(title)}`, label: 'Your change', name, title: 'We wrote you a note.', say: [`It is about "${line(title)}":`, 'Answer on your page, so that it stays with your change.'], button: 'Read and answer', at: id ? `changes/${id}` : 'changes', ...quoted(text) });
/** An update on one change, from the loop with Claude Code. The link to try it stays on their page, beside Looks good and I'd like a change. */
export const updateLetter = (name: string, title: string, text: string, id: number, link: boolean): Letter => toClient({ subject: `${link ? 'Ready to try' : 'News about your request'}: ${line(title)}`, label: 'Your change', name, title: link ? 'Ready for you to try.' : 'News about your change.', say: [`It is about "${line(title)}":`, link ? "Open it on your phone, and then tell us: it looks good, or what you'd like changed." : 'Answer on your page, so that it stays with your change.'], button: link ? 'Have a look' : 'Read it', at: `changes/${id}`, ...quoted(text, updateLink) });
export const liveLetter = (name: string, title: string, id = 0, /** Its project isn't live yet: 'site', 'app' or 'project'. Then nobody can see it yet. */ before = ''): Letter => toClient({ subject: `${before ? 'Your change is done' : 'Your change is live'}: ${line(title)}`, label: 'Your change', name, title: before ? 'Your change is done.' : 'Your change is live.', say: before ? [`What you asked for is done. You'll see it when the ${before} goes live:`, "If you'd like it different, tell us and we'll change it."] : ['What you asked for is done, and everybody can see it now:', "If something looks wrong, tell us and we'll fix it."], quote: line(title, 200), button: 'See your change', at: id ? `changes/${id}` : 'changes' });
export function clientCode(code: string): Letter {
  if (code.length > 6) return longLetter(code, 'This is for www.gerz.dev/login. We will never ask you for a code.', LOGIN);
  return {
    subject: `${code} is your gerz.dev code`,
    html: page({ label: 'Sign in', body: h1('Your sign-in code') + digits(code) + p('Type it in the browser where you asked for it. It works once, for 10 minutes.') + button('Back to the sign-in page', LOGIN), foot: "You asked for this code at www.gerz.dev/login. If you didn't, you can ignore it: nobody can sign in without it. We will never ask you for it." }),
    text: `Your sign-in code is ${code}. Type it in the browser where you asked for it. It works once, for 10 minutes.\n\nBack to the sign-in page: ${LOGIN}\n\nYou asked for it at www.gerz.dev/login. If you didn't, you can ignore this email: nobody can sign in without the code. We will never ask you for it.`,
  };
}
/** Tells Alex what a client just did in their portal. `answer`: they wait for a reply, and it should go through the admin. */
export function alert(o: { subject: string; title: string; name: string; email: string; text: string; url: string; answer?: boolean }): Letter {
  const foot = o.answer ? 'Answered there, the client also sees it on their page.' : o.email ? 'Replying to this email writes to the client.' : '';
  return {
    subject: line(o.subject, 110),
    html: page({ label: 'Client portal', body: h1(o.title) + p(`<b>${esc(o.name)}</b>${o.email && `<br>${esc(o.email)}`}`) + (o.text ? box(lines(o.text)) : '') + button(o.answer ? 'Answer in the admin' : 'Open the admin', o.url), foot }),
    text: `${o.title}\n\n${o.name}\n${o.email && `${o.email}\n`}${o.text ? `\n${o.text}\n` : ''}\n${o.answer ? 'Answer in the admin' : 'Open the admin'}: ${o.url}${foot && `\n\n${foot}`}`,
  };
}
/** The very same email with a first line that says it is a test (landing.ts). The subject stays, because it helps to decide where an email lands. */
export function asTest(m: Letter, at: string): Letter {
  const say = `This is a test from your admin, ${new Date(at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' })}. Nothing in it is real.`;
  return { subject: m.subject, html: m.html.replace('<h1 class="h"', () => `${p(`<b>${esc(say)}</b>`)}<h1 class="h"`), text: `${say}\n\n${m.text}` };
}
/** The last notice of the day, when there were very many. */
export function moreWaiting(who: string): Letter {
  const say = `There was so much from ${who} today that I stop sending you emails about it until tomorrow. Nothing is lost: everything is in the admin.`, url = `${SITE}/admin`;
  return { subject: 'More is waiting in the admin', html: page({ label: 'Many messages', body: h1('More is waiting.') + p(esc(say)) + button('Open the admin', url), foot: 'If this looks like spam, you can leave it there.' }), text: `${say}\n\nOpen the admin: ${url}\n\nIf this looks like spam, you can leave it there.` };
}
/** What the daily check found or saw end (watch.ts), one heading for each. */
export function report(subject: string, parts: { title: string; lines: [string, string][] }[]): Letter {
  const url = `${SITE}/admin`, rule = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 26px"><tr><td class="l" style="border-top:1px solid #d9dde5;font-size:0;line-height:1px">&nbsp;</td></tr></table>';
  return {
    subject,
    html: page({ label: 'Your website', body: parts.map((x) => h1(x.title) + x.lines.map(([k, v]) => p(`${k && `<b>${esc(k)}</b><br>`}${esc(v)}`)).join('')).join(rule) + button('Open the admin', url), foot: '' }),
    text: `${parts.map((x) => `${x.title}\n${x.lines.map(([k, v]) => `\n${k && `${k}: `}${v}`).join('\n')}`).join('\n\n---\n\n')}\n\nOpen the admin: ${url}`,
  };
}

/* ---------- Care (careterms.ts) ---------- */
/** A project named by its proposal's title ("A booking site for your pottery studio") reads "the booking site for your pottery studio" inside a sentence, so the English holds. */
const the = (project: string) => project.replace(/^(A|An|The)\s+(?=\S)/, 'the ');
/**
 * When the card for care goes in, what the law asks them to be able to keep (CARE-TERMS.md part 6): the price and the first or next charge, that it renews every month
 * until they cancel, how and where to cancel, the refund rule, the name on their card statement, and the Care terms they ticked, word for word.
 * With a first charge later (`first`), it says the card is saved and when care starts; "Your care has started" comes on that day (`begun`, stripe.ts `subscription`), short, with the terms on their page.
 */
export const careStartedLetter = (name: string, o: { project: string; cents: number; tax: number; first: string | null; next: string | null; statement: string; version: number | null; terms: string; /** They paid by hand until now: care isn't new, only the card. */ hand?: boolean; /** Paid every year (src/shared/careflow.ts). */ every?: 'year'; /** The promotion and when it ends, in words (CARE-TERMS.md part 6). */ promo?: string;
  /** The first charge was later and came today: care has started now. */ begun?: boolean; /** Prepaid months run until `first`: the card plan's first charge is then. */ prepaid?: boolean; /** The reminder a week before the first charge is still to come (careflow.ts `careReminders`). */ remind?: boolean }): Letter => {
  const per = o.every === 'year' ? 'year' : 'month', project = the(o.project), saved = !!o.first && !o.hand && !o.begun;
  const sum = usd(o.cents / 100), price = o.tax ? `${usd((o.cents - o.tax) / 100)} plus ${usd(o.tax / 100)} sales tax, ${sum} together` : sum;
  const rows: [string, string][] = [[`Care, every ${per}`, price], [o.first ? 'First charge' : 'Next charge', o.first ? named(o.first) : o.next ? named(o.next) : `in a ${per}`], ['On your card statement', o.statement]], end = `It renews every ${per} until you cancel.`;
  const subject = o.hand ? `Your care for ${line(project, 60)} is now paid by card` : saved ? `Your card is saved: care for ${line(project, 60)} ${o.prepaid ? `is charged to it from ${named(o.first!)}` : `starts on ${named(o.first!)}`}` : `Your care for ${line(project, 60)} has started`;
  const first = saved ? (o.prepaid ? `Your card is saved. Nothing is charged to it before ${named(o.first!)}, when your prepaid months end${o.remind ? "; we'll remind you 14 days before" : ''}.` : `Your card is saved. Care starts on ${named(o.first!)}; ${o.remind ? "we'll remind you a week before the first charge." : 'nothing is charged before that day.'}`) : '';
  const look = 'your hosting (updates, a daily check, backups) and small changes, in your own accounts, and a reply when you write.';
  return toClient({ subject, label: 'Your care', name, title: o.hand ? 'Your care is now paid by card.' : saved ? 'Your card is saved.' : 'Your care has started.',
    say: [o.hand ? `From now on your care for ${line(project, 80)} is paid by card. Nothing else changes: we look after your hosting (updates, a daily check, backups) and small changes, in your own accounts, and reply when you write.` : saved ? `${first} Then we look after ${line(project, 80)}: ${look}` : `We look after ${line(project, 80)} from now on: ${look}`,
      ...(o.promo ? [`As agreed in your proposal: ${o.promo}`] : []),
      `Cancel any time on your page, under Payments, with "Cancel care". No call or reason needed. ${saved ? `Before ${named(o.first!)} nothing is charged at all; after it, care` : 'Care'} runs to the end of the ${per} you paid for, and nothing more is charged.`,
      per === 'year' ? 'Refunds: within 30 days of a yearly payment, we refund everything except one month at the regular monthly price. Our billing mistakes are always refunded in full.' : 'Refunds: none for a month that has started. Our billing mistakes are always refunded in full.',
      "Before anything about your care changes, we tell you: 30 days before a higher price, and 14 days before a promotion ends.",
      ...(o.version && o.terms ? [`These are the Care terms you agreed to (version ${o.version}). Keep this email, or save it as PDF:\n\n${o.terms}`] : o.version === 0 ? ['What you agreed to about care is in your signed proposal, on your page.'] : ['The Care terms are on your page, under Payments.'])],
    quote: [`Care for ${line(project, 80)}`, ...rows.map(([a, b]) => `${a}: ${b}`), end].join('\n'), drawn: bill(`Care for ${line(project, 80)}`, rows, end), button: 'Open your page', at: 'payments' });
};
/**
 * A week before the first charge of care agreed with a proposal (src/shared/careflow.ts; CARE-TERMS.md part 3, Visa's 7 days before a trial ends): the day, the price,
 * whether their card is in or still to add, and that they can cancel any time on their page, which costs nothing before that day.
 */
export const careSoonLetter = (name: string, o: { project: string; first: string; /** "$19 a month". */ price: string; /** Sales tax comes on top. */ tax: boolean; card: boolean; every: 'month' | 'year';
  /** A promotion signed with it (src/shared/careflow.ts), in its own words ("Half price for 3 months ($9.50), then $19 a month"), and for prepaid what is due that day and when the card plan's first charge is. */ promo?: { text: string; kind: 'half' | 'prepaid'; ends: string; due?: string } }): Letter => toClient({ subject: `Your care for ${line(the(o.project), 60)} starts on ${named(o.first)}`, label: 'Your care', name, title: `Care starts on ${named(o.first)}.`,
  say: [`The first 30 days of ${line(the(o.project), 80)} were included, as agreed in your proposal. From ${named(o.first)}, care is ${o.price}${o.tax ? ' plus sales tax' : ''}: we look after your hosting (updates, a daily check, backups) and small changes, in your own accounts, and reply when you write.`,
    ...(o.promo ? [`As agreed: ${o.promo.text}${o.tax ? ', plus sales tax' : ''}. ${o.promo.kind === 'half' ? `The full price starts on ${named(o.promo.ends)}.` : `${o.promo.due ?? 'The prepaid payment'} is due on ${named(o.first)}, on your page under Payments. The card plan's first charge is on ${named(o.promo.ends)}.`}`] : []),
    o.promo?.kind === 'prepaid' ? (o.card ? `Your card is in. Nothing is charged to it before ${named(o.promo.ends)}. Then it renews every month until you cancel.` : `Please add your card on your page, under Payments, before ${named(o.promo.ends)}. Nothing is charged to it before that day. Then it renews every month until you cancel.`)
    : o.card ? `Your card is in, and the first ${o.every} is charged on ${named(o.first)}. Then it renews every ${o.every} until you cancel.` : `Please add your card on your page, under Payments, before ${named(o.first)}. Nothing is charged before that day. Then it renews every ${o.every} until you cancel.`,
    `Rather not? Cancel care any time on your page, under Payments, with "Cancel care". Before ${named(o.first)} nothing is charged at all, and we hand over the code with a short guide and remove our access.`],
  quote: [`Care for ${line(the(o.project), 80)}`, `From ${named(o.first)}: ${o.price}`, `It renews every ${o.every} until you cancel.`].join('\n'), button: o.card ? 'Open your page' : 'Add your card', at: 'payments' });
/**
 * 14 days before a promotion ends (CARE-TERMS.md part 3, D and F: inside California's 3-21 days, Visa's 7 or more, Illinois' 3 and Minnesota's 5-30): what they pay from which day, and how to cancel.
 * The end of a promotion isn't a price increase: the price after it was shown and agreed with the proposal.
 */
export const promoEndLetter = (name: string, o: { project: string; ends: string; /** "$19 a month". */ price: string; tax: boolean; kind: 'half' | 'prepaid'; card: boolean }): Letter => toClient({ subject: `From ${named(o.ends)}: ${o.price} for your care of ${line(the(o.project), 50)}`, label: 'Your care', name, title: `From ${named(o.ends)}: ${o.price}.`,
  say: [o.kind === 'half' ? `The half price for your care of ${line(the(o.project), 80)} ends, as agreed in your proposal. From ${named(o.ends)} care is ${o.price}${o.tax ? ' plus sales tax' : ''}, charged to your card by itself.` : `Your prepaid months of care for ${line(the(o.project), 80)} end on ${named(o.ends)}, as agreed in your proposal. From then care is ${o.price}${o.tax ? ' plus sales tax' : ''}, by card.`,
    o.card ? 'Nothing for you to do. It renews every month until you cancel.' : `Please add your card on your page, under Payments, before ${named(o.ends)}. Nothing is charged to it before that day.`,
    `Rather not? Cancel care any time on your page, under Payments, with "Cancel care". No call or reason needed.`],
  quote: [`Care for ${line(the(o.project), 80)}`, `From ${named(o.ends)}: ${o.price}${o.tax ? ' plus sales tax' : ''}`, 'It renews every month until you cancel.'].join('\n'), button: o.card ? 'Open your page' : 'Add your card', at: 'payments' });
/** Care will end: by "Cancel care" on their page, or in Stripe's page. The end date, and the handover. */
export const careEndsLetter = (name: string, o: { project: string; ends: string }): Letter => toClient({ subject: `Your care for ${line(the(o.project), 60)} ends on ${o.ends}`, label: 'Your care', name, title: 'Care is cancelled.',
  say: [`You cancelled care for ${line(the(o.project), 80)}. It runs until ${o.ends}, and nothing more is charged.`, 'Until then everything stays as it is. After that it goes on without us: the site, the code and the accounts are yours. We hand over the code with a short guide and remove our access.', 'Changed your mind? "Keep care" on your page, under Payments, takes it back before that day.'], button: 'Open your page', at: 'payments' });
/* ---------- A free consultation booked at gerz.dev/call (server/booking.ts) ---------- */
export type CallMail = 'booked' | 'moved' | 'cancelled' | 'day' | 'hour';
/**
 * The booking's emails, in "we": the time in their own zone with New York's beside it, how we meet, the recording line, and the links to move or cancel (`manage`, which carries its own token).
 * `when` and `ny` are ready-made words (src/shared/slots.ts whenIn). The meeting link is Alex's own (a setting or the event), never something a stranger typed; their idea is tamed.
 */
export function callLetter(kind: CallMail, o: { name: string; when: string; ny: string; same: boolean; link: string | null; phone: string; record: boolean; idea: string; manage: string; book: string }): Letter {
  const who = first(o.name), hi = who ? `Hi ${who},` : 'Hi,', idea = tame(o.idea, 300);
  const time = o.same ? `${o.when} (New York time)` : `${o.when}, your time (${o.ny} in New York, where Alex is)`;
  const how = o.link ? `Join with this link: ${o.link}` : o.phone ? `Alex calls you at ${shownPhone(o.phone)}. If you'd rather meet on video, reply and we send a link.` : 'We send the link to join before the call. If you\'d rather talk on the phone, reply with your number.';
  const howHtml = o.link ? `Join with this link: <a class="k" href="${esc(o.link)}" style="color:#2b4fd8">${esc(o.link.replace(/^https:\/\//, ''))}</a>` : esc(how);
  const record = o.record ? 'We record and transcribe the call to write your estimate. Tell us if you\'d rather not.' : 'We won\'t record the call. We take notes instead.';
  const T: Record<CallMail, { subject: string; title: string; say: string }> = {
    booked: { subject: `Your free consultation with gerz.dev: ${o.when}`, title: 'Your call is booked.', say: 'Thanks for booking a free consultation with us. It takes about 30 minutes: we listen to your idea, ask a few questions, and tell you how we would build it.' },
    moved: { subject: `Your call moved: ${o.when}`, title: 'Your call moved.', say: 'Your free consultation with us is at the new time below. The old time is free again.' },
    cancelled: { subject: 'Your call with gerz.dev is cancelled', title: 'Your call is cancelled.', say: 'You cancelled your free consultation with us. Nothing else happens. If you want to talk after all, pick a new time whenever it suits you.' },
    day: { subject: `Tomorrow: your free consultation with gerz.dev`, title: 'Your call is tomorrow.', say: 'A short reminder of your free consultation with us.' },
    hour: { subject: `In an hour: your free consultation with gerz.dev`, title: 'Your call is in an hour.', say: 'Your free consultation with us starts soon.' },
  };
  const t = T[kind], gone = kind === 'cancelled', why = 'You get this email because a call was booked with this address at gerz.dev/call. If that wasn\'t you, you can cancel it with the link above, or ignore this email.';
  const facts: [string, string][] = gone ? [['Was', time]] : [['When', time], ['How', how], ...(idea ? [['About', idea] as [string, string]] : [])];
  const factsHtml = box(facts.map(([k, v]) => `<b>${esc(k)}</b><br>${k === 'How' ? howHtml : lines(v)}`).join('<br><br>'));
  const links = gone ? '' : p(`Need another time? <a class="k" href="${esc(o.manage)}" style="color:#2b4fd8">Move or cancel the call</a>.${kind === 'booked' || kind === 'moved' ? ' The calendar file is attached.' : ''}`);
  return {
    subject: t.subject,
    html: page({ label: 'Your call', body: h1(t.title) + p(esc(hi)) + p(esc(t.say)) + factsHtml + (gone ? button('Pick a new time', o.book) : p(esc(record)) + links) + p(`Anything to add${gone ? '' : ' before the call'}? Just reply to this email${TEL && `, or call or WhatsApp Alex at ${OUR_TEL}`}.`, 'margin-bottom:0'), foot: esc(why) }),
    text: `${hi}\n\n${t.say}\n\n${facts.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${gone ? `Pick a new time: ${o.book}` : `${record}\n\nNeed another time? Move or cancel the call: ${o.manage}`}\n\nAnything to add${gone ? '' : ' before the call'}? Just reply to this email${TEL && `, or call or WhatsApp Alex at ${TEL_SHOWN}`}.\n\nGerz.dev LLC\ngerz.dev\n\n${why}`,
  };
}
