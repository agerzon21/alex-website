/**
 * Part of SCHEMA in schema.ts, for booking.ts and transcripts.ts. Kept free of imports, because the database needs it before anything else is loaded. Only additions.
 * call_bookings: a free first call booked at gerz.dev/call. The partial unique index on starts_at is what makes a double booking impossible, whatever two browsers do at once;
 *   booking.ts also holds a lock and checks the calendar inside the same transaction. `nonce` makes the token in the links to move or cancel it (never stored itself).
 *   The event in the calendar is Alex's view of it: the time there counts for the reminders. Personal data goes with the person (ON DELETE CASCADE) and after a year (booking.ts tidy).
 * busy_times: what Alex blocks in the calendar, once or every week at the same New York time, so nobody books it.
 * call_transcripts: the words of a call, pasted or uploaded on the call sheet, or fetched once the Google integration exists (meet.ts). Only for Alex and the prompt for Claude:
 *   never in an email, a PDF or anything the client sees. One per estimate; one without an estimate belongs to the person's next one.
 */
export const BOOKING = `
CREATE TABLE IF NOT EXISTS call_bookings (id bigserial PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(), starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  tz text NOT NULL DEFAULT 'America/New_York', name text NOT NULL, email text NOT NULL, phone text NOT NULL DEFAULT '', idea text NOT NULL DEFAULT '', record boolean NOT NULL DEFAULT false, nonce text NOT NULL,
  key text, visit text, person_id bigint REFERENCES people ON DELETE CASCADE, event_id bigint REFERENCES events ON DELETE SET NULL, link text,
  cancelled_at timestamptz, cancelled_by text CHECK (cancelled_by IN ('them','alex')), moved_at timestamptz, moves int NOT NULL DEFAULT 0, sequence int NOT NULL DEFAULT 0,
  mail_id text, mail_error text, day_mailed_at timestamptz, hour_mailed_at timestamptz);
CREATE UNIQUE INDEX IF NOT EXISTS call_bookings_slot ON call_bookings (starts_at) WHERE cancelled_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS call_bookings_key ON call_bookings (key) WHERE key IS NOT NULL;
CREATE INDEX IF NOT EXISTS call_bookings_person ON call_bookings (person_id);
CREATE INDEX IF NOT EXISTS call_bookings_event ON call_bookings (event_id);
CREATE TABLE IF NOT EXISTS busy_times (id bigserial PRIMARY KEY, title text NOT NULL DEFAULT '', starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  weekly boolean NOT NULL DEFAULT false, until date, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS call_transcripts (id bigserial PRIMARY KEY, person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, estimate_id bigint REFERENCES estimates ON DELETE SET NULL,
  event_id bigint REFERENCES events ON DELETE SET NULL, text text NOT NULL, source text NOT NULL CHECK (source IN ('paste','txt','vtt','docx','meet')), name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS call_transcripts_estimate ON call_transcripts (estimate_id) WHERE estimate_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS call_transcripts_person ON call_transcripts (person_id);
`;
