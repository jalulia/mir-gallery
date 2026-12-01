/* Shared page behavior: menus, copy buttons, figure citations, row reveals, the footer field, the waitlist form and
   the three analytics events. Everything here is an enhancement: each page reads in full without it. */
(function () {
  'use strict';
  var d = document, root = d.documentElement, CFG = window.MG_SITE || {};
  var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };

  /* ---------- analytics: three events, no cookies, nothing stored on the device ---------- */
  var sent = {};
  function utm() {
    var q = new URLSearchParams(location.search), o = {};
    ['utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) { var v = q.get(k); if (v) o[k.slice(4)] = v.slice(0, 80); });
    return o;
  }
  /* The Workroom's preview (?edit, or the page inside a frame) and a local address are not visits. */
  var quiet = !window.MG_FORCE_ANALYTICS && (/[?&]edit\b/.test(location.search) || window.top !== window || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname));
  function track(type) {
    if (sent[type] || !CFG.analytics || quiet) return;
    sent[type] = 1;
    var body = JSON.stringify({ type: type, path: CFG.path || '', utm: utm() });
    /* Sent without credentials, so the browser neither sends nor keeps any cookie the receiving host's gateway may
       set (sendBeacon always includes credentials, which is why it is not used). keepalive lets it outlive the page. */
    try {
      fetch(CFG.analytics, { method: 'POST', body: body, headers: { 'Content-Type': 'text/plain' }, keepalive: true, credentials: 'omit', mode: 'cors' }).catch(function () {});
    } catch (e) { /* analytics never gets in the reader's way */ }
  }
  window.MG_TRACK = track;
  track('load');
  d.addEventListener('click', function (e) {
    if (e.target.closest('.hd-nav a, .hud-nav a, .hd-menu a, .hud-menu a, [data-ev="nav"]')) track('floor_or_nav');
  });

  /* ---------- menus close on a choice, on Escape, and on a press outside ---------- */
  var menus = $$('.hd-menu, .hud-menu');
  d.addEventListener('click', function (e) {
    menus.forEach(function (m) { if (m.open && (!m.contains(e.target) || e.target.closest('a'))) m.open = false; });
  });
  d.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    menus.forEach(function (m) { if (m.open) { m.open = false; m.querySelector('summary').focus(); } });
  });

  /* ---------- copy buttons ---------- */
  if (navigator.clipboard) $$('.copy').forEach(function (b) {
    b.hidden = false;
    var label = b.textContent;
    b.addEventListener('click', function () {
      navigator.clipboard.writeText(b.dataset.copy).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = label; }, 1600); });
    });
  });

  /* ---------- figure citations: placed against the viewport, so a scrolling table never clips them ---------- */
  function place(f) {
    var c = f.querySelector('.fig-cite'); if (!c) return;
    var r = f.getBoundingClientRect(), w = c.offsetWidth, h = c.offsetHeight;
    var x = Math.max(12, Math.min(innerWidth - w - 12, r.left)), y = r.bottom + 8;
    if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 8);
    c.style.setProperty('--fx', x + 'px'); c.style.setProperty('--fy', y + 'px');
  }
  $$('.fig').forEach(function (f) { f.addEventListener('mouseenter', function () { place(f); }); f.addEventListener('focus', function () { place(f); }); });

  /* ---------- rows enter in a 40 ms stagger ---------- */
  if (!RM && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    $$('.rows').forEach(function (ul) { $$('li', ul).forEach(function (li, i) { li.style.setProperty('--i', i); }); ul.classList.add('rv'); io.observe(ul); });
  }
  /* a row's title becomes the next page's title where the browser can carry it across */
  $$('a.row').forEach(function (a) { a.addEventListener('click', function () { var t = a.querySelector('.row-t'); if (t) t.style.viewTransitionName = 'page-title'; }); });

  /* ---------- the footer field ---------- */
  var cv = d.querySelector('.ft-cv'), TH = window.MG_THERMAL;
  if (cv && TH) {
    var cb = d.querySelector('.ft-cb'), mk = d.querySelector('.ft-mk'), T = null, raf = 0, built = 0;
    var build = function () {
      var r = cv.getBoundingClientRect(); if (r.width < 40) return;
      var dpr = Math.min(window.devicePixelRatio || 1, 2), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
      if (W === built) return;
      built = W; cv.width = W; cv.height = H;
      T = TH.field(W, H, +cv.dataset.seed || 7, Math.max(4.3, r.width / 96));
      if (cb) TH.bar(cb);
      draw();
    };
    var draw = function () {
      raf = 0; if (!T) return;
      var r = cv.getBoundingClientRect(), rev = RM ? 0 : Math.max(0, Math.min(1, 1 - r.top / innerHeight));
      var ph = rev * .6;
      TH.paint(cv, T, ph);
      if (mk) mk.style.left = ((ph % 1) * 100).toFixed(2) + '%';
    };
    var near = function () { var r = cv.getBoundingClientRect(); return r.top < innerHeight * 2.5 && r.bottom > -innerHeight; };
    var tick = function () { if (!near()) return; if (!T) build(); else if (!RM && !raf) raf = requestAnimationFrame(draw); };
    addEventListener('scroll', tick, { passive: true });
    addEventListener('resize', function () { clearTimeout(cv._t); cv._t = setTimeout(function () { if (near()) build(); }, 250); });
    setTimeout(tick, 300);
  }

  /* ---------- the waitlist: name and email, sent to the endpoint in Settings; only a 2xx is a sign-up ---------- */
  var form = d.getElementById('floor-form');
  if (form) {
    var W = CFG.waitlist || {}, endpoint = W.open ? String(W.endpoint || '').trim() : '';
    var nameF = form.elements.name, mailF = form.elements.email, go = form.querySelector('.wl-go'), note = d.getElementById('wl-note');
    var say = function (k) { note.textContent = k ? form.dataset[k] || '' : ''; };
    var looksRight = function (v) { return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v) && mailF.checkValidity(); };
    var tried = false;
    go.disabled = !endpoint;
    say(endpoint ? '' : 'closed');
    form.dataset.state = 'idle';
    var check = function () {
      var n = nameF.value.trim(), v = mailF.value.trim(), okN = !!n, okM = looksRight(v);
      nameF.setAttribute('aria-invalid', okN ? 'false' : 'true');
      mailF.setAttribute('aria-invalid', okM ? 'false' : 'true');
      say(!okN ? 'name' : okM ? '' : v ? 'invalid' : 'empty');
      return okN && okM;
    };
    [nameF, mailF].forEach(function (f) { f.addEventListener('input', function () { if (tried && form.dataset.state !== 'sending') check(); }); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!endpoint || form.dataset.state === 'sending' || form.dataset.state === 'done') return;
      tried = true;
      if (!check()) { (nameF.value.trim() ? mailF : nameF).focus(); return; }
      form.dataset.state = 'sending'; say('sending');
      go.setAttribute('aria-busy', 'true'); go.disabled = true;
      var ctl = 'AbortController' in window ? new AbortController() : null, timer = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
      var payload = { name: nameF.value.trim(), email: mailF.value.trim(), company: form.elements.company.value, utm: utm() };
      var json = W.json !== false, body;
      if (json) body = JSON.stringify(payload); else { body = new FormData(form); }
      fetch(endpoint, { method: (W.method || 'POST').toUpperCase(), headers: json ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' }, body: body, signal: ctl ? ctl.signal : undefined, credentials: 'omit' })
        .then(function (r) { return r.ok; }, function () { return false; })
        .then(function (ok) {
          clearTimeout(timer); go.removeAttribute('aria-busy');
          if (ok) { form.dataset.state = 'done'; say('done'); note.setAttribute('tabindex', '-1'); note.focus({ preventScroll: true }); track('waitlist'); }
          else { form.dataset.state = 'error'; say('error'); go.disabled = false; mailF.focus({ preventScroll: true }); }
        });
    });
  }
})();
