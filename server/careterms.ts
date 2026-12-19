import { careBox, fillCare, longDate, notReady, plainCare, STATEMENT, type CareFacts } from '../src/shared/careterms.js';
import type { Agreement, CareConsent, CareShown, Plan, Proposal } from '../src/shared/platform.js';
import { acceptBox, charged, isPromo, promoCard, type CarePromo } from '../src/shared/careflow.js';
import { monthly } from '../src/shared/parts.js';
import { careTax } from '../src/shared/tax.js';
import { NO_CREDIT } from '../src/site/pricing.js';
import { one, q, type Row } from './db.js';
import { later } from './later.js';
import { careEndsLetter, careStartedLetter } from './letters.js';
import { tellClient } from './mail.js';
import { Fail, sha } from './util.js';

/**
 * The Care terms: one page, published and kept like the agreement (agreement.ts), and a checkbox under them (docs/redesign/CARE-TERMS.md).
 * Until Alex publishes a version, nothing here shows anywhere and care starts as it did before.
 * Starting care on the Payments page asks for the yes, and so does accepting a proposal with a plan agreed on the call (src/shared/careflow.ts, `proposalShown`): then the yes comes with the
 * proposal ('proposal'), and adding the card later asks nothing more. A proposal with No care, or one sent before December 19, 2026, never asks.
 *
 * What the law asks of monthly care, and where it is:
 *   - the terms in full beside an unticked box before any charge: `shownFor`, src/portal/CareTerms.tsx, and stripe.ts `portalCards` refuses a start without the yes;
 *   - a record of the yes: care_consents (pay-tables.ts), with the version, the words as shown and the plan;
 *   - an email the client can keep, right after care starts, with the terms they accepted: `careStarted`;
 *   - cancelling online in one click, and a confirmation with the end date: stripe.ts `portalCards` ('cancel'), `careEnding`.
 * Not built yet, because nothing needs it yet:
 *   - TODO(yearly): the reminder exactly 30 days before a yearly renewal, and 7 days before (CARE_DECISIONS.secondYearlyReminder); for New York business clients also by
 *     certified mail (CARE_DECISIONS.nyCertifiedMail); the typed name at a yearly start (CARE_DECISIONS.yearlyTypedName: care_consents.name, `careBox`'s interval).
 *   - TODO(promotions): the reminder 14 days before a promotion or prepaid package ends; there are no promotions in plans yet.
 *   - TODO(price): the notice 30 days before a higher price, or a new size, first applies; until "your price" can change on the client's page, Alex changes prices by hand and writes.
 *   - TODO(summary): once a year for monthly clients, a short care summary (Minnesota; California's yearly reminder). The first one is due a year after the first card start
 *     (care began by card in December 2026 at the earliest), and it can be that month's care note (care.ts `noteText`).
 */
export const careTerms = (id: number) => one(`SELECT id, text, created_at FROM care_terms WHERE id = $1`, [id]) as Promise<Agreement | undefined>;
export const newestCare = () => one(`SELECT id, text, created_at FROM care_terms ORDER BY id DESC LIMIT 1`) as Promise<Agreement | undefined>;

/** Alex publishes a new version. Nothing marked for a decision, a lawyer or a gap may reach a client, and every {{…}} must be one that is filled in. */
export async function publishCare(b: Row): Promise<Agreement> {
  const text = (typeof b.text === 'string' ? b.text : '').replace(/\r\n/g, '\n').replace(/\u0000/g, '').trim();
  if (text.length < 500) throw new Fail(400, 'That is too short for the Care terms. Paste the whole text.');
  if (text.length > 40_000) throw new Fail(400, 'That is too long. Keep it under 40,000 characters.');
  const open = notReady(text);
  if (open) throw new Fail(409, `Not ready yet: ${open}. Settle it, then take the marks out.`);
  const old = await newestCare();
  if (old?.text === text) throw new Fail(409, 'This is exactly the version clients already see.');
  if (b.from !== undefined && Number(b.from) !== (old?.id ?? 0)) throw new Fail(409, `Version ${old?.id} was published somewhere else meanwhile. Nothing was published now.`, { now: old, fields: ['text'] });
  const made = await one(`INSERT INTO care_terms (id, text) SELECT COALESCE(max(id), 0) + 1, $1 FROM care_terms ON CONFLICT DO NOTHING RETURNING id, text, created_at`, [text]);
  return (made as Agreement | undefined) ?? (() => { throw new Fail(409, 'Another version was published a moment ago. Reload the page.'); })();
}
/** Told with everything else on a client's page. */
export async function withCare<T extends Row>(h: T): Promise<T> {
  const now = await newestCare();
  return now ? { ...h, care_terms: { id: now.id, created_at: now.created_at } } : h;
}

/** The facts of one plan, without the version. */
type Facts = Omit<CareFacts, 'version' | 'date'> & { first_on: string | null; from: string };
/**
 * A plan on the client's page (stripe.ts `plansOf`), or what the project says while it has none. The size is the project's `care_size` (CARE-PLAN.md step 1), read as
 * `to_jsonb(p)->>'care_size'` so this works before and after that column exists; until then the text says "the one on your plan page".
 */
