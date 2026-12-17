import { one, q, tx, type Row } from './db.js';
import { Fail } from './util.js';

/**
 * Two tabs of the admin, or a phone and a computer: the older page must not save over what the newer one saved, without a word.
 * The page sends along what it showed when Alex began (`was`). What only the other one changed stays. What only this one changed goes in. Where both changed the same thing, nothing is saved,
 * and the page gets back how it is now, so that Alex decides. Pages from before December 17, 2026, send no `was` and save as they did.
 */
export interface Clash { now: Row; fields: string[] }
const clash = (now: Row, fields: string[], was: Row = now) => new Fail(409, 'This was changed somewhere else meanwhile. Nothing was saved.', { now: Object.fromEntries(Object.keys(was).map((k) => [k, now[k] ?? null])), fields } satisfies Clash);
/** Empty is empty, spaces at the ends don't count, and neither does the order inside an object. */
const flat = (v: unknown) => JSON.stringify(v ?? '', (_, x) => (typeof x === 'string' ? x.trim() : x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));
const same = (a: unknown, b: unknown) => flat(a) === flat(b);
const known = (was: unknown, now: Row) => (was && typeof was === 'object' ? Object.keys(was).filter((k) => Object.hasOwn(now, k)) : []);

/** Takes out of `b` what Alex didn't touch and somebody else changed. Throws where both did. */
export function keepBoth(b: Row, now: Row) {
  const other = known(b.was, now).filter((k) => !same(now[k], b.was[k])), both = other.filter((k) => k in b && !same(b[k], b.was[k]) && !same(b[k], now[k]));
  if (both.length) throw clash(now, both, b.was);
  for (const k of other) delete b[k];
}
/** Before something goes out: it has to be exactly what the page shows. */
export function asShown(was: unknown, now: Row) {
  const other = known(was, now).filter((k) => !same(now[k], (was as Row)[k]));
  if (other.length) throw clash(now, other, was as Row);
}
/** One sentence the assistant knows, for everybody or for one person. */
export const reword = (id: number, person: number | null, text: string, was: unknown) => tx(async () => {
  const now = person === null ? await one(`SELECT text, status FROM knowledge WHERE id = $1 FOR UPDATE`, [id]) : await one(`SELECT text, status FROM client_memory WHERE id = $1 AND person_id = $2 FOR UPDATE`, [id, person]);
  if (!now) throw new Fail(404, 'That is gone.');
  if (typeof was === 'string' && now.text !== text && (now.status === 'off' || !same(now.text, was))) throw clash(now, ['text']);
  await (person === null ? q(`UPDATE knowledge SET text = $2 WHERE id = $1`, [id, text]) : q(`UPDATE client_memory SET text = $3 WHERE id = $1 AND person_id = $2`, [id, person, text]));
});
