/**
 * Part of SCHEMA in schema.ts, for leadform.ts. Kept free of imports, because the database needs it before anything else is loaded.
 * google_leads: one row per lead from the form inside a Google ad. id is a hash of Google's lead_id, so a lead that Google sends twice is saved once, also after Alex deleted it.
 * click is Google's number of the ad click, kept for 90 days like ad_clicks (stats.ts tidy) and never put into Google's list: Google counts these leads itself.
 */
export const LEADFORM = `
CREATE TABLE IF NOT EXISTS google_leads (id text PRIMARY KEY, thread_id bigint REFERENCES threads ON DELETE SET NULL, campaign_id text NOT NULL DEFAULT '', click text, test boolean NOT NULL DEFAULT false, at timestamptz NOT NULL DEFAULT now());
`;
