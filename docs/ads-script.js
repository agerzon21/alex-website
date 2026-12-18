/**
 * Google Ads, Tools, Bulk actions, Scripts. Runs hourly. It sends the last 14 days to gerz.dev/admin (costs, clicks, networks, search terms, budgets), and it looks from outside whether the pages for ads open.
 * If they don't, or if gerz.dev can't send emails itself, Google writes to Alex from here: at most once a day, and once when it works again.
 * Replace PASTE_TOKEN with the value of ADS_TOKEN from Vercel. It changes nothing in the account, unless PAUSE is true.
 */
// Where Google writes. Better an address that isn't at gerz.dev: emails there stop together with the domain.
var TO = 'alex@gerz.dev';
// Off. With true, all running campaigns are paused when no page for ads opens in two runs in a row. It never switches one on again.
var PAUSE = false;
// Each campaign with the word its page carries.
var PAGES = { 'Booking-sites': 'Booking-sites', 'App-ideas': 'App-ideas', 'New-website': 'New-website', 'Picture-ads': 'film' };
var HOW = 'Pause the ads: in Google Ads open Campaigns, tick them all, then Edit, Pause. Then tell Claude Code.';

function main() {
  var wrong = [], down = 0, failed = '', names = Object.keys(PAGES), got = {};
  names.forEach(function (n) { got[n] = open(n); });
  // One bad moment is no news.
  if (names.some(function (n) { return got[n]; })) { Utilities.sleep(60000); names.forEach(function (n) { if (got[n]) got[n] = open(n); }); }
  names.forEach(function (n) { if (!got[n]) return; if (got[n] !== 'another page') down++; wrong.push('The page for ' + n + ': ' + got[n] + '.'); });
  if (wrong.length) wrong.push(down ? HOW : 'People see a page that answers something else. Tell Claude Code.');

  var tell = [];
  try {
    var res = null; try { res = send(); } catch (e) { Logger.log(e); }
    if (!res || res.getResponseCode() >= 500) { Utilities.sleep(30000); res = send(); }
    if (res.getResponseCode() >= 500) wrong.push('The server behind the form fails (' + res.getResponseCode() + '), so ideas may not arrive. Send a test idea at www.gerz.dev. If it fails: ' + HOW);
    if (res.getResponseCode() !== 200) failed = 'gerz.dev did not take the numbers: ' + res.getContentText().slice(0, 200);
    else tell = JSON.parse(res.getContentText()).tell || [];
  } catch (e) { failed = String(e); if (!wrong.length) wrong.push('The numbers could not be sent to the admin: ' + failed.slice(0, 200) + '. If www.gerz.dev opens for you and takes a test idea, the ads can go on. Tell Claude Code.'); }

  // What the server asks to pass on. It counts by itself, so this is never a flood.
  if (tell.length) mail(tell[0].title, tell.map(function (p) { return p.title + '\n' + p.means + '\n' + p.todo; }).join('\n\n'));
  alarm(wrong, down === names.length);
  // A failed run also shows as failed in Google Ads.
  if (failed) throw new Error(failed);
}

/** Nothing when the page is right, otherwise what is wrong with it. */
function open(campaign) {
  try {
    var r = UrlFetchApp.fetch('https://www.gerz.dev/build?utm_campaign=' + campaign, { muteHttpExceptions: true }), html = r.getContentText();
    if (r.getResponseCode() !== 200) return 'error ' + r.getResponseCode();
    if (html.indexOf('id="root"') < 0 || html.indexOf('<h1') < 0) return 'empty';
    return html.indexOf('data-page="' + PAGES[campaign] + '"') < 0 ? 'another page' : '';
  } catch (e) { return 'does not open'; }
}

/**
 * The numbers for the admin, in one POST. Version 2 adds what an older gerz.dev leaves alone: Google's own count of inquiries, each campaign by network
 * (Performance Max too, from June 2025 on), its search terms, its budget and status, and where Performance Max showed. Only `days` has to work: a report Google refuses is left out and named,
 * so the costs and the check above go through. AdsApp.search reads the newest version of the Google Ads API; nothing here changes the account.
 */
