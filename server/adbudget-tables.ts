/**
 * Part of SCHEMA in schema.ts, for the ad budget on Costs (adbudget.ts). Kept free of imports. Only Alex's plan: nothing here changes an ad account.
 * ad_plans: each campaign's daily budget and its days, in New York. state: 'on' counts toward the plan; 'wait' (waiting for something, such as its first lead),
 * 'hold' (on hold) and 'later' are shown but plan nothing. sure false: "to confirm". Money in cents.
 * ad_offers: a network's free credit: spend `spend` from `spend_from` to `spend_by`, get `credit`. arrived: the day it showed in the account, from then on it pays for ads;
 * expires: its last day, or `lasts` days after it arrived. Microsoft's amount and last day are also kept in settings 'bing_credit' (bing.ts), which onepanel reads.
 */
export const BUDGET = `
CREATE TABLE IF NOT EXISTS ad_plans (id serial PRIMARY KEY, net text NOT NULL, campaign text NOT NULL, daily int NOT NULL CHECK (daily >= 0), starts date, ends date, state text NOT NULL DEFAULT 'on' CHECK (state IN ('on','wait','hold','later')), sure boolean NOT NULL DEFAULT true, note text NOT NULL DEFAULT '', at timestamptz NOT NULL DEFAULT now(), CHECK (ends IS NULL OR starts IS NULL OR ends >= starts));
CREATE TABLE IF NOT EXISTS ad_offers (id serial PRIMARY KEY, net text NOT NULL, name text NOT NULL DEFAULT '', spend int NOT NULL DEFAULT 0 CHECK (spend >= 0), spend_from date, spend_by date, credit int NOT NULL CHECK (credit > 0), arrived date, expires date, lasts int CHECK (lasts BETWEEN 1 AND 730), sure boolean NOT NULL DEFAULT true, note text NOT NULL DEFAULT '', at timestamptz NOT NULL DEFAULT now());
`;
