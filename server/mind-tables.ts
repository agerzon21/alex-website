/**
 * Part of SCHEMA in schema.ts, for same.ts and mind.ts. Kept free of imports, because the database needs it before anything else is loaded.
 * merges: one person joined into another by Alex, with what is needed to take it back. `was` is the joined person's row, `before` and `after` the other one's values around the merge,
 *   `moved` the numbers of what changed hands. from_id has no reference: that person is gone until an Undo brings them back with the same number.
 * people_apart: two people Alex said are not the same, smaller number first. Chats keep their own list in contacts.apart as before.
 * client_memory.source: who it came from: 'alex' typed it, 'reply' was learned when Alex sent a reply, 'assistant' noticed it and waits for a yes. evidence: the words it was learned from.
 * threads.learned_to: the newest message the client's assistant has learned from, so the same messages are read once.
 */
export const MIND = `
CREATE TABLE IF NOT EXISTS merges (
  id bigserial PRIMARY KEY, into_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, from_id bigint NOT NULL, was jsonb NOT NULL, before jsonb NOT NULL, after jsonb NOT NULL, moved jsonb NOT NULL,
  at timestamptz NOT NULL DEFAULT now(), undone_at timestamptz);
CREATE INDEX IF NOT EXISTS merges_into ON merges (into_id);
CREATE TABLE IF NOT EXISTS people_apart (a bigint NOT NULL REFERENCES people ON DELETE CASCADE, b bigint NOT NULL REFERENCES people ON DELETE CASCADE, PRIMARY KEY (a, b), CHECK (a < b));
ALTER TABLE client_memory ADD COLUMN IF NOT EXISTS source text;
ALTER TABLE client_memory ADD COLUMN IF NOT EXISTS evidence text;
ALTER TABLE threads ADD COLUMN IF NOT EXISTS learned_to bigint NOT NULL DEFAULT 0;
`;
