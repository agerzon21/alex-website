/**
 * Google Ads, Tools, Bulk actions, Scripts. Runs hourly and sends the last 14 days to gerz.dev/admin.
 * Replace PASTE_TOKEN with the value of ADS_TOKEN from Vercel. It only reads; it changes nothing in the account.
 */
function main() {
  var tz = AdsApp.currentAccount().getTimeZone(), ago = function (n) { return Utilities.formatDate(new Date(Date.now() - n * 864e5), tz, 'yyyy-MM-dd'); };
  var range = " WHERE segments.date BETWEEN '" + ago(14) + "' AND '" + ago(0) + "'", days = [], words = [];
  var a = AdsApp.search('SELECT segments.date, campaign.name, metrics.clicks, metrics.impressions, metrics.cost_micros FROM campaign' + range);
  while (a.hasNext()) { var r = a.next(); days.push({ day: r.segments.date, campaign: r.campaign.name, clicks: Number(r.metrics.clicks), views: Number(r.metrics.impressions), cents: Math.round(Number(r.metrics.costMicros) / 1e4) }); }
  var b = AdsApp.search('SELECT segments.date, campaign.name, search_term_view.search_term, metrics.clicks, metrics.cost_micros FROM search_term_view' + range + ' AND metrics.clicks > 0');
  while (b.hasNext()) { var s = b.next(); words.push({ day: s.segments.date, campaign: s.campaign.name, words: s.searchTermView.searchTerm, clicks: Number(s.metrics.clicks), cents: Math.round(Number(s.metrics.costMicros) / 1e4) }); }
  var res = UrlFetchApp.fetch('https://www.gerz.dev/api/ads?token=PASTE_TOKEN', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ days: days, words: words }), muteHttpExceptions: true });
  Logger.log(res.getResponseCode() + ', ' + days.length + ' campaign days, ' + words.length + ' searches');
  // A failed run shows as failed, and Google can email about it. Otherwise the numbers in the admin would just stand still.
  if (res.getResponseCode() !== 200) throw new Error('gerz.dev did not take the numbers: ' + res.getContentText().slice(0, 200));
}
