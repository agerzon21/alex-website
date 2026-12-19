/** Parts of SCHEMA in schema.ts, for card payments (stripe.ts) and the agreement (agreement.ts). Kept free of imports, because the database needs it before anything else is loaded. */
/**
 * Two prices (src/shared/pay.ts): proposals.card_pricing defaults to one price, so nothing that exists changes; only the code that shows the card price writes 'dual'.
 * payments.dual is copied from the proposal at acceptance; payments.card_cents is what a card really paid, beside the price we keep (amount and tax_cents), and card_tax_cents the sales tax in it.
 * people.pay_soon: their payments open soon, and nothing can be paid by card until Alex opens them. pay_opened_at: when Alex last opened them (a due date starts counting then, platform.ts `opened`).
 *   pay_open_told_at: when the client got the email "You can pay now", which the proposal promised. Only one ever goes out.
 *   pay_soon_at: when the hold that runs now (or ran last) began. Opening moves the due dates that fell inside it, so nobody is late at once for days they couldn't pay (platform.ts `opened`).
 *   Empty for a hold from before December 19, 2026: then whatever is due since the person came in moves to a week after opening.
 * payments.open_days: a payment that would have got a due date while payments were closed is due this many days after they open, and gets its date then (platform.ts `opened`). Nobody is late for what they couldn't pay.
 * payments.card_fee_cents: what Stripe kept of a card payment, as its balance transaction says. Empty for older payments and when Stripe didn't say; then the Money page works it out (costs.ts).
 * checkouts.later: the lenders its page offered besides the card, such as 'affirm,klarna' (src/shared/pay.ts `laterFor`), so a page made before Alex switched them on or off is never shown again.
 * payments.failed_by: Affirm or Klarna, when the last no came from that lender and not from a card; empty otherwise (stripe.ts `declined`).
 * checkouts.delayed_at: Stripe said the page was finished but its money is still on its way (payment_status 'unpaid'); the end comes as async_payment_succeeded or _failed.
 * dispute_fees: what Stripe charged for a dispute (positive) or gave back after one was won (negative), one row per balance transaction of the dispute, on the day Stripe made it (stripe.ts).
 */
export const STRIPE_SCHEMA = `
ALTER TABLE payments ADD COLUMN IF NOT EXISTS link uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE payments ADD COLUMN IF NOT EXISTS stripe_pi text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS stripe_invoice text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS stripe_plan text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS refund_seen timestamptz;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS dispute_seen timestamptz;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS refunded_cents int NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS dispute text CHECK (dispute IN ('open','lost'));
ALTER TABLE payments ADD COLUMN IF NOT EXISTS failed_at timestamptz;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS paid_at timestamptz;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS tax_cents int NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS tax_rate numeric NOT NULL DEFAULT 0;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'payments_paid_at') THEN
    CREATE OR REPLACE FUNCTION payments_paid_at() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN IF NEW.paid_on IS NULL THEN NEW.paid_at := NULL; ELSIF TG_OP = ''INSERT'' THEN NEW.paid_at := COALESCE(NEW.paid_at, now()); ELSIF OLD.paid_on IS NULL THEN NEW.paid_at := now(); END IF; RETURN NEW; END';
    CREATE TRIGGER payments_paid_at BEFORE INSERT OR UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION payments_paid_at();
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS payments_link ON payments (link);
CREATE UNIQUE INDEX IF NOT EXISTS payments_invoice ON payments (stripe_invoice);
CREATE INDEX IF NOT EXISTS payments_pi ON payments (stripe_pi);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS self_at timestamptz;
CREATE TABLE IF NOT EXISTS stripe_customers (person_id bigint NOT NULL REFERENCES people ON DELETE CASCADE, live boolean NOT NULL, id text NOT NULL UNIQUE, email text NOT NULL, PRIMARY KEY (person_id, live));
CREATE TABLE IF NOT EXISTS checkouts (
  id text PRIMARY KEY, target text NOT NULL, what text NOT NULL CHECK (what IN ('pay','care','line')), payment_id bigint REFERENCES payments ON DELETE SET NULL, project_id bigint REFERENCES projects ON DELETE SET NULL,
  cents int NOT NULL, url text NOT NULL, via text NOT NULL, status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','closed','odd')), pi text, waiting_since timestamptz, warned_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE checkouts ADD COLUMN IF NOT EXISTS first_on date;
ALTER TABLE checkouts ADD COLUMN IF NOT EXISTS later text NOT NULL DEFAULT '';
ALTER TABLE checkouts ADD COLUMN IF NOT EXISTS delayed_at timestamptz;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS failed_by text CHECK (failed_by IN ('Affirm','Klarna'));
CREATE UNIQUE INDEX IF NOT EXISTS checkouts_open ON checkouts (target) WHERE status = 'open';
CREATE TABLE IF NOT EXISTS plans (
  id text PRIMARY KEY, project_id bigint REFERENCES projects ON DELETE SET NULL, what text NOT NULL CHECK (what IN ('care','line')), cents int NOT NULL, status text NOT NULL,
  renews_at timestamptz, ends_at timestamptz, ended_at timestamptz, failed_at timestamptz, was text, was_ending timestamptz, seen_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS plans_project ON plans (project_id);
ALTER TABLE plans ADD COLUMN IF NOT EXISTS tax_cents int NOT NULL DEFAULT 0;
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS tax jsonb;
ALTER TABLE people ADD COLUMN IF NOT EXISTS tax_rate numeric;
ALTER TABLE people ADD COLUMN IF NOT EXISTS tax_why text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS stripe_events (id text PRIMARY KEY, type text NOT NULL, at timestamptz NOT NULL DEFAULT now());
ALTER TABLE proposals ADD COLUMN IF NOT EXISTS card_pricing text NOT NULL DEFAULT 'single' CHECK (card_pricing IN ('single','dual'));
ALTER TABLE payments ADD COLUMN IF NOT EXISTS dual boolean NOT NULL DEFAULT false;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS card_cents int;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS card_tax_cents int;
ALTER TABLE people ADD COLUMN IF NOT EXISTS pay_soon boolean NOT NULL DEFAULT false;
ALTER TABLE people ADD COLUMN IF NOT EXISTS pay_opened_at timestamptz;
ALTER TABLE people ADD COLUMN IF NOT EXISTS pay_open_told_at timestamptz;
ALTER TABLE people ADD COLUMN IF NOT EXISTS pay_soon_at timestamptz;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS open_days int CHECK (open_days BETWEEN 0 AND 365);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS card_fee_cents int CHECK (card_fee_cents >= 0);
CREATE TABLE IF NOT EXISTS dispute_fees (id text PRIMARY KEY, payment_id bigint REFERENCES payments ON DELETE SET NULL, dispute text NOT NULL, cents int NOT NULL, day date NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS dispute_fees_day ON dispute_fees (day);
`;
export const AGREEMENT_SCHEMA = `
CREATE TABLE IF NOT EXISTS agreements (id int PRIMARY KEY, text text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'agreements_fixed') THEN
    CREATE OR REPLACE FUNCTION agreements_fixed() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''A published agreement can never be changed.''; END';
    CREATE TRIGGER agreements_fixed BEFORE UPDATE OR DELETE ON agreements FOR EACH ROW EXECUTE FUNCTION agreements_fixed();
  END IF;
END $$;
${CARE_TERMS_SCHEMA()}`;
/**
 * The Care terms (careterms.ts): care_terms are kept like agreements, one frozen text per version. care_consents is every yes to them, frozen like acceptances:
 * who, when (the server's clock), which version, the words as they were filled in and shown, the checkbox, and the plan at that moment. No IP address and no browser,
 * like an acceptance. `name`: the typed name, only for yearly (not sold yet). No foreign keys, so deleting a person or a project never touches a record that must stay.
 * Both refuse UPDATE, DELETE and TRUNCATE, like signed_copies (signed-tables.ts).
 * care_notices: what the client was sent about their care (started, ending), kept as evidence for a dispute.
 */
