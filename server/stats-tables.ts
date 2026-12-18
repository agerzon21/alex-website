/**
 * Part of SCHEMA in schema.ts, for stats.ts. Kept free of imports, because the database needs it before anything else is loaded.
 * visits: one row per visit. visit_pages: the pages of it in order, with what they did there. ad_from: the campaign whose ad brought this person,
 * now or in the 90 days before; empty when the ad had no campaign's name. clicked: this visit itself began with a click on an ad, while `ad` is also true for
 * an idea that was given back to an earlier click (mail.ts); rows from before have none, and `ad` says it there. gone: the page is closed or out of sight.
 * ad_source: where that ad ran, such as Google or Facebook.
 * ad_clicks: the number of the ad click an idea came from: Google's for clicks.ts, Microsoft's (msclkid), Reddit's (rdt_cid) and Meta's (fbclid) only kept, sent nowhere. Only of people who wrote, for 90 days, and gone together with the person.
 * channel, detail: where the visit came from and the campaign or site within it, written once when it begins (src/shared/channels.ts). Rows from before have none.
 * content: utm_content of the ad. ref_host: only the name of the page before, never its path.
 * ad_spend: what ads outside Google cost in a week from Monday, as Alex writes it down (spend.ts).
 * robot: what a visit was when it was no person (checks.ts): 'burst', 'place' or 'bot' for Google's own checks of an ad, 'owner' for Alex's own browser. Empty for people, and only those are counted.
 * visitors.owner: the admin was opened in this browser.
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
  thread_id bigint PRIMARY KEY REFERENCES threads ON DELETE CASCADE, kind text NOT NULL CHECK (kind IN ('gclid','gbraid','wbraid','msclkid','rdt_cid','fbclid')), click text NOT NULL, clicked_at timestamptz NOT NULL, at timestamptz NOT NULL DEFAULT now());
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ad_clicks_kind_check' AND pg_get_constraintdef(oid) NOT LIKE '%rdt_cid%') THEN
    ALTER TABLE ad_clicks DROP CONSTRAINT ad_clicks_kind_check;
    ALTER TABLE ad_clicks ADD CONSTRAINT ad_clicks_kind_check CHECK (kind IN ('gclid','gbraid','wbraid','msclkid','rdt_cid','fbclid'));
  END IF;
END $$;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS channel text;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS detail text;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS content text;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS ref_host text;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS robot text;
ALTER TABLE visitors ADD COLUMN IF NOT EXISTS owner boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS ad_spend (channel text NOT NULL, week date NOT NULL CHECK (extract(isodow FROM week) = 1), cents int NOT NULL CHECK (cents > 0), at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (channel, week));
`;
