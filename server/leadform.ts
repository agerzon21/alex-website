import { one } from './db.js';
import { lead } from './mail.js';
import { phoneOf } from '../src/shared/typed.js';
import { isEmail, json, readJson, same, sha, str, tally } from './util.js';

/**
 * POST /api/google/leads: a lead from the form inside a Google ad (lead form asset), sent by Google's webhook. It becomes a person and an idea in the inbox, the same way as one from the form on the site (mail.ts lead).
 * Google's description, read on December 17, 2026: developers.google.com/google-ads/webhook/docs/implementation (the fields, 200 with {} when it is taken, 4xx is not sent again, 5xx is,
 * one lead may come more than once, so lead_id decides) and .../docs/testing (the sample that the button "Send test data" sends, with is_test true).
 * Nothing works without GOOGLE_LEAD_KEY: the key typed into the lead form in Google Ads (docs/redesign/ads/leadform.sh makes it). Nothing about a lead is ever written to the log.
 */
/**
 * A key shorter than 32 letters counts as none: guessing is what keeps strangers out, since there is no lockout. A lockout by place would let anybody silence real leads:
 * Google sends every advertiser's leads from the same servers, so ten wrong keys from somebody else's lead form, pointed at this address, would block that place for everyone (Google never sends a 4xx again).
 */
const KEY = () => { const k = process.env.GOOGLE_LEAD_KEY ?? ''; return k.length >= 32 ? k : ''; }, AN_HOUR = 500;
/** Google's answer: {} when it is taken; otherwise a message, which it shows in Google Ads after the test. */
const answer = (status: number, message = '') => json(status === 200 ? {} : { message }, status);
const NAME = ['FULL_NAME'], FIRST = ['FIRST_NAME'], LAST = ['LAST_NAME'], EMAIL = ['EMAIL', 'WORK_EMAIL'], PHONE = ['PHONE_NUMBER', 'WORK_PHONE'];
/** "POSTAL_CODE" reads as "Postal code", where Google gives no name of its own. */
const label = (id: string, name: string) => name || (id.charAt(0) + id.slice(1).toLowerCase()).replace(/_/g, ' ');
const number = (v: unknown) => (/^\d{1,20}$/.test(String(v ?? '')) ? String(v) : '');

/** What the person typed, column by column. Anything but name, address and phone (their answers to Alex's questions, their city) becomes the idea, one line each. A phone number that is one is kept as +12248226090, like one from the site; anything else as Google sent it, so no lead is lost. */
export function read(columns: unknown) {
  const all = (Array.isArray(columns) ? columns : []).slice(0, 60).filter((c) => c && typeof c === 'object').map((c: any) => ({ id: str(c.column_id, 100).toUpperCase(), name: str(c.column_name, 200), value: str(c.string_value, 2000) })).filter((c) => c.value);
  const first = (ids: string[], ok: (v: string) => boolean = () => true) => all.find((c) => ids.includes(c.id) && ok(c.value)), used = [first(NAME), first(FIRST), first(LAST), first(EMAIL, (v) => isEmail(v.toLowerCase())), first(PHONE)];
  const [full, given, family, mail, tel] = used, rest = all.filter((c) => !used.includes(c));
  return { name: str(full?.value || [given?.value, family?.value].filter(Boolean).join(' '), 100), email: mail?.value.toLowerCase() ?? '', phone: phoneOf(str(tel?.value ?? '', 40)).phone || str(tel?.value ?? '', 40), said: str(rest.map((c) => `${label(c.id, c.name)}: ${c.value}`).join('\n'), 5000) };
}

/** `trouble` hears that something went wrong, never what the lead said. */
export async function googleLead(req: Request, trouble: (e: Error) => Promise<unknown>): Promise<Response> {
  const want = KEY();
  if (!want) return answer(404, 'Not found.');
  let b: Record<string, any>;
  try { b = await readJson(req, 200_000); } catch { return answer(400, 'That is no lead: send it as JSON.'); }
  if (typeof b.google_key !== 'string' || !same(b.google_key, want)) return answer(403, 'Wrong key. Copy the key again into the lead form in Google Ads.');
  const id = str(b.lead_id, 500);
  if (!id) return answer(400, 'A lead needs its lead_id.');
  // A key that got out can't fill the inbox. A real rush of more waits: Google sends again after a 503.
  if ((await tally('googlelead:all', 3600)) > AN_HOUR) return answer(503, 'Too many leads this hour. Send it again later.');
  const test = b.is_test === true, campaignId = number(b.campaign_id), names = (await one(`SELECT value FROM settings WHERE key = 'ads_campaigns'`))?.value ?? {};
  const campaign = test ? '' : str(names[campaignId] ?? (campaignId && campaignId !== '0' ? `Campaign ${campaignId}` : ''), 60), you = read(b.user_column_data), hash = sha(`google-lead:${id}`).slice(0, 40);
  try {
    // A test asks Alex to delete its person. So it never lands on somebody who is already here, such as a client whose address was typed into it: it gets a person of its own without the address.
    const known = test && !!you.email && !!(await one(`SELECT 1 FROM people WHERE email = $1 OR $1 = ANY(old_emails)`, [you.email]));
    const note = [test ? `A test from Google Ads ("Send test data"). Nobody got an email because of it. Delete this person when you have looked at it.${known ? ` Its address ${you.email} belongs to somebody already here, so it was left off.` : ''}` : `Sent through the form inside a Google ad${campaign ? ` (${campaign})` : ''}, without opening the site.`,
      you.email ? '' : 'No email address in it: call or text them.'].filter(Boolean).join(' ');
    await lead({ ...you, ...(known ? { email: '' } : {}), note, key: '', campaign, came: { source: 'google', click: 'gclid' }, click: null, visit: test ? null : `gl-${hash.slice(0, 32)}`,
      google: { id: hash, campaignId, click: /^[\w-]{10,300}$/.test(str(b.gcl_id, 300)) ? str(b.gcl_id, 300) : '', test } });
    return answer(200);
  } catch (e: any) {
    // Only the kind of fault: a database error can quote what was being saved.
    const kind = `google lead not saved: ${String(e?.code ?? e?.name ?? 'error').slice(0, 40)}`;
    console.error(kind); await trouble(new Error(kind)).catch(() => {});
    return answer(503, 'It could not be saved just now. Send it again later.');
  }
}
