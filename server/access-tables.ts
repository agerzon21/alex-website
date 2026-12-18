/** Part of SCHEMA in schema.ts, for access.ts. Kept free of imports, because the database needs it before anything else is loaded. */
export const ACCESS = `
CREATE TABLE IF NOT EXISTS access_lines (
  id bigserial PRIMARY KEY, project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, service text NOT NULL, name text NOT NULL, role text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '' /* only Alex sees it */, step text NOT NULL DEFAULT '' /* Alex's own steps for the client; empty: the usual ones */, why text NOT NULL DEFAULT '' /* why it stays after the handoff; the client sees it */,
  asked_on date NOT NULL, sent_on date, got_on date, removed_on date, sort int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS access_lines_project ON access_lines (project_id);
CREATE TABLE IF NOT EXISTS access_handoffs (project_id bigint PRIMARY KEY REFERENCES projects ON DELETE CASCADE, done_on date NOT NULL, checklist text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
`;
