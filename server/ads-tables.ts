/**
 * Part of SCHEMA in schema.ts, for what the Google Ads script sends since its version 2 (money.ts takes it, adsreport.ts reads it). Kept free of imports.
 * conv: Google's own count of inquiries (the conversion action "Inquiry", imported from this site); empty from an older script.
 * ads_nets: each campaign by day and network, as Google names it (SEARCH, YOUTUBE, CONTENT ...). ads_camps: each campaign as it is now, replaced with every run.
 * ads_places: where Performance Max showed in the last 7 days (a site, an app or a YouTube video) and how often; replaced with every run. Google gives no clicks or cost for them.
 * countries: where a campaign is shown, as country codes (US); empty when it shows everywhere, nothing from an older script (checks.ts).
 * ads_other_days, ads_other_camps: the same for other networks whose own script sends them (bing.ts): `net` is 'Bing' for Microsoft Advertising. Its status is only ENABLED or PAUSED, its state Microsoft's delivery status.
 * share, lost_budget, lost_rank: for Search campaigns, the part of the searches in the last 7 days in which the ad could show, and why it didn't, from 0 to 1.
 */
export const ADS = `
ALTER TABLE ads_days ADD COLUMN IF NOT EXISTS conv real;
ALTER TABLE ads_words ADD COLUMN IF NOT EXISTS views int;
ALTER TABLE ads_words ADD COLUMN IF NOT EXISTS conv real;
CREATE TABLE IF NOT EXISTS ads_nets (day date NOT NULL, campaign text NOT NULL, net text NOT NULL, clicks int NOT NULL, views int NOT NULL, cents int NOT NULL, conv real, PRIMARY KEY (day, campaign, net));
CREATE TABLE IF NOT EXISTS ads_camps (campaign text PRIMARY KEY, kind text, status text, state text, reasons text[] NOT NULL DEFAULT '{}', budget int, share real, lost_budget real, lost_rank real, at timestamptz NOT NULL DEFAULT now());
ALTER TABLE ads_camps ADD COLUMN IF NOT EXISTS countries text[];
CREATE TABLE IF NOT EXISTS ads_other_days (net text NOT NULL, day date NOT NULL, campaign text NOT NULL, clicks int NOT NULL, views int NOT NULL, cents int NOT NULL, conv real, PRIMARY KEY (net, day, campaign));
CREATE TABLE IF NOT EXISTS ads_other_camps (net text NOT NULL, campaign text NOT NULL, status text, state text, budget int, countries text[], at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (net, campaign));
CREATE TABLE IF NOT EXISTS ads_places (place text PRIMARY KEY, name text NOT NULL DEFAULT '', type text, url text, views int NOT NULL, at timestamptz NOT NULL DEFAULT now());
`;