function send() {
  var tz = AdsApp.currentAccount().getTimeZone(), ago = function (n) { return Utilities.formatDate(new Date(Date.now() - n * 864e5), tz, 'yyyy-MM-dd'); };
  var range = " WHERE segments.date BETWEEN '" + ago(14) + "' AND '" + ago(0) + "'", got = { v: 2, days: [], words: [] }, missing = [];
  var cents = function (m) { return Math.round(Number(m) / 1e4) || 0; }, of = function (r) { var m = r.metrics || {}; return { clicks: Number(m.clicks) || 0, views: Number(m.impressions) || 0, cents: cents(m.costMicros), conv: Math.round(Number(m.conversions || 0) * 100) / 100 }; };
  var M = ', metrics.clicks, metrics.impressions, metrics.cost_micros, metrics.conversions';
  read('SELECT segments.date, campaign.id, campaign.name' + M + ' FROM campaign' + range, function (r) { got.days.push(join({ day: r.segments.date, campaign: r.campaign.name, id: String(r.campaign.id || '') }, of(r))); }, true);
  // Each campaign by network: Search, Search partners, YouTube, Display, Gmail, Discover, Maps.
  var nets = [];
  if (read('SELECT segments.date, segments.ad_network_type, campaign.name' + M + ' FROM campaign' + range + ' AND metrics.impressions > 0', function (r) { if (r.segments.adNetworkType) nets.push(join({ day: r.segments.date, campaign: r.campaign.name, net: r.segments.adNetworkType }, of(r))); })) got.nets = nets; else missing.push('nets');
  // Search terms that cost a click: of Search campaigns at the ad group, of Performance Max at the campaign (search_term_view has no Performance Max).
  var words = {}, term = function (text) { return function (r) { var w = join({ day: r.segments.date, campaign: r.campaign.name, words: text(r) }, of(r)), k = w.day + '|' + w.campaign + '|' + w.words, was = words[k]; if (!w.words) return; if (!was) words[k] = w; else ['clicks', 'views', 'cents', 'conv'].forEach(function (x) { was[x] += w[x]; }); }; };
  if (!read('SELECT segments.date, campaign.name, search_term_view.search_term' + M + ' FROM search_term_view' + range + ' AND metrics.clicks > 0', term(function (r) { return r.searchTermView.searchTerm; }))) missing.push('words');
  if (!read('SELECT segments.date, campaign.name, campaign_search_term_view.search_term' + M + ' FROM campaign_search_term_view' + range + " AND campaign.advertising_channel_type = 'PERFORMANCE_MAX' AND metrics.clicks > 0", term(function (r) { return r.campaignSearchTermView.searchTerm; }))) missing.push('pmax words');
  // The most expensive first, so a long list loses only the cheapest.
  got.words = Object.keys(words).map(function (k) { return words[k]; }).sort(function (a, b) { return b.cents - a.cents; }).slice(0, 2500);
  // Budget and status now; for Search also how often it could have shown in the last 7 days, and why not.
  var camps = [], by = {};
  if (read("SELECT campaign.name, campaign.status, campaign.advertising_channel_type, campaign.primary_status, campaign.primary_status_reasons, campaign_budget.amount_micros FROM campaign WHERE campaign.status != 'REMOVED'", function (r) { var c = r.campaign; by[c.name] = { campaign: c.name, kind: c.advertisingChannelType, status: c.status, state: c.primaryStatus, reasons: c.primaryStatusReasons || [], budget: cents((r.campaignBudget || {}).amountMicros) }; camps.push(by[c.name]); })) {
    // Where each campaign is shown, as country codes, so that the admin can tell Google's own checks from abroad from people (server/checks.ts). An empty list is everywhere.
    var where = {}, geo = {};
    if (read("SELECT campaign.name, campaign_criterion.type, campaign_criterion.negative, campaign_criterion.location.geo_target_constant FROM campaign_criterion WHERE campaign_criterion.type IN ('LOCATION', 'PROXIMITY') AND campaign.status != 'REMOVED'", function (r) { var c = r.campaignCriterion || {}, n = r.campaign.name, g = c.location && c.location.geoTargetConstant; if (c.negative) return; where[n] = where[n] || []; where[n].push(g || '?'); if (g) geo[g] = ''; })) {
      var ids = Object.keys(geo), known = !ids.length || read("SELECT geo_target_constant.resource_name, geo_target_constant.country_code FROM geo_target_constant WHERE geo_target_constant.resource_name IN ('" + ids.join("', '") + "')", function (r) { var g = r.geoTargetConstant || {}; geo[g.resourceName] = g.countryCode || ''; });
      // A radius around a place, or a place Google didn't name, says no country: then nothing is sent, and the admin assumes the United States.
      if (known) camps.forEach(function (c) { var l = where[c.campaign] || [], codes = []; if (l.some(function (g) { return !geo[g]; })) return; l.forEach(function (g) { if (codes.indexOf(geo[g]) < 0) codes.push(geo[g]); }); c.countries = codes; });
    } else missing.push('countries');
    if (!read("SELECT campaign.name, metrics.search_impression_share, metrics.search_budget_lost_impression_share, metrics.search_rank_lost_impression_share FROM campaign WHERE segments.date DURING LAST_7_DAYS AND campaign.advertising_channel_type = 'SEARCH'", function (r) { var c = by[r.campaign.name], m = r.metrics || {}; if (c) { c.share = m.searchImpressionShare; c.lostBudget = m.searchBudgetLostImpressionShare; c.lostRank = m.searchRankLostImpressionShare; } })) missing.push('share');
    got.camps = camps;
  } else missing.push('camps');
  // Where Performance Max showed in the last 7 days: sites, apps and YouTube videos. Google gives only how often, no clicks or cost.
  var places = [];
  if (read("SELECT performance_max_placement_view.display_name, performance_max_placement_view.placement, performance_max_placement_view.placement_type, performance_max_placement_view.target_url, metrics.impressions FROM performance_max_placement_view WHERE segments.date DURING LAST_7_DAYS AND metrics.impressions > 0", function (r) { var v = r.performanceMaxPlacementView || {}; if (v.placement) places.push({ name: v.displayName || '', place: v.placement, type: v.placementType, url: v.targetUrl || '', views: Number((r.metrics || {}).impressions) || 0 }); }))
    got.places = places.sort(function (a, b) { return b.views - a.views; }).slice(0, 200); else missing.push('places');
  got.missing = missing;
  var body = JSON.stringify(got), res = UrlFetchApp.fetch('https://www.gerz.dev/api/ads?token=PASTE_TOKEN&mail=1', { method: 'post', contentType: 'application/json', payload: body, muteHttpExceptions: true });
  Logger.log(res.getResponseCode() + ', ' + got.days.length + ' campaign days, ' + (got.nets || []).length + ' by network, ' + got.words.length + ' searches, ' + (got.places || []).length + ' places, ' + Math.round(body.length / 1024) + ' KB' + (missing.length ? ', not read: ' + missing.join(', ') : ''));
  return res;
}
/** Calls `row` for each row of a report. A report Google refuses: false, or with `must` an error, as before version 2. */
function read(query, row, must) {
  try { var it = AdsApp.search(query); while (it.hasNext()) row(it.next()); return true; } catch (e) { if (must) throw e; Logger.log('Not read: ' + String(e).slice(0, 300)); return false; }
}
function join(a, b) { Object.keys(b).forEach(function (k) { a[k] = b[k]; }); return a; }

