/**
 * Part of SCHEMA in schema.ts, for clocks.ts. Kept free of imports, because the database needs it before anything else is loaded.
 * reply_marks: Alex said "Answered" without writing (a call, a text from the phone). It stops the 24-hour clock of what came before `marked_at`; anything newer starts a new one.
 * place: 'thread' (a conversation) or 'request' (a change request and the notes on it). ref: its id. was: the "Answered" before this one, so Undo brings that one back instead of none.
 * clocks_from (settings): the moment the clocks began, written once, by the first start that has them (in a DO block, because SCHEMA holds only CREATE, ALTER, DO and DROP). What came before it never turns red, so the first deploy doesn't flag old messages.
 */
export const CLOCK = `
CREATE TABLE IF NOT EXISTS reply_marks (place text NOT NULL CHECK (place IN ('thread','request')), ref bigint NOT NULL, marked_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (place, ref));
ALTER TABLE reply_marks ADD COLUMN IF NOT EXISTS was timestamptz;
DO $$ BEGIN INSERT INTO settings (key, value) VALUES ('clocks_from', to_jsonb(now())) ON CONFLICT (key) DO NOTHING; END $$;
`;
