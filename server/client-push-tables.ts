/**
 * Part of SCHEMA in schema.ts, for client-push.ts. Kept free of imports, because the database needs it before anything else is loaded. Only new tables: nothing of Alex's push_devices or push_sent changes.
 * client_push_devices: a client's own phones and computers, one row per device of that person. device: a random name the browser keeps (localStorage). zone: the device's time zone, for quiet hours.
 *   An address (endpoint) belongs to one person only: whoever turns notifications on there last. Taking a client's access away, or changing their address, deletes their rows (platform.ts).
 * client_push_sent: what each person was already told, so two instances never tell the same thing twice, and nothing that was there before they turned notifications on rings later.
 */
export const CLIENT_PUSH = `
CREATE TABLE IF NOT EXISTS client_push_devices (
  id bigserial PRIMARY KEY, person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, device text NOT NULL, endpoint text NOT NULL UNIQUE, p256dh text NOT NULL, auth text NOT NULL, vapid text NOT NULL,
  name text NOT NULL DEFAULT '', zone text NOT NULL DEFAULT 'America/New_York', created_at timestamptz NOT NULL DEFAULT now(), used_at timestamptz, failed int NOT NULL DEFAULT 0, UNIQUE (person_id, device));
CREATE TABLE IF NOT EXISTS client_push_sent (person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, key text NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (person_id, key));
`;
