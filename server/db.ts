import { SCHEMA } from './schema.js';

export type Row = Record<string, any>;
interface Db { query(text: string, params?: unknown[]): Promise<{ rows: Row[] }>; exec(sql: string): Promise<unknown> }
let ready: Promise<Db> | null = null;

/** Postgres in production (DATABASE_URL). On this Mac, a small Postgres that lives in .data and needs no account. */
async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  let db: Db;
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url.replace(/([?&]sslmode=)(prefer|require|verify-ca)\b/, '$1verify-full'), max: 3 });
    db = { query: (t, p) => pool.query(t, p as any[]), exec: (t) => pool.query(t) };
  } else {
    if (process.env.VERCEL) throw new Error('DATABASE_URL is not set');
    const { PGlite } = await import('@electric-sql/pglite');
    const { mkdirSync } = await import('node:fs');
    const dir = process.env.DATA_DIR ?? '.data/pg';
    mkdirSync(dir, { recursive: true });
    const lite = new PGlite(dir);
    db = { query: (t, p) => lite.query(t, p as any[]) as any, exec: (t) => lite.exec(t) };
  }
  await db.exec(SCHEMA);
  return db;
}
export async function q(text: string, params: unknown[] = []): Promise<Row[]> {
  ready ??= connect().catch((e) => { ready = null; throw e; });
  return (await (await ready).query(text, params)).rows;
}
export const one = async (text: string, params: unknown[] = []): Promise<Row | undefined> => (await q(text, params))[0];
