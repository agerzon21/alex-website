/** Part of SCHEMA in schema.ts, for watch.ts. Kept free of imports, because the database needs it before anything else is loaded. */
export const WATCH = `
CREATE TABLE IF NOT EXISTS watch_errors (day date NOT NULL, what text NOT NULL, count int NOT NULL DEFAULT 1, enough int NOT NULL, last_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (day, what));
CREATE TABLE IF NOT EXISTS watch_problems (
  key text PRIMARY KEY, open boolean NOT NULL DEFAULT true, bad boolean NOT NULL, sig text NOT NULL DEFAULT '', title text NOT NULL, means text NOT NULL, todo text NOT NULL,
  since timestamptz NOT NULL DEFAULT now(), told_at timestamptz, told_sig text);
`;