/** Writes once a day while something is wrong, and once when it is over. Without Google's small memory for scripts: every sixth hour, and nothing when it is over. */
function alarm(wrong, allDown) {
  var store = null, now = Date.now(), get = function (k) { return Number(store && store.getProperty(k)) || 0; };
  try { store = PropertiesService.getScriptProperties(); store.getProperty('told'); } catch (e) { store = null; Logger.log('No memory here: ' + e); }
  if (!wrong.length) {
    if (get('told')) mail('gerz.dev works again', 'All pages for ads open again, and the server answers.' + (get('paused') ? ' The campaigns are still paused. Switch them on yourself.' : ' If you paused the ads, switch them on again.'));
    if (store) ['told', 'runs', 'paused'].forEach(function (k) { store.deleteProperty(k); });
    return;
  }
  Logger.log(wrong.join(' '));
  var runs = allDown ? get('runs') + 1 : 0, text = wrong.join('\n\n');
  if (store) store.setProperty('runs', String(runs));
  if (PAUSE && store && runs === 2) {
    var n = 0, all = [AdsApp.campaigns(), AdsApp.performanceMaxCampaigns()];
    all.forEach(function (kind) { var c = kind.withCondition('campaign.status = ENABLED').get(); while (c.hasNext()) { c.next().pause(); n++; } });
    store.setProperty('paused', '1'); store.setProperty('told', String(now));
    return mail('gerz.dev does not open, the ads are paused', n + ' campaigns were paused, because no page for ads opened for an hour. Switch them on yourself when it works again.\n\n' + text);
  }
  if (store ? now - get('told') < 22 * 36e5 : new Date().getUTCHours() % 6) return;
  mail('gerz.dev has a problem', text + '\n\nYou hear about this once a day' + (store ? ', and once when it is over.' : '.'));
  if (store) store.setProperty('told', String(now));
}
function mail(subject, text) { try { MailApp.sendEmail(TO, subject, text + '\n\nSent by the script in Google Ads.'); } catch (e) { Logger.log('No email: ' + e); } }
