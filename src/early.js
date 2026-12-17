/*
 * Runs inside the page, before everything else (prerender.ts puts it there). For the moment between the first picture of a page and its script:
 * - A link to a place further down arrives there, and stays there while fonts and pictures load. Smooth scrolling waits until that is done,
 *   because Safari gives up a smooth scroll when the page still changes.
 * - A form sent too early isn't lost: it says "Sending" at once and is sent as soon as the script is there (send.ts).
 */
(function () {
  var d = document, root = d.documentElement, hash = '', theirs = false, late = 0, note;
  try { hash = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* not a place on this page */ }
  // The link "Tell me your idea" under an ad promises two fields. They are on the first screen, so whoever comes from outside stays there.
  // From our own pages the way leads to the long form, where their topic is already filled in.
  if (hash === 'start' && /^\/build\/?$/.test(location.pathname) && d.referrer.indexOf(location.origin + '/') !== 0) { hash = ''; history.replaceState(history.state, '', location.pathname + location.search); }
  // After Back or a reload the browser knows the old position better.
  var nav = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null, fresh = !nav || nav.type === 'navigate';
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (n) { addEventListener(n, function () { theirs = true; }, { passive: true, once: true }); });
  function land() { var to = fresh && !theirs && hash && d.getElementById(hash); if (to) to.scrollIntoView(); }
  d.addEventListener('DOMContentLoaded', function () { land(); if (d.fonts) d.fonts.ready.then(land); });
  addEventListener('load', function () { land(); setTimeout(function () { land(); root.classList.add('glide'); }, 300); });

  /* Pictures further down arrive without their address (prerender.ts), so on a slow phone the first screen doesn't wait for them.
     They get it when they come near the screen, or all together once the first screen has loaded. */
  function show(img) { ['srcset', 'src'].forEach(function (n) { var v = img.getAttribute('data-' + n); if (v === null) return; img.removeAttribute('data-' + n); if (n === 'srcset' || /^data:/.test(img.getAttribute('src'))) img.setAttribute(n, v); }); }
  function later() {
    var list = [].slice.call(d.querySelectorAll('img[data-src]')), all = function () { list.forEach(show); };
    if (!window.IntersectionObserver) return all();
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); show(e.target); } }); }, { rootMargin: '50% 0px' });
    list.forEach(function (i) { io.observe(i); });
    addEventListener('load', function () { io.disconnect(); all(); });
  }

  // A script is missing, as can happen in the seconds around a release. public/again.js fetches it and starts the page over.
  addEventListener('error', function (e) { if (!e.target || e.target.tagName !== 'SCRIPT' || window.again) return; window.again = true; var s = d.createElement('script'); s.src = '/again.js'; d.head.appendChild(s); }, true);

  var early = window.early = { later: later, slots: {}, stop: function () { alive = true; removeEventListener('submit', hold, true); }, done: function () { clearTimeout(late); if (note) note.remove(); note = null; } };
  // The page's script stopped before the page came to life: nothing will send this form any more, so they hear it at once.
  var alive = false, dead = false;
  addEventListener('error', function (e) { if (alive || !/\/assets\//.test(e.filename || '')) return; dead = true; if (!navigator.webdriver && navigator.sendBeacon) navigator.sendBeacon('/api/trouble', 'script'); for (var slot in early.slots) tooLong(d.querySelector('form[data-slot="' + slot + '"]')); });
  function tooLong(form) {
    var idea = form && form.querySelector('[data-field=idea]');
    clearTimeout(late);
    say('This is taking longer than usual. <a href="mailto:alex@gerz.dev?subject=' + encodeURIComponent('My idea') + '&body=' + encodeURIComponent('Hi Alex,\n\n' + (idea ? idea.value : '')) + '">Send it as an email instead</a>', true);
  }
  function say(html, seen) {
    if (!note) { note = d.createElement('div'); note.setAttribute('role', 'status'); d.body.appendChild(note); }
    note.className = 'early' + (seen ? ' seen' : ''); note.innerHTML = html;
  }
  function hold(e) {
    var form = e.target, slot = form.getAttribute('data-slot');
    if (!slot) return;
    e.preventDefault();
    if (early.slots[slot]) return;
    early.slots[slot] = true; form.setAttribute('data-early', '');
    if (dead) return tooLong(form);
    say('Got it. Sending.');
    // On a slow line the form is still sent when the script arrives; the email is only offered beside it.
    late = setTimeout(function () { tooLong(form); }, 6000);
  }
  addEventListener('submit', hold, true);

  // Counts the visit when the script takes longer than half a second, or when somebody leaves before that. Safari says nothing when a page is left while it still loads,
  // so waiting for that would lose people on slow phones. It writes down what track.ts would, and track.ts goes on from there.
  function word() { var s = ''; while (s.length < 18) s += 'abcdefghijklmnopqrstuvwxyz234567'.charAt(Math.random() * 32); return 'early' + s; }
  function tell(visit, gone) {
    var b = JSON.parse(JSON.stringify(facts)); b.visit = visit; b.seconds = 0; b.gone = gone; b.page = { n: 1, path: location.pathname, seconds: 0, depth: 0, steps: [] };
    if (navigator.sendBeacon) navigator.sendBeacon('/api/t', new Blob([JSON.stringify(b)], { type: 'application/json' }));
  }
  var facts, mine;
  function count(e) {
    var leaving = !!e && (e.type === 'pagehide' || d.hidden);
    if (window.counted || navigator.webdriver || d.prerendering || (e && !leaving)) return;
    if (mine) { if (leaving) tell(mine, true); return; }
    var q = new URLSearchParams(location.search), get = function (n) { return q.get(n); }, kind = get('gclid') ? 'gclid' : get('gbraid') ? 'gbraid' : get('wbraid') ? 'wbraid' : get('msclkid') ? 'msclkid' : 'rdt_cid', whole = get(kind) || '', raw = whole.slice(-20).replace(/[^\w-]/g, ''), paid = !!raw || /^(cpc|ppc|paid.*|ads?|lead)$/i.test(get('utm_medium') || ''),
      click = raw || (paid ? 'utm-' + (get('utm_campaign') || '').replace(/[^\w-]/g, '') : ''), quiet = !!navigator.globalPrivacyControl || navigator.doNotTrack === '1', from = null, id = word(), ours;
    if ((nav && nav.type === 'reload') || d.referrer.indexOf(location.origin + '/') === 0) return;
    try {
      if (localStorage.getItem('gerz.me') || (sessionStorage.getItem('gerz.s') || '').split('|')[0]) return;
      ours = quiet ? [] : (localStorage.getItem('gerz.s') || '').split('|');
      // A visit that goes on in a new tab, or a click that was counted already.
      if (ours[0] && (raw ? ours[2] === raw : !click && Date.now() - ours[1] < 1800000)) return;
      if (!quiet) { from = localStorage.getItem('gerz.v') || word(); localStorage.setItem('gerz.v', from); }
    } catch (x) { if (!leaving) return; }
    facts = { visitor: from, landing: location.pathname, referrer: d.referrer, from: get('from'), source: get('utm_source'), medium: get('utm_medium'), campaign: get('utm_campaign'), term: get('utm_term'), content: get('utm_content'), click: raw ? (kind === 'msclkid' || kind === 'rdt_cid' ? kind : 'gclid') : q.has('fbclid') ? 'fbclid' : '', paid: paid, again: false, width: innerWidth, touch: navigator.maxTouchPoints > 1 };
    try {
      var text = [id, Date.now(), click, 0, 0].join('|');
      sessionStorage.setItem('gerz.s', text); sessionStorage.setItem('gerz.f', JSON.stringify(facts)); if (!quiet) localStorage.setItem('gerz.s', text);
      if (!quiet && click) localStorage.setItem('gerz.c', /^[\w-]{20,200}$/.test(whole) ? kind + '|' + whole + '|' + Date.now() : '');
    } catch (x) { if (!leaving) return; }
    mine = id; tell(id, leaving || d.hidden);
  }
  setTimeout(count, 500); addEventListener('pagehide', count); d.addEventListener('visibilitychange', count);
})();
