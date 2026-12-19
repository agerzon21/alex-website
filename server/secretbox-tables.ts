/**
 * Part of SCHEMA in schema.ts, for secretbox.ts ("Send us a login"). Kept free of imports, because the database needs it before anything else is loaded.
 * secret_box_keys: Alex's key for the login box. `public_key` is published to clients; `wrapped_secret` is the private half sealed in Alex's browser with a passphrase that never reaches us.
 *   A key that was replaced keeps its row, without the sealed half.
 * secret_box: one login a client sent, sealed in their browser for that key. `secret` is that sealed text, and NULL from the moment Alex opens it, or after 7 days unread.
 * Both have a column named like a secret, so "Download everything" (backup.ts) leaves both tables out: a login that was read is gone, and no copy keeps it.
 */
export const SECRETBOX = `
CREATE TABLE IF NOT EXISTS secret_box_keys (
  id bigserial PRIMARY KEY, public_key text NOT NULL, wrapped_secret text NOT NULL, salt text NOT NULL, iv text NOT NULL, rounds int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), changed_at timestamptz, replaced_at timestamptz);
CREATE TABLE IF NOT EXISTS secret_box (
  id bigserial PRIMARY KEY, project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, key_id bigint NOT NULL REFERENCES secret_box_keys,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 80), secret text CHECK (octet_length(secret) <= 9000), send_key text,
  created_at timestamptz NOT NULL DEFAULT now(), opened_at timestamptz, saved_at timestamptz, gone_at timestamptz, gone_why text CHECK (gone_why IN ('expired','renewed')));
CREATE INDEX IF NOT EXISTS secret_box_project ON secret_box (project_id);
CREATE UNIQUE INDEX IF NOT EXISTS secret_box_send ON secret_box (project_id, send_key) WHERE send_key IS NOT NULL;
`;
