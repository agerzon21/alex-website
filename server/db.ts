import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { SCHEMA } from './schema.js';
import { hosted } from './host.js';

export type Row = Record<string, any>;
type Ask = (text: string, params?: unknown[]) => Promise<{ rows: Row[] }>;
interface Db { query: Ask; together<T>(work: (ask: Ask) => Promise<T>): Promise<T> }
let ready: Promise<Db> | null = null;
/** The connection of the transaction we are in, if any. So everything called inside `tx` takes part in it by itself. */
const inside = new AsyncLocalStorage<Ask>();

/** One statement at a time. A DO block has semicolons of its own between its $$. */
export const statements = (sql: string) => { const out: string[] = []; let part = ''; for (const x of sql.split(/(?<=;)\s*\n/)) { part += (part ? '\n' : '') + x; if ((part.match(/\$\$/g)?.length ?? 0) % 2 === 0) { if (part.trim()) out.push(part.trim()); part = ''; } } return part.trim() ? [...out, part.trim()] : out; };
const VERSION = createHash('sha256').update(SCHEMA).digest('hex').slice(0, 24), LOCK = 7_103_202_612;

/**
 * How the connection is encrypted. Without DATABASE_CA, as always: any sslmode that encrypts becomes verify-full, which a real certificate (Neon's) passes.
 * With DATABASE_CA (the PEM of a database's own certificate or its authority, such as the self-signed one of Cloady's Postgres): encrypted and checked against that one only.
 * Its name is checked too, except for a host inside the app's own network (a name without dots, like compose's `postgres`), whose certificate names something else.
 * Exported for the backup outside the host (offsite.ts), which hands pg_dump the same choice.
 */
export function tls(url: string): { connectionString: string; ssl?: { ca: string; rejectUnauthorized: true; checkServerIdentity?: () => undefined } } {
  const ca = (process.env.DATABASE_CA ?? '').replace(/\\n/g, '\n').trim();
  if (!ca) return { connectionString: url.replace(/([?&]sslmode=)(prefer|require|verify-ca)\b/, '$1verify-full') };
  if (!/^-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----$/.test(ca)) throw new Error('DATABASE_CA is not a PEM certificate');
  const u = new URL(url); u.searchParams.delete('sslmode'); u.searchParams.delete('sslrootcert'); // pg would read them over the setting below.
  return { connectionString: u.toString(), ssl: { ca, rejectUnauthorized: true, ...(internal(u.hostname) && { checkServerIdentity: () => undefined }) } };
}
/** A host in the app's own network: compose's service names have no dots. Never an address on the internet. */
export const internal = (host: string) => /^[a-z][a-z0-9-]{0,62}$/i.test(host) && host !== 'localhost';

/** Postgres in production (DATABASE_URL). On this Mac, a small Postgres that lives in .data and needs no account. */
async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    // On a real host a database of its own would quietly keep everything on a disk that goes away with the next release. So it stops, loudly.
    if (hosted()) throw new Error('DATABASE_URL is not set');
    const { PGlite } = await import('@electric-sql/pglite');
    const { mkdirSync } = await import('node:fs');
    const dir = process.env.DATA_DIR ?? '.data/pg';
    mkdirSync(dir, { recursive: true });
    const lite = new PGlite(dir);
    await lite.exec(SCHEMA);
    return { query: (t, p) => lite.query(t, p as any[]) as any, together: (work) => lite.transaction((t) => work((x, p) => t.query(x, p as any[]) as any)) as any };
  }
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ ...tls(url), max: 3, connectionTimeoutMillis: 10_000 }); // Without a limit, questions that hang would make everybody after them wait forever.
  // The database closes connections that rest, and Neon goes to sleep. The pool opens a new one; without a listener, Node would end the whole process.
  pool.on('error', (e) => console.error('a resting database connection was closed:', e.message));
  await prepare(() => pool.connect());
  /**
   * Between two requests Vercel lets this server stand still, and it can't hear that the database hung up. So a connection that rested for a second says something harmless first, and if it is dead, the next one is taken.
   * Only before the work, never after: whether a statement that got no answer was carried out, nobody knows.
   */
  const used = new WeakMap<PoolClient, number>();
  const using = async <T>(work: (c: PoolClient) => Promise<T>, others = 3): Promise<T> => {
    const c = await pool.connect(); let broken: Error | undefined;
    const lost = (e: Error) => { broken = e; }, back = () => { c.off('error', lost); used.set(c, Date.now()); c.release(broken); }; c.on('error', lost);
    if (Date.now() - (used.get(c) ?? Date.now()) > 1000) try { await c.query('SELECT 1'); } catch (e) { broken = e as Error; back(); if (others) return using(work, others - 1); throw e; }
    try { return await work(c); } finally { back(); }
  };
  return {
    query: (t, p) => using((c) => c.query(t, p as any[])),
    together: (work) => using(async (c) => {
      try { await c.query('BEGIN'); const r = await work((t, p) => c.query(t, p as any[])); await c.query('COMMIT'); return r; }
      catch (e) { await c.query('ROLLBACK').catch((x) => c.emit('error', x)); throw e; } // A connection that can't even do that is not used again.
    }),
  };
}
/**
 * Brings the tables up to date, once per version of SCHEMA. Most starts only read that the version is right and change nothing.
 * Otherwise one instance does it while the others wait. The lock belongs to a transaction, because behind Neon's pooler nothing else is certain to stay on one connection;
 * the statements run beside it, each on its own, so they never hold several tables at once and can't end up waiting for a request that waits for them.
 */