function CARE_TERMS_SCHEMA() { return `
CREATE TABLE IF NOT EXISTS care_terms (id int PRIMARY KEY, text text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS care_consents (id bigserial PRIMARY KEY, person_id bigint NOT NULL, project_id bigint NOT NULL, terms_id int NOT NULL, via text NOT NULL CHECK (via IN ('portal','proposal')), email text NOT NULL, name text, at timestamptz NOT NULL DEFAULT now(), copy jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS care_consents_person ON care_consents (person_id, at DESC);
CREATE INDEX IF NOT EXISTS care_consents_project ON care_consents (project_id, at DESC);
CREATE TABLE IF NOT EXISTS care_notices (id bigserial PRIMARY KEY, project_id bigint, kind text NOT NULL, email text NOT NULL, subject text NOT NULL, text text NOT NULL, sent boolean NOT NULL, at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS care_notices_project ON care_notices (project_id, at DESC);
ALTER TABLE plans ADD COLUMN IF NOT EXISTS every text NOT NULL DEFAULT 'month' CHECK (every IN ('month','year'));
ALTER TABLE plans ADD COLUMN IF NOT EXISTS promo_on date /* half price (src/shared/careflow.ts): the day its coupon went on this subscription; null: none (yet). Once per yes. */;
ALTER TABLE plans ADD COLUMN IF NOT EXISTS promo_ends date /* the first charge at the full price again */;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS care_months int CHECK (care_months BETWEEN 1 AND 12) /* care paid in advance for so many months (a prepaid promotion) */;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS care_for date /* the yes it belongs to (projects.care_since): one such payment for each */;
CREATE UNIQUE INDEX IF NOT EXISTS payments_care_for ON payments (project_id, care_for) WHERE care_for IS NOT NULL;
DO $$ BEGIN
  -- A yes can also come with a proposal that includes a plan (src/shared/careflow.ts): 'proposal'.
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'care_consents_via_check' AND pg_get_constraintdef(oid) NOT LIKE '%proposal%') THEN
    ALTER TABLE care_consents DROP CONSTRAINT care_consents_via_check;
    ALTER TABLE care_consents ADD CONSTRAINT care_consents_via_check CHECK (via IN ('portal','proposal'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'care_terms_fixed') THEN
    CREATE OR REPLACE FUNCTION care_terms_fixed() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''Published Care terms can never be changed.''; END';
    CREATE TRIGGER care_terms_fixed BEFORE UPDATE OR DELETE ON care_terms FOR EACH ROW EXECUTE FUNCTION care_terms_fixed();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'care_terms_kept') THEN
    CREATE TRIGGER care_terms_kept BEFORE TRUNCATE ON care_terms FOR EACH STATEMENT EXECUTE FUNCTION care_terms_fixed();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'care_consents_fixed') THEN
    CREATE OR REPLACE FUNCTION care_consents_fixed() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''A yes to the Care terms can never be changed.''; END';
    CREATE TRIGGER care_consents_fixed BEFORE UPDATE OR DELETE ON care_consents FOR EACH ROW EXECUTE FUNCTION care_consents_fixed();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'care_consents_kept') THEN
    CREATE TRIGGER care_consents_kept BEFORE TRUNCATE ON care_consents FOR EACH STATEMENT EXECUTE FUNCTION care_consents_fixed();
  END IF;
END $$;
`; }
