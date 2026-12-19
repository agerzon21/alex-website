import { createHash } from 'node:crypto';
import { cardsOf } from '../src/shared/pay.js';
import { halves } from '../src/shared/parts.js';
import { sums, type OfferTax } from '../src/shared/tax.js';
import { one, q, type Row } from './db.js';
import { inDays } from './next.js';
import { Fail } from './util.js';

/**
 * The signed copy of an accepted proposal: a record for Gerz.dev LLC and for any dispute (table signed_copies, signed-tables.ts).
 * Made once, right after the yes, from the same rows the yes wrote: the proposal, its copy in acceptances with the agreement's whole text, and the projects it made.
 * A proposal accepted before this existed, or whose copy could not be written then, gets one later from what is stored, and says so.
 * Nothing new is collected: acceptances keep no IP address or browser, so neither does this.
 */
export const SELLER = { name: 'Gerz.dev LLC', state: 'Pennsylvania', signer: 'Aleksandr Gerzon, Member', email: 'alex@gerz.dev', web: 'https://www.gerz.dev' } as const;
const LATER = 'Made later from the stored record', NOW = 'Made at acceptance';

/** JSON with its keys in order and no spaces: the same record always gives the same text, and so the same fingerprint. */
export const canonical = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map((x) => canonical(x ?? null)).join(',')}]`;
  if (v && typeof v === 'object') { const o = v as Row; return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`; }
  return JSON.stringify(v ?? null);
};
export const fingerprintOf = (record: string) => createHash('sha256').update(record, 'utf8').digest('hex');

const iso = (t: unknown) => (t == null || Number.isNaN(+new Date(t as string)) ? null : new Date(t as string).toISOString());
/** "December 18, 2026 at 3:04:05 PM EST". */
const eastern = (t: string) => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'long', timeStyle: 'long' }).replace(/[  ]/g, ' ');
/** 'December 25, 2026'. */
const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const list = (v: unknown) => (Array.isArray(v) ? v : []);

/** What the record says, from what is stored. Null when the proposal isn't accepted (or no longer exists). */
async function record(id: number, later: boolean) {
  const o = await one(`SELECT o.id::int, o.person_id::int, o.project_id::int, o.title, o.intro, o.items, o.needs, o.steps, o.without, o.after, o.one_time, o.monthly, o.deposit, o.tax, o.card_pricing, o.credit_line, o.weeks, o.valid_until::text, o.sent_at, o.answered_at, o.accepted_name,
      h.email AS account_email, h.name AS account_name, h.company, k.email, k.name, k.at, k.copy,
      (SELECT max(y.open_days) FROM payments y WHERE y.project_id = o.project_id AND NOT y.monthly AND y.due_on IS NULL) AS opens_later
    FROM proposals o JOIN people h ON h.id = o.person_id LEFT JOIN acceptances k ON k.proposal_id = o.id WHERE o.id = $1 AND o.status = 'accepted'`, [id]);
  if (!o) return null;
  // The copy kept with the yes counts first: it is what was on the client's screen. The proposal itself can't change once accepted either.
  const c: Row = o.copy ?? {}, of = <T>(k: string): T => (Object.hasOwn(c, k) ? c[k] : o[k]);
  // The tax and the card prices too, as they were counted at the yes (portal.ts keeps tax.once, tax.total and by_card), so a later change to how they are counted can't change an old copy.
  const at = iso(o.at ?? o.answered_at), tax: OfferTax | null = (o.copy ? c.tax : o.tax) ?? null, p = { one_time: Number(of('one_time')), deposit: Number(of('deposit')), tax, card_pricing: of<string>('card_pricing') };
  const counted = sums(p), kept: Row = c.tax ?? {}, card: ReturnType<typeof cardsOf> = c.by_card?.tax ? c.by_card : cardsOf(p), names = halves(p), rest = p.one_time - p.deposit;
  const t = { ...counted, ...(typeof kept.once === 'number' ? { tax: kept.once } : {}), ...(typeof kept.total === 'number' ? { total: kept.total } : {}) };
  const payments = [
    ...(p.deposit > 0 ? [{ label: names.first, amount: p.deposit, sales_tax: t.cents.first / 100, total: t.first, by_card: card?.first ?? null, due: o.opens_later ? `${o.opens_later} days after payment opens on the client's page` : at ? `By ${longDay(inDays(7, at))}, 7 days after acceptance` : '7 days after acceptance' }] : []), // Payment that opens later (people.pay_soon) has no date at the yes.
    ...(rest > 0 ? [{ label: names.second, amount: rest, sales_tax: t.cents.rest / 100, total: t.rest, by_card: card?.rest ?? null, due: 'When it goes live' }] : []),
  ];
  const projects = (await q(`SELECT id::int, name FROM projects WHERE person_id = $3 AND (id = $1 OR paid_with = $2) ORDER BY (id = $1) DESC, id`, [o.project_id, id, o.person_id])).map((x) => ({ id: x.id, name: x.name }));
  const deal = c.agreement, terms = Object.fromEntries(['card_means', 'line_means', 'monthly_means', 'others', 'projects_mean'].filter((k) => typeof c[k] === 'string' && c[k]).map((k) => [k, c[k]]));
  return {
    person_id: o.person_id as number,
    body: {
      record: 'Signed copy of an accepted proposal', format: 1, seller: SELLER, made: later ? LATER : NOW, made_later: later,
      // A copy made later says which of its facts are from then rather than from the yes.
      ...(later ? { made_note: `The client's account name and company${projects.length ? ' and the names of the projects' : ''} are as they were when this copy was made.${o.copy ? '' : " No copy of the proposal was stored with this acceptance, so the proposal's own stored fields were used, and the email is the account's when this copy was made."}` } : {}),
      proposal: {
        id, number: `G-${100 + id}`, title: of<string>('title'), intro: of<string>('intro') ?? '', parts: list(of('items')).map((x: Row) => ({ text: String(x.text ?? ''), detail: String(x.detail ?? ''), price: Number(x.price) || 0, ...(x.group ? { group: String(x.group) } : {}) })),
        needs: list(of('needs')), steps: list(of('steps')), without: list(of('without')), after: of<string>('after') ?? '', weeks: of('weeks') ?? null, valid_until: of<string | null>('valid_until') ?? null,
        sent_at: iso(of('sent_at')), credit_line: !!of('credit_line'), monthly: Number(of('monthly')) || 0,
        // Care as agreed on the call (src/shared/careflow.ts), only on proposals that had it. `terms.monthly_means` says it in words.
        ...(c.care_plan ? { care_plan: c.care_plan, ...(c.care_normal ? { care_normal: Number(c.care_normal) } : {}), ...(c.care_why ? { care_why: String(c.care_why) } : {}), ...(c.care_promo ? { care_promo: c.care_promo } : {}) } : {}),
      },
      price: { one_time: p.one_time, sales_tax: t.tax > 0 ? { rate: t.rate, on: tax?.on ?? null, amount: t.tax } : null, total: t.total, by_card: card ? { total: card.total, sales_tax: card.tax.total } : null },
      payments, terms, projects,
      agreement: deal?.id ? { version: Number(deal.id), published: iso(deal.published), text: String(deal.text ?? '') } : null,
      client: { signed_as: o.name ?? o.accepted_name ?? '', email: o.email ?? o.account_email ?? '', account_name: o.account_name ?? null, company: o.company ?? null },
      accepted_at: { utc: at, eastern: at ? eastern(at) : 'Not stored' },
    },
  };
}