async function prepare(connection: () => Promise<PoolClient>) {
  const current = async (c: PoolClient) => c.query(`SELECT value #>> '{}' AS v FROM settings WHERE key = 'schema'`).then((r) => r.rows[0]?.v === VERSION, (e) => { if (e.code === '42P01') return false; throw e; }); // 42P01: there are no tables yet.
  const c = await connection();
  try {
    if (await current(c)) return;
    const guard = await connection();
    try {
      await guard.query('BEGIN'); await guard.query(`SELECT pg_advisory_xact_lock(${LOCK})`);
      if (!(await current(c))) {
        for (const s of statements(SCHEMA)) for (let i = 0; ; i++) {
          try { await c.query(s); break; } catch (e: any) { if (!['40P01', '55P03', '23505', '42P07'].includes(e.code) || i > 4) throw e; await new Promise((ok) => setTimeout(ok, 100 * (i + 1))); } // An instance with older code may be doing the same without a lock.
        }
        await c.query(`INSERT INTO settings VALUES ('schema', to_jsonb($1::text)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [VERSION]);
      }
      await guard.query('COMMIT'); guard.release();
    } catch (e) { guard.release(e as Error); throw e; }
  } finally { c.release(); }
}
/** How full the database is, in MB and percent. Neon's free plan holds 1 GB per project, and a full one can't save anything any more. */
export async function full(): Promise<{ mb: number; percent: number }> {
  const mb = Math.round(Number((await one(`SELECT pg_database_size(current_database())::bigint AS n`))!.n) / 1048576);
  return { mb, percent: Math.round((mb / (Number(process.env.DB_LIMIT_MB) || 1024)) * 100) };
}
/** From here on no files are taken any more, so that there is always room for words: new ideas, messages, payments. */
export const NO_ROOM = 90;
const db = () => (ready ??= connect().catch((e) => { ready = null; throw e; }));
export async function q(text: string, params: unknown[] = []): Promise<Row[]> {
  return (await (inside.getStore() ?? (await db()).query)(text, params)).rows;
}
export const one = async (text: string, params: unknown[] = []): Promise<Row | undefined> => (await q(text, params))[0];
/** Everything inside happens, or nothing. Keep it short, because others wait for the same rows: no emails, no other services, and nothing that goes on in the background afterwards. */
export async function tx<T>(work: () => Promise<T>): Promise<T> {
  if (inside.getStore()) return work();
  return (await db()).together((ask) => inside.run(ask, work));
}
/** Set while an agent key reads (agentkeys.ts). Whatever would change something in passing, such as marking a conversation read, looks here and leaves it. */
const reading = new AsyncLocalStorage<true>();
export const readingOnly = () => reading.getStore() === true;
/**
 * The work in one transaction that Postgres itself holds to reading: a write that anything inside tries fails, and the whole answer with it, instead of changing anything.
 * So a page that starts writing one day can't do so for an agent unnoticed. What isn't the database, such as an email or a question to OpenAI, the callers leave out themselves (readingOnly).
 */
export async function readOnly<T>(work: () => Promise<T>): Promise<T> {
  if (inside.getStore()) throw new Error('readOnly inside a transaction');
  return (await db()).together(async (ask) => {
    // Work that something started in passing and that goes on after the answer would still hold this connection, which is then back in the pool and perhaps in Alex's own transaction, no longer read only. So it is refused once the read is over.
    let open = true;
    const mine: Ask = (t, p) => (open ? ask(t, p) : Promise.reject(new Error('An agent read is over; its connection is no longer this work\'s.')));
    // The page holds one of the pool's three connections from start to end: a slow question gives it back after 15 seconds at most.
    try { return await inside.run(mine, () => reading.run(true, async () => { await mine('SET TRANSACTION READ ONLY'); await mine(`SET LOCAL statement_timeout = '15s'`); return work(); })); }
    finally { open = false; }
  });
}
/**
 * Agents' pages one after the other in this instance: one runs and at most four wait; `full` is what the next one hears (agentkeys.ts tooMany).
 * Each holds one of the pool's three connections for as long as it runs (readOnly), so a key that asks for many pages at once, or a stolen one, still leaves two for Alex's admin and for clients.
 */
let line: Promise<unknown> = Promise.resolve(), waiting = 0; // waiting: the one that runs too.
export async function inTurn<T>(work: () => Promise<T>, full: () => Error): Promise<T> {
  if (waiting >= 5) throw full();
  waiting++;
  const mine = line.then(work);
  line = mine.catch(() => {});
  try { return await mine; } finally { waiting--; }
}
