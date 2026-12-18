/** Part of SCHEMA in schema.ts, for aside.ts: the conversation with the assistant under the reply box, one for each conversation with a client. Kept free of imports, because the database needs it before anything else is loaded. It goes together with its conversation. */
export const ASIDE = `
CREATE TABLE IF NOT EXISTS thread_talks (
  id bigserial PRIMARY KEY, thread_id bigint NOT NULL REFERENCES threads ON DELETE CASCADE, who text NOT NULL CHECK (who IN ('me','assistant')), text text NOT NULL,
  offers jsonb NOT NULL DEFAULT '[]', suggestion jsonb, notes jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS thread_talks_thread ON thread_talks (thread_id, id);
`;
