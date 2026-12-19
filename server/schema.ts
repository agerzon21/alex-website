import { MEMORY } from './memory-tables.js';
import { SAMPLES } from './samples-tables.js';
import { TAUGHT } from './taught-tables.js';
import { WORKER } from './worker-tables.js';
import { AGREEMENT_SCHEMA, STRIPE_SCHEMA } from './pay-tables.js';
import { CARE } from './care-tables.js';
import { STATS } from './stats-tables.js';
import { WATCH } from './watch-tables.js';
import { WHATSAPP } from './whatsapp-tables.js';
import { REACH } from './reach-tables.js';
import { LINE } from './line-tables.js';
import { LEADFORM } from './leadform-tables.js';
import { ADS } from './ads-tables.js';
import { MIND } from './mind-tables.js';
import { PUSH } from './push-tables.js';
import { CLIENT_PUSH } from './client-push-tables.js';
import { ACCESS } from './access-tables.js';
import { ASIDE } from './aside-tables.js';
import { MATE } from './mate-tables.js';
import { REVIEWS } from './review-tables.js';
import { ESTIMATES } from './estimate-tables.js';
import { REVIEWS as CLIENT_REVIEWS } from './reviews-tables.js';
import { DEADLINE_TABLES } from './deadlines-tables.js';
import { SIGNED } from './signed-tables.js';
import { SEARCH } from './search-tables.js';
import { BUDGET } from './adbudget-tables.js';
import { CLOCK } from './clock-tables.js';
import { AGENT_KEYS } from './agentkeys-tables.js';
import { BOOKING } from './booking-tables.js';
import { PROVIDER_TABLES } from './providers-tables.js';
import { SECRETBOX } from './secretbox-tables.js';
import { INPUT_DOCS } from './inputdocs-tables.js';

