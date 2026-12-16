/** Part of SCHEMA in schema.ts, for worker.ts. Kept free of imports, because the database needs it before anything else is loaded. */
export const WORKER = `
CREATE TABLE IF NOT EXISTS worker_runs (
  id bigserial PRIMARY KEY, request_id bigint NOT NULL REFERENCES requests ON DELETE CASCADE, project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, attempt int NOT NULL,
  kind text NOT NULL CHECK (kind IN ('request','publish','undo')), state text NOT NULL DEFAULT 'open' CHECK (state IN ('open','done','failed','silent')), plan text, commit text, base text, head text, url text, why text,
  tell text CHECK (tell IN ('due','sent','failed')), started_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz, ended_at timestamptz, UNIQUE (request_id, attempt));
CREATE UNIQUE INDEX IF NOT EXISTS worker_runs_open ON worker_runs (request_id) WHERE state = 'open';
CREATE INDEX IF NOT EXISTS worker_runs_project ON worker_runs (project_id, ended_at);
`;
