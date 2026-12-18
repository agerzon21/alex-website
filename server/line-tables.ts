/** Part of SCHEMA in schema.ts, for line.ts. Kept free of imports, because the database needs it before anything else is loaded. */
export const LINE = `
ALTER TABLE projects ADD COLUMN IF NOT EXISTS line_key int NOT NULL DEFAULT 0 /* which key of the client's site counts; 0 or less: none, so its line is closed */;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS line_key_at timestamptz;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS line_changes int /* small changes a month; NULL: the usual number */;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS line_extra int /* dollars for one more small change; NULL: Alex tells them first */;
CREATE TABLE IF NOT EXISTS line_seen (site bigint NOT NULL, nonce text NOT NULL, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (site, nonce));
`;
