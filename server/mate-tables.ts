/**
 * Part of SCHEMA in schema.ts, for mate.ts: the hand-offs of the client's assistant to Claude in VS Code (Alex, December 18, 2026, #185). Kept free of imports, because the database needs it before anything else is loaded.
 * One row per question: the question, what the assistant didn't know, the prompt as it was made, the answer Alex pasted, and where it stands, so that a direct bridge later can use the same rows.
 * It hangs on the line of the assistant that asked, so it goes with that conversation, also when two people are joined (same.ts moves the lines). Additive only.
 */
export const MATE = `
CREATE TABLE IF NOT EXISTS handoffs (
  id bigserial PRIMARY KEY, talk_id bigint NOT NULL REFERENCES talks ON DELETE CASCADE, proposal_id bigint REFERENCES proposals ON DELETE SET NULL, project_id bigint REFERENCES projects ON DELETE SET NULL,
  question text NOT NULL, unknown jsonb NOT NULL DEFAULT '[]', prompt text NOT NULL DEFAULT '', held jsonb NOT NULL DEFAULT '[]', answer text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','dropped')), created_at timestamptz NOT NULL DEFAULT now(), answered_at timestamptz);
CREATE INDEX IF NOT EXISTS handoffs_talk ON handoffs (talk_id);
`;
