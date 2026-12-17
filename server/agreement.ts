import type { Agreement } from '../src/shared/platform.js';
import { one, type Row } from './db.js';
import { Fail } from './util.js';

/**
 * The agreement clients accept together with a proposal. Until Alex publishes one, nothing here shows anywhere.
 * Every published text is kept as it was, under its own number. Accepting stores that number and the whole text with the acceptance, which can't be changed either.
 */
export { AGREEMENT_SCHEMA } from './pay-tables.js';
export const agreement = (id: number) => one(`SELECT id, text, created_at FROM agreements WHERE id = $1`, [id]) as Promise<Agreement | undefined>;
export const newest = () => one(`SELECT id, text, created_at FROM agreements ORDER BY id DESC LIMIT 1`) as Promise<Agreement | undefined>;

/** The draft marks what a lawyer should read and what is still empty. None of that may reach a client. */
export async function publish(b: Row): Promise<Agreement> {
  const text = (typeof b.text === 'string' ? b.text : '').replace(/\r\n/g, '\n').replace(/\u0000/g, '').trim();
  if (text.length < 500) throw new Fail(400, 'That is too short for an agreement. Paste the whole text.');
  if (text.length > 40_000) throw new Fail(400, 'That is too long. Keep it under 40,000 characters.');
  const lawyer = text.match(/\[lawyer/gi)?.length ?? 0, empty = text.match(/\[fill in/gi)?.length ?? 0;
  if (lawyer || empty) throw new Fail(409, `Not ready yet: ${[lawyer && `${lawyer} ${lawyer === 1 ? 'sentence is' : 'sentences are'} still marked for a lawyer`, empty && `${empty} ${empty === 1 ? 'gap is' : 'gaps are'} still empty`].filter(Boolean).join(', and ')}. Take the marks out once that is settled.`);
  const old = await newest();
  if (old?.text === text) throw new Fail(409, 'This is exactly the version clients already see.');
  if (b.from !== undefined && Number(b.from) !== (old?.id ?? 0)) throw new Fail(409, `Version ${old?.id} was published somewhere else meanwhile. Nothing was published now.`, { now: old, fields: ['text'] });
  const made = await one(`INSERT INTO agreements (id, text) SELECT COALESCE(max(id), 0) + 1, $1 FROM agreements ON CONFLICT DO NOTHING RETURNING id, text, created_at`, [text]);
  return (made as Agreement | undefined) ?? (() => { throw new Fail(409, 'Another version was published a moment ago. Reload the page.'); })();
}
/** What is stored with an acceptance. The client has to name the version they were shown, and it has to be the newest one. */
export async function agreedTo(shown: unknown): Promise<string> {
  const now = await newest();
  if (!now) return '{}';
  if (Number(shown) !== now.id) throw new Fail(409, 'The agreement has changed since you opened this page. Reload the page and read it again.');
  return JSON.stringify({ agreement: { id: now.id, text: now.text, published: now.created_at } });
}
/** Told with everything else on a client's page. */
export async function withAgreement<T extends Row>(h: T): Promise<T> {
  const now = await newest();
  return now ? { ...h, agreement: { id: now.id, created_at: now.created_at } } : h;
}
