import type { Row } from './db.js';
import { esc } from './util.js';

/**
 * Every email gerz.dev sends, in one look: a dark bar with the name, the projects' colors, then plain words on white.
 * Built from tables and inline styles, because mail programs ignore most of CSS. Few links, all of them to www.gerz.dev,
 * and never a link made from something a stranger typed. Each one has a plain-text twin.
 */
export interface Letter { subject: string; html: string; text: string }
const SITE = 'https://www.gerz.dev', SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const COLORS = ['#f39a1d', '#6f7f4e', '#3a3580', '#0a7784', '#7a5cf0', '#58b82c', '#0069b8'], WIDTHS = [23, 23, 15, 15, 8, 8, 8];
const ribbon = (h: number) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${COLORS.map((c, i) => `<td width="${WIDTHS[i]}%" height="${h}" bgcolor="${c}" style="background-color:${c};font-size:0;line-height:${h}px">&nbsp;</td>`).join('')}</tr></table>`;
const lines = (s: string) => esc(s).replace(/\n/g, '<br>');
/** What a stranger typed, safe to send back: no working addresses, and not endlessly long. */
export const tame = (s: string, max = 1500) => { const t = s.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '(link)').replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '(email)').replace(/([a-z0-9-])\.(?=[a-z]{2,10}\b)/g, '$1 (dot) ').replace(/\n{3,}/g, '\n\n').trim(); return t.length > max ? `${t.slice(0, max).trimEnd()}...` : t; };
/** A first name fit for a greeting, or nothing. */
export const first = (name: string) => { const n = name.trim().split(/\s+/)[0]?.replace(/[^\p{L}\p{M}'’-]/gu, '').slice(0, 24) ?? ''; return n.length > 1 ? n : ''; };

const page = (o: { label: string; body: string; foot: string }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>gerz.dev</title>
<style>body{margin:0;padding:0;-webkit-text-size-adjust:100%}@media (max-width:600px){.px{padding-left:24px!important;padding-right:24px!important}.h{font-size:30px!important;line-height:34px!important}}
@media (prefers-color-scheme:dark){.bg{background-color:#070910!important}.card{background-color:#131828!important}.h,.b{color:#f2f4f9!important}.m{color:#aeb6c7!important}.box{background-color:#0b0e17!important}.n{background-color:#ffb938!important;color:#191204!important}}</style></head>
<body class="bg" style="margin:0;padding:0;background-color:#eef0f4">
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#eef0f4" style="background-color:#eef0f4"><tr><td align="center" style="padding:28px 12px 36px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px">
<tr><td class="px" bgcolor="#0b0e17" style="background-color:#0b0e17;padding:20px 40px 18px;border-radius:14px 14px 0 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle"><a href="${SITE}/?utm_source=email" style="text-decoration:none"><img src="${SITE}/mail/logo-light.png" width="117" height="45" alt="gerz.dev" style="display:block;border:0;width:117px;height:auto;font-family:${SANS};font-size:26px;line-height:45px;color:#ffffff"></a></td>
<td valign="middle" align="right" style="font-family:${SANS};font-size:14px;line-height:18px;color:#b3bbcc">${esc(o.label)}</td></tr></table></td></tr>
<tr><td style="font-size:0;line-height:0">${ribbon(5)}</td></tr>
<tr><td class="card px" bgcolor="#ffffff" style="background-color:#ffffff;padding:36px 40px 34px;border-radius:0 0 14px 14px">${o.body}</td></tr>
<tr><td class="px m" style="padding:20px 40px 0;font-family:${SANS};font-size:13px;line-height:19px;color:#5b6374">${o.foot}</td></tr>
</table></td></tr></table></body></html>`;
const h1 = (s: string) => `<h1 class="h" style="margin:0 0 14px;font-family:${SANS};font-size:36px;line-height:40px;font-weight:800;letter-spacing:-.8px;color:#10131c">${esc(s)}</h1>`;
const p = (s: string, more = '') => `<p class="b" style="margin:0 0 16px;font-family:${SANS};font-size:17px;line-height:27px;color:#2a3040;${more}">${s}</p>`;
const small = (s: string) => `<p class="m" style="margin:0 0 8px;font-family:${SANS};font-size:14px;line-height:20px;font-weight:600;color:#5b6374">${esc(s)}</p>`;
const box = (s: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 26px"><tr><td class="box b" bgcolor="#f3f4f7" style="background-color:#f3f4f7;padding:18px 20px;border-radius:10px;font-family:${SANS};font-size:16px;line-height:25px;color:#2a3040">${s}</td></tr></table>`;
const steps = (list: string[]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px">${list.map((s, i) => `<tr><td width="42" valign="top" style="padding:0 0 14px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="n" width="28" height="28" align="center" bgcolor="#ffb938" style="background-color:#ffb938;border-radius:14px;font-family:${SANS};font-size:15px;line-height:28px;font-weight:700;color:#191204">${i + 1}</td></tr></table></td><td class="b" valign="top" style="padding:1px 0 14px;font-family:${SANS};font-size:16px;line-height:25px;color:#2a3040">${esc(s)}</td></tr>`).join('')}</table>`;
const button = (label: string, url: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 6px"><tr><td bgcolor="#ffb938" style="background-color:#ffb938;border-radius:10px"><a href="${esc(url)}" style="display:inline-block;padding:14px 24px;font-family:${SANS};font-size:17px;line-height:22px;font-weight:700;color:#191204;text-decoration:none">${esc(label)}</a></td></tr></table>`;
const me = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 0"><tr><td valign="middle" style="padding-right:14px"><img src="${SITE}/mail/alex.png" width="56" height="56" alt="" style="display:block;border:0;width:56px;height:56px;border-radius:28px"></td><td class="b" valign="middle" style="font-family:${SANS};font-size:17px;line-height:23px;color:#10131c"><b>Alex Gerzon</b><br><span class="m" style="font-size:15px;color:#5b6374">I build apps, games and websites</span></td></tr></table>`;

/** The subject of the first email a client gets. Later replies repeat it, so the whole conversation stays together in their mailbox. */
export const FIRST_SUBJECT = 'I got your idea';

/** Goes to the client as soon as an idea is saved. `idea` is empty when someone only asked for a price on the small card. */
export function confirmation(name: string, idea: string): Letter {
  const who = first(name), said = tame(idea), next = ['I read it and write back myself, often with a question or two.', 'We talk. The first call is free.', 'You get one fixed price before I start.'];
  const opening = said ? "Thanks for telling me what you have in mind. It's in my inbox, and I'll write back within 24 hours." : "You asked what your idea would cost. Reply with a few words about it, and I'll write back with a price or a question within 24 hours.";
  return {
    subject: FIRST_SUBJECT,
    html: page({
      label: 'Your idea',
      body: h1(who ? `Got it, ${who}.` : 'Got it.') + p(esc(opening)) + (said ? small('What you wrote') + box(lines(said)) : '') + small('What happens next') + steps(next) + p('Want to add something? Just reply to this email.', 'margin-bottom:0') + me,
      foot: `You get this email because this address was entered at gerz.dev. If that wasn't you, you can ignore it.`,
    }),
    text: `${who ? `Hi ${who},` : 'Hi,'}\n\n${opening}\n${said ? `\nWhat you wrote:\n${said.split('\n').map((l) => `> ${l}`).join('\n')}\n` : ''}\nWhat happens next:\n${next.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\nWant to add something? Just reply to this email.\n\nAlex Gerzon\ngerz.dev\n\nYou get this email because this address was entered at gerz.dev. If that wasn't you, you can ignore it.`,
  };
}
/** Tells Alex about a new idea. */
export function notice(o: { name: string; email: string; phone: string; idea: string; url: string }): Letter {
  const contact = `${o.name}\n${o.email}${o.phone ? `\n${o.phone}` : ''}`;
  return {
    subject: `New idea from ${o.name.replace(/[\r\n]+/g, ' ').slice(0, 60)}`,
    html: page({ label: 'New idea', body: h1('Somebody has an idea.') + p(`<b>${esc(o.name)}</b><br>${esc(o.email)}${o.phone ? `<br>${esc(o.phone)}` : ''}`) + box(lines(o.idea)) + button('Answer in the admin', o.url), foot: 'They already got a confirmation and expect an answer within 24 hours. Replying to this email also reaches them, but the admin keeps the conversation together.' }),
    text: `${contact}\n\n${o.idea}\n\nAnswer in the admin: ${o.url}\n\nThey already got a confirmation and expect an answer within 24 hours.`,
  };
}
export function codeLetter(code: string): Letter {
  return {
    subject: `${code} is your gerz.dev code`,
    html: page({ label: 'Sign in', body: h1('Your sign-in code') + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px"><tr><td class="box h" align="center" bgcolor="#f3f4f7" style="background-color:#f3f4f7;padding:20px 8px;border-radius:10px;font-family:${SANS};font-size:42px;line-height:48px;font-weight:800;letter-spacing:8px;color:#10131c">${code}</td></tr></table>` + p('Type it on the sign-in page. It works once, for 10 minutes.', 'margin-bottom:0'), foot: "You asked for this code at www.gerz.dev/admin. If you didn't, you can ignore it: nobody can sign in without it." }),
    text: `Your sign-in code is ${code}. It works once, for 10 minutes.\n\nYou asked for it at www.gerz.dev/admin. If you didn't, you can ignore this email.`,
  };
}

const linked = (s: string) => esc(s).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}" style="color:#2b4fd8">${u.replace(/^https?:\/\//, '')}</a>`);
/** Plain writing in, a tidy letter out. Lines that start with "- " become a list. */
const letter = (text: string) => text.trim().split(/\n{2,}/).map((s) => {
  const l = s.split('\n');
  return l.every((x) => /^[-•] /.test(x)) ? `<ul style="margin:0 0 16px;padding-left:22px">${l.map((x) => `<li style="margin:0 0 6px">${linked(x.slice(2))}</li>`).join('')}</ul>` : `<p style="margin:0 0 16px">${l.map(linked).join('<br>')}</p>`;
}).join('');
const day = (m: Row) => new Date(m.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' });
/**
 * A reply Alex wrote. It looks like a letter from a person, because it is one: white, no box, and a signature with a face.
 * The earlier message sits below it, the way mail programs do it.
 */
export function reply(text: string, before?: Row): { html: string; text: string } {
  const sign = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px"><tr><td style="font-size:0;line-height:0">${ribbon(4)}</td></tr></table><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:18px"><tr><td valign="middle" style="padding-right:14px"><img src="${SITE}/mail/alex.png" width="56" height="56" alt="" style="display:block;border:0;width:56px;height:56px;border-radius:28px"></td><td valign="middle" style="font-family:${SANS};font-size:16px;line-height:22px"><b>Alex Gerzon</b><br>Apps, games and websites, from idea to launch<br><a href="${SITE}/?utm_source=email&amp;utm_medium=signature" style="color:#2b4fd8;text-decoration:none">gerz.dev</a></td></tr></table>`;
  const old = before ? `<div class="gmail_quote m" style="margin-top:28px;color:#5b6374;font-size:14px;line-height:21px">On ${day(before)}, ${esc(before.from_name || before.from_email)} wrote:<blockquote style="margin:8px 0 0;padding-left:14px;border-left:2px solid #c9ced7">${lines(String(before.body).slice(0, 6000))}</blockquote></div>` : '';
  return {
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><style>@media (prefers-color-scheme:dark){.m{color:#aeb6c7!important}a{color:#9db1ff!important}}</style></head><body style="margin:0;padding:20px 16px"><div style="max-width:600px;font-family:${SANS};font-size:16px;line-height:26px">${letter(text)}${sign}${old}</div></body></html>`,
    text: `${text.trim()}\n\nAlex Gerzon\nApps, games and websites, from idea to launch\n${SITE}${before ? `\n\nOn ${day(before)}, ${before.from_name || before.from_email} wrote:\n${String(before.body).slice(0, 6000).split('\n').map((l) => `> ${l}`).join('\n')}` : ''}`,
  };
}
