/**
 * Google Ads, Tools, Bulk actions, Scripts. Runs hourly. It sends the last 14 days to gerz.dev/admin, and it looks from outside whether the pages for ads open.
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

function send() {
  var tz = AdsApp.currentAccount().getTimeZone(), ago = function (n) { return Utilities.formatDate(new Date(Date.now() - n * 864e5), tz, 'yyyy-MM-dd'); };
  var range = " WHERE segments.date BETWEEN '" + ago(14) + "' AND '" + ago(0) + "'", days = [], words = [];
  var a = AdsApp.search('SELECT segments.date, campaign.id, campaign.name, metrics.clicks, metrics.impressions, metrics.cost_micros FROM campaign' + range);
  while (a.hasNext()) { var r = a.next(); days.push({ day: r.segments.date, campaign: r.campaign.name, id: String(r.campaign.id || ''), clicks: Number(r.metrics.clicks), views: Number(r.metrics.impressions), cents: Math.round(Number(r.metrics.costMicros) / 1e4) }); }
  var b = AdsApp.search('SELECT segments.date, campaign.name, search_term_view.search_term, metrics.clicks, metrics.cost_micros FROM search_term_view' + range + ' AND metrics.clicks > 0');
  while (b.hasNext()) { var s = b.next(); words.push({ day: s.segments.date, campaign: s.campaign.name, words: s.searchTermView.searchTerm, clicks: Number(s.metrics.clicks), cents: Math.round(Number(s.metrics.costMicros) / 1e4) }); }
  var res = UrlFetchApp.fetch('https://www.gerz.dev/api/ads?token=PASTE_TOKEN&mail=1', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ days: days, words: words }), muteHttpExceptions: true });
  Logger.log(res.getResponseCode() + ', ' + days.length + ' campaign days, ' + words.length + ' searches');
  return res;
}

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
