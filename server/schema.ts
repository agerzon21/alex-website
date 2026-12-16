/** Safe to run on every start. */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS login_codes (id bigserial PRIMARY KEY, hash text NOT NULL, attempts int NOT NULL DEFAULT 0, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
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
CREATE TABLE IF NOT EXISTS ads_days (day date NOT NULL, campaign text NOT NULL, clicks int NOT NULL, views int NOT NULL, cents int NOT NULL, PRIMARY KEY (day, campaign));
CREATE TABLE IF NOT EXISTS ads_words (day date NOT NULL, campaign text NOT NULL, words text NOT NULL, clicks int NOT NULL, cents int NOT NULL, PRIMARY KEY (day, campaign, words));
CREATE TABLE IF NOT EXISTS ai_use (id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), what text NOT NULL, cents real NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value jsonb NOT NULL);
`;
