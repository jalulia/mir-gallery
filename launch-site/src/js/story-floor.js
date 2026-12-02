/* The story's way to its Floor. The nav's What It Is, Join Waitlist and the Skip Intro pill go straight there
   without running the film; Story starts the film again. Without the film (no WebGL) these are plain links.
   Arriving on a Floor address, the film is not built until the reader goes up to it (story-load.js). */
(function () {
  'use strict';
  var d = document, root = d.documentElement, LI = window.LI || {};
  var floor = d.getElementById('floor'); if (!floor) return;
  var live = function () { return !root.classList.contains('static') && typeof LI.jump === 'function'; };
  var first = function () { return d.getElementById('wl-name'); };
  var S = window.MG_STORY;
  /* The film may not be built yet (a Floor address: story-load.js). Build it, keep the reader where they are while
     it comes up, and let go of the still once the film has drawn. */
  function wakeStory(then) {
    if (!S || S.loaded) { if (then) then(); return; }
    var y0 = floor.getBoundingClientRect().top;
    S.start(function () {
      var dy = floor.getBoundingClientRect().top - y0;
      if (Math.abs(dy) > 1) scrollBy(0, dy);
      var n = 0, tick = function () {
        if (!d.body.classList.contains('ready') && ++n < 600) { requestAnimationFrame(tick); return; }
        requestAnimationFrame(function () { root.classList.add('floor-first-out'); setTimeout(function () { root.classList.remove('floor-first', 'floor-first-out'); }, 450); });
      };
      tick();
      if (then) then();
    });
  }
  var setHash = function (h) { try { history.pushState(null, '', location.pathname + location.search + (h ? '#' + h : '')); } catch (e) { /* a sandboxed frame may refuse */ } };

  function toFloor(id, focus) {
    var el = d.getElementById(id) || floor;
    if (live()) LI.jump(LI.TOTAL);            /* the film stands on its last frame under the Floor */
    var open = el.closest('details:not([open])'); if (open) open.open = true;
    var y = (id === 'floor' ? floor : el).getBoundingClientRect().top + scrollY - (id === 'floor' ? 0 : 96);
    scrollTo(0, Math.max(0, y));
    if (focus && !/[?&]edit\b/.test(location.search)) { var f = d.querySelector('#floor-form[data-state="done"]') ? d.getElementById('wl-note') : first(); if (f) f.focus({ preventScroll: true }); }   /* inside the Workroom's preview the caret stays with the editor */
  }

  d.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]'); if (!a) return;
    var h = a.getAttribute('href').slice(1);
    if (h === 'floor' || h === 'floor-form') {
      e.preventDefault(); setHash(h); toFloor(h, h === 'floor-form');
    } else if (h === 'hero' && a.closest('.hud-nav, .hud-menu')) {
      if (live()) { e.preventDefault(); setHash(''); LI.jump(0); }
      else if (S && !S.loaded) { e.preventDefault(); setHash(''); wakeStory(function () { setTimeout(function () { if (live()) LI.jump(0); else scrollTo(0, 0); }, 0); });   /* in a task of its own, after the scripts' */ }
    }
  }, true);

  /* an address on arrival: the track gets its height from the script, so the Floor is found again once it has one */
  function arrive() {
    var h = location.hash.slice(1);
    if (h === 'floor' || h === 'floor-form' || h === 'how-it-works' || /^q-/.test(h) || (h && floor.querySelector('#' + CSS.escape(h)))) toFloor(h, h === 'floor-form');
  }
  arrive();
  addEventListener('load', arrive);
  addEventListener('hashchange', arrive);

  /* the pill and the rail step back while the Floor is up; reaching it is the second analytics event */
  var seen = false;
  function watch() {
    var on = floor.getBoundingClientRect().top < innerHeight * 0.92;
    d.body.classList.toggle('at-floor', on);
    d.body.classList.toggle('floor-top', on && floor.getBoundingClientRect().top > -24);   /* the lockup shows until the Floor moves under the bar */
    if (on && !seen) { seen = true; if (window.MG_TRACK) window.MG_TRACK('floor_or_nav'); }
  }
  /* going up from the Floor: the film is wanted */
  var lastY = scrollY;
  if (S && !S.started) addEventListener('scroll', function up() {
    var y = scrollY;
    if (y < lastY - 2 && floor.getBoundingClientRect().top > -innerHeight) { removeEventListener('scroll', up); wakeStory(); }
    lastY = y;
  }, { passive: true });
  addEventListener('scroll', watch, { passive: true });
  addEventListener('resize', watch);
  watch();
})();
