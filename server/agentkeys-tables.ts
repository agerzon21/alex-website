/**
 * Part of SCHEMA in schema.ts, for agentkeys.ts. Kept free of imports, because the database needs it before anything else is loaded.
 * agent_keys: read-only keys for an agent of Alex's, at most three switched on. Only the SHA-256 of a key is kept, never the key: it is shown once, when it is made.
 * agent_key_uses: every call with a key, let in or refused: which key, the method, the page (without the key), and when. Kept for 90 days.
 * Backups leave agent_keys out by themselves, because it has a column called hash (backup.ts).
 */
export const AGENT_KEYS = `
CREATE TABLE IF NOT EXISTS agent_keys (id bigserial PRIMARY KEY, hash text NOT NULL UNIQUE, label text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), last_used_at timestamptz, revoked_at timestamptz);
CREATE TABLE IF NOT EXISTS agent_key_uses (id bigserial PRIMARY KEY, key_id bigint NOT NULL REFERENCES agent_keys ON DELETE CASCADE, method text NOT NULL, path text NOT NULL, allowed boolean NOT NULL, at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS agent_key_uses_at ON agent_key_uses (key_id, at);
`;
