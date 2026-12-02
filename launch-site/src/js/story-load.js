/* Loads the film's scripts, in their order. On the story's own addresses that is at once. On a Floor address
   (/#floor, /#floor-form, a question) the reader came for the Floor: it is shown first, and the film (its shader,
   its textures, its frame loop) is built only when they scroll up toward it or choose Story (story-floor.js calls
   MG_STORY.start). Until then the last frame's still stands behind the Floor (story-floor.css, .floor-first). */
(function () {
  'use strict';
  var d = document, root = d.documentElement, me = d.currentScript, LI = (window.LI = window.LI || {});
  var files = (me.dataset.files || '').split(' ').filter(Boolean), worker = me.dataset.worker || '', warm = me.dataset.warm || '';
  /* Safari and every browser on iOS (all WebKit): the only engine here that compiles the film's shader on the page's
     own thread. Told by name because nothing it reports says so. */
  var webkit = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg\/|OPR\/|Android/.test(navigator.userAgent);
  var S = (window.MG_STORY = { started: false, loaded: false, wait: [] });

  /* The warm-up: where it is needed, the film's program is compiled and drawn once in a worker before the page
     compiles it (story/warm-worker.js; story/field.js waits on LI.warm). It always settles: on any failure, or after
     20 seconds, the film compiles as it always did. */
  function warmUp() {
    return new Promise(function (ok) {
      if (!warm || !webkit || !window.Worker || !window.OffscreenCanvas) { ok({ ok: false, skipped: true }); return; }
      var w, t, end = function (v) { clearTimeout(t); try { w.terminate(); } catch (e) { /* already gone */ } ok(v); };
      try { w = new Worker(warm); } catch (e) { ok({ ok: false }); return; }
      t = setTimeout(function () { end({ ok: false, timeout: true }); }, 20000);
      w.onmessage = function (e) { LI.warmed = e.data; end(e.data || { ok: false }); };
      w.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); end({ ok: false }); };
      w.postMessage(window.MG_COLD || 0);   /* MG_COLD: set only by build/perf.html's first-visit test */
    });
  }
  /* The film is slow to be ready (a first visit in Safari): the hero's still stands behind the type meanwhile, and
     the film fades in over it (story-floor.css, .film-wait). Never on a fast start, which opens as it always has. */
  function holdStill() {
    var body = d.body;
    setTimeout(function () {
      if (body.classList.contains('ready') || root.classList.contains('static') || scrollY > innerHeight * 0.5) return;
      LI.held = true;
      root.classList.add('film-wait');
      var off = function () { removeEventListener('scroll', gone); root.classList.remove('film-wait'); };
      var gone = function () { if (scrollY > innerHeight * 0.5) off(); };
      addEventListener('scroll', gone, { passive: true });
      var n = 0, tick = function () { if (!body.classList.contains('ready') && ++n < 3600) { requestAnimationFrame(tick); return; } setTimeout(off, 600); };
      tick();
    }, 700);
  }

  S.start = function (then) {
    if (then) { if (S.loaded) then(); else S.wait.push(then); }
    if (S.started) return;
    S.started = true;
    LI.warm = warmUp();
    if (!LI.late) holdStill();
    var left = files.length;
    var one = function () { if (--left) return; S.loaded = true; S.wait.splice(0).forEach(function (f) { f(); }); };
    files.forEach(function (src) { var s = d.createElement('script'); s.src = src; s.async = false; s.onload = s.onerror = one; d.body.appendChild(s); });
  };

  /* The mark's fields, worked out in a worker. Rejects where there is no worker or no canvas in one, and the film
     then works them out on this thread, as it always did. */
  LI.logoOffThread = function () {
    return new Promise(function (ok, no) {
      if (!worker || !window.Worker || !window.OffscreenCanvas) { no(new Error('no worker')); return; }
      var w, t;
      var end = function (f, v) { clearTimeout(t); try { w.terminate(); } catch (e) { /* already gone */ } f(v); };
      try { w = new Worker(worker); } catch (e) { no(e); return; }
      t = setTimeout(function () { end(no, new Error('worker timed out')); }, 8000);
      w.onmessage = function (e) { if (e.data && e.data.tex) end(ok, e.data); else end(no, new Error((e.data && e.data.error) || 'worker failed')); };
      w.onerror = function (e) { if (e && e.preventDefault) e.preventDefault(); end(no, new Error('worker failed')); };
      w.postMessage(0);
    });
  };

  if (/^#(floor|floor-form|how-it-works|q-)/.test(location.hash)) { LI.late = true; root.classList.add('floor-first'); }
  else S.start();
})();
