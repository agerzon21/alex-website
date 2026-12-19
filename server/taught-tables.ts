/**
 * Part of SCHEMA in schema.ts, for taught.ts. Kept free of imports, because the database needs it before anything else is loaded. Additive: a new table, nothing else changes.
 * What Alex taught the assistant by changing its drafts (Alex, December 19, 2026): a change Alex asked for, an edit before sending, or a reply Alex wrote alone.
 * Only words with the details taken out are kept (scrub.ts), never a whole conversation. They go with the person and the conversation they came from.
 * kind: 'change' Alex asked for a change (a quick button or typed words, in `ask`), 'edit' Alex changed the draft before sending, 'alone' Alex wrote it without a draft.
 * gone / came: the sentences that went and those that came instead, at most a few, each short. words_before / words_after: how long it was before and after.
 */
export const TAUGHT = `
CREATE TABLE IF NOT EXISTS taught (
  id bigserial PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('change','edit','alone')), person_id bigint REFERENCES people ON DELETE CASCADE, thread_id bigint REFERENCES threads ON DELETE CASCADE,
  chat boolean NOT NULL DEFAULT false, ask text NOT NULL DEFAULT '', preset boolean NOT NULL DEFAULT false, gone jsonb NOT NULL DEFAULT '[]', came jsonb NOT NULL DEFAULT '[]',
  words_before int NOT NULL DEFAULT 0, words_after int NOT NULL DEFAULT 0, weight real NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS taught_newest ON taught (created_at DESC);
`;
