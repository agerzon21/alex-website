/**
 * Part of SCHEMA in schema.ts, for deadlines.ts. Kept free of imports, because the database needs it before anything else is loaded.
 * deadlines_done: a period of one of the business's deadlines (src/shared/deadlines.ts) that Alex marked done. Only what was done is kept; the dates come from the code.
 */
export const DEADLINE_TABLES = `
CREATE TABLE IF NOT EXISTS deadlines_done (key text NOT NULL, period text NOT NULL, done_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (key, period));
`;
