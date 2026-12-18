/**
 * Part of SCHEMA in schema.ts, for review.ts. Kept free of imports, because the database needs it before anything else is loaded.
 * site_reviews: one free website review from gerz.dev/review. `key` is a hash of the browser's own key for one try, so a second press is the same review. `nonce` makes the token
 * the browser reads its review with (never stored itself). `facts`: what was measured, `report`: the three lists. Deleted after 12 months (stats.ts tidy); the email with the review stays in the conversation.
 */
export const REVIEWS = `
CREATE TABLE IF NOT EXISTS site_reviews (id bigserial PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(), key text, nonce text NOT NULL, email text NOT NULL, name text NOT NULL DEFAULT '', business text NOT NULL DEFAULT '',
  url text NOT NULL, shown text NOT NULL, typed boolean NOT NULL DEFAULT false, stage text NOT NULL DEFAULT 'open' CHECK (stage IN ('open','read','write','done','failed')), facts jsonb, report jsonb, by_model boolean NOT NULL DEFAULT false, error text,
  thread_id bigint REFERENCES threads ON DELETE SET NULL, promised_by timestamptz NOT NULL, back text, mailed_at timestamptz, mail_id text, done_at timestamptz);
CREATE UNIQUE INDEX IF NOT EXISTS site_reviews_key ON site_reviews (key) WHERE key IS NOT NULL;
CREATE INDEX IF NOT EXISTS site_reviews_thread ON site_reviews (thread_id);
`;
