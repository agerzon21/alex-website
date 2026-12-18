/**
 * Part of SCHEMA in schema.ts, for estimates.ts. Kept free of imports, because the database needs it before anything else is loaded.
 * estimates: one per piece of work offered to a client after a call; its number is E- and 100 more than its id.
 * estimate_versions: every time Alex compiles it. A version never changes, apart from when it was sent and the proposal made from it: a revision is a new version, and the old ones stay.
 * Money in cents (src/shared/estimate.ts): `lines` holds the guide price and the one that counts for each line. `note` is Alex's own and goes into no email, PDF or proposal.
 * said and back_by (#180): what they said on the call, and the day we come back on the lines that have no price yet. A free line lives in `lines` with own: true, and open: true while it has no price.
 * done_at, recap, recap_sent_at and answer (server/callflow.ts): when Alex said the call is done, the recap for the client (the draft, then what was sent) and when it went, and Claude's answer as Alex pasted it.
 */
export const ESTIMATES = `
CREATE TABLE IF NOT EXISTS estimates (id bigserial PRIMARY KEY, person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS estimates_person ON estimates (person_id);
CREATE TABLE IF NOT EXISTS estimate_versions (
  id bigserial PRIMARY KEY, estimate_id bigint NOT NULL REFERENCES estimates ON DELETE CASCADE, version int NOT NULL CHECK (version > 0), pack text NOT NULL, lines jsonb NOT NULL, included jsonb NOT NULL DEFAULT '[]', discount jsonb,
  subtotal int NOT NULL CHECK (subtotal >= 0), discount_cents int NOT NULL DEFAULT 0 CHECK (discount_cents >= 0 AND discount_cents <= subtotal), tax_rate numeric(6,3) NOT NULL DEFAULT 0, tax int NOT NULL DEFAULT 0 CHECK (tax >= 0),
  total int NOT NULL CHECK (total >= 0 AND total = subtotal - discount_cents + tax), note text NOT NULL DEFAULT '', valid_until date NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz, sent_to text, proposal_id bigint REFERENCES proposals ON DELETE SET NULL, UNIQUE (estimate_id, version));
ALTER TABLE estimate_versions ADD COLUMN IF NOT EXISTS said text NOT NULL DEFAULT '';
ALTER TABLE estimate_versions ADD COLUMN IF NOT EXISTS back_by date;
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS done_at timestamptz;
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS recap text NOT NULL DEFAULT '';
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS recap_sent_at timestamptz;
ALTER TABLE estimates ADD COLUMN IF NOT EXISTS answer text NOT NULL DEFAULT '';
`;
