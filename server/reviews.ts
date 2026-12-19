import { GOOGLE_REVIEW } from '../src/shared/contact.js';
import { googleLink, nameFor, nameProblem, REVIEW_MOST, showable, type ShownReview } from '../src/shared/reviews.js';
import { one, q, tx, type Row } from './db.js';
import { later } from './later.js';
import { alert } from './letters.js';
import { tellAlex } from './mail.js';
import { Fail, limit, str } from './util.js';

/**
 * Client reviews. A signed-in client writes one per project once it is live (portal.ts), Alex approves, hides or renames it (the admin's Reviews page),
 * and the build puts the approved ones on gerz.dev/reviews (prerender.ts asks `shown` through GET /api/reviews).
 * Nothing is public before Alex approves, nothing without the client's yes, and the words stay theirs: the database itself refuses any change to them (reviews-tables.ts).
 */
interface Client { id: number; email: string; name: string | null; company: string | null }
const LOST = "That isn't here. Reload the page to see what is new.";
/** Google's "write a review" address: the setting GOOGLE_REVIEW_URL, or the one in contact.ts. None: nothing offers it. */
export const googleReview = () => googleLink(process.env.GOOGLE_REVIEW_URL) ?? googleLink(GOOGLE_REVIEW);
/** A project can be reviewed once it went live. */
const LIVE = `(p.phase = 'live' OR p.live_on IS NOT NULL)`;
const MINE = 'r.project_id::int, r.stars, r.text, r.may_show, r.created_at';

/** For the client's own page: their review of each project, and which projects can have one. */
export async function reviewsOf(person: number) {
  const [mine, open] = await Promise.all([q(`SELECT ${MINE} FROM reviews r WHERE r.person_id = $1`, [person]), q(`SELECT p.id::int FROM projects p WHERE p.person_id = $1 AND ${LIVE}`, [person])]);
  return { mine: new Map(mine.map(({ project_id, ...r }) => [project_id as number, r])), open: new Set(open.map((p) => p.id as number)) };
}

/** The client's review of one of their projects. Sent again after a lost answer, it is the same one. */
export async function leaveReview(me: Client, project: number, b: Row) {
  const p = await one(`SELECT p.id::int, p.name FROM projects p WHERE p.id = $1 AND p.person_id = $2 AND ${LIVE}`, [project, me.id]);
  if (!p) throw new Fail(404, LOST);
  const stars = b.stars, text = str(typeof b.text === 'string' ? b.text.replace(/\r\n?/g, '\n').replace(/[\u0001-\u0008\u000B-\u001F\u007F]/g, '').replace(/\n{3,}/g, '\n\n') : '', 20_000), key = /^[\w-]{16,64}$/.test(b.key ?? '') ? String(b.key) : null;
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new Fail(400, 'Choose from one to five stars.');
  if (!text) throw new Fail(400, 'Write a few words first.');
  if (text.length > REVIEW_MOST) throw new Fail(400, `That has ${text.length.toLocaleString('en-US')} characters, and ${REVIEW_MOST.toLocaleString('en-US')} fit here. A few sentences are plenty.`);
  try { await limit(`portal:review:${me.id}`, 10, 3600); await limit(`portal:review-day:${me.id}`, 20, 86_400); } catch (e) { throw e instanceof Fail ? new Fail(429, 'That was a lot in a short time. Wait an hour, or write to us at alex@gerz.dev.') : e; }
  const may = b.may_show === true;
  const saved = await tx(async () => {
    await q(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`review:${project}`]);
    const was = await one(`SELECT ${MINE}, r.key FROM reviews r WHERE r.project_id = $1`, [project]);
    if (was) { if (key && was.key === key) return { r: was, fresh: false }; throw new Fail(409, 'You already sent a review of this project. Thank you! If you want to add something, write to us.'); }
    return { r: (await one(`INSERT INTO reviews AS r (project_id, person_id, stars, text, may_show, shown_name, key) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING ${MINE}, r.key`, [project, me.id, stars, text, may, may ? nameFor(me.name, me.company) : '', key]))!, fresh: true };
  });
  if (saved.fresh) {
    const who = me.name || me.email, said = `${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}\n\n${text}\n\n${may ? 'They said yes to showing it with their first name and business. Nothing shows until you approve it.' : 'They want it kept between you. It never shows on the site.'}`;
    await later(tellAlex(alert({ subject: `${who} wrote a review of ${p.name}`, title: 'A client wrote a review.', name: who, email: me.email, text: said, url: 'https://www.gerz.dev/admin#reviews' }), me.email, 'clients', me.id), 4000);
  }
  const { key: _, project_id: __, ...r } = saved.r;
  return r;
}

