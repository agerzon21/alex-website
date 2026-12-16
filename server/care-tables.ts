/** Part of SCHEMA in schema.ts, for care.ts. Kept free of imports, because the database needs it before anything else is loaded. */
export const CARE = `
ALTER TABLE projects ADD COLUMN IF NOT EXISTS backup_on date;
CREATE TABLE IF NOT EXISTS care_sites (
  project_id bigint PRIMARY KEY REFERENCES projects ON DELETE CASCADE, url text NOT NULL, state text NOT NULL CHECK (state IN ('ok','bad','unsure')), checked_at timestamptz NOT NULL, since timestamptz NOT NULL, why text NOT NULL DEFAULT '', note text NOT NULL DEFAULT '',
  ms int, cert_until date, cert_soon boolean NOT NULL DEFAULT false, domain_until date, domain_at timestamptz, slow_since timestamptz, speed_from date NOT NULL DEFAULT current_date);
CREATE TABLE IF NOT EXISTS care_days (project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, day date NOT NULL, ok boolean NOT NULL, ms int, PRIMARY KEY (project_id, day));
CREATE TABLE IF NOT EXISTS care_notes (
  project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, month date NOT NULL, thread_id bigint REFERENCES threads ON DELETE SET NULL, opened_at timestamptz, skipped_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (project_id, month));
`;
