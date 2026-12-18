/** Part of SCHEMA in schema.ts, for reviews.ts. Kept free of imports, because the database needs it before anything else is loaded. */
export const REVIEWS = `
CREATE TABLE IF NOT EXISTS reviews (
  id bigserial PRIMARY KEY, project_id bigint NOT NULL UNIQUE REFERENCES projects ON DELETE CASCADE /* one review per project */, person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE,
  stars int NOT NULL CHECK (stars BETWEEN 1 AND 5), text text NOT NULL CHECK (length(text) BETWEEN 1 AND 1000), may_show boolean NOT NULL DEFAULT false /* their yes to showing it with their first name and business */,
  shown_name text NOT NULL DEFAULT '' /* the only name that can ever be public; Alex may change it */, status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','hidden')),
  key text /* the browser's own name for one try, so the same review sent twice is kept once */, created_at timestamptz NOT NULL DEFAULT now(), decided_at timestamptz);
CREATE INDEX IF NOT EXISTS reviews_shown ON reviews (status) WHERE status = 'approved';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'reviews_words_fixed') THEN
    CREATE OR REPLACE FUNCTION reviews_words_fixed() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN IF NEW.text IS DISTINCT FROM OLD.text OR NEW.stars IS DISTINCT FROM OLD.stars OR NEW.person_id IS DISTINCT FROM OLD.person_id OR NEW.project_id IS DISTINCT FROM OLD.project_id OR (NEW.may_show AND NOT OLD.may_show) THEN RAISE EXCEPTION ''A review keeps the words and the answer its client gave.''; END IF; RETURN NEW; END';
    CREATE TRIGGER reviews_words_fixed BEFORE UPDATE ON reviews FOR EACH ROW EXECUTE FUNCTION reviews_words_fixed();
  END IF;
END $$;
`;
