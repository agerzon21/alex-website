/** Google Ads' own words for a campaign, in plain ones: for the Ads part of "Where clients come from", for Visitors and for Today. */
const num = (n: number) => n.toLocaleString('en-US'), many = (n: number, one: string, more = `${one}s`) => `${num(n)} ${n === 1 ? one : more}`;
export const and = (l: string[]) => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export const KIND: Record<string, string> = { SEARCH: 'Search', PERFORMANCE_MAX: 'Performance Max', DISPLAY: 'Display', VIDEO: 'Video', DEMAND_GEN: 'Demand Gen', SHOPPING: 'Shopping' };
export const STATE: Record<string, string> = { ELIGIBLE: 'Running', LIMITED: 'Running, limited', LEARNING: 'Learning', PAUSED: 'Paused', ENDED: 'Ended', PENDING: 'Not started yet', NOT_ELIGIBLE: 'Not running', MISCONFIGURED: 'Needs a fix', REMOVED: 'Removed' };
const WHY: Record<string, string> = { BUDGET_CONSTRAINED: 'its budget runs out', BIDDING_STRATEGY_LEARNING: 'bidding is still learning', SEARCH_VOLUME_LIMITED: 'few people search for its words', HAS_ADS_DISAPPROVED: 'some ads are not approved', HAS_ADS_LIMITED_BY_POLICY: 'some ads are limited by a policy', BIDDING_STRATEGY_LIMITED: 'its bidding is limited', MOST_ADS_UNDER_REVIEW: 'most ads are still being reviewed',
  CAMPAIGN_PENDING: 'it hasn\'t started yet', CAMPAIGN_ENDED: 'it has ended', CAMPAIGN_PAUSED: 'it is paused', AD_GROUPS_PAUSED: 'its ad groups are paused', NO_ADS: 'it has no ads', HAS_ADS_UNDER_REVIEW: 'some ads are still being reviewed', NOT_ELIGIBLE: 'Google won\'t show it', BUDGET_CONSTRAINED_SHARED: 'its shared budget runs out', MISSING_LOCATION_TARGETING: 'it has no place to show in', ACCOUNT_SUSPENDED: 'the account is suspended', BILLING_PROBLEM: 'there is a problem with billing', UNDER_REVIEW: 'it is being reviewed' };
export const why = (r: string) => WHY[r] ?? r.toLowerCase().replace(/_/g, ' ');

/** Why Google shows none of the ads, from what it says about the campaigns that are switched on: "most ads are still being reviewed". Empty when it says nothing. */
export function notShown(camps: { state: string | null; reasons: string[] }[]) {
  const reasons = [...new Set(camps.flatMap((c) => c.reasons))].filter((r) => r !== 'BIDDING_STRATEGY_LEARNING'), states = [...new Set(camps.map((c) => c.state).filter((s): s is string => !!s && s !== 'ELIGIBLE' && s !== 'LIMITED'))];
  return reasons.length ? and(reasons.map(why)) : states.length ? `Google says ${camps.length === 1 ? 'it is' : 'they are'} ${and(states.map((s) => (STATE[s] ?? s.toLowerCase()).toLowerCase()))}` : '';
}

/**
 * Google's count of one campaign beside what this site saw, in one sentence, when they differ. `checks` are Google's own visits that were left out (server/checks.ts).
 * "Google counted 0 clicks; the 23 visits were Google's own checks."
 */
export function differ(c: { clicks: number; visitors: number; checks: number }) {
  const { clicks, visitors, checks } = c, left = checks ? ` ${many(checks, 'visit')} ${checks === 1 ? 'was' : 'were'} Google's own check${checks === 1 ? '' : 's'}, left out.` : '';
  if (!visitors && checks && !clicks) return `Google counted 0 clicks; the ${checks === 1 ? 'visit was Google\'s own check' : `${num(checks)} visits were Google's own checks`}.`;
  if (clicks === visitors) return checks ? `Google counted ${many(clicks, 'click')}, and as many people came.${left}` : '';
  if (!clicks) return `Google counted no click yet, ${people(visitors)} came here. Its numbers come up to a few hours late.${left}`;
  if (clicks > visitors) return `Google counted ${many(clicks, 'click')}, ${num(visitors)} arrived here. A few always get lost on the way, and somebody who clicks twice is one person.${left}`;
  return `Google counted ${many(clicks, 'click')}, ${people(visitors)} came here: some came back later without a new click, and Google's numbers come up to a few hours late.${left}`;
}
const people = (n: number) => many(n, 'person', 'people');
