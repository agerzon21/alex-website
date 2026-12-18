/**
 * The script for Microsoft Advertising, as "Where clients come from" copies it (Channels.tsx). It sends what server/bing.ts takes, the way docs/ads-script.js does for Google.
 * Microsoft's scripts have no AdsApp.search, no Utilities, no MailApp and no memory between runs, and a campaign's numbers come only as one sum for a range of days:
 * so it asks for each of the last 14 days by itself (learn.microsoft.com/advertising/scripts/reference/campaignselector, stats, campaigntargeting).
 * The token is never in here: Alex pastes it in place of PASTE_TOKEN.
 */
export const BING_SCRIPT = `/**
 * gerz.dev: what Microsoft Ads cost, for the admin. Microsoft Advertising, Tools, Bulk actions, Scripts, Create script.
 * Paste all of this, put the value of ADS_TOKEN from Vercel in place of PASTE_TOKEN, Save, Preview once, then Create schedule: Daily.
 * Microsoft runs a script at most once a day. It sends the last 14 days of each campaign (impressions, clicks, cost, conversions) and each campaign's
 * status, delivery, budget and countries to www.gerz.dev. It changes nothing in the account.
 */
var TOKEN = 'PASTE_TOKEN';

function main() {
  var tz = AdsApp.currentAccount().getTimeZone(), days = [], camps = [], delivery = {};
  for (var back = 13; back >= 0; back--) {
    // Today may still be tomorrow for the account when its time zone has no name here: then today is left for the next run.
    try {
      var d = dayOf(back, tz), it = AdsApp.campaigns().forDateRange(d.short, d.short).get();
      while (it.hasNext()) {
        var c = it.next(), s = c.getStats();
        if (s.getImpressions() || s.getClicks() || s.getCost()) days.push({ day: d.iso, campaign: c.getName(), id: String(c.getId()), clicks: s.getClicks(), views: s.getImpressions(), cents: Math.round(s.getCost() * 100), conv: s.getConversions() });
      }
    } catch (e) { if (back > 0) throw e; Logger.log('Today not read: ' + e); }
  }
  // Why a campaign doesn't show: Microsoft only lets a script filter by it.
  ['ELIGIBLE', 'LIMITED_BY_BUDGET', 'CAMPAIGN_OUT_OF_BUDGET', 'CAMPAIGN_SUSPENDED', 'CAMPAIGN_PAUSED', 'HOLD'].forEach(function (k) {
    try { var it = AdsApp.campaigns().withCondition('DeliveryStatus = ' + k).get(); while (it.hasNext()) delivery[String(it.next().getId())] = k; } catch (e) { Logger.log('Delivery ' + k + ' not read: ' + e); }
  });
  var all = AdsApp.campaigns().get();
  while (all.hasNext()) {
    var c = all.next(), where = [], budget = null;
    if (c.isRemoved()) continue;
    // Where it is shown, as country codes. None at all is everywhere; a place without a country says nothing, and the admin assumes the United States.
    try { var l = c.targeting().targetedLocations().get(); while (l.hasNext()) { var code = l.next().getCountryCode(); if (!code) { where = null; break; } if (where.indexOf(code) < 0) where.push(code); } } catch (e) { where = null; }
    try { budget = Math.round(c.getBudget().getAmount() * 100); } catch (e) { budget = null; }
    camps.push({ campaign: c.getName(), status: c.isEnabled() ? 'ENABLED' : 'PAUSED', state: delivery[String(c.getId())] || null, budget: budget, countries: where });
  }
  var body = JSON.stringify({ v: 1, days: days, camps: camps });
  var res = UrlFetchApp.fetch('https://www.gerz.dev/api/ads/bing?token=' + TOKEN, { method: 'POST', contentType: 'application/json', payload: body, muteHttpExceptions: true });
  Logger.log(res.getResponseCode() + ', ' + days.length + ' campaign days, ' + camps.length + ' campaigns, ' + Math.round(body.length / 1024) + ' KB');
  // A failed run shows as failed in Microsoft Advertising.
  if (res.getResponseCode() !== 200) throw new Error('gerz.dev did not take the numbers: ' + res.getContentText().slice(0, 200));
}

/** A day in the account's time zone, so many days back: 20261228 for Microsoft, 2026-12-28 for gerz.dev. */
function dayOf(back, tz) {
  var t = new Date(Date.now() - back * 864e5), y, m, d;
  try { var p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t).split('-'); y = p[0]; m = p[1]; d = p[2]; } catch (e) { y = String(t.getFullYear()); m = ('0' + (t.getMonth() + 1)).slice(-2); d = ('0' + t.getDate()).slice(-2); }
  if (!/^\\d{4}$/.test(y) || !/^\\d\\d$/.test(m) || !/^\\d\\d$/.test(d)) { y = String(t.getFullYear()); m = ('0' + (t.getMonth() + 1)).slice(-2); d = ('0' + t.getDate()).slice(-2); }
  return { short: y + m + d, iso: y + '-' + m + '-' + d };
}
`;
