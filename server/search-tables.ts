/**
 * Part of SCHEMA in schema.ts, for what Google Search Console says about gerz.dev in Google's search (search-console.ts). Kept free of imports.
 * One row per day, per day and search, per day and page, in Google's days (Pacific time). views: how often gerz.dev was shown in the results;
 * position: the average place it had there, 1 is the top. Replaced for the last 30 days once a day, so late numbers come in too.
 */
export const SEARCH = `
CREATE TABLE IF NOT EXISTS search_days (day date PRIMARY KEY, clicks int NOT NULL, views int NOT NULL, position real);
CREATE TABLE IF NOT EXISTS search_words (day date NOT NULL, words text NOT NULL, clicks int NOT NULL, views int NOT NULL, position real, PRIMARY KEY (day, words));
CREATE TABLE IF NOT EXISTS search_pages (day date NOT NULL, page text NOT NULL, clicks int NOT NULL, views int NOT NULL, position real, PRIMARY KEY (day, page));
`;
