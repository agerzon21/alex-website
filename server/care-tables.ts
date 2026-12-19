/** Part of SCHEMA in schema.ts, for care.ts. Kept free of imports, because the database needs it before anything else is loaded. */
export const CARE = `
ALTER TABLE projects ADD COLUMN IF NOT EXISTS backup_on date;
CREATE TABLE IF NOT EXISTS care_sites (
  project_id bigint PRIMARY KEY REFERENCES projects ON DELETE CASCADE, url text NOT NULL, state text NOT NULL CHECK (state IN ('ok','bad','unsure')), checked_at timestamptz NOT NULL, since timestamptz NOT NULL, why text NOT NULL DEFAULT '', note text NOT NULL DEFAULT '',
  ms int, cert_until date, cert_soon boolean NOT NULL DEFAULT false, domain_until date, domain_at timestamptz, slow_since timestamptz, speed_from date NOT NULL DEFAULT current_date);
CREATE TABLE IF NOT EXISTS care_days (project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, day date NOT NULL, ok boolean NOT NULL, ms int, PRIMARY KEY (project_id, day));
CREATE TABLE IF NOT EXISTS care_notes (
  project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, month date NOT NULL, thread_id bigint REFERENCES threads ON DELETE SET NULL, opened_at timestamptz, skipped_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (project_id, month));
ALTER TABLE projects ADD COLUMN IF NOT EXISTS care_size text CHECK (care_size IN ('XS','S','M','L','XL')) /* the care size (src/shared/careplan.ts); monthly stays their own price */;
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS care_size text CHECK (care_size IN ('XS','S','M','L','XL'));
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS care_words text NOT NULL DEFAULT '' /* Alex's own care words, in place of those the size writes */;
CREATE TABLE IF NOT EXISTS plan_items (
  id bigserial PRIMARY KEY, project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, paid_to text NOT NULL DEFAULT 'them' CHECK (paid_to IN ('us','them')), name text NOT NULL, vendor text NOT NULL DEFAULT '',
  cents int NOT NULL DEFAULT 0 CHECK (cents >= 0), every text NOT NULL DEFAULT 'month' CHECK (every IN ('month','year','once')), needed boolean NOT NULL DEFAULT true, about boolean NOT NULL DEFAULT false, note text NOT NULL DEFAULT '',
  sort int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS plan_items_project ON plan_items (project_id);
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS care_plan text CHECK (care_plan IN ('month','year','none')) /* agreed on the call (src/shared/careflow.ts); null: sent before December 19, 2026, chosen after launch */;
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS care_normal int /* the guide price a month it was sent with, care alone */;
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS care_why text NOT NULL DEFAULT '' /* why care is above the guide price, for the client */;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS care_plan text CHECK (care_plan IN ('month','year','none'));
ALTER TABLE projects ADD COLUMN IF NOT EXISTS care_since date /* the day the proposal with the plan was accepted: the first of the 30 included days */;
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS care_promo jsonb /* a promotion on Monthly (src/shared/careflow.ts CarePromo): {kind:'half',months} or {kind:'prepaid',months,dollars}; null: none */;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS care_promo jsonb /* the promotion of the proposal accepted with the plan, as it was signed */;
DO $$ BEGIN /* Drafts from before the plans: care offered is Monthly at that price, none is No care (Alex, December 19, 2026). Sent and accepted ones keep what they said. */
  UPDATE proposals SET care_plan = CASE WHEN monthly > 0 THEN 'month' ELSE 'none' END WHERE status = 'draft' AND care_plan IS NULL;
END $$;
`;
