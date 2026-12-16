/*
 * Runs inside the page, before everything else (prerender.ts puts it there). For the moment between the first picture of a page and its script:
 * - A link to a place further down arrives there, and stays there while fonts and pictures load. Smooth scrolling waits until that is done,
 *   because Safari gives up a smooth scroll when the page still changes.
 * - A form sent too early isn't lost: it says "Sending" at once and is sent as soon as the script is there (send.ts).
 */
(function () {
  var d = document, root = d.documentElement, hash = '', theirs = false, late = 0, note;
  try { hash = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* not a place on this page */ }
  // After Back or a reload the browser knows the old position better.
  var nav = performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null, fresh = !nav || nav.type === 'navigate';
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (n) { addEventListener(n, function () { theirs = true; }, { passive: true, once: true }); });
  function land() { var to = fresh && !theirs && hash && d.getElementById(hash); if (to) to.scrollIntoView(); }
  d.addEventListener('DOMContentLoaded', function () { land(); if (d.fonts) d.fonts.ready.then(land); });
  addEventListener('load', function () { land(); setTimeout(function () { land(); root.classList.add('glide'); }, 300); });

  var early = window.early = { slots: {}, stop: function () { removeEventListener('submit', hold, true); }, done: function () { clearTimeout(late); if (note) note.remove(); note = null; } };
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
    say('Got it. Sending.');
    late = setTimeout(function () {
      var idea = form.querySelector('[data-field=idea]');
      say('This is taking longer than usual. <a href="mailto:alex@gerz.dev?subject=' + encodeURIComponent('My idea') + '&body=' + encodeURIComponent('Hi Alex,\n\n' + (idea ? idea.value : '')) + '">Send it as an email instead</a>', true);
    }, 12000);
  }
  addEventListener('submit', hold, true);
})();