export const planFacts = (email: string, plan: Plan | null | undefined, project: { monthly: number; care_size?: string | null }): Facts => ({ email, monthly: plan?.what === 'care' ? plan.amount : project.monthly, tax: plan?.what === 'care' ? plan.tax : undefined, size: (plan as { size?: string | null } | null | undefined)?.size ?? project.care_size ?? null, first_on: plan?.first_on ?? null, from: 'plan page' });

/** The words one client reads, and a key that names exactly them and the box. */
export function shownFor(t: Agreement, f: Facts, agreed: CareShown['agreed'] = null): CareShown {
  const created = new Date(t.created_at).toISOString(), text = fillCare(t.text, { ...f, version: t.id, date: created }), box = careBox(t.id);
  return { id: t.id, created_at: created, text, box, key: sha(`${text}\n${box}`).slice(0, 32), agreed };
}
/**
 * The Care terms a proposal with a plan is accepted with (src/shared/careflow.ts): filled in with its price, and the box in its accept part, which names the plan,
 * the price, when it starts and how to cancel. Null for a proposal without a plan, or while no Care terms are published (sending refuses that).
 */
export function proposalShown(t: Agreement | undefined, o: Pick<Proposal, 'monthly' | 'credit_line' | 'line_free' | 'tax' | 'care_plan' | 'care_size' | 'sent_at' | 'care_promo'>, email: string): (CareShown & { plan: 'month' | 'year'; care: number; tax: number; promo: CarePromo | null }) | null {
  const plan = o.care_plan, care = monthly(o, NO_CREDIT).care;
  if (!charged(plan) || !(care > 0)) return null;
  // A promotion (Monthly only) is named in the box, so the key changes with it: a yes is only ever to the promotion the client read.
  const tax = careTax(care, o.tax), promo = plan === 'month' && isPromo(o.care_promo) ? o.care_promo : null, card = promoCard(promo, o.tax?.care ?? 0);
  // While no Care terms are published (the editor warns), the box alone: the plan, the price, when it starts and cancelling. Version 0, and no text.
  if (!t) { const box = acceptBox(null, plan, care, tax, promo, card); return { id: 0, created_at: o.sent_at ?? new Date(0).toISOString(), text: '', box, key: sha(`\n${box}`).slice(0, 32), agreed: null, plan, care, tax, promo }; }
  const created = new Date(t.created_at).toISOString(), text = fillCare(t.text, { email, monthly: care, tax, size: o.care_size ?? null, version: t.id, date: created }), box = acceptBox(t.id, plan, care, tax, promo, card);
  return { id: t.id, created_at: created, text, box, key: sha(`${text}\n${box}`).slice(0, 32), agreed: null, plan, care, tax, promo };
}
/** Their yes with the proposal, checked like `asked`: the box ticked, and the version, the price and the words the ones they were shown. The copy to keep, or a refusal. */
export function proposalYes(s: NonNullable<ReturnType<typeof proposalShown>>, b: Row, number: string, t: Agreement | undefined): Row {
  if (b.care_ok !== true) throw new Fail(400, 'Tick the box to agree to the Care terms first. Care after the first 30 days is part of this proposal.');
  if (Number(b.care_terms) !== s.id || b.care_key !== s.key) throw new Fail(409, 'The Care terms or the price of care changed since you opened this page. Please read them once more, then tick the box again.');
  return { terms: t ? { id: t.id, published: s.created_at, text: t.text } : null, text: s.text, box: s.box, key: s.key, plan: { monthly: s.care, tax: s.tax, interval: s.plan, ...(s.plan === 'year' ? { yearly: s.care * 10 } : {}), ...(s.promo ? { promo: s.promo } : {}), size: null, first_on: null, from: `proposal ${number}`, starts: 'the later of 30 days after the yes or launch' }, how: 'Signed in to their page with a one-time code sent to their email, then ticked the box in the accept part of the proposal and typed their full name.' };
}
/** Their newest yes for this project. */
export const agreedOf = async (person: number, project: number): Promise<CareShown['agreed']> => {
  const r = await one(`SELECT at, terms_id FROM care_consents WHERE person_id = $1 AND project_id = $2 ORDER BY at DESC LIMIT 1`, [person, project]);
  return r ? { at: new Date(r.at).toISOString(), terms: r.terms_id } : null;
};

/**
 * Whether the client said yes to the words on their screen. Null: no Care terms are published, or there is nothing to pay, so nothing is asked.
 * Otherwise the copy to keep: the box has to be ticked, and the version, the price and the words have to be the ones they were shown (`key`).
 */
