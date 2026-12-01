/* The story's way to its Floor. The nav's What It Is, Join Waitlist and the Skip Intro pill go straight there
   without running the film; Story starts the film again. Without the film (no WebGL) these are plain links. */
(function () {
  'use strict';
  var d = document, root = d.documentElement, LI = window.LI || {};
  var floor = d.getElementById('floor'); if (!floor) return;
  var live = function () { return !root.classList.contains('static') && typeof LI.jump === 'function'; };
  var first = function () { return d.getElementById('wl-name'); };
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
    } else if (h === 'hero' && live() && a.closest('.hud-nav, .hud-menu')) {
      e.preventDefault(); setHash(''); LI.jump(0);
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
    if (on && !seen) { seen = true; if (window.MG_TRACK) window.MG_TRACK('floor_or_nav'); }
  }
  addEventListener('scroll', watch, { passive: true });
  addEventListener('resize', watch);
  watch();
})();