/** Safe to run on every start. */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS sign_codes (id bigserial PRIMARY KEY, side text NOT NULL, subject text NOT NULL, browser text NOT NULL, hash text NOT NULL, device boolean NOT NULL DEFAULT false, attempts int NOT NULL DEFAULT 0, expires_at timestamptz NOT NULL);
CREATE INDEX IF NOT EXISTS sign_codes_browser ON sign_codes (side, subject, browser);
CREATE TABLE IF NOT EXISTS devices (token_hash text NOT NULL, side text NOT NULL, subject text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, PRIMARY KEY (token_hash, side, subject));
CREATE TABLE IF NOT EXISTS sessions (token_hash text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS throttle (key text PRIMARY KEY, count int NOT NULL, reset_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS people (
  id bigserial PRIMARY KEY, email text NOT NULL UNIQUE, name text, stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new','talking','quoted','won','lost')),
  one_time int NOT NULL DEFAULT 0, monthly int NOT NULL DEFAULT 0, note text NOT NULL DEFAULT '', visit_id text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS threads (
  id bigserial PRIMARY KEY, person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, subject text NOT NULL DEFAULT '', channel text NOT NULL DEFAULT 'email',
  folder text NOT NULL DEFAULT 'inbox' CHECK (folder IN ('inbox','done','junk')), unread boolean NOT NULL DEFAULT true, last_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS messages (
  id bigserial PRIMARY KEY, thread_id bigint NOT NULL REFERENCES threads ON DELETE CASCADE, direction text NOT NULL CHECK (direction IN ('in','out')),
  from_name text, from_email text, to_email text, subject text NOT NULL DEFAULT '', body text NOT NULL DEFAULT '', html text, headers jsonb NOT NULL DEFAULT '{}',
  message_id text UNIQUE, in_reply_to text, status text NOT NULL DEFAULT 'received', error text, delivery_id text, warning text, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS messages_thread ON messages (thread_id, created_at);
CREATE INDEX IF NOT EXISTS messages_key ON messages ((headers->>'key')) WHERE headers ? 'key';
CREATE INDEX IF NOT EXISTS messages_search ON messages USING gin (to_tsvector('english', body));
CREATE TABLE IF NOT EXISTS attachments (id bigserial PRIMARY KEY, message_id bigint NOT NULL REFERENCES messages ON DELETE CASCADE, name text NOT NULL, type text NOT NULL, size int NOT NULL, cid text, data bytea);
CREATE TABLE IF NOT EXISTS knowledge (
  id bigserial PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('fact','rule','style')), text text NOT NULL, status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','proposed','off')),
  learned boolean NOT NULL DEFAULT false, evidence text, thread_id bigint, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS drafts (
  id bigserial PRIMARY KEY, thread_id bigint NOT NULL REFERENCES threads ON DELETE CASCADE, text text NOT NULL, final text, ask text, used jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','sent','dropped')), kept real, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS visitors (id text PRIMARY KEY, first_seen timestamptz NOT NULL DEFAULT now(), source text, campaign text);
CREATE TABLE IF NOT EXISTS visits (
  id text PRIMARY KEY, visitor_id text, came_back boolean NOT NULL DEFAULT false, started_at timestamptz NOT NULL DEFAULT now(), last_at timestamptz NOT NULL DEFAULT now(),
  landing text, source text NOT NULL DEFAULT 'Direct', medium text, campaign text, term text, ad boolean NOT NULL DEFAULT false, device text, country text,
  seconds int NOT NULL DEFAULT 0, seen text[] NOT NULL DEFAULT '{}', projects text[] NOT NULL DEFAULT '{}', last_section text, form_started boolean NOT NULL DEFAULT false, lead boolean NOT NULL DEFAULT false);
CREATE INDEX IF NOT EXISTS visits_day ON visits (started_at);
ALTER TABLE people ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE people ADD COLUMN IF NOT EXISTS won_at timestamptz;
ALTER TABLE people ADD COLUMN IF NOT EXISTS ended_at timestamptz;
CREATE TABLE IF NOT EXISTS money (
  id bigserial PRIMARY KEY, kind text NOT NULL CHECK (kind IN ('in','out')), label text NOT NULL, cents int NOT NULL CHECK (cents >= 0),
  repeats text NOT NULL DEFAULT 'once' CHECK (repeats IN ('once','month','year')), starts date NOT NULL DEFAULT current_date, ends date, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE money ADD COLUMN IF NOT EXISTS service text;
ALTER TABLE money ADD COLUMN IF NOT EXISTS vendor text;
ALTER TABLE money ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE money ADD COLUMN IF NOT EXISTS share_percent smallint NOT NULL DEFAULT 100;
ALTER TABLE money ADD COLUMN IF NOT EXISTS shared_with text;
ALTER TABLE money ADD COLUMN IF NOT EXISTS flag text NOT NULL DEFAULT 'typed';
ALTER TABLE money ADD COLUMN IF NOT EXISTS provider text;
ALTER TABLE money ADD COLUMN IF NOT EXISTS synced_at timestamptz;
ALTER TABLE money ADD COLUMN IF NOT EXISTS sync_note text;
ALTER TABLE money ADD COLUMN IF NOT EXISTS first_cents int CHECK (first_cents >= 0);
ALTER TABLE money ADD COLUMN IF NOT EXISTS note text;
CREATE TABLE IF NOT EXISTS ads_days (day date NOT NULL, campaign text NOT NULL, clicks int NOT NULL, views int NOT NULL, cents int NOT NULL, PRIMARY KEY (day, campaign));
CREATE TABLE IF NOT EXISTS ads_words (day date NOT NULL, campaign text NOT NULL, words text NOT NULL, clicks int NOT NULL, cents int NOT NULL, PRIMARY KEY (day, campaign, words));
CREATE TABLE IF NOT EXISTS ai_use (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), what text NOT NULL, cents real NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value jsonb NOT NULL);
ALTER TABLE threads ADD COLUMN IF NOT EXISTS brief jsonb;
ALTER TABLE people ADD COLUMN IF NOT EXISTS company text;
ALTER TABLE people ADD COLUMN IF NOT EXISTS invited_at timestamptz;
ALTER TABLE people ADD COLUMN IF NOT EXISTS portal_seen timestamptz;
ALTER TABLE people ADD COLUMN IF NOT EXISTS by_hand boolean NOT NULL DEFAULT false;
ALTER TABLE people ADD COLUMN IF NOT EXISTS access_ended_at timestamptz;
ALTER TABLE people ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false /* a test client Alex made to walk the client side: left out of Money, the Clients counts, reports, conversion uploads and booking counts; emails and the portal work as for anybody */;
CREATE INDEX IF NOT EXISTS threads_person ON threads (person_id);
CREATE TABLE IF NOT EXISTS facts (
  person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, key text NOT NULL, value text NOT NULL, "by" text NOT NULL DEFAULT 'me' CHECK ("by" IN ('client','me','assistant')),
  updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (person_id, key));
CREATE TABLE IF NOT EXISTS projects (
  id bigserial PRIMARY KEY, person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, name text NOT NULL, kind text NOT NULL DEFAULT 'website' CHECK (kind IN ('website','business','app','other')),
  phase text NOT NULL DEFAULT 'planning' CHECK (phase IN ('planning','design','building','review','live','paused','ended')), summary text NOT NULL DEFAULT '', url text, admin_url text, preview_url text, repo text,
  start_on date, due_on date, live_on date, one_time int NOT NULL DEFAULT 0, monthly int NOT NULL DEFAULT 0, care boolean NOT NULL DEFAULT false, private_note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS projects_person ON projects (person_id);
CREATE TABLE IF NOT EXISTS steps (
  id bigserial PRIMARY KEY, project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, title text NOT NULL, detail text NOT NULL DEFAULT '', who text NOT NULL DEFAULT 'me' CHECK (who IN ('me','client')),
  due_on date, done_at timestamptz, sort int NOT NULL DEFAULT 0, visible boolean NOT NULL DEFAULT true);
CREATE INDEX IF NOT EXISTS steps_project ON steps (project_id);
CREATE TABLE IF NOT EXISTS project_files (
  id bigserial PRIMARY KEY, project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, name text NOT NULL, type text NOT NULL, size int NOT NULL, "by" text NOT NULL CHECK ("by" IN ('me','client')),
  data bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS project_files_project ON project_files (project_id);
ALTER TABLE project_files ADD COLUMN IF NOT EXISTS step_id bigint;
ALTER TABLE project_files ADD COLUMN IF NOT EXISTS key text /* the browser's own name for one upload, so the same file sent twice is kept once */;
CREATE UNIQUE INDEX IF NOT EXISTS project_files_key ON project_files (project_id, key) WHERE key IS NOT NULL;
CREATE TABLE IF NOT EXISTS file_parts (
  project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, key text NOT NULL, n int NOT NULL, data bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (project_id, key, n));
CREATE TABLE IF NOT EXISTS deliverables (
  id bigserial PRIMARY KEY, project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, title text NOT NULL, note text NOT NULL DEFAULT '', kind text NOT NULL DEFAULT 'link' CHECK (kind IN ('link','file','guide')),
  url text, file_id bigint REFERENCES project_files ON DELETE SET NULL, status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ready','accepted','changes')), answer text, answered_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS deliverables_project ON deliverables (project_id);
CREATE TABLE IF NOT EXISTS proposals (
  id bigserial PRIMARY KEY, person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, project_id bigint REFERENCES projects ON DELETE SET NULL, title text NOT NULL, intro text NOT NULL DEFAULT '', items jsonb NOT NULL DEFAULT '[]',
  one_time int NOT NULL DEFAULT 0, monthly int NOT NULL DEFAULT 0, deposit int NOT NULL DEFAULT 0, credit_line boolean NOT NULL DEFAULT true, weeks int, valid_until date,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','declined')), sent_at timestamptz, seen_at timestamptz, answered_at timestamptz, accepted_name text, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS proposals_person ON proposals (person_id);
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS needs jsonb NOT NULL DEFAULT '[]';
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS steps jsonb NOT NULL DEFAULT '[]';
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS without jsonb NOT NULL DEFAULT '[]';
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS after text NOT NULL DEFAULT '';
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS line_free boolean NOT NULL DEFAULT false /* src/shared/parts.ts monthly: the gerz.dev line is left out at no charge, so all of monthly is care (Alex #182, for NeptoLab) */;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS line_at timestamptz;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS paid_with bigint REFERENCES proposals ON DELETE SET NULL /* one proposal for several projects (src/shared/groups.ts): the proposal that pays for this one; its payments are on the first project */;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS offer_group text /* the group of that proposal this project was made from */;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS app_name text NOT NULL DEFAULT '' /* the app's own name in the stores, for the invite steps (access.ts); empty: from the project's name */;
CREATE INDEX IF NOT EXISTS projects_paid_with ON projects (paid_with) WHERE paid_with IS NOT NULL;
CREATE TABLE IF NOT EXISTS acceptances (proposal_id bigint PRIMARY KEY, person_id bigint NOT NULL, email text NOT NULL, name text NOT NULL, at timestamptz NOT NULL DEFAULT now(), copy jsonb NOT NULL);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'acceptances_fixed') THEN
    CREATE OR REPLACE FUNCTION acceptances_fixed() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''An acceptance can never be changed.''; END';
    CREATE TRIGGER acceptances_fixed BEFORE UPDATE OR DELETE ON acceptances FOR EACH ROW EXECUTE FUNCTION acceptances_fixed();
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS requests (
  id bigserial PRIMARY KEY, project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, title text NOT NULL, body text NOT NULL DEFAULT '', "by" text NOT NULL DEFAULT 'client' CHECK ("by" IN ('me','client')),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','working','ready','live','answered','declined')), level text CHECK (level IN ('simple','alex','flagged')), reason text, plan text, changes text, preview_url text,
  approved_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), done_at timestamptz);
CREATE INDEX IF NOT EXISTS requests_project ON requests (project_id);
ALTER TABLE requests ADD COLUMN IF NOT EXISTS commit text;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS approved_commit text;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS message_id bigint REFERENCES messages ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS requests_message ON requests (message_id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'requests_new_preview') THEN
    CREATE OR REPLACE FUNCTION requests_new_preview() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN IF NEW.commit IS DISTINCT FROM OLD.commit OR NEW.preview_url IS DISTINCT FROM OLD.preview_url THEN NEW.approved_at := NULL; NEW.approved_commit := NULL; END IF; RETURN NEW; END';
    CREATE TRIGGER requests_new_preview BEFORE UPDATE ON requests FOR EACH ROW EXECUTE FUNCTION requests_new_preview();
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS request_notes (
  id bigserial PRIMARY KEY, request_id bigint NOT NULL REFERENCES requests ON DELETE CASCADE, who text NOT NULL CHECK (who IN ('client','me','agent','system')), text text NOT NULL, visible boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS request_notes_request ON request_notes (request_id);
ALTER TABLE requests ADD COLUMN IF NOT EXISTS key text /* the browser's own name for one try, so the same thing sent twice is kept once */;
ALTER TABLE request_notes ADD COLUMN IF NOT EXISTS key text;
ALTER TABLE request_notes ADD COLUMN IF NOT EXISTS draft boolean NOT NULL DEFAULT false /* the loop with Claude Code (server/loop.ts): an update made from a handoff waits here until Alex shows it, then the client answers it */;
ALTER TABLE request_notes ADD COLUMN IF NOT EXISTS is_update boolean NOT NULL DEFAULT false;
ALTER TABLE request_notes ADD COLUMN IF NOT EXISTS url text;
ALTER TABLE request_notes ADD COLUMN IF NOT EXISTS answer text CHECK (answer IN ('good','change'));
ALTER TABLE request_notes ADD COLUMN IF NOT EXISTS answered_at timestamptz;
ALTER TABLE request_notes ADD COLUMN IF NOT EXISTS answer_request bigint REFERENCES requests ON DELETE SET NULL;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS follows bigint REFERENCES requests ON DELETE SET NULL;
CREATE TABLE IF NOT EXISTS events (
  id bigserial PRIMARY KEY, person_id bigint REFERENCES people ON DELETE CASCADE, project_id bigint REFERENCES projects ON DELETE CASCADE, kind text NOT NULL DEFAULT 'call' CHECK (kind IN ('call','due','launch','other')), title text NOT NULL,
  starts_at timestamptz NOT NULL, ends_at timestamptz, all_day boolean NOT NULL DEFAULT false, link text, note text NOT NULL DEFAULT '', visible boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS events_start ON events (starts_at);
ALTER TABLE events ADD COLUMN IF NOT EXISTS outcome text;
CREATE TABLE IF NOT EXISTS payments (
  id bigserial PRIMARY KEY, project_id bigint NOT NULL REFERENCES projects ON DELETE CASCADE, label text NOT NULL, amount int NOT NULL CHECK (amount >= 0), due_on date, paid_on date, method text, monthly boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS payments_project ON payments (project_id);
ALTER TABLE people ADD COLUMN IF NOT EXISTS read_message bigint NOT NULL DEFAULT 0 /* the last message this client has read in the portal, on whatever device */;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS read_note bigint NOT NULL DEFAULT 0 /* the same for the notes of a request */;
CREATE TABLE IF NOT EXISTS portal_sessions (token_hash text PRIMARY KEY, person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL);
ALTER TABLE threads ADD COLUMN IF NOT EXISTS kind text CHECK (kind IN ('inbox','spam','personal','accounts','other')) /* server/sort.ts: in Unrelated (folder 'junk') which kind, NULL there is spam; in the inbox 'inbox' means looked at, it stays */;
ALTER TABLE threads ADD COLUMN IF NOT EXISTS moved_by text DEFAULT 'before' CHECK (moved_by IN ('alex','assistant','before')) /* server/sort.ts: who last moved it between the folders. Every thread that was there before is 'before', because Alex may have moved it by hand; new ones start empty */;
ALTER TABLE threads ALTER COLUMN moved_by DROP DEFAULT;
ALTER TABLE threads ADD COLUMN IF NOT EXISTS moved_at timestamptz /* server/sort.ts: when the assistant moved it, for Today's line "The assistant moved N to Spam" */;
${MEMORY}${SAMPLES}${TAUGHT}${STRIPE_SCHEMA}${AGREEMENT_SCHEMA}${WORKER}${CARE}${STATS}${WATCH}${WHATSAPP}${REACH}${LINE}${LEADFORM}${ADS}${MIND}${PUSH}${CLIENT_PUSH}${ACCESS}${ASIDE}${REVIEWS}${ESTIMATES}${CLIENT_REVIEWS}${DEADLINE_TABLES}${SIGNED}${SEARCH}${BUDGET}${MATE}${CLOCK}${AGENT_KEYS}${BOOKING}${PROVIDER_TABLES}${SECRETBOX}${INPUT_DOCS}`;
