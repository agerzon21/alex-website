/**
 * Part of SCHEMA in schema.ts, for the history of a cost line's price and the months a provider reported (costs.ts, providers.ts, December 19, 2026). Kept free of imports. Only new tables: money stays as it was.
 * money_prices: a line's price and gerz.dev's part from a month on, until the next row of the same line. A line without rows has one price, its own (money.cents, money.share_percent),
 * so every line written before keeps every past month as it was. "Change" writes a row from the month chosen, and before the first one, a row with the price the line had until then.
 * money.cents and money.share_percent then hold the price that applies this month.
 * money_synced: what a provider's own API says a month cost, in cents, the full amount (a shared line still counts only gerz.dev's part of it). It replaces the typed price of that month, never adds to it.
 * money_sync: the last try for each provider: when, whether it worked, and a short note that never holds a key.
 */
export const PROVIDER_TABLES = `
CREATE TABLE IF NOT EXISTS money_prices (money_id bigint NOT NULL REFERENCES money ON DELETE CASCADE, from_month date NOT NULL CHECK (extract(day FROM from_month) = 1), cents int NOT NULL CHECK (cents >= 0), share_percent smallint NOT NULL DEFAULT 100 CHECK (share_percent BETWEEN 1 AND 100), at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (money_id, from_month));
CREATE TABLE IF NOT EXISTS money_synced (provider text NOT NULL, month text NOT NULL CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'), cents int NOT NULL CHECK (cents BETWEEN -1000000 AND 10000000), note text, synced_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (provider, month));
CREATE TABLE IF NOT EXISTS money_sync (provider text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), ok boolean NOT NULL, note text NOT NULL DEFAULT '');
`;