/** Asks Vercel for a new build, so an approved review shows and a hidden one goes within minutes. Only with VERCEL_DEPLOY_HOOK_URL; otherwise with the next release. */
function rebuild(): boolean {
  const hook = process.env.VERCEL_DEPLOY_HOOK_URL ?? '';
  if (!/^https:\/\/api\.vercel\.com\/v1\/integrations\/deploy\//.test(hook)) return false;
  void later(fetch(hook, { method: 'POST' }).then((r) => { if (!r.ok) console.error('deploy hook:', r.status); }, (e) => console.error('deploy hook:', e.message)));
  return true;
}
const site = () => (/^https:\/\/api\.vercel\.com\//.test(process.env.VERCEL_DEPLOY_HOOK_URL ?? '') ? 'soon' : 'release');
const ADMIN = `r.id::int, r.project_id::int, p.name AS project, r.person_id::int AS person, COALESCE(NULLIF(h.name, ''), h.email) AS client, h.company, r.stars, r.text, r.may_show, r.shown_name, r.status, r.created_at, r.decided_at`;

/** The admin's Reviews page: GET admin/reviews, POST admin/reviews/:id { status, shown_name }. Only Alex gets here (app.ts). */
export async function reviewsAdmin(id: number, post: boolean, b: Row) {
  if (!post) return { reviews: await q(`SELECT ${ADMIN} FROM reviews r JOIN projects p ON p.id = r.project_id JOIN people h ON h.id = r.person_id ORDER BY (r.status = 'pending') DESC, r.created_at DESC, r.id DESC LIMIT 500`), google: googleReview(), site: site() };
  if (!id) throw new Fail(404, 'That review is gone.');
  if (['text', 'stars', 'may_show', 'project_id', 'person_id'].some((k) => k in b)) throw new Fail(400, "The words are theirs and can't be changed. You can show it, hide it, or change the name it shows with.");
  return tx(async () => {
    const r = await one(`SELECT r.*, h.name, h.email, h.company FROM reviews r JOIN people h ON h.id = r.person_id WHERE r.id = $1 FOR UPDATE OF r`, [id]);
    if (!r) throw new Fail(404, 'That review is gone.');
    const name = 'shown_name' in b ? str(b.shown_name, 200).replace(/\s+/g, ' ') : r.shown_name as string, status = 'status' in b ? b.status : r.status;
    if (!['pending', 'approved', 'hidden'].includes(status)) throw new Fail(400, 'Approve it or hide it.');
    // Hiding is always possible, even when the client's details changed since and the old name no longer passes.
    const wrong = status === 'approved' || 'shown_name' in b ? nameProblem(name, r) : '';
    if (wrong) throw new Fail(400, wrong);
    if (status === 'approved') {
      if (!r.may_show) throw new Fail(409, "They didn't say yes to showing it, so it stays between you.");
      if (!name) throw new Fail(400, 'Give it a name to show first, such as their first name and business.');
      if (!showable({ name, text: r.text, stars: r.stars })) throw new Fail(409, "It names something Google doesn't allow one click from an ad (vapes, nicotine or crypto), so it can't show on the site.");
    }
    await q(`UPDATE reviews SET shown_name = $2, status = $3, decided_at = CASE WHEN status <> $3 THEN now() ELSE decided_at END WHERE id = $1`, [id, name, status]);
    const now = (await one(`SELECT ${ADMIN} FROM reviews r JOIN projects p ON p.id = r.project_id JOIN people h ON h.id = r.person_id WHERE r.id = $1`, [id]))!;
    // The public page changes only when an approved review comes, goes or is renamed.
    const changed = (status === 'approved') !== (r.status === 'approved') || (status === 'approved' && name !== r.shown_name);
    return { review: now, site: changed && rebuild() ? 'soon' : site() };
  });
}

/** What the public may see: approved, with the client's yes, and checked once more. GET /api/reviews; the build reads it. */
export async function shown(): Promise<{ reviews: ShownReview[]; changed: string | null }> {
  const rows = await q(`SELECT r.shown_name AS name, r.stars, r.text, to_char(r.created_at AT TIME ZONE 'America/New_York', 'YYYY-MM') AS month, h.name AS real, h.email, h.company
    FROM reviews r JOIN people h ON h.id = r.person_id WHERE r.status = 'approved' AND r.may_show AND r.shown_name <> '' ORDER BY r.created_at DESC, r.id DESC LIMIT 60`);
  const ok = rows.filter((r) => showable(r as ShownReview) && !nameProblem(r.name, { name: r.real, email: r.email, company: r.company }));
  // A review that went away changes the page too.
  const last = ok.length ? (await one(`SELECT to_char(max(decided_at) AT TIME ZONE 'America/New_York', 'YYYY-MM-DD') AS d FROM reviews`))?.d ?? null : null;
  return { reviews: ok.map((r) => ({ name: r.name, stars: r.stars, text: r.text, month: r.month })), changed: last };
}
