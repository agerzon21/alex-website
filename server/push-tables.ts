/**
 * Part of SCHEMA in schema.ts, for push.ts. Kept free of imports, because the database needs it before anything else is loaded.
 * push_devices: Alex's own phone and computers, one row each. device: a random name the browser keeps (localStorage), so one device never has two rows. vapid: the public key it was made for; after new keys it waits for "Turn on" again.
 * push_sent: what was already told, so two instances never tell the same thing twice. tag: the conversation or item, for one notification per conversation in a burst.
 */
export const PUSH = `
CREATE TABLE IF NOT EXISTS push_devices (
  id bigserial PRIMARY KEY, device text NOT NULL UNIQUE, endpoint text NOT NULL UNIQUE, p256dh text NOT NULL, auth text NOT NULL, vapid text NOT NULL, name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(), used_at timestamptz, failed int NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS push_sent (key text PRIMARY KEY, tag text NOT NULL DEFAULT '', at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS push_sent_tag ON push_sent (tag, at);
`;
