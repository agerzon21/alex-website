/** Part of SCHEMA in schema.ts, for inputdocs.ts (clients read "Check-in"). Kept free of imports, because the database needs it before anything else is loaded. Only ever added to. */
export const INPUT_DOCS = `
CREATE TABLE IF NOT EXISTS input_docs (
  id bigserial PRIMARY KEY, project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, parent_id bigint REFERENCES input_docs ON DELETE SET NULL, version int NOT NULL DEFAULT 1,
  title text NOT NULL, body jsonb NOT NULL, status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','open','done')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), emailed_at timestamptz, reminded_at timestamptz, opened_at timestamptz, sent_at timestamptz,
  seen_at timestamptz /* Alex read the answers: Today stops asking */);
CREATE INDEX IF NOT EXISTS input_docs_project ON input_docs (project_id);
CREATE TABLE IF NOT EXISTS input_doc_images (id bigserial PRIMARY KEY, doc_id bigint NOT NULL REFERENCES input_docs ON DELETE CASCADE, name text NOT NULL, type text NOT NULL, data bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (doc_id, name));
CREATE TABLE IF NOT EXISTS input_answers ( /* Every answer is a new row, never changed: the newest per question counts, and who and when stay. */
  id bigserial PRIMARY KEY, doc_id bigint NOT NULL REFERENCES input_docs ON DELETE CASCADE, question text NOT NULL, value jsonb NOT NULL, person_id bigint, "by" text NOT NULL DEFAULT 'client', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS input_answers_doc ON input_answers (doc_id, question, id);
CREATE TABLE IF NOT EXISTS input_sends ( /* What was sent, as it was at Send, with the questions as they were. */
  id bigserial PRIMARY KEY, doc_id bigint NOT NULL REFERENCES input_docs ON DELETE CASCADE, person_id bigint, name text, email text, answers jsonb NOT NULL, body jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS input_sends_doc ON input_sends (doc_id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'input_sends_fixed') THEN
    CREATE OR REPLACE FUNCTION input_sends_fixed() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''Sent answers can never be changed. Make a new version.''; END';
    CREATE TRIGGER input_sends_fixed BEFORE UPDATE ON input_sends FOR EACH ROW EXECUTE FUNCTION input_sends_fixed();
    CREATE TRIGGER input_answers_fixed BEFORE UPDATE ON input_answers FOR EACH ROW EXECUTE FUNCTION input_sends_fixed();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'input_answers_open') THEN
    CREATE OR REPLACE FUNCTION input_answers_open() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN IF (SELECT status FROM input_docs WHERE id = NEW.doc_id) = ''done'' THEN RAISE EXCEPTION ''These answers were sent. Make a new version.''; END IF; RETURN NEW; END';
    CREATE TRIGGER input_answers_open BEFORE INSERT ON input_answers FOR EACH ROW EXECUTE FUNCTION input_answers_open();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'input_doc_images_kept') THEN
    CREATE OR REPLACE FUNCTION input_doc_images_kept() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN IF (SELECT status FROM input_docs WHERE id = NEW.doc_id) = ''done'' THEN RAISE EXCEPTION ''The pictures of a sent document can never be changed. Make a new version.''; END IF; RETURN NEW; END';
    CREATE TRIGGER input_doc_images_kept BEFORE INSERT OR UPDATE ON input_doc_images FOR EACH ROW EXECUTE FUNCTION input_doc_images_kept();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'input_docs_kept') THEN
    CREATE OR REPLACE FUNCTION input_docs_kept() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN IF OLD.status = ''done'' AND (NEW.status <> ''done'' OR NEW.body IS DISTINCT FROM OLD.body OR NEW.title IS DISTINCT FROM OLD.title OR NEW.project_id <> OLD.project_id OR NEW.sent_at IS DISTINCT FROM OLD.sent_at) THEN RAISE EXCEPTION ''A sent document can never be changed. Make a new version.''; END IF; RETURN NEW; END';
    CREATE TRIGGER input_docs_kept BEFORE UPDATE ON input_docs FOR EACH ROW EXECUTE FUNCTION input_docs_kept();
  END IF;
END $$;
`;
