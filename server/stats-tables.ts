/**
 * Part of SCHEMA in schema.ts, for stats.ts. Kept free of imports, because the database needs it before anything else is loaded.
 * visits: one row per visit. visit_pages: the pages of it in order, with what they did there. ad_from: the campaign whose ad brought this person,
 * now or in the 90 days before; empty when the ad had no campaign's name. clicked: this visit itself began with a click on an ad, while `ad` is also true for
 * an idea that was given back to an earlier click (mail.ts); rows from before have none, and `ad` says it there. gone: the page is closed or out of sight.
 * ad_source: where that ad ran, such as Google or Facebook.
 * ad_clicks: Google's number of the ad click an idea came from, for clicks.ts. Only of people who wrote, for 90 days, and gone together with the person.
 */
export const STATS = `
ALTER TABLE visits ADD COLUMN IF NOT EXISTS ad_from text;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS ad_source text;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS clicked boolean;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS system text;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS last_page text;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS pages int NOT NULL DEFAULT 0;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS gone boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS visits_visitor ON visits (visitor_id, started_at);
CREATE INDEX IF NOT EXISTS visits_last ON visits (last_at);
CREATE TABLE IF NOT EXISTS visit_pages (
  visit_id text NOT NULL, n int NOT NULL, path text NOT NULL, at timestamptz NOT NULL DEFAULT now(), seconds int NOT NULL DEFAULT 0, depth int NOT NULL DEFAULT 0, steps jsonb NOT NULL DEFAULT '[]', PRIMARY KEY (visit_id, n));
CREATE INDEX IF NOT EXISTS visit_pages_at ON visit_pages (at);
CREATE TABLE IF NOT EXISTS ad_clicks (
  thread_id bigint PRIMARY KEY REFERENCES threads ON DELETE CASCADE, kind text NOT NULL CHECK (kind IN ('gclid','gbraid','wbraid')), click text NOT NULL, clicked_at timestamptz NOT NULL, at timestamptz NOT NULL DEFAULT now());
`;
