/*
 * For the seconds around a release, when a page can be ahead of its files. The browser gets "not found" for a script and, because files in /assets are
 * kept for a year, remembers that answer: the page would stay without its script, even after a reload.
 * This asks for every script again past the browser's memory, until all are there, and then starts the page over. Once, not in circles.
 * early.js loads it when a script fails. The admin and the client pages always have it, because they can't run early.js.
 */
(function () {
  var d = document, KEY = 'gerz.again', tries = 0, started = function () { var r = d.getElementById('root'); return !window.again && r && r.firstElementChild; };
  // What was typed goes where the form looks for its draft (useDraft in src/site/send.ts).
  function words() {
    [].forEach.call(d.querySelectorAll('form[data-slot]'), function (f) {
      var slot = f.getAttribute('data-slot'), o = JSON.parse(sessionStorage.getItem(slot) || '{}'), any = false;
      [].forEach.call(f.querySelectorAll('[data-field]'), function (e) { if (e.value && e.value.trim()) { o[e.getAttribute('data-field')] = e.value; any = true; } });
      if (any) { o.opened = o.opened || Date.now() - performance.now(); sessionStorage.setItem(slot, JSON.stringify(o)); }
    });
  }
  function look() {
    if (started()) return;
    try { if (Date.now() - sessionStorage.getItem(KEY) < 60000) return; } catch (e) { return; }
    var files = [].slice.call(d.querySelectorAll('script[src*="/assets/"], link[rel=modulepreload], link[rel=stylesheet]')).map(function (e) { return e.src || e.href; });
    Promise.all(files.map(function (f) { return fetch(f, { cache: 'reload' }).then(function (r) { return r.ok; }, function () { return false; }); })).then(function (all) {
      // Somebody pressed "send" already: early.js offers them an email instead, and their words stay where they are.
      if (started() || (window.early && Object.keys(window.early.slots).length)) return;
      if (all.indexOf(false) < 0) { try { sessionStorage.setItem(KEY, Date.now()); words(); } catch (e) { return; } return location.reload(); }
      if (++tries < 15) setTimeout(look, 2000);
      else if (window.early && navigator.sendBeacon) navigator.sendBeacon('/api/trouble', 'script'); // It stays away, so Alex hears about it.
    });
  }
  if (window.again) look(); else addEventListener('load', function () { setTimeout(look, 3000); });
})();
