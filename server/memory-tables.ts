/** Part of SCHEMA in schema.ts. Kept free of imports, because the database needs it before anything else is loaded. */
export const MEMORY = `
CREATE TABLE IF NOT EXISTS client_memory (
  id bigserial PRIMARY KEY, person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, kind text NOT NULL DEFAULT 'fact' CHECK (kind IN ('fact','rule','style')), text text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','proposed','off')), created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS client_memory_person ON client_memory (person_id);
CREATE TABLE IF NOT EXISTS talks (
  id bigserial PRIMARY KEY, person_id bigint REFERENCES people ON DELETE CASCADE, who text NOT NULL CHECK (who IN ('me','assistant')), text text NOT NULL,
  estimate jsonb, offers jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS talks_person ON talks (person_id, id);
`;
