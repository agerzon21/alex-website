/**
 * Part of SCHEMA in schema.ts, for signed.ts. Kept free of imports, because the database needs it before anything else is loaded.
 * signed_copies: the record of one accepted proposal for Gerz.dev LLC, written once and never changed or deleted.
 * `record` is the exact text that was fingerprinted (canonical JSON), `fingerprint` its SHA-256. The database checks that they match before it keeps a row.
 * No reference to proposals or people, like acceptances: deleting a client for good leaves the proof of what was agreed.
 */
export const SIGNED = `
CREATE TABLE IF NOT EXISTS signed_copies (
  proposal_id bigint PRIMARY KEY, person_id bigint NOT NULL, record text NOT NULL, fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  made_later boolean NOT NULL /* made from the stored record afterwards, not at the moment of the yes */, created_at timestamptz NOT NULL DEFAULT now());
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'signed_copies_fixed') THEN
    CREATE OR REPLACE FUNCTION signed_copies_fixed() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN IF TG_OP = ''INSERT'' THEN IF NEW.fingerprint IS DISTINCT FROM encode(sha256(convert_to(NEW.record, ''UTF8'')), ''hex'') THEN RAISE EXCEPTION ''The fingerprint does not fit the record.''; END IF; RETURN NEW; END IF; RAISE EXCEPTION ''A signed copy can never be changed.''; END';
    CREATE TRIGGER signed_copies_fixed BEFORE INSERT OR UPDATE OR DELETE ON signed_copies FOR EACH ROW EXECUTE FUNCTION signed_copies_fixed();
    CREATE TRIGGER signed_copies_kept BEFORE TRUNCATE ON signed_copies FOR EACH STATEMENT EXECUTE FUNCTION signed_copies_fixed();
  END IF;
END $$;
`;