export async function asked(f: Facts, b: Row): Promise<Row | null> {
  const t = await newestCare();
  if (!t || !(f.monthly > 0)) return null;
  const s = shownFor(t, f);
  // A page opened before the Care terms were published sends nothing about them: a 409 makes it read itself again (Pay.tsx `useLeave`), and then it shows the box.
  if (b.care_terms === undefined && b.care_key === undefined && b.care_ok === undefined) throw new Fail(409, 'We published Care terms since you opened this page. Please read them, then tick the box under them.');
  if (b.care_ok !== true) throw new Fail(400, 'Tick the box to agree to the Care terms first.');
  if (Number(b.care_terms) !== t.id || b.care_key !== s.key) throw new Fail(409, 'The Care terms or your price changed since you opened this page. Please read them once more, then tick the box again.');
  return { terms: { id: t.id, published: s.created_at, text: t.text }, text: s.text, box: s.box, key: s.key, plan: { monthly: f.monthly, tax: f.tax ?? 0, interval: 'month', size: f.size ?? null, first_on: f.first_on, from: f.from }, how: 'Signed in to their page with a one-time code sent to their email, then ticked the box.' };
}
/** Keeps a yes from the client's page. A second tap on the same words within half an hour is the same yes. */
export async function keepYes(me: { id: number; email: string }, project: number, copy: Row): Promise<number> {
  const same = await one(`SELECT id::int FROM care_consents WHERE person_id = $1 AND project_id = $2 AND via = 'portal' AND copy->>'key' = $3 AND at > now() - interval '30 minutes' ORDER BY id DESC LIMIT 1`, [me.id, project, copy.key]);
  if (same) return same.id;
  return (await one(`INSERT INTO care_consents (person_id, project_id, terms_id, via, email, copy) VALUES ($1,$2,$3,'portal',$4,$5) RETURNING id::int`, [me.id, project, copy.terms.id, me.email, JSON.stringify(copy)]))!.id;
}
/** For the admin: every yes of one person, newest first. */
export const consentsOf = async (person: number): Promise<CareConsent[]> => (await q(`SELECT c.id::int, c.project_id::int, p.name AS project, c.terms_id, c.via, c.email, c.name, c.at, c.copy->>'box' AS box, c.copy->>'text' AS text, c.copy->'plan' AS plan
  FROM care_consents c LEFT JOIN projects p ON p.id = c.project_id AND p.person_id = c.person_id WHERE c.person_id = $1 ORDER BY c.at DESC, c.id DESC LIMIT 20`, [person])) as CareConsent[];

/** Sends the client an email about their care and keeps a copy of it. It never makes Stripe's message fail. */
export async function notice(projectId: number, kind: string, make: (h: Row) => { subject: string; html: string; text: string } | null) {
  const h = await one(`SELECT h.email, COALESCE(h.name, '') AS name, p.name AS project FROM projects p JOIN people h ON h.id = p.person_id WHERE p.id = $1`, [projectId]);
  if (!h?.email) return;
  const m = make(h);
  if (!m) return;
  await later(tellClient(h.email, m, true).then((sent) => q(`INSERT INTO care_notices (project_id, kind, email, subject, text, sent) VALUES ($1,$2,$3,$4,$5,$6)`, [projectId, kind, h.email, m.subject, m.text, sent])), 4000);
}
/**
 * Right after Stripe says care started (stripe.ts `subscription`), or that the card is saved for a first charge later: what they pay, when, that it renews every month until they cancel, how to cancel, the refund rule,
 * and the Care terms they ticked, word for word: the yes Stripe's page was opened with (its metadata `care_consent`), when it is one for this project, or else their newest.
 * Without a yes on record (care started before the terms were published) it has no terms to quote, and says where they are. `hand`: they paid by hand until now.
 */
export async function careStarted(projectId: number, o: { cents: number; tax: number; first: string | null; next: string | null; consent?: unknown; hand?: boolean; every?: 'year'; promo?: string; /** The later first charge came today: the short "Your care has started", the terms stay on their page. */ begun?: boolean; prepaid?: boolean; remind?: boolean }) {
  const named = /^\d{1,15}$/.test(String(o.consent ?? '')) ? Number(o.consent) : 0;
  const yes = o.begun ? null : await one(`SELECT terms_id, copy->>'text' AS text FROM care_consents WHERE project_id = $1 ORDER BY id = $2 DESC, at DESC LIMIT 1`, [projectId, named]);
  await notice(projectId, o.begun ? 'begun' : 'started', (h) => careStartedLetter(h.name, { project: h.project, cents: o.cents, tax: o.tax, first: o.first, next: o.next, statement: STATEMENT, version: yes?.terms_id ?? null, terms: yes?.text ? plainCare(yes.text) : '', hand: !!o.hand, every: o.every, promo: o.promo, begun: !!o.begun, prepaid: !!o.prepaid, remind: !!o.remind }));
}
/** Once care will end, by our Cancel care or in Stripe's page: the end date, and what happens at the handover. */
export async function careEnding(projectId: number, ends: string) {
  await notice(projectId, 'ending', (h) => careEndsLetter(h.name, { project: h.project, ends: longDate(ends) }));
}
