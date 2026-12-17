import { randomInt } from 'node:crypto';
import { one, q, type Row } from './db.js';
import { asTest, clientCode, confirmation, proposalLetter } from './letters.js';
import { MailFail, patient, room, sendEmail, type Outgoing } from './mail.js';
import { inDays } from './next.js';
import { Fail, isEmail, limit, str } from './util.js';

/**
 * "See where our emails land": three real emails to up to three of Alex's own mailboxes. Alex then says where each one was, because nothing else can know.
 * Only the last test is kept, in one line of `settings`. It makes no person, no proposal and no code that opens anything.
 */
const PLACES = ['inbox', 'promotions', 'spam', 'none'], A_DAY = 2;
const last = async () => ((await one(`SELECT value FROM settings WHERE key = 'landing'`))?.value ?? null) as Row | null;
/** GET admin/landing: the last test. POST {to: [...]}: a new one. POST {at, n, place}: where one email was. */
export async function landing(post: boolean, b: Row): Promise<{ test: Row | null }> {
  if (post && b.to) return { test: await send(b.to) };
  // One value at a time, so two quick taps can't undo each other.
  if (post) { if (!PLACES.includes(b.place) || !Number.isInteger(b.n)) throw new Fail(400, 'That could not be read.'); await q(`UPDATE settings SET value = jsonb_set(value, ARRAY['mails', $1::text, 'place'], to_jsonb($2::text)) WHERE key = 'landing' AND value->>'at' = $3 AND jsonb_array_length(value->'mails') > $1::int AND $1::int >= 0`, [String(b.n), b.place, str(b.at, 40)]); }
  return { test: await last() };
}
async function send(list: unknown): Promise<Row> {
  const to = [...new Set((Array.isArray(list) ? list : []).map((x) => str(x, 254).toLowerCase()).filter(Boolean))], wrong = to.find((x) => !isEmail(x));
  if (wrong) throw new Fail(400, `"${wrong}" doesn't look like an email address.`);
  if (!to.length || to.length > 3) throw new Fail(400, 'Type one to three of your own addresses.');
  if (!(await room('form'))) throw new Fail(429, "Today's emails are nearly used up, and visitors need the rest. Try again tomorrow.");
  await limit('landing', A_DAY, 86_400).catch(() => { throw new Fail(429, `${A_DAY} tests a day are enough, or they count as spam themselves. Try again tomorrow.`); });
  const at = new Date().toISOString(), mails: Row[] = [], login = { from: 'gerz.dev <login@gerz.dev>', replyTo: 'alex@gerz.dev' };
  for (const x of to) {
    const letters: [string, Omit<Outgoing, 'to'>][] = [
      ['confirmation', { ...confirmation('', 'A website for my shop, where people can order online.'), auto: true }],
      ['code', { ...clientCode(String(randomInt(0, 1_000_000)).padStart(6, '0')), ...login }],
      ['proposal', proposalLetter('', x, { id: 0, title: 'A new website', weeks: 3, valid_until: inDays(21) })],
    ];
    for (const [kind, m] of letters) {
      const error = await patient(() => sendEmail({ ...m, ...asTest(m, at), to: x })).then(() => '', (e) => { if (!(e instanceof MailFail)) throw e; return e.message; });
      mails.push({ to: x, kind, place: '', ...(error ? { error } : {}) });
    }
  }
  if (mails.every((m) => m.error)) throw new Fail(502, mails[0].error);
  const test = { at, mails };
  await q(`INSERT INTO settings VALUES ('landing', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [JSON.stringify(test)]);
  return test;
}
