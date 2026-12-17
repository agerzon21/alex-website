/** Part of SCHEMA in schema.ts, for reach.ts. Kept free of imports, because the database needs it before anything else is loaded. */
export const REACH = `
ALTER TABLE people ADD COLUMN IF NOT EXISTS mail_bad text /* why no more emails go to this address: 'bounced' or 'complained' */;
ALTER TABLE people ADD COLUMN IF NOT EXISTS mail_bad_at timestamptz;
ALTER TABLE people ADD COLUMN IF NOT EXISTS old_emails text[] NOT NULL DEFAULT '{}' /* addresses they had before, so that an email from one finds them. Nobody can sign in with these. */;
CREATE TABLE IF NOT EXISTS letters_sent (delivery_id text PRIMARY KEY, person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, email text NOT NULL, what text NOT NULL, state text NOT NULL DEFAULT 'sent', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS letters_sent_person ON letters_sent (person_id, created_at);
`;
