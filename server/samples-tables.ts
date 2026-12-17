/** Part of SCHEMA in schema.ts, for samples.ts. Kept free of imports, because the database needs it before anything else is loaded. An example goes together with the email it was made from, and so with the person. */
export const SAMPLES = `
CREATE TABLE IF NOT EXISTS samples (
  id bigserial PRIMARY KEY, message_id bigint NOT NULL UNIQUE REFERENCES messages ON DELETE CASCADE, kind text NOT NULL DEFAULT 'other', asked text NOT NULL DEFAULT '', reply text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','off')), created_at timestamptz NOT NULL DEFAULT now());
`;
