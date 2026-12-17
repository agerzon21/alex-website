/**
 * Part of SCHEMA in schema.ts, for whatsapp.ts. Kept free of imports, because the database needs it before anything else is loaded.
 * people.email: somebody who only wrote on WhatsApp or Instagram has none. Then they always have a name. Everybody else keeps theirs.
 * contacts: one chat, which is one conversation. ours: Meta's ID of our number. theirs: Meta's ID of the person, and only where Meta gave none, their phone number.
 * phone: their number, if they show it. last_in_at: when they last wrote, because WhatsApp lets us answer for 24 hours. apart: people Alex said they are not.
 */
export const WHATSAPP = `
ALTER TABLE people ALTER COLUMN email DROP NOT NULL;
CREATE TABLE IF NOT EXISTS contacts (
  thread_id bigint PRIMARY KEY REFERENCES threads ON DELETE CASCADE, ours text NOT NULL, theirs text NOT NULL, phone text, username text, last_in_at timestamptz, apart bigint[] NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (ours, theirs));
CREATE INDEX IF NOT EXISTS messages_media ON messages (id) WHERE headers ? 'media';
`;