/** Writes the copy once. A second try changes nothing: the first one stays, and the database refuses any edit. */
export async function keepSigned(id: number, later = false) {
  const r = await record(id, later);
  if (!r) return false;
  const text = canonical(r.body);
  await q(`INSERT INTO signed_copies (proposal_id, person_id, record, fingerprint, made_later) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (proposal_id) DO NOTHING`, [id, r.person_id, text, fingerprintOf(text), later]);
  return true;
}
/** Right after a yes (portal.ts). It never stands in the yes's way: if it fails, the copy is made later and says so. */
export const signedAfterYes = (id: number) => keepSigned(id).catch((e: Error) => { console.error('signed copy:', e.message); return false; });

/** For the admin (any proposal) or for one client (only their own; anything else is simply not found). */
export async function signedCopy(id: number, person?: number) {
  const mine = person ? `AND EXISTS (SELECT 1 FROM proposals o WHERE o.id = s.proposal_id AND o.person_id = $2)` : '', args = person ? [id, person] : [id];
  const get = () => one(`SELECT s.record, s.fingerprint, s.made_later, s.created_at AS kept_at FROM signed_copies s WHERE s.proposal_id = $1 ${mine}`, args);
  let found = await get();
  if (!found && (!person || (await one(`SELECT 1 FROM proposals WHERE id = $1 AND person_id = $2`, args)))) { await keepSigned(id, true); found = await get(); }
  if (!found) throw new Fail(404, "That isn't here. Only an accepted proposal has a signed copy.");
  return { record: found.record as string, fingerprint: found.fingerprint as string, made_later: !!found.made_later, kept_at: iso(found.kept_at) };
}
/** Once a day (watch.ts): every accepted proposal without a copy gets one, so none waits for somebody to open it. */
export async function backfillSigned(most = 50) {
  const ids = (await q(`SELECT o.id::int FROM proposals o WHERE o.status = 'accepted' AND NOT EXISTS (SELECT 1 FROM signed_copies s WHERE s.proposal_id = o.id) ORDER BY o.id LIMIT $1`, [most])).map((x) => x.id as number);
  let made = 0;
  for (const id of ids) made += Number(await keepSigned(id, true).catch((e: Error) => { console.error(`signed copy of ${id}:`, e.message); return false; })); // One that can't be made doesn't hold up the others.
  return made;
}
