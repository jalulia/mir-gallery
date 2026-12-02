/* The journey. Scroll is distance: one number, s, in screens travelled.
   Everything else is a function of s, of time, and of the pointer (a little parallax). */
(function () {
  'use strict';
  const LI = (window.LI = window.LI || {});
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const root = document.documentElement;

  /* ---------- the words the script sets ---------- */
  /* The four counts, as published in Mindgut's LongMemEval whitepaper of 30 November 2026 ("Zero Embeddings, Zero
     GPUs, 98.1% Accuracy"): end-to-end QA accuracy over all 500 questions, graded by the official gpt-4o-2024-08-06
     judge, and session recall, on the S split (~115K tokens) and the M split (~1.5M tokens). Printed to the paper's
     own precision, one decimal. Left to right they climb, so the figure that stays when the last bar lands is the
     paper's headline. slots: which of the nine places on the sheet each stands in; the empty places have no bar, and
     in the cove their posts grow out of the water. */
  const STATS = {
    slots: [1, 3, 5, 7],
    vals: [83.0, 89.6, 94.9, 98.1],
    top: ['LongMemEval M (1.5M tok)', 'LongMemEval M (1.5M tok)', 'LongMemEval S (115K tok)', 'LongMemEval S (115K tok)'],
    sub: ['session recall', 'QA accuracy · all 500', 'session recall', 'QA accuracy · all 500'],
    short: ['M recall', 'M answers', 'S recall', 'S answers'],
    /* what each count measures: answers (question-answering accuracy) or recall (retrieval); recall prints in its own ink */
    kind: ['recall', 'answers', 'recall', 'answers'],
    link: { href: 'research/', text: 'Read the whitepaper' },
  };
  /* the week on the card */
  const LEVELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  /* ---------- II's staging: two, three, two threes side by side, both threes around a seventh, one ---------- */
  /* It holds one layout of the seven discs from one time to another (a stop) and eases between stops. Times are
     written in screens from the scene's start and kept as fractions of the scene. */
  const STAGE = {
    len: 8.22, duo: 3,
    stops: [[0, 0, 0], [0.62, 1.30, 1], [1.85, 4.45, 2], [5.05, 5.85, 3], [6.45, 7.25, 4], [7.71, 8.22, 5]],
    third: [1.30, 1.85],
    portal: 7.756,
  };
  {
    const u = 1 / STAGE.len;
    STAGE.stops.forEach((s) => { s[0] *= u; s[1] *= u; });
    STAGE.third = STAGE.third.map((x) => x * u);
    STAGE.portal *= u;
  }

  /* ---------- the beats, in screens ---------- */
  const SCENES = [
    { id: 'hero', len: 1.0 },
    { id: 'rel', len: STAGE.len },
    { id: 'tunnel', len: 4.6 },
    { id: 'land', len: 4.2 },
    { id: 'eye', len: 3.6 },
    { id: 'paper', len: 4.4 },
    { id: 'stats', len: 3.4 },
    { id: 'cove', len: 4.4 },
    { id: 'sky', len: 5.4 },
    { id: 'space', len: 4.6 },
  ];
  let acc = 0;
  for (const s of SCENES) { s.start = acc; acc += s.len; }
  const TOTAL = acc;
  const byId = Object.fromEntries(SCENES.map((s) => [s.id, s]));
  /* 'scene:0.5' is halfway through it; 'scene:+1.2' is 1.2 screens into it */
  const at = (spec) => { const [id, f] = spec.split(':'), sc = byId[id]; return sc.start + parseFloat(f) * (f[0] === '+' ? 1 : sc.len); };

  /* the side rail: nine dots, one for each section, each in its scene's own key color. A dot lights when its section's
     first heading (at) is half in; a press lands on the place its page in the reading copy stands (#read, data-at),
     and its name, for screen readers, is that page's first words. The colors, from each scene's own inks:
     I the first disc's pink, II the second disc's orange (ramps.js), III the corridor's teal (ramps.js), IV the
     park's green (frag.js EMER), V the eye's yellow (the page's yellow), VI the sheet's magenta cell, VII the big
     picture's lime (LIMEST), VIII the lit bar's violet (PL_PU), IX the near sea's blue (SEA_N). */
  const RAIL = [
    { id: 'hero', at: 'hero:0', color: '#ff3d77' },
    { id: 'rel', at: 'rel:+0.95', color: '#ff9d2e' },
    { id: 'tunnel', at: 'tunnel:0.085', color: '#39e6c4' },
    { id: 'land', at: 'land:0.30', color: '#0c8552' },
    { id: 'eye', at: 'eye:0.30', color: '#f6ef22' },
    { id: 'paper', at: 'paper:+1.05', color: '#b82d8a' },
    { id: 'picture', at: 'paper:0.80', color: '#b6e654', css: 'var(--lime)' },
    { id: 'stats', at: 'stats:0.45', color: '#14633a' },   /* the chart's deep green (its lime is the scene before's) */
    { id: 'cove', at: 'cove:0.40', color: '#1442bf' },
  ];

  /* IX's last movement, from the second sky's last line to the last frame: six steps, each a share of its scroll.
     1 the sun drifts to the fixed point, 2 push into the sun, 3 pull out into the night, 4 push into the first
     disc, 5 inside it, 6 pull back to the first disc. The shader keeps the same bounds (EB1 to EB5). */
  const END = { start: at('sky:0.52'), shares: [0.14, 0.12, 0.18, 0.18, 0.14, 0.24] };
  END.len = TOTAL - END.start;
  END.b = [0];
  END.shares.forEach((x, i) => END.b.push(END.b[i] + x));
  /* where each step comes to rest under reduced motion: the line at its set size, the middle of the push,
     the night at rest, the night's line, the aside, the last frame */
  END.still = [0, 0.20, END.b[3], 0.50, 0.655, 1];
  const endOf = (s) => (s >= END.start ? (s - END.start) / END.len : -1);

  /* how the page is shown: 'live' (the field moves), 'stills' (reduced motion: one composed still per beat, cut on
     scroll), 'static' (no WebGL, or the context was lost: the reading copy as composed pages over prints of the stills) */
  const reduceQ = matchMedia('(prefers-reduced-motion: reduce)');
  let mode = reduceQ.matches ? 'stills' : 'live';

  /* ---------- dom ---------- */
  const glc = $('#gl'), net = $('#net'), track = $('#track');
  const nctx = net.getContext('2d');
  /* U: the length every field is measured in. One screen-height, or less on a narrow screen. SH: one screen of
     scroll, in CSS px; it follows the window except for the small height changes a phone's toolbar makes. */
  let W = root.clientWidth || innerWidth, H = root.clientHeight || innerHeight, U = H, asp = W / H, hy = 0.5, dpr = 1, ndpr = 1, SH = 0;

  const L = window.MG_LOGO;
  const markSvg = (detail) =>
    `<svg viewBox="0 0 ${L.w} ${L.h}" aria-hidden="true"><g transform="translate(0,${L.h}) scale(.1,-.1)">` +
    `<path fill="currentColor" d="${L.sil}"/><g fill="${detail}" fill-rule="evenodd"><path d="${L.ink}"/>` +
    `<path d="${L.eyeL}"/><path d="${L.eyeR}"/><path d="${L.mouth}"/></g></g></svg>`;
  $('.hud-mark').innerHTML = markSvg('#000');
  /* the mark, wherever else the page asks for it */
  $$('[data-logo]').forEach((el) => { el.innerHTML = markSvg('#0b0a12'); });

  /* title letters: each on its own plane, each leaving at its own speed */
  $$('[data-split]').forEach((w, wi) => {
    const t = w.dataset.split;
    w.textContent = '';
    [...t].forEach((ch, i) => {
      const s = document.createElement('span');
      s.className = 'pl ch';
      s.dataset.at = 'hero:0';
      /* held at its size, and leaving as it came: wiped from its foot, each letter at its own moment */
      s.dataset.still = ''; s.dataset.wipe = '';
      s.dataset.hold = (0.08 + (((i * 37 + wi * 53 + 3) % 7) / 6) * 0.07).toFixed(3);
      s.dataset.in = '.05'; s.dataset.out = '.06';
      const b = document.createElement('i');
      b.textContent = ch;
      b.style.setProperty('--i', i + wi * 3);
      s.appendChild(b);
      w.appendChild(s);
    });
  });
  /* The title is set twice, in one ink per ground: white over the night, ink over the disc. Each copy is cut to its
     ground by the disc's circle, and both pass behind the mark, which stands in front of the title. */
  const heroW = $('.hero-title'), heroK = heroW.cloneNode(true);
  heroK.classList.add('on-disc');
  heroW.after(heroK);
  const silMask = (a) => `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.w} ${L.h}"><g transform="translate(0,${L.h}) scale(.1,-.1)">` +
    `<path fill="#000" fill-opacity="${a}" d="${L.sil}"/></g></svg>`)}")`;
  const silUrls = Array.from({ length: 11 }, (_, i) => silMask(i / 10));
  /* The eclipse line, too: white over the discs and over the way through them, ink over the paper and over the
     light core the seven make once they are one (splitAt sets the shapes from the discs' own places). */
  const giant = $('.giant'), splitK = document.createElement('div');
  splitK.className = 'split';
  giant.before(splitK); splitK.appendChild(giant);
  const splitW = splitK.cloneNode(true);
  splitW.classList.add('lit'); splitK.after(splitW);

  /* the card's week, set plain; no ink is tied to a day */
  const lv = $('.levels');
  if (lv) {
    lv.style.gridTemplateColumns = `repeat(${LEVELS.length}, 1fr)`;
    LEVELS.forEach((d) => { const li = document.createElement('li'); li.textContent = d; lv.appendChild(li); });
  }
  /* the key to the sheet: each number the light prints in a cell names one ink, the same nine the shader takes
     from ramp 18; its numeral in ink or white by the same rule the cells use */
  const key = $('.key');
  if (key) {
    LI.rampCss(18, 9).forEach((c, i) => {
      const li = document.createElement('li');
      const v = c.match(/\d+/g).map((x) => +x / 255);
      li.textContent = i + 1;
      li.style.background = c;
      li.style.color = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] > 0.40 ? '#0b0a12' : '#fafaf7';
      key.appendChild(li);
    });
  }
  /* V's lines sit on a slab of the ink of the level they cross: the deepest step of that level's ramp (14 to 17) */
  $$('.ew[data-at^="eye:"]').forEach((el) => {
    const x = Math.min(1, Math.max(0, parseFloat(el.dataset.at.slice(4)) / 0.84));
    const z = 3.1 * (0.5 * x * x * (3 - 2 * x) + 0.5 * x);
    const row = LI.rampDefs[14 + (Math.max(0, Math.floor(z - 0.3)) % 4)];
    el.style.backgroundColor = row[row.length - 1][1];
  });

  /* the reading copy: every word of the page once, in order, as text that stays in the accessibility tree. In the
     live page each page of it stands, out of sight, at the place its words are on screen, so a link to it, a
     screen reader moving through it and the browser's own scroll all land there. */
  const pages = $$('#read .pg').map((el) => ({ el, at: at(el.dataset.at), id: el.id }));
  const pageOf = Object.fromEntries(pages.filter((p) => p.id).map((p) => [p.id, p]));

  const rail = $('.rail');
  /* a section's first words: its title, heading or first line, up to the first line break */
  const firstWords = (id) => {
    const pg = pageOf[id], h = pg && pg.el.querySelector('.ttl, h2, .say');
    if (!h) return id;
    let s = '';
    for (const n of h.childNodes) { if (n.nodeName === 'BR') break; s += n.textContent; }
    return s.trim();
  };
  RAIL.forEach((r, i) => {
    const a = document.createElement('a');
    a.href = '#' + r.id;
    a.dataset.rail = i;
    a.setAttribute('aria-label', firstWords(r.id));
    a.style.setProperty('--dot', r.css || r.color);   /* VII's is the page's lime, the waitlist button's own */
    a.innerHTML = '<i aria-hidden="true"></i>';
    rail.appendChild(a);
  });
  const railLinks = $$('a', rail);
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-loop]')) { e.preventDefault(); again(); return; }
    const a = e.target.closest('a[href^="#"]');
    if (a && a.getAttribute('href') === '#join') { e.preventDefault(); setHash('join'); toJoin(); return; }
    if (!a || mode === 'static') return;
    /* the start has no address; every other place is its page's id, so the browser lands there and keeps it in
       the history */
    if (a.getAttribute('href') === '#') { e.preventDefault(); toPlace(0); setHash(''); }
  });
  function toPlace(v) { scrollTo(0, v * SH); }
  function setHash(h, replace) {
    try {
      const url = location.pathname + location.search + (h ? '#' + h : '');
      if (replace) history.replaceState(history.state, '', url); else history.pushState(null, '', url);
    } catch (e) { /* a sandboxed frame may refuse */ }
  }
  /* ---------- the waitlist ----------
     The button carries the reader to the last frame along the film itself: the scroll runs forward, eased, in at
     most 1.6 s, while the film runs dark in step with its speed (so its scenes never flash past). Once it has run
     dark the veil stays up until the last frame has been drawn under it; then it lifts, and only then does the form
     show and take the caret, so the form never stands over a frame the film has not reached. While the veil is up the
     film is not drawn at all (it holds its last frame, nearly unseen), so a slow screen spends nothing on the scenes
     it passes and the last frame is ready sooner. Any scroll, touch or key of the reader's own stops it where it is.
     With reduced motion it is one cut; on the pages without WebGL the link goes to the form. */
  const joinEl = $('#join'), joinField = $('#join-email'), joinGo = $('.join-go'), joinNote = $('#join-note'), veilEl = $('.run-veil'), ctaEl = $('.hud-cta');
  const FORM = window.LI_FORM || {}, endpoint = String(FORM.action || '').trim();
  const easeIO = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2);
  const easeIOd = (u) => (u < 0.5 ? 12 * u * u : 3 * Math.pow(2 - 2 * u, 2));
  let run = null;   /* { from, d, T, t0, u, fix, done, held, ht, v0, arrive, lift, hold } */
  function runTo(v, done) {
    const from = clamp(scrollY / SH, 0, TOTAL), d = v - from;
    stopRun();
    if (mode !== 'live' || Math.abs(d) < 0.05) { scrollTo(0, v * SH); if (done) requestAnimationFrame(() => done()); return; }
    run = { from, d, T: Math.min(1.6, 0.6 + 0.025 * Math.abs(d)), t0: performance.now(), u: 0, fix: -1, done, held: false, arrive: 0, lift: 0, hold: 0 };
    document.body.classList.add('running');
  }
  function stopRun() { if (!run) return; run = null; veil(0); document.body.classList.remove('running'); }
  ['wheel', 'touchstart', 'pointerdown'].forEach((k) => addEventListener(k, stopRun, { passive: true }));
  addEventListener('keydown', (e) => { if (run && e.key !== 'Tab' && e.key !== 'Shift') stopRun(); });
  let veilV = -1;
  function veil(v) {
    if (!veilEl || Math.abs(v - veilV) < 0.002) return;
    veilV = v;
    if (v <= 0) veilEl.removeAttribute('style'); else veilEl.style.setProperty('--veil', v.toFixed(3));
  }
  /* where the run is now; its speed, in screens a second, sets how dark the film runs, and once it has run dark it
     goes wholly dark (the night's ink, nothing of the held frame showing) until it has arrived: the last frame is
     drawn twice under the veil, then the veil lifts over 0.26 s */
  function runStep() {
    const now = performance.now();
    if (run.arrive) {
      if (++run.arrive === 3) run.lift = now;
      if (run.arrive < 3) return;
      const k = clamp((now - run.lift) / 260);
      veil(run.hold * (1 - k * k * (3 - 2 * k)));
      if (k >= 1) { const done = run.done; run = null; veil(0); document.body.classList.remove('running'); if (done) done(); }
      return;
    }
    const u = run.fix >= 0 ? run.fix : Math.min(1, (now - run.t0) / 1000 / run.T);
    run.u = u;
    scrollTo(0, (run.from + run.d * easeIO(u)) * SH);
    const v = run.d * easeIOd(u) / run.T;
    if (run.fix >= 0) flow = v;   /* a held moment of the run has the run's own rate */
    const vs = 0.93 * ss(3, 12, Math.abs(v));
    if (!run.held && vs > 0.5) { run.held = true; run.ht = now; run.v0 = vs; }
    veil(run.held ? run.v0 + (1 - run.v0) * clamp((now - run.ht) / 180) : vs);
    if (u >= 1 && run.fix < 0) { run.arrive = 1; run.hold = veilV > 0 ? veilV : 0; }
  }
  /* the film is not drawn while the run holds it dark, and the words on it wait with it */
  const filmHeld = () => !!(run && !run.arrive && run.held);
  let heldShown = false;
  function toJoin() {
    if (!joinEl) return;
    const land = () => { if (joinEl.dataset.state !== 'done') joinField.focus({ preventScroll: mode !== 'static' }); else joinNote.focus({ preventScroll: true }); };
    if (mode === 'static') { joinEl.scrollIntoView({ block: 'center' }); land(); return; }
    runTo(TOTAL, land);
  }
  /* a key that reaches the form from anywhere else on the journey takes the reader there too */
  if (joinEl) joinEl.addEventListener('focusin', () => {
    if (mode === 'static' || run || scrollY / SH > TOTAL - 0.12) return;
    runTo(TOTAL);
  });
  /* the form: one address, sent as it is to the address in LI_FORM; only a 2xx is a sign-up */
  if (joinEl) {
    const say = (k) => { joinNote.textContent = k ? joinEl.dataset[k] || '' : ''; };
    const state = (k) => { joinEl.dataset.state = k; };
    const looksRight = (v) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v) && joinField.checkValidity();
    let tried = false;
    joinGo.disabled = !endpoint;
    say(endpoint ? '' : 'closed');
    state('idle');
    const check = () => {
      const v = joinField.value.trim(), ok = looksRight(v);
      joinField.setAttribute('aria-invalid', ok ? 'false' : 'true');
      say(ok ? '' : v ? 'invalid' : 'empty');
      return ok;
    };
    joinField.addEventListener('input', () => { if (tried && joinEl.dataset.state !== 'sending') check(); });
    joinEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!endpoint || joinEl.dataset.state === 'sending' || joinEl.dataset.state === 'done') return;
      tried = true;
      joinField.value = joinField.value.trim();
      if (!check()) { joinField.focus(); return; }
      state('sending'); say('sending');
      joinGo.setAttribute('aria-busy', 'true'); joinGo.disabled = true; joinField.readOnly = true;
      const ctl = 'AbortController' in window ? new AbortController() : null, timer = setTimeout(() => ctl && ctl.abort(), 15000);
      let ok = false;
      try {
        const json = !!FORM.json;
        const r = await fetch(endpoint, {
          method: (FORM.method || 'POST').toUpperCase(),
          headers: json ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
          body: json ? JSON.stringify({ email: joinField.value }) : new FormData(joinEl),
          signal: ctl ? ctl.signal : undefined,
        });
        ok = r.ok;
      } catch (err) { ok = false; }
      clearTimeout(timer);
      joinGo.removeAttribute('aria-busy'); joinField.readOnly = false;
      if (ok) {
        state('done'); say('done');
        joinNote.setAttribute('tabindex', '-1'); joinNote.focus({ preventScroll: true });
      } else {
        state('error'); say('error'); joinGo.disabled = false; joinField.focus({ preventScroll: true });
      }
    });
  }
  /* the form's place, on the last frame: over the wordmark's right end, level with "Introducing" over its left; on a
     tall screen under the wordmark, where the last line makes room for it (--join-h). Read from the wordmark at rest
     (measure); the form takes the last frame's small drift with the pointer (updatePlanes) */
  const finWord = $('.fin-word');
  function placeJoin() {
    if (!joinEl || !finWord || mode === 'static') return;
    const r = finWord.getBoundingClientRect(), tall = root.classList.contains('tall');
    const st = joinEl.style;
    root.style.setProperty('--join-h', joinEl.offsetHeight.toFixed(1) + 'px');
    if (tall) {
      const w = Math.min(460, 0.88 * W);
      st.setProperty('--jx', ((W - w) / 2).toFixed(1) + 'px'); st.setProperty('--jw', w.toFixed(1) + 'px');
      st.setProperty('--jy', (r.bottom + 16).toFixed(1) + 'px'); st.removeProperty('--jb');
    } else {
      const w = Math.min(460, 0.46 * W);
      st.setProperty('--jx', (r.right - w).toFixed(1) + 'px'); st.setProperty('--jw', w.toFixed(1) + 'px');
      st.setProperty('--jb', (H - r.top + 12).toFixed(1) + 'px'); st.removeProperty('--jy');
    }
  }

  /* the last frame is the first: step across without traveling back, and let the disc's light print the title again */
  function again() {
    const t = $$('.hero-title');
    t.forEach((x) => x.classList.add('again'));
    toPlace(0);
    setHash('');
    s = sR = prevS = 0;
    printT = 0.12;
    void t[0].offsetWidth;
    setTimeout(() => t.forEach((x) => x.classList.remove('again')), 60);
  }

  /* II: words that ride the discs.
     data-orb: in the part of that disc no other covers. data-mid: where those discs all overlap.
     data-pair: where two neighbors around the seventh overlap. data-win: when, as fade-in start, in, out,
     fade-out end, in screens from the start of the scene, with ';' between windows. */
  const vls = $$('.vl').map((el) => {
    const d = el.dataset, nums = (t) => t.split(',').map(Number);
    return {
      el, a: 0, vis: false, k: +(d.k || 1),
      /* data-fix: a phrase, set at one size whatever the size of its disc */
      fix: d.fix != null,
      orb: d.orb != null ? +d.orb : -1,
      mid: d.mid ? nums(d.mid) : null,
      pair: d.pair ? nums(d.pair) : null,
      wins: (d.win || '').split(';').filter(Boolean).map((w) => nums(w).map((t) => t / STAGE.len)),
    };
  });
  function placeWords(P) {
    if (!vls.length) return;
    const o = P.orbs, pr = P.p;
    const hide = (v) => { v.a = 0; if (v.vis) { v.el.style.visibility = 'hidden'; v.vis = false; } };
    if (!o) { vls.forEach(hide); return; }
    /* the middle of the first two discs moves to the middle of three as the third arrives */
    const w2 = ss(STAGE.third[0], STAGE.third[1], pr), hub = o[6];
    for (const v of vls) {
      let a = 0;
      for (const w of v.wins) a = Math.max(a, ss(w[0], w[1], pr) * (1 - ss(w[2], w[3], pr)));
      if (a < 0.005) { hide(v); continue; }
      v.a = a;
      let x = 0, y = 0, sc = 1;
      if (v.orb >= 0) {
        const q = o[v.orb], g = v.orb < 3 ? 0 : 3, wt = g === 0 ? w2 : 1;
        const gx = (o[g][0] + o[g + 1][0] + wt * o[g + 2][0]) / (2 + wt), gy = (o[g][1] + o[g + 1][1] + wt * o[g + 2][1]) / (2 + wt);
        const dx = q[0] - gx, dy = q[1] - gy, d = Math.hypot(dx, dy) || 1;
        /* half a radius out from its center is the middle of its own part. While there are only two,
           the line of centers runs through that spot, so the word rides above it. */
        x = q[0] + (dx / d) * q[2] * 0.5;
        y = q[1] + (dy / d) * q[2] * 0.5 + (g === 0 ? q[2] * 0.28 * (1 - w2) : 0);
        sc = v.fix ? 1 : q[2] / 0.22;
      } else if (v.mid) {
        for (const i of v.mid) { x += o[i][0]; y += o[i][1]; }
        x /= v.mid.length; y /= v.mid.length;
        sc = o[v.mid[0]][2] / 0.22;
      } else if (v.pair) {
        const A = o[v.pair[0]], B = o[v.pair[1]];
        const dx = (A[0] + B[0]) / 2 - hub[0], dy = (A[1] + B[1]) / 2 - hub[1], d = Math.hypot(dx, dy) || 1;
        x = hub[0] + (dx / d) * hub[2] * 1.24; y = hub[1] + (dy / d) * hub[2] * 1.24;
      }
      /* a word its disc would set under 12 px is left out rather than printed too small to read */
      if (v.fs && v.fs * sc < 12) { hide(v); continue; }
      v.el.style.transform = `translate3d(${(W / 2 + x * U).toFixed(1)}px,${(H / 2 - y * U).toFixed(1)}px,0) translate(-50%,-50%) scale(${sc.toFixed(3)})`;
      v.el.style.opacity = a.toFixed(3);
      if (!v.vis) { v.el.style.visibility = 'visible'; v.vis = true; }
    }
  }

  const planes = $$('.pl').map((el) => ({
    el,
    at: at(el.dataset.at),
    hold: +(el.dataset.hold ?? 0.3),
    k: +(el.dataset.k ?? 1.6),
    slow: +(el.dataset.slow ?? 0.12),
    eIn: +(el.dataset.in ?? 1.15),
    eOut: +(el.dataset.out ?? 1.2),
    stop: 'stop' in el.dataset,
    /* data-still: a line held at its set size, faded in and out over data-in and data-out screens around its hold;
       with data-wipe it is printed instead: it comes in from its foot up and leaves the same way, never scaled */
    still: 'still' in el.dataset,
    wipe: 'wipe' in el.dataset,
    /* data-wipe="down": printed from its head down instead, so a line that opens with a lead-in reads in order */
    down: el.dataset.wipe === 'down',
    morph: el.classList.contains('morph'),
    /* data-w: the weights a morphing word runs between, far to near */
    w: (el.dataset.w || '100,640').split(',').map(Number),
    /* data-drive: a thing that drives rather than approaches. It keeps its size, comes in from the right and
       leaves to the left; the number is how far it travels, in screen widths per unit of distance */
    drive: +(el.dataset.drive ?? 0),
    tilt: +(el.dataset.tilt ?? 0),
    /* data-chrome: words lettered in chrome (js/chrome.js), painted at every size the plane reaches */
    chrome: el.dataset.chrome && LI.chrome ? LI.chrome.line(el, { top: 'still' in el.dataset ? 1 : Math.exp(+(el.dataset.out ?? 1.2)) }) : null,
    cx: 0, cy: 0, vis: false, own: null,
  }));
  /* where a plane is half in on its way toward you: its opacity reaches 0.5 at e = -0.725 eIn */
  const halfIn = (p) => p.still ? p.at - p.hold - 0.5 * p.eIn : p.at - (p.hold + Math.max(0, 0.725 * p.eIn - p.hold * p.slow) / p.k);
  for (const r of RAIL) {
    const p = planes.find((q) => q.el.dataset.at === r.at);
    r.on = r.id === 'hero' ? 0 : p ? halfIn(p) : at(r.at);
  }

  function measure() {
    for (const p of planes) { p.el.style.transform = 'none'; if (p.chrome) p.chrome.release(); }
    for (const p of planes) {
      const r = p.el.getBoundingClientRect();
      p.cx = r.left + r.width / 2 - W / 2;
      p.cy = r.top + r.height / 2 - H / 2;
      p.h = r.height;
      if (p.chrome) p.rect = r;
    }
    /* chrome pictures are placed while every plane is still at rest */
    for (const p of planes) if (p.chrome && p.rect) p.chrome.place(p.rect, W, H, U, { right: railClear(p) });
    placeJoin();
    if (mode === 'stills') drawn = -1;
  }
  /* The chrome letters keep clear of the side rail's dots by at least the rail's own margin from the screen's edge,
     wherever the pointer carries the
     plane (updatePlanes moves it by up to H * 0.022 * mx, mx reaching W / 2U at the screen's edge). Where the rail is a
     strip across the top (a narrow screen) it sets no limit. */
  function railClear(p) {
    if (!rail || getComputedStyle(rail).display === 'none') return Infinity;
    const r = rail.getBoundingClientRect();
    if (!r.width || r.width > r.height) return Infinity;
    return r.left - (W - r.right) - H * 0.022 * (W / 2 / U);
  }

  /* ---------- the field ---------- */
  const field = LI.Field(glc);
  if (!field) mode = 'static';
  else field.onlost = () => { if (mode !== 'static') enterStatic(); };
  const orbBuf = new Float32Array(21);

  function resize() {
    const w0 = W, s0 = SH ? clamp(scrollY / SH, 0, TOTAL) : -1;
    W = root.clientWidth || innerWidth; H = root.clientHeight || innerHeight;
    U = Math.min(H, W / 1.15); asp = W / U; hy = H / U / 2;
    /* the type is sized and placed in the unit the field draws its subjects in (styles.css, --U: a hundredth of U) */
    root.style.setProperty('--U', (U / 100).toFixed(4) + 'px');
    dpr = field ? field.resize(W, H) : 1;   /* buffer px per CSS px: whole device pixels, up to 3x (field.js) */
    ndpr = Math.min(window.devicePixelRatio || 1, 2);
    net.width = Math.floor(W * ndpr); net.height = Math.floor(H * ndpr);
    /* a new width, or a large change of height, is a new window: keep the place on the journey */
    const moved = !SH || W !== w0 || Math.abs(H - SH) > 0.25 * SH;
    if (moved) SH = H;
    track.style.height = (TOTAL * SH + H) + 'px';
    for (const pg of pages) { pg.el.style.setProperty('--y', (pg.at * SH).toFixed(1) + 'px'); pg.el.style.setProperty('--h', SH + 'px'); }
    if (moved && s0 >= 0 && mode !== 'static') scrollTo(0, s0 * SH);
    placeJoin();
    /* sized for a disc of radius 0.22; placeWords scales each word with its disc, and leaves phrases alone */
    /* larger in the middle, and larger again where the screen is tall and the discs are small */
    const tall = hy > 0.62;
    for (const v of vls) {
      if (v.pair) continue;
      const fs = v.fix ? Math.max(10.5, U * 0.0225) * v.k : U * (v.mid ? (tall ? 0.046 : 0.042) : (tall ? 0.048 : 0.0418)) * v.k;
      v.el.style.fontSize = fs.toFixed(1) + 'px';
      /* the size it prints at, for the check in placeWords; the mark among the discs is a drawing, not a word */
      v.fs = v.fix || 'logo' in v.el.dataset ? 0 : fs;
    }
    root.classList.toggle('tall', tall);
    /* twice: the words' heights under the threes depend on the width the first pass gives them */
    layTall(); setDuo(); layTall(); setDuo();
    layHero();
    layStats();
    layBoards();
    measure();
  }
  /* where the two threes stand side by side, so a line of words can be set under each */
  function setDuo() {
    const xs = [];
    [0, 3].forEach((g, j) => {
      const p = [0, 1, 2].map((i) => keyTriads(STAGE.duo, g + i)), r = p[0][2];
      const x = (p[0][0] + p[1][0] + p[2][0]) / 3, y = (p[0][1] + p[1][1] + p[2][1]) / 3;
      xs.push(x * U);
      root.style.setProperty(`--duo${j}-x`, (x * U).toFixed(1) + 'px');
      root.style.setProperty(`--duo${j}-y`, ((1.5774 * r - y) * U).toFixed(1) + 'px');
      /* as wide as its three, or wider where the threes are small, but never into its neighbor's words */
      const apart = Math.abs(xs[j] - xs[0]) || Math.abs(2 * x * U);
      const edge = 2 * (W / 2 - Math.abs(x * U) - (LAY.rg || 16));
      root.style.setProperty('--duo-w', Math.max(120, Math.min(apart - 24, edge, Math.max(3.1 * r * U, Math.min(apart - 24, 46.5 * U)))).toFixed(1) + 'px');
    });
  }
  addEventListener('resize', resize);

  /* ---------- the band under the top bar, and II on a tall screen ---------- */
  /* No words stand in the band under the top bar: its foot, or the foot of the rail's strip of dots under it on a
     narrow screen (the dots as drawn, the current one's ring included, not their taller touch targets), and a margin. */
  function bandFoot() {
    const top = $('.hud-top');
    let b = top ? top.getBoundingClientRect().bottom : 0;
    if (rail && getComputedStyle(rail).display !== 'none') {
      const r = rail.getBoundingClientRect(), d = rail.querySelector('a i');
      if (r.width > r.height && d) { const q = d.getBoundingClientRect(); b = Math.max(b, q.top + q.height / 2 + 10); }
    }
    return b + 12;
  }
  /* The gutter at the right that no line of words enters: from the rail's left edge, less the rail's own margin
     from the screen's edge, to the screen's edge (as the chrome lines keep clear of it, railClear). Where the rail
     runs across the top, the page's side gutter. */
  function railGutter() {
    const gr = parseFloat(getComputedStyle(document.body).paddingRight) || 16;
    if (!rail || getComputedStyle(rail).display === 'none') return gr;
    const r = rail.getBoundingClientRect();
    if (!r.width || r.width > r.height) return gr;
    return (W - r.left) + (W - r.right);
  }
  /* VIII's chart: the height of its 100 % guide over its foot, in U (the shader's uChartH, drawStats, and the cove,
     whose posts and horizon are drawn from it). On a wide screen 0.40, as the sheet is drawn at 16:9. On a tall one
     the figure stands under the heading, and the bars grow up to it: to the foot of the rows of results on a phone
     (styles.css, .ch-rows), to the foot of the figure and the count printed over its bar elsewhere. */
  const CHART = { HH: 0.4 };
  function layStats() {
    CHART.HH = Math.min(0.40, hy * 0.8);
    if (!LAY.on) { layStatsWide(); return; }
    const head = $('#stage .st-head'), big = $('#stage .st-big');
    if (!head || !big) return;
    const fy = head.offsetTop + head.offsetHeight + Math.max(10, 0.012 * H);
    root.style.setProperty('--st-fig-y', fy.toFixed(1) + 'px');
    let above = fy + 0.85 * (parseFloat(getComputedStyle(big).fontSize) || 0);
    if (W <= 760) {
      /* the rows' own height, read with the chart laid out out of sight */
      root.style.setProperty('--st-rows-y', (above + 14).toFixed(1) + 'px');
      buildChart();
      const st = chart.el.style, d = st.display, v = st.visibility;
      st.visibility = 'hidden'; st.display = 'block';
      const rh = chart.rows ? chart.rows.offsetHeight : 5 * 27;
      st.display = d; st.visibility = v;
      above += 14 + rh;
    } else above += 24;
    CHART.HH = clamp((H - 0.17 * U - above - 28) / U, Math.min(0.40, hy * 0.8), hy * 0.95);
  }
  /* On a wide screen the heading block (the heading over its source line) and the figure beside it are one band:
     the figure's cap height runs from the heading's cap top to the source line's last baseline, so the two share a
     top and a foot. Montserrat's caps stand .70 em; its ascent is .968 em and its descent .251 em; JetBrains Mono's
     are 1.02 and .30. The figure is never wider than the room right of the heading block allows. */
  function layStatsWide() {
    const head = $('#stage .st-head'), big = $('#stage .st-big');
    if (!head || !big) return;
    const h2 = head.querySelector('h2'), src = head.querySelector('p.mono');
    if (!h2 || !src) return;
    const px = (el, k) => parseFloat(getComputedStyle(el)[k]) || 0;
    const f2 = px(h2, 'fontSize'), l2 = px(h2, 'lineHeight') || f2;
    const capTop = head.offsetTop + h2.offsetTop + (l2 - 1.219 * f2) / 2 + 0.268 * f2;
    const fs = px(src, 'fontSize'), ls = px(src, 'lineHeight') || fs * 1.45;
    const base = head.offsetTop + src.offsetTop + src.offsetHeight - (ls - 1.32 * fs) / 2 - 0.30 * fs;
    let F = (base - capTop) / 0.70;
    const room = W - (head.offsetLeft + head.offsetWidth) - railGutter() - Math.max(40, 0.04 * W);
    F = Math.max(48, Math.min(F, room / 2.55));
    root.style.setProperty('--st-big-size', F.toFixed(1) + 'px');
    root.style.setProperty('--st-big-top', (capTop - 0.0835 * F).toFixed(1) + 'px');
  }
  /* On a tall screen each of II's figures and the words that go with it are one group, set in the middle of the
     screen below the band: the figure as large as the screen allows once its words have their room. The words'
     heights are read from the page, so they follow the type sizes in styles.css. Sizes in U, places in U from the
     middle, as keyTriads takes them. */
  const LAY = { on: false, stack: false, B: 0, home: 0.3, r3: 0.22, k3: { r: 0.2, ya: 0.5, yb: -0.5, cy: 0.08 }, k4: { r: 0.2, cy: 0.2 } };
  function layTall() {
    LAY.on = hy > 0.62;
    if (!LAY.on) { LAY.stack = false; root.classList.remove('stack3'); }
    const B = (LAY.B = bandFoot());
    root.style.setProperty('--band', B.toFixed(1) + 'px');
    LAY.rg = railGutter();
    root.style.setProperty('--rg', LAY.rg.toFixed(1) + 'px');
    if (!LAY.on) return;
    const foot = Math.max(24, 0.04 * H), avail = H - B - foot, gap = Math.max(20, 0.045 * U);
    const hOf = (sel) => Math.max(0, ...$$(sel).map((e) => e.offsetHeight));
    /* the two discs, then three, and the words under the three: the figure as large as leaves room for the
       tallest of act one's blocks; the group set in the middle by the blocks' mean height, so a one-line block
       does not stand over an empty foot */
    const hs = $$('#stage .blk.right').map((e) => e.offsetHeight), h1 = Math.max(0, ...hs), hm = hs.length ? hs.reduce((a, b) => a + b, 0) / hs.length : 0;
    const r3 = clamp((avail - gap - h1) / (2.866 * U), 0.14, 0.30), fig = 2.866 * r3 * U;
    const t1 = B + clamp((avail - fig - gap - hm) / 2, 0, Math.max(0, avail - fig - gap - h1));
    LAY.r3 = r3; LAY.home = (H / 2 - t1) / U - 1.2887 * r3;
    /* the column of words starts where the figure does */
    const left = Math.max(16, W / 2 - 1.5 * r3 * U);
    root.style.setProperty('--act1-y', (t1 + 2.866 * r3 * U + gap).toFixed(1) + 'px');
    root.style.setProperty('--act1-x', left.toFixed(1) + 'px');
    /* the two threes stand one above the other where that lets them be larger than side by side (and always on a
       phone, where words under two threes side by side would be too narrow) */
    root.classList.add('stack3');
    const hcS = hOf('#stage .cap');
    root.classList.remove('stack3');
    const hcW = hOf('#stage .cap'), edge = (W / 2 - LAY.rg) / U;
    const rS = clamp((avail - 2 * (12 + hcS) - 16) / (6.3096 * U), 0.10, 0.26), rW = Math.min(0.18, asp * 0.145, (edge - 0.02) / 3);
    LAY.stack = W < 700 || rS > rW;
    root.classList.toggle('stack3', LAY.stack);
    const hc = LAY.stack ? hcS : hcW;
    if (LAY.stack) {
      /* the two threes, one above the other, each with its words under its ring (1.5774 r) */
      const fixed = 2 * (12 + hc) + 16;
      const r = clamp((avail - fixed) / (6.3096 * U), 0.10, 0.26), R = 1.5774 * r, free = Math.max(0, avail - fixed - 4 * R * U);
      const ya = (H / 2 - B - free / 2) / U - R;
      LAY.k3 = { r, ya, yb: ya - 2 * R - (12 + hc + 16) / U };
    } else {
      /* side by side, as on a wide screen, the pair and the words under it in the middle of the screen, the
         second three short of the rail's gutter */
      const r = rW;
      const g = Math.max(22, 0.04 * H), top = B + Math.max(0, (avail - 2.866 * r * U - g - hc) / 2);
      LAY.k3 = { r, cy: (H / 2 - top) / U - 1.2887 * r, cx: Math.min(0.36, asp / 2 - 1.5774 * r - 0.035, edge - 1.5 * r) };
    }
    /* the six-pointed star (2 r round its middle) and the sentence under it */
    const h4 = hOf('#stage .blk.bottom.wide');
    const r4 = clamp((avail - gap - h4) / (4 * U), 0.10, 0.24), g4 = 4 * r4 * U + gap + h4, t4 = B + Math.max(0, (avail - g4) / 2);
    LAY.k4 = { r: r4, cy: (H / 2 - t4) / U - 2 * r4 };
    root.style.setProperty('--act4-y', (t4 + 4 * r4 * U + gap).toFixed(1) + 'px');
  }

  /* ---------- II: where the seven discs stand ---------- */
  /* Discs 0, 1, 2 are one three and 3, 4, 5 another; 6 is the one they end up around. */
  function keyTriads(k, i) {
    const tall = LAY.on;
    const ox = asp / 2 + 0.24, oy = hy + 0.24;
    const tri = (C, r, j) => { const a = ([150, 30, 270][j] * Math.PI) / 180; return [C[0] + r * 0.5774 * Math.cos(a), C[1] + r * 0.5774 * Math.sin(a), r]; };
    /* the figure keeps one place while it grows from two to three, so the words beside it keep theirs; on a wide
       screen it keeps the place it has at 16:9, so the words (placed in U from the middle) stay beside it */
    const home = [tall ? 0 : -Math.min(asp, 1.935) * 0.2, tall ? LAY.home : 0];
    /* a little smaller where the screen is nearly square, so it keeps clear of the words */
    const r3 = tall ? LAY.r3 : Math.min(0.22, asp * 0.155);
    if (k === 1 && i < 2) { const r = r3 * 0.955; return [home[0] + (i ? r : -r) / 2, home[1], r]; }
    if (k === 2 && i < 3) return tri(home, r3, i);
    if (k === 3 && i < 6) {
      /* side by side, or one above the other where the screen is tall */
      if (LAY.stack) {
        /* one above the other, each with its words right under it (layTall) */
        const q = LAY.k3;
        return tri([0, i < 3 ? q.ya : q.yb], q.r, i % 3);
      }
      /* smaller where the window is short, so the line of words under each three still clears the foot */
      const r = tall ? LAY.k3.r : Math.min(0.18, asp * 0.145, (H / 2 - 137 + 0.08 * U) / (1.5774 * U)), cx = tall ? LAY.k3.cx : Math.min(0.36, asp / 2 - 1.5774 * r - 0.035);
      return tri([i < 3 ? -cx : cx, tall ? LAY.k3.cy : 0.08], r, i % 3);
    }
    if (k === 4) {
      /* the two threes become the two triangles of a six-pointed star */
      /* the outer ring is 2.35 r: in a short window the figure shrinks to leave room for the sentence under it */
      const r = tall ? LAY.k4.r : Math.min(0.15, (H - 175) / (4.7 * U)), C = [0, tall ? LAY.k4.cy : 0.085];
      if (i === 6) return [C[0], C[1], r];
      const a = ([150, 30, 270, 90, 330, 210][i] * Math.PI) / 180;
      return [C[0] + r * Math.cos(a), C[1] + r * Math.sin(a), r];
    }
    if (k === 5) return [0, 0, 0.25];
    const off = [[-ox, 0.12], [ox, -0.12], [0, -oy], [ox, 0.5], [ox + 0.3, -0.05], [ox, -0.6], [0, -oy]][i];
    return [off[0], off[1], 0.2];
  }
  /* II opens with I's disc already in its place as the first of the two, and the second printed beside it: it
     appears whole, a little off register (TS-06), and settles into register (screens from II's start) */
  const PRINT2 = { at: 0.10, settle: 0.22, slip: [-5, -7] };
  /* which discs a layout has not put on the sheet yet, and how far off register each lands (CSS px) */
  const offStage = (k, i) => k === 0 || (k === 1 && i >= 2) || (k === 2 && i >= 3) || (k === 3 && i === 6);
  const SLIP = [[-5, -7], [-5, -7], [6, -5], [-6, 5], [5, 6], [-4, -6], [6, 4]];
  function relOrbs(pr) {
    const st = STAGE.stops;
    let n = st.length - 1;
    for (let j = 1; j < st.length; j++) if (pr < st[j][0]) { n = j - 1; break; }
    const sa = st[n], sb = st[Math.min(n + 1, st.length - 1)];
    const ka = sa[2], kb = sb[2], u = sb === sa || pr <= sa[1] ? 0 : ss(sa[1], sb[0], pr);
    const out = [];
    for (let i = 0; i < 7; i++) {
      const a = keyTriads(ka, i), b = keyTriads(kb, i);
      if (offStage(ka, i)) {
        /* a disc not yet on the sheet is printed, not carried in: it appears whole in its place, a little off
           register, as the others come to rest, and settles into register */
        if (offStage(kb, i) || u < 0.8) { out.push([b[0], b[1], 0]); continue; }
        const e = 1 - ss(0.8, 1, u), sl = SLIP[i];
        out.push([b[0] + sl[0] * e / U, b[1] - sl[1] * e / U, b[2]]);
        continue;
      }
      out.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]);
    }
    if (pr < st[1][0]) {
      out[0] = keyTriads(1, 0);
      const k = keyTriads(1, 1), x = pr * STAGE.len;
      if (x < PRINT2.at) out[1] = [k[0], k[1], 0];
      else {
        const e = 1 - ss(PRINT2.at, PRINT2.at + PRINT2.settle, x);
        out[1] = [k[0] + PRINT2.slip[0] * e / U, k[1] - PRINT2.slip[1] * e / U, k[2]];
      }
    }
    return out;
  }

  /* ---------- s → everything the shader needs ---------- */
  function params(s) {
    let i = SCENES.length - 1;
    for (let j = 0; j < SCENES.length; j++) if (s < SCENES[j].start + SCENES[j].len) { i = j; break; }
    const sc = SCENES[i];
    const pr = clamp((s - sc.start) / sc.len);
    const P = { id: sc.id, scene: i, p: pr, scene2: 0, p2: 0, mix: 0, portal: 0, cam: -2.2, zoom: 0, lime: 0, vortex: 0, orbs: null, end: endOf(s) };
    /* I's disc goes to where II's first disc stands */
    if (sc.id === 'hero') P.heroTo = keyTriads(1, 0);
    /* from the turn inside the sun on, the end's own worlds draw: the night, the inside of the first disc, the first disc */
    if (P.end >= END.b[2]) { P.scene = SCENES.length - 1; P.id = 'space'; }
    if (sc.id === 'rel') {
      P.orbs = relOrbs(pr);
      const x = clamp((pr - STAGE.portal) / (1 - STAGE.portal));
      P.portal = x > 0 ? 1.6 * Math.pow(x, 2.4) + 1e-4 : 0;
      P.cam = -2.2 + 0.7 * x;
      /* the one disc is the corridor's first frame: it is carried toward the camera until its edge leaves the frame */
      if (x > 0) {
        const g = Math.exp(Math.log((Math.hypot(asp / 2, hy) + 0.03) / 0.25) * ss(0, 0.75, x));
        P.orbs.forEach((q) => { q[0] *= g; q[1] *= g; q[2] *= g; });
      }
    } else if (sc.id === 'tunnel') {
      /* slow, then faster and faster: the leap */
      P.cam = -1.5 + 13 * pr * (0.6 + 0.4 * pr * pr);
      P.vortex = ss(0.45, 0.8, pr) * (1 - ss(0.93, 1, pr));
      /* no flash: the corridor's last frame, the mark's outline, opens onto the clearing, which is IV's first frame */
    } else if (sc.id === 'eye') {
      const x = clamp(pr / 0.84);
      P.zoom = 3.1 * (0.5 * x * x * (3 - 2 * x) + 0.5 * x);
      /* the last push, into the third mark, which is already VI's sheet: it ends where VI opens, the sheet's cells a
         whole number of device pixels at scale 5.2 (as paperRest in frag.js) */
      if (pr > 0.84 && LI.logo) {
        const w = 1 / (U * dpr), S = Math.max(1, Math.floor(5.2 / 46 / w + 0.5)) * 46 * w;
        const tE = 3 + Math.log(S / 0.58) / Math.log(1 / LI.logo.cs);
        /* it keeps the speed the zoom had and comes to rest on VI's first frame */
        const u = (pr - 0.84) / 0.16;
        P.zoom = 3.1 * (2 * u * u * u - 3 * u * u + 1) + 0.16 * 1.845 * (u * u * u - 2 * u * u + u) + tE * (3 * u * u - 2 * u * u * u);
      }
    }
    /* the rate of this scene's own progress, a second */
    P.vel = flow / sc.len;
    return P;
  }

  /* ---------- planes: far, near, past ---------- */
  /* k: a still's number, when the page is shown as stills; then each plane stands at rest in its own stills only */
  function updatePlanes(s, mx, my, k) {
    for (const p of planes) {
      let e = 0;
      const u = s - p.at, au = Math.abs(u);
      if (p.chrome) p.chrome.near(k == null ? u : 0);
      if (p.still) {
        /* a line held at its set size: in the stills it stands, whole, in its own stills only */
        let op, a = 1, b = 0;
        if (k != null) op = p.own[k] ? 1 : 0;
        else {
          a = ss(-p.hold - p.eIn, -p.hold, u); b = ss(p.hold, p.hold + p.eOut, u);
          op = p.wipe ? (a > 0.001 && b < 0.999 ? 1 : 0) : a * (1 - b);
        }
        if (op <= 0.002) { if (p.vis) { p.el.style.visibility = 'hidden'; p.vis = false; } continue; }
        let tx = -mx * H * 0.022, ty = my * H * 0.022;
        if (p.chrome) { const r = p.chrome.dpr; tx = Math.round(tx * r) / r; ty = Math.round(ty * r) / r; p.chrome.show(1, settling); }
        let tf = `translate3d(${tx.toFixed(p.chrome ? 4 : 2)}px,${ty.toFixed(p.chrome ? 4 : 2)}px,0)`;
        if (p.tilt) {
          /* a card held at its size still turns to the pointer, and its hard shadow falls away from it */
          tf += ` perspective(1100px) rotateX(${(-my * p.tilt).toFixed(2)}deg) rotateY(${(mx * p.tilt).toFixed(2)}deg)`;
          const dx = p.cx + tx - mx * U, dy = p.cy + ty + my * U, dl = Math.hypot(dx, dy) || 1;
          p.el.style.setProperty('--sx', (4 * dx / dl).toFixed(2) + 'px');
          p.el.style.setProperty('--sy', (4 * dy / dl).toFixed(2) + 'px');
        }
        p.el.style.transform = tf;
        if (p.el === finEl && joinEl) joinEl.style.translate = `${tx.toFixed(2)}px ${ty.toFixed(2)}px`;
        p.el.style.opacity = op.toFixed(3);
        if (p.wipe) p.el.style.clipPath = k != null ? 'none' : p.down
          ? `inset(${(b * 112 - 6).toFixed(2)}% -6% ${((1 - a) * 112 - 6).toFixed(2)}% -6%)`
          : `inset(${((1 - a) * 112 - 6).toFixed(2)}% -6% ${(b * 112 - 6).toFixed(2)}% -6%)`;
        if (!p.vis) { p.el.style.visibility = 'visible'; p.vis = true; }
        continue;
      }
      if (k == null) {
        e = au <= p.hold ? u * p.slow : Math.sign(u) * (p.hold * p.slow + (au - p.hold) * p.k);
        if (p.stop && u > 0) e = Math.min(e, u * 0.03);
      }
      if ((k != null && !p.own[k]) || e < -p.eIn || e > p.eOut) {
        if (p.vis) { p.el.style.visibility = 'hidden'; p.vis = false; }
        continue;
      }
      const sc = Math.exp(p.drive ? e * 0.1 : e), fade = p.drive ? 0.85 : 0.45;
      let op = ss(-p.eIn, -p.eIn * fade, e) * (1 - ss(p.eOut * fade, p.eOut, e));
      let tx = (sc - 1) * p.cx - mx * H * 0.022 * sc;
      if (p.drive) tx -= Math.sign(e) * Math.pow(Math.abs(e), 1.5) * W * p.drive;
      let ty = (sc - 1) * p.cy + my * H * 0.022 * sc;
      /* the band under the top bar: a plane on its way out that grows up into it fades over the last 0.04 screens
         before its top edge reaches the band, so it never crosses the buttons */
      if (u > 0 && k == null && !p.drive && p.h && H / 2 + p.cy - p.h / 2 > LAY.B) {
        const top = (g) => H / 2 + p.cy + (g - 1) * p.cy + my * H * 0.022 * g - g * p.h / 2;
        const t0 = top(sc), t1 = top(sc * Math.exp(0.04 * p.k));
        if (t1 < t0) op *= clamp((t0 - LAY.B) / (t0 - t1));
      }
      if (p.chrome) {
        /* a chrome picture at its own size lands on whole device pixels, so it is shown exactly as painted */
        const r = p.chrome.dpr;
        if (sc === 1) { tx = Math.round(tx * r) / r; ty = Math.round(ty * r) / r; }
        p.chrome.show(sc, settling);
      }
      let tf = `translate3d(${tx.toFixed(p.chrome ? 4 : 2)}px,${ty.toFixed(p.chrome ? 4 : 2)}px,0) scale(${sc.toFixed(4)})`;
      if (p.tilt) tf += ` perspective(1100px) rotateX(${(-my * p.tilt).toFixed(2)}deg) rotateY(${(mx * p.tilt).toFixed(2)}deg)`;
      if (p.tilt || p.drive) {
        /* the pointer is VI's light (it numbers the cells): the card's and the car's shadows, a hard 4 px offset,
           fall away from it */
        const dx = p.cx + tx - mx * U, dy = p.cy + ty + my * U, dl = Math.hypot(dx, dy) || 1;
        p.el.style.setProperty('--sx', (4 * dx / dl).toFixed(2) + 'px');
        p.el.style.setProperty('--sy', (4 * dy / dl).toFixed(2) + 'px');
      }
      p.el.style.transform = tf;
      p.el.style.opacity = op.toFixed(3);
      if (!p.vis) { p.el.style.visibility = 'visible'; p.vis = true; }
      if (p.morph) {
        /* weight is distance and nothing else: thin far off, heavy as it reaches you */
        const w = lerp(p.w[0], p.w[1], ss(-1.0, 0.9, e));
        p.el.style.fontVariationSettings = `"wght" ${w.toFixed(0)}`;
      }
    }
  }

  /* ---------- II: the eclipse line's two inks; the shapes mirror sRel in frag.js ---------- */
  let splitKey = '';
  const ring = (x, y, r) => r <= 0.5 ? 'linear-gradient(#0000, #0000)'
    : `radial-gradient(circle ${r.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, #000 calc(100% - .5px), #0000 calc(100% + .5px))`;
  function splitAt(P) {
    if (P.id !== 'rel' || P.p < 0.85) return;
    const X = (x) => W / 2 + x * U, Y = (y) => H / 2 - y * U;
    /* the core reads light once the seven coincide, until the way through opens over it */
    const core = P.p >= STAGE.stops[5][0] && P.portal < 0.06 ? 0.0875 : 0;
    const shapes = [ring(X(0), Y(0), core * U), ...P.orbs.map((q) => ring(X(q[0]), Y(q[1]), q[2] * U)), ring(X(0), Y(0), P.portal * U)];
    const key = shapes.join();
    if (key === splitKey) return;
    splitKey = key;
    const n = shapes.length - 1;
    /* white: the union of the discs and the way through, less the core */
    splitW.style.maskImage = shapes.join(', ');
    splitW.style.maskComposite = ['exclude', ...Array(n).fill('add')].join(', ');
    /* ink: everything else */
    splitK.style.maskImage = ['linear-gradient(#000, #000)', ...shapes].join(', ');
    splitK.style.maskComposite = ['subtract', 'exclude', ...Array(n).fill('add')].join(', ');
  }

  /* ---------- I: the title's two inks follow the disc and stand behind the mark (mirrors heroBody in frag.js) ---------- */
  let silStep = -1;
  function heroDisc(P, introNow, mxNow, myNow) {
    /* past the first scene the disc has grown over everything and the mark has gone */
    const it = introNow * introNow * (3 - 2 * introNow), pr = P.scene > 0 ? 1 : P.p;
    /* the disc goes to its place as II's first (sHero in frag.js) */
    const to = keyTriads(1, 0), mv = ss(0.12, 0.85, pr);
    const cx = W / 2 + lerp(heroC[0] + mxNow * 0.012, to[0], mv) * U, cy = H / 2 - lerp(heroC[1] + myNow * 0.012, to[1], mv) * U;
    const rd = lerp(0.285 * heroC[2] * it, to[2], mv);
    /* the ink reaches past the rim over the hot band of the disc's light (heroLight in frag.js: orange, yellow, lime,
       teal), where white would not read; white takes over where it has cooled to cobalt, 0.075 U out (both at 3:1 or
       more for type this large, with the night's swells) */
    const r = (rd + 0.075 * it * it) * U;
    const S = rd * 0.36 / 0.285 * U, sw = S * L.w / L.h;
    const ma = Math.round(10 * it * (1 - ss(0.20, 0.90, pr)));
    const st = heroK.parentNode.style;
    st.setProperty('--dx', cx.toFixed(1) + 'px'); st.setProperty('--dy', cy.toFixed(1) + 'px');
    /* with the warp the light is pushed out from behind the title, so it stays white all over: no ink copy */
    st.setProperty('--dr', WARP ? '0px' : Math.max(0, r).toFixed(1) + 'px');
    st.setProperty('--mw', sw.toFixed(1) + 'px'); st.setProperty('--mh', S.toFixed(1) + 'px');
    st.setProperty('--mx', (cx - sw / 2).toFixed(1) + 'px'); st.setProperty('--my', (cy - S / 2).toFixed(1) + 'px');
    if (ma !== silStep) { silStep = ma; st.setProperty('--sil', silUrls[ma]); }
  }

  /* ---------- I: the opener as Julia set it, and its warp (her hero tool, V08 "Tuned") ----------
     The title and the disc are placed as she set them at 1440 x 900, 820 x 1180 and 390 x 844; between those the
     opener follows the window's shape. Each line: how it holds (left, center or right) and where, its top, as % of
     the window, its size as % of the width, its weight, tracking and line-height, and (the lead on a phone) its
     width; the lead centered on the disc. The disc: its center as % of the window, and its zoom Z (radius 0.285 Z, mark 0.36 Z, the light's depth
     scale Z, all in U). ?warp=0 shows the opener as it was. */
  const WARP = !/[?&]warp=0/.test(location.search);
  const HERO_SET = [
    { a: 390 / 844, lead: ['center', 50, 141 / 8.44, 21.1 / 3.9, 700, -0.01, 1.15, 218 / 3.9], w1: ['left', 20 / 3.9, 270 / 8.44, 47 / 3.9, 600, -0.045, 0.92, 0], w2: ['right', 20 / 3.9, 632 / 8.44, 64 / 3.9, 700, -0.045, 0.92, 0], disc: [50, 476 / 8.44, 1.841] },
    { a: 820 / 1180, lead: ['center', 50, 186 / 11.8, 29.1 / 8.2, 700, -0.01, 1.15, 0], w1: ['left', 48 / 8.2, 304 / 11.8, 116 / 8.2, 600, -0.045, 0.92, 0], w2: ['right', 48 / 8.2, 886 / 11.8, 139 / 8.2, 700, -0.045, 0.92, 0], disc: [50, 648 / 11.8, 1.099] },
    { a: 1440 / 900, lead: ['center', 740 / 14.4, 165 / 9, 37 / 14.4, 700, -0.01, 1.15, 0], w1: ['left', 72 / 14.4, 324 / 9, 100 / 14.4, 600, -0.045, 0.92, 0], w2: ['right', 72 / 14.4, 653 / 9, 120 / 14.4, 700, -0.045, 0.92, 0], disc: [740 / 14.4, 540 / 9, 0.99] },
  ];
  const heroC = [0, 0.01, 1];
  function layHero() {
    if (!WARP) return;
    const a = W / H, S = HERO_SET;
    let i = 0; while (i < S.length - 2 && a > S[i + 1].a) i++;
    const t = clamp((a - S[i].a) / (S[i + 1].a - S[i].a));
    const at = (k) => S[i][k].map((v, j) => (typeof v !== 'number' ? (t < 0.5 ? v : S[i + 1][k][j]) : (j === 7 && (!v || !S[i + 1][k][j])) ? (t < 0.5 ? v : S[i + 1][k][j]) : lerp(v, S[i + 1][k][j], t)));
    const put = (el, [hold, x, top, fs, wt, tr, lh, w]) => {
      if (!el) return;
      const st = el.style, px = (v) => v.toFixed(1) + 'px';
      st.top = px(top * H / 100); st.bottom = 'auto'; st.fontSize = (fs * W / 100).toFixed(2) + 'px';
      st.fontWeight = wt; st.fontStretch = '100%'; st.letterSpacing = tr + 'em'; st.lineHeight = lh;
      st.width = w ? px(w * W / 100) : ''; st.whiteSpace = w ? 'normal' : 'nowrap';
      st.left = hold === 'right' ? 'auto' : px(x * W / 100); st.right = hold === 'right' ? px(x * W / 100) : 'auto';
      st.translate = hold === 'center' ? '-50% 0' : 'none'; st.textAlign = hold === 'center' ? 'center' : 'left';
    };
    put($('.hero-lead'), at('lead'));
    $$('.hero-title').forEach((h) => { put(h.querySelector('.w1'), at('w1')); put(h.querySelector('.w2'), at('w2')); });
    const d = at('disc');
    heroC[0] = (d[0] * W / 100 - W / 2) / U; heroC[1] = -(d[1] * H / 100 - H / 2) / U; heroC[2] = d[2];
    hw.dirty = true;
  }

  /* the warp's settings; px are CSS px at 1440 wide */
  const HW = { contrast: 10, reach: 1, margin: 0.13, edge: 12, bubble: 82, leap: -0.55, leapR: 0.62, vortex: 1.2, push: 150, lensScale: 46, swirl: 2.2, drift: 1.5, driftScale: 130, split: 1.6, motion: 1, speed: 1.1 };
  /* when each line leaves (as I's share; the lead first, then the letters of "Remember", then "When?", as their planes'
     holds have them): its letters and their margin let the light back over the next 0.2; its bubble, the title's
     impression in the light, heals from 0.1 to 0.6 after */
  const HW_OUT = [0.06, 0.10, 0.12];
  const hw = { dirty: true, up: false, f: null, boxes: [null, null, null], xd: 0 };
  const HW_RM = matchMedia('(prefers-reduced-motion: reduce)');
  /* frag.js heat() and heroLight(), to find where the light past the rim falls to a quarter of the luminance white
     type allows at the contrast ratio: the parting radius is that far out (in the depth scale), times reach */
  const HTJ = [[0.043, 0.039, 0.071], [0.031, 0.075, 0.290], [0.110, 0.420, 1.000], [0.224, 0.902, 0.769], [0.714, 0.902, 0.329], [0.965, 0.937, 0.133], [1.000, 0.616, 0.180]], HTSJ = [0, 0.18, 0.40, 0.53, 0.66, 0.84, 1];
  const heatJ = (t) => { t = clamp(t); for (let i = 1; i < 7; i++) if (t <= HTSJ[i]) { const k = (t - HTSJ[i - 1]) / (HTSJ[i] - HTSJ[i - 1]); return HTJ[i].map((c, j) => lerp(HTJ[i - 1][j], c, k)); } return HTJ[6]; };
  const lightJ = (x) => 0.62 * Math.exp(-x / 0.035) + (0.40 * Math.exp(-x / 0.20) + 0.04 * Math.exp(-x / 0.50)) * (1 - ss(0.24, 0.46, x));
  const lumJ = (c) => 0.2126 * c[0] ** 2.2 + 0.7152 * c[1] ** 2.2 + 0.0722 * c[2] ** 2.2;
  { const Lt = 1.05 / HW.contrast - 0.05; let x = 0; while (x < 0.6 && lumJ(heatJ(lightJ(x))) > Lt * 0.25) x += 0.002; hw.xd = x; }
  const hwScaled = (src, w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return c; };
  /* a field at a scale (CSS px at 1440 wide): box-filtered by halving to 1440/scale texels across, with each channel's peak */
  function hwShrink(src, scale) {
    const tw = Math.max(3, Math.min(src.width, Math.round(1440 / scale)));
    let cur = src; while (cur.width / 2 >= tw) cur = hwScaled(cur, Math.round(cur.width / 2), Math.round(cur.height / 2));
    const out = hwScaled(cur, tw, Math.max(2, Math.round(src.height * tw / src.width)));
    const d = out.getContext('2d').getImageData(0, 0, out.width, out.height).data, pk = [1, 1, 1];
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) if (d[i + c] > pk[c]) pk[c] = d[i + c];
    return { c: out, d, w: out.width, h: out.height, pk: pk.map((v) => v / 255) };
  }
  function hwBuild() {
    const lines = [$('.hero-lead'), heroW.querySelector('.w1'), heroW.querySelector('.w2')];
    if (lines.some((e) => !e)) return;
    const q = 2, CH = ['#f00', '#0f0', '#00f'];
    const mk = () => { const c = document.createElement('canvas'); c.width = Math.ceil(W / q); c.height = Math.ceil(H / q); const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'lighter'; x.lineJoin = 'round'; x.scale(1 / q, 1 / q); return [c, x]; };
    const [raw, rx] = mk(), [grown, gx] = mk();
    /* measured where they rest: the planes' parallax and wipes taken off for the moment */
    const pls = lines.flatMap((l) => [l, ...l.querySelectorAll('.pl')]), saved = pls.map((e) => [e.style.transform, e.style.clipPath]);
    pls.forEach((e) => { e.style.transform = 'none'; e.style.clipPath = 'none'; });
    const rg = document.createRange();
    hw.boxes = lines.map((l, li) => {
      const cs = getComputedStyle(l), fs = parseFloat(cs.fontSize);
      rx.font = gx.font = `${cs.fontWeight} ${fs}px Montserrat`; rx.fillStyle = gx.fillStyle = gx.strokeStyle = CH[li]; gx.lineWidth = 2 * HW.margin * fs;
      const asc = rx.measureText('H').fontBoundingBoxAscent || fs * 0.97;
      const tw = document.createTreeWalker(l, NodeFilter.SHOW_TEXT);
      let n, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      while ((n = tw.nextNode())) for (let i = 0; i < n.length; i++) {
        if (/\s/.test(n.data[i])) continue;
        rg.setStart(n, i); rg.setEnd(n, i + 1); const rc = rg.getClientRects()[0]; if (!rc) continue;
        rx.fillText(n.data[i], rc.left, rc.top + asc); gx.fillText(n.data[i], rc.left, rc.top + asc); if (gx.lineWidth > 0) gx.strokeText(n.data[i], rc.left, rc.top + asc);
        x0 = Math.min(x0, rc.left); y0 = Math.min(y0, rc.top); x1 = Math.max(x1, rc.right); y1 = Math.max(y1, rc.bottom);
      }
      return x1 > x0 ? [x0, y0, x1, y1] : null;
    });
    pls.forEach((e, i) => { e.style.transform = saved[i][0]; e.style.clipPath = saved[i][1]; });
    const E = hwShrink(grown, HW.edge), B = hwShrink(grown, HW.bubble), G = hwShrink(raw, HW.lensScale), Rw = hwShrink(raw, 3);
    /* the set title's slope, across and down, per line (0.5 is flat): made here once, not read four extra times a pixel */
    const sx = new Uint8Array(G.w * G.h * 4), sy = new Uint8Array(G.w * G.h * 4);
    const v = (x, y, c) => G.d[(Math.min(G.h - 1, Math.max(0, y)) * G.w + Math.min(G.w - 1, Math.max(0, x))) * 4 + c] / 255 / G.pk[c];
    for (let y = 0; y < G.h; y++) for (let x = 0; x < G.w; x++) {
      const i = (y * G.w + x) * 4;
      for (let c = 0; c < 3; c++) { sx[i + c] = Math.round(127.5 + 127.5 * clamp(v(x + 1, y, c) - v(x - 1, y, c), -1, 1)); sy[i + c] = Math.round(127.5 + 127.5 * clamp(v(x, y + 1, c) - v(x, y - 1, c), -1, 1)); }
      sx[i + 3] = sy[i + 3] = 255;
    }
    hw.f = { E: E.c, B: B.c, R: Rw.c, gx: sx, gy: sy, gw: G.w, gh: G.h, nE: E.pk, nB: B.pk, nR: Rw.pk };
    hw.dirty = false; hw.up = false;
  }
  /* each frame: how open each line is, where it stands, and the settings */
  function hwFrame(P) {
    if (!WARP) return null;
    if (hw.dirty && field && field.ready) hwBuild();
    if (!hw.f || !field || !field.ready) return null;
    if (!hw.up) { field.heroFields(hw.f); hw.up = true; }
    const pr = P.scene > 0 ? 1 : P.p, it = intro * intro * (3 - 2 * intro);
    const oE = HW_OUT.map((a) => it * (1 - ss(a, a + 0.2, pr))), oB = HW_OUT.map((a) => it * (1 - ss(a + 0.1, a + 0.6, pr)));
    /* no print of the letters into II: they leave clean, and the night fades to the stock on its own (sHero) */
    const oP = [0, 0, 0];
    if (Math.max(...oE, ...oB, ...oP) < 0.001) return null;
    const r = dpr, tx = -mx * H * 0.022, ty = my * H * 0.022;   /* the title's parallax, as updatePlanes moves it */
    const words = new Float32Array(12);
    hw.boxes.forEach((b, i) => { if (b) words.set([((b[0] + b[2]) / 2 + tx) * r, (H - (b[1] + b[3]) / 2 - ty) * r, (b[2] - b[0]) / 2 * r, (b[3] - b[1]) / 2 * r], i * 4); });
    const mo = HW_RM.matches ? 0 : HW.motion;
    return { oE, oB, oP, words, shift: [tx * r, -ty * r], a: [(0.285 + hw.xd) * HW.reach * heroC[2], HW.leap, HW.leapR, HW.vortex], b: [HW.push, HW.swirl, HW.drift, HW.driftScale], c: [HW.split, mo, HW.speed, heroC[2]] };
  }
  if (WARP) root.classList.add('warp');
  if (document.fonts) document.fonts.ready.then(() => { layHero(); hw.dirty = true; });

  /* ---------- a stipple under headline copy that sits on busy art ----------
     For each such headline (the park's and the cove's) its words are drawn once into a small canvas, in their own
     faces and places, and softened: the shader prints white stipple by that mask, so it hugs the letters instead
     of filling a box. The mask is redrawn on resize; each frame only its place on the screen and the headline's
     opacity are passed on. */
  const plateR = new Float32Array(4), plateA = { v: 0 };
  const plateRange = document.createRange();
  /* the park's headline stands on its boards instead (BOARD below) */
  const plateOf = planes.filter((p) => p.el.matches('.cove-title')).map((p) => ({ p, h: p.el.querySelector('h2') }));
  let plateUp = null;
  function blurA(a, w, h, r) {
    /* three box blurs, along then across: close to a gaussian */
    const t = new Float32Array(a.length);
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < h; y++) {
        let s = 0; const o = y * w;
        for (let x = -r; x <= r; x++) s += a[o + Math.min(w - 1, Math.max(0, x))];
        for (let x = 0; x < w; x++) { t[o + x] = s / (2 * r + 1); s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
      }
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let y = -r; y <= r; y++) s += t[Math.min(h - 1, Math.max(0, y)) * w + x];
        for (let y = 0; y < h; y++) { a[y * w + x] = s / (2 * r + 1); s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; }
      }
    }
  }
  function buildMask(q) {
    const el = q.p.el, tf = el.style.transform;
    el.style.transform = 'none';
    const box = el.getBoundingClientRect();
    const fs = parseFloat(getComputedStyle(q.h).fontSize) || 60;
    const S = 0.25, pad = fs * 0.9;
    const w = Math.max(4, Math.ceil((box.width + 2 * pad) * S)), h = Math.max(4, Math.ceil((box.height + 2 * pad) * S));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const x = cv.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      const cs = getComputedStyle(n.parentElement), f = parseFloat(cs.fontSize);
      x.font = `${cs.fontWeight} ${f * S}px ${cs.fontFamily}`;
      const re = /\S+/g; let mt;
      while ((mt = re.exec(n.data))) {
        plateRange.setStart(n, mt.index); plateRange.setEnd(n, mt.index + mt[0].length);
        const r = plateRange.getBoundingClientRect();
        const mm = x.measureText(mt[0]);
        const base = (r.top + r.bottom) / 2 + (mm.actualBoundingBoxAscent - mm.actualBoundingBoxDescent) / 2 / S;
        x.fillText(mt[0], (r.left - box.left + pad) * S, (base - box.top + pad) * S, r.width * S);
      }
    }
    el.style.transform = tf;
    /* soften: a little more than a stroke's width, so the counters fill and the lines join */
    const id = x.getImageData(0, 0, w, h), a = new Float32Array(w * h);
    for (let i = 0; i < a.length; i++) a[i] = id.data[i * 4 + 3] / 255;
    blurA(a, w, h, Math.max(1, Math.round(fs * 0.13 * S)));
    for (let i = 0; i < a.length; i++) { const v = Math.min(1, a[i] * 2.6); id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 255; id.data[i * 4 + 3] = Math.round(v * 255); }
    x.putImageData(id, 0, 0);
    q.mask = cv; q.bw = box.width; q.pad = pad; q.mw = W; q.mh = H;
  }
  /* the sky's chrome line that is up: its box on the screen (device px, y up) and its opacity, so the sky keeps what
     it prints near the horizon (the road's first glimpse) out from under the words */
  const lineR = new Float32Array(4), lineA = { v: 0 };
  const skyLines = planes.filter((p) => p.el.matches('.pl.sky'));
  function linesUpdate() {
    lineA.v = 0;
    for (const p of skyLines) {
      if (!p.vis) continue;
      const op = +p.el.style.opacity || 0;
      if (op < 0.01) continue;
      const b = p.el.getBoundingClientRect();
      lineR.set([b.left * dpr, (H - b.bottom) * dpr, b.right * dpr, (H - b.top) * dpr]);
      lineA.v = op;
      return;
    }
  }
  function platesUpdate() {
    linesUpdate();
    plateA.v = 0;
    for (const q of plateOf) {
      if (!q.p.vis) continue;
      const op = +q.p.el.style.opacity || 0;
      if (op < 0.01) continue;
      if (!q.mask || q.mw !== W || q.mh !== H) { buildMask(q); if (plateUp === q) plateUp = null; }
      if (plateUp !== q && field && field.ready) { field.plateMask(q.mask); plateUp = q; }
      const b = q.p.el.getBoundingClientRect(), sc = b.width / q.bw, pd = q.pad * sc;
      plateR.set([(b.left - pd) * dpr, (H - b.bottom - pd) * dpr, (b.right + pd) * dpr, (H - b.top + pd) * dpr]);
      plateA.v = op;
      return;
    }
  }

  /* ---------- IV: the headline on two boards in the park ----------
     The h2's two lines and "In code." are printed once into an atlas of two faces, as posters: white stock, the
     headline in the page's own faces and weights; the second face over a lime strip with "In code." as a caps label and
     the wordmark. The shader stands the faces in the park (billboard in frag.js). The words on the page stay as text,
     out of sight (the reading copy is what is read). */
  const boardEl = $('.land-title'), boardMark = $('.fin-word');
  const BOARD = { cv: null, up: false, k: new Float32Array(4), capK: 0, bd: new Float32Array(8), st: new Float32Array(4), lay: '' };
  function buildBoard() {
    if (!boardEl) return;
    const h2 = boardEl.querySelector('h2'), code = boardEl.querySelector('.code');
    const W2 = 2048, M = W2 * 0.075;
    const lines = [], wts = [];
    let cur = '', cw = getComputedStyle(h2).fontWeight;
    for (const n of h2.childNodes) {
      if (n.nodeName === 'BR') { if (cur.trim()) { lines.push(cur.trim()); wts.push(cw); } cur = ''; continue; }
      if (n.nodeType === 1) cw = getComputedStyle(n).fontWeight;
      cur += n.textContent;
    }
    if (cur.trim()) { lines.push(cur.trim()); wts.push(cw); }
    const fam = getComputedStyle(h2).fontFamily, mono = getComputedStyle(root).getPropertyValue('--mono').trim() || 'monospace';
    const probe = document.createElement('canvas').getContext('2d');
    /* each line set to the face's measure, margin to margin, tracked as the display face is (-0.025 em) */
    const fit = (t, wt) => { probe.font = `${wt} 200px ${fam}`; if ('letterSpacing' in probe) probe.letterSpacing = '-5px'; return Math.floor(200 * (W2 - 2 * M) / probe.measureText(t).width); };
    const t0 = lines[0] || '', t1 = lines.slice(1).join(' ');
    const f0 = fit(t0, wts[0]), f1 = fit(t1, wts[1] || wts[0]);
    const h0 = Math.ceil(f0 * 1.42), strip = Math.ceil(f1 * 0.92), h1 = Math.ceil(f1 * 1.38) + strip;
    const cv = document.createElement('canvas'); cv.width = W2; cv.height = h0 + h1;
    const x = cv.getContext('2d');
    x.fillStyle = '#fafaf7'; x.fillRect(0, 0, W2, h0 + h1);
    x.fillStyle = '#0b0a12'; x.textBaseline = 'alphabetic';
    if ('letterSpacing' in x) x.letterSpacing = (-0.025 * f0).toFixed(1) + 'px';
    x.font = `${wts[0]} ${f0}px ${fam}`; x.fillText(t0, M, h0 * 0.5 + f0 * 0.36);
    if ('letterSpacing' in x) x.letterSpacing = (-0.025 * f1).toFixed(1) + 'px';
    x.font = `${wts[1] || wts[0]} ${f1}px ${fam}`; x.fillText(t1, M, h0 + (h1 - strip) * 0.5 + f1 * 0.36);
    x.fillStyle = '#b6e654'; x.fillRect(0, h0 + h1 - strip, W2, strip);
    x.fillStyle = '#0b0a12';
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    /* the strip's line is a label: Montserrat SemiBold, caps, tracked .12 em */
    x.font = `600 ${Math.round(strip * 0.42)}px ${fam}`;
    if ('letterSpacing' in x) x.letterSpacing = (0.12 * strip * 0.42).toFixed(1) + 'px';
    x.fillText(code.textContent.trim().toUpperCase(), M, h0 + h1 - strip * 0.33);
    if ('letterSpacing' in x) x.letterSpacing = '0px';
    if (boardMark && boardMark.complete && boardMark.naturalWidth) {
      const wh = strip * 0.40, ww = wh * boardMark.naturalWidth / boardMark.naturalHeight;
      const t = document.createElement('canvas'); t.width = Math.ceil(ww); t.height = Math.ceil(wh);
      const tx = t.getContext('2d'); tx.drawImage(boardMark, 0, 0, ww, wh);
      tx.globalCompositeOperation = 'source-in'; tx.fillStyle = '#0b0a12'; tx.fillRect(0, 0, ww, wh);
      x.drawImage(t, W2 - M - ww, h0 + h1 - strip * 0.5 - wh * 0.5);
    } else if (boardMark) boardMark.addEventListener('load', () => { BOARD.cv = null; BOARD.up = false; }, { once: true });
    BOARD.cv = cv;
    BOARD.k.set([h0 / W2, h1 / W2, h0 / (h0 + h1), BOARD.k[3] > 1.5 ? 2 : 1]);
    /* the first line's cap height, as a share of the face's width */
    probe.font = `${wts[0]} ${f0}px ${fam}`;
    BOARD.capK = probe.measureText('H').actualBoundingBoxAscent / W2;
    BOARD.up = false;
    layBoards();
  }
  /* Where the boards stand, for this screen, at the headline's beat (land 0.30), in U from the middle, as the park
     draws its subjects: (middle of the face, foot of the face, face width, distance). The shader stands each in the
     ground there, so it comes nearer as the walk goes on, as the trees do.
     The first line on two braced legs on the left bank, near (2.34), its face's foot just over the
     horizon; the second line, "In code." and the wordmark further off (3.55) on one stout pole on the right, higher,
     over the pines. Its widths follow the screen's width in U (0.40 and 0.34 of it, between 0.82 and 1.25). Kept
     clear of the head, the rail's gutter and the band under the top bar.
     A phone has no room beside the head for a first line of 16 px or more. There the two structures keep their
     build and their depths, and stand where the screen has room: the near one on its braced legs on the left bank,
     its face low, under the head; the far one on its pole, high on the right, over the head. Read top to bottom,
     the high board carries the first line and the low one the second (uBoardK.w = 2). */
  const BD = { GK: 1.07, H0: 0.03 };
  const gzAt = (pr) => 1.25 * ss(0, 0.78, pr);
  const rivXJ = (z) => 0.42 * Math.sin(z * 0.85 + 0.6) + 0.16 * Math.sin(z * 2.1 + 2.0);
  BD.gz = gzAt(0.30);
  const bdS = (Z, gz) => BD.GK * 0.45 / (Z - gz);
  function layBoards() {
    const k0 = BOARD.k[3] ? BOARD.k[0] : 0.19, k1 = BOARD.k[3] ? BOARD.k[1] : 0.34, capK = BOARD.capK || 0.097;
    const hx = asp / 2, H0 = BD.H0;
    const xR = hx - (LAY.rg || 16) / U, yT = hy - (LAY.B || 70) / U;
    /* the head's half width and its top */
    const XH = 0.175, YH = 0.31;
    const lamp = (Z) => 0.15 * bdS(Z, BD.gz);
    const c = clamp(hx, 0.82, 1.25), Zn = 2.34, Zf = 3.55;
    const fw0 = Math.min(0.40 * c, hx - 0.10 - XH), cx0 = -hx + 0.10 + 0.5 * fw0;
    let fw1 = Math.min(0.34 * c, xR - XH), yb1 = H0 + 0.150;
    if (yb1 + k1 * fw1 + lamp(Zf) > yT) { yb1 = Math.max(H0 + 0.04, yT - k1 * fw1 - lamp(Zf)); fw1 = Math.min(fw1, (yT - lamp(Zf) - yb1) / k1); }
    const cx1 = clamp(0.56 * hx, XH + 0.5 * fw1, xR - 0.5 * fw1);
    let pick = { lay: 'wide', b: [cx0, H0 + 0.010, fw0, Zn, cx1, yb1, fw1, Zf], st: [1, 0, 0, 0], swap: 0 };
    if (capK * fw0 * U < 16) {
      /* the phone: the near structure low on the left bank, the far one high on the right */
      const m = Math.max(16, 0.02 * W) / U, xL = -hx + m;
      const fwN = Math.min(xR - xL - 0.02, Math.max(0.55, 16 / (0.105 * U))), fwF = Math.min(xR - xL - 0.02, Math.max(0.46, 16.5 / (capK * U)));
      /* the near face (the second line, k1) under the head and clear of it, its legs into the grass */
      const ZN = 1.7, ybN = -0.04 - k1 * fwN;
      const ZF = Zf, ybF = Math.min(YH + 0.03, yT - k0 * fwF - lamp(ZF));
      pick = { lay: 'phone', b: [xL + 0.5 * fwN, ybN, fwN, ZN, xR - 0.5 * fwF, ybF, fwF, ZF], st: [1, 0, 0, 0.30], swap: 1 };
    }
    BOARD.bd.set(pick.b); BOARD.st.set(pick.st); BOARD.lay = pick.lay;
    if (BOARD.k[3]) BOARD.k[3] = pick.swap ? 2 : 1;
  }
  function boardUpdate() {
    if (mode === 'static' || !boardEl) return;
    if (!BOARD.cv) buildBoard();
    if (!BOARD.up && BOARD.cv && field && field.ready) { field.boardFace(BOARD.cv); BOARD.up = true; root.classList.add('boards'); }
  }
  /* for looking: each board's face on the screen at a place in the park (CSS px), its lamps' top, and the first line's
     cap height there */
  LI.boardsAt = (pr) => {
    const gz = gzAt(pr), out = [];
    for (let i = 0; i < 2; i++) {
      const [cx, yb, fw, Z] = BOARD.bd.slice(i * 4, i * 4 + 4), s0 = bdS(Z, BD.gz), s = bdS(Z, gz), r = s / s0;
      const k = BOARD.k[3] ? BOARD.k[BOARD.k[3] > 1.5 ? 1 - i : i] : 0, X = cx / s0 - rivXJ(Z);
      const bx = (rivXJ(Z) + X) * s, x0 = bx - 0.5 * fw * r, x1 = bx + 0.5 * fw * r;
      const y0 = BD.H0 - s + (yb - BD.H0 + s0) / s0 * s, y1 = y0 + fw * r * k;
      const px = (x, y) => [+(W / 2 + x * U).toFixed(1), +(H / 2 - y * U).toFixed(1)];
      const line1 = (BOARD.k[3] > 1.5 ? 1 - i : i) === 0;
      out.push({ face: [...px(x0, y1), ...px(x1, y0)], lampTop: px(0, y1 + 0.15 * s)[1], base: px(0, BD.H0 - s)[1], cap: line1 ? +(BOARD.capK * fw * r * U).toFixed(1) : null, lay: BOARD.lay });
    }
    return out;
  };

  /* ---------- the canvas over the field: VIII's numerals and figures ---------- */
  function drawNet(P) {
    const c = nctx;
    c.setTransform(ndpr, 0, 0, ndpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const ink = (a) => `rgba(11,10,18,${a.toFixed(3)})`;
    if (P.id === 'stats') { sheetDrop(-1); drawStats(c, P, ink); return; }
    /* VI's last tenth: VIII's sheet drops in with its labels already printed, carried with it and cut at its edge */
    if (P.id === 'paper' && P.p > 0.9 && STATS) { drawStats(c, { ...P, p: 0.5 }, ink); sheetDrop(P.p); return; }
    if (chart.el && chart.el.style.display !== 'none') { chart.el.style.display = 'none'; sheetDrop(-1); }
    if (chart.el && chart.el.style.display !== 'none') chart.el.style.display = 'none';
  }

  /* ---------- VIII: four counts printed as bars that drop onto the sheet ---------- */
  const STATS_I = SCENES.findIndex((q) => q.id === 'stats');
  const THR = new Float32Array(9).fill(2);
  STATS.slots.forEach((slot, j) => { THR[slot] = 0.10 + j * 0.13; });
  const pct = new Float32Array(9);
  STATS.slots.forEach((slot, j) => { pct[slot] = STATS.vals[j] / 100; });
  const fore = 0;
  const count = (i) => STATS.vals[STATS.slots.indexOf(i)].toFixed(1) + '%';
  /* how far each bar has filled, 0 to 1 */
  const bars = new Float32Array(9);
  /* what each bar measures (1: retrieval, printed in its own ink), and how long since each landed */
  const kind = new Float32Array(9), land = new Float32Array(9).fill(9);
  STATS.slots.forEach((slot, j) => { kind[slot] = STATS.kind[j] === 'recall' ? 1 : 0; });
  /* the frame never shakes: the impact is the bar's last row landing */
  const shake = 0;
  let hot = -1;
  const bigEl = $('#big');
  /* the figure is printed at its size, from its foot up, as the last row of its bar lands */
  function setBig(i, arrive) {
    /* the figure, and its percent sign set small and raised as the interiors set theirs (.pct) */
    const t = i < 0 ? '' : count(i);
    bigEl.textContent = t.replace(/%$/, '');
    if (/%$/.test(t)) { const pc = document.createElement('span'); pc.className = 'pct'; pc.textContent = '%'; bigEl.appendChild(pc); }
    if (arrive) { bigEl.classList.remove('hit'); void bigEl.offsetWidth; bigEl.classList.add('hit'); }
  }
  /* Once the scroll passes its mark a bar fills: its dots fall down their columns and stack to the count, row by
     row from the foot, over FILL seconds (the shader's BAR_T); the last row landing is the impact. Going back, the
     rows lift off again, top first. prAt: a place in the scene to settle at, in place of the scroll's own */
  const FILL = 1.1;
  function stepBars(dt, P, settle, prAt) {
    const pr = prAt != null ? prAt : P.id === 'stats' ? P.p : (P.scene > STATS_I ? 1 : 0);
    let top = -1;
    for (let i = 0; i < 9; i++) {
      /* an empty place never fills: it stands ready */
      if (THR[i] > 1) { bars[i] = 1; continue; }
      if (pr >= THR[i]) {
        if (bars[i] < 1) {
          bars[i] = settle ? 1 : Math.min(1, bars[i] + dt / FILL);
          if (bars[i] >= 1) land[i] = settle ? 9 : 0;
        }
      } else if (bars[i] > 0) bars[i] = settle ? 0 : Math.max(0, bars[i] - dt * 3 / FILL);
      land[i] = Math.min(9, land[i] + dt);
      if (bars[i] >= 1 && THR[i] <= 1) top = i;
    }
    if (top !== hot) { setBig(top, top > hot && !settle); hot = top; }
  }
  /* The chart's words are type on the page, over the bars: what each count is, under its bar; its figure, riding
     its top; the scale, at the left end of each guide, with its caption; and a line for the key, the date of the run
     and the link to the public package, filled from STATS (scale, key, date, link) when it has them. On a phone the four
     results stand as rows with their full wording (the list read to screen readers). Geometry mirrors the shader. */
  const chart = { el: null, cols: [], ticks: [], meta: null, rows: null, wide: null };
  function buildChart() {
    if (chart.el) return;
    const el = document.createElement('div');
    el.className = 'chart';
    el.setAttribute('aria-hidden', 'true');
    const mk = (cls, txt, parent) => { const d = document.createElement('div'); d.className = cls; if (txt != null) d.textContent = txt; (parent || el).appendChild(d); return d; };
    chart.ticks = [25, 50, 75, 100].map((v) => mk('ch-tick', v + '%'));
    chart.cap = STATS.scale ? mk('ch-tick ch-cap', STATS.scale) : null;
    chart.cols = STATS.slots.map((slot, j) => {
      const lab = mk('ch-lab');
      mk('ch-top', STATS.top[j], lab); mk('ch-sub', STATS.sub[j], lab); mk('ch-short', STATS.short[j], lab);
      return { slot, val: mk('ch-val', count(slot)), lab, x: NaN, y: NaN };
    });
    const meta = mk('ch-meta');
    if (STATS.key) STATS.key.forEach((t, j) => { const k = mk('ch-key', t, meta); k.dataset.ink = j ? 'recall' : 'answers'; });
    if (STATS.date) mk('ch-date', STATS.date, meta);
    if (STATS.link) { const a = document.createElement('a'); a.className = 'ch-link'; a.href = STATS.link.href; a.textContent = STATS.link.text; meta.appendChild(a); }
    chart.meta = meta;
    const rows = mk('ch-rows');
    $$('#read .res li').forEach((li) => {
      const t = li.textContent, k = t.lastIndexOf(': ');
      const r = mk('ch-row', null, rows);
      mk('ch-rl', k > 0 ? t.slice(0, k) : t, r); mk('ch-rv', k > 0 ? t.slice(k + 2) : '', r);
    });
    chart.rows = rows;
    net.after(el);
    chart.el = el;
  }
  function sheetDrop(pr) {
    if (!chart.el) return;
    if (pr < 0) { chart.el.style.transform = ''; chart.el.style.clipPath = ''; return; }
    const wx = clamp((pr - 0.9) / 0.1), edge = lerp(hy + 0.06, -hy - 0.06, wx * wx);
    const off = (edge + hy + 0.06) * U, ye = H / 2 - edge * U;
    chart.el.style.transform = `translate3d(0,${(-off).toFixed(1)}px,0)`;
    chart.el.style.clipPath = `inset(0 0 ${Math.max(0, H - ye - off).toFixed(1)}px 0)`;
  }
  function drawStats(c, P, ink) {
    buildChart();
    const CW = Math.min(asp * 0.84, 1.6), pit = CW / 9, base = -hy + 0.17, HH = CHART.HH;
    const X = (x) => W / 2 + x * U, Y = (y) => H / 2 - y * U;
    const fin = 1 - ss(0.9, 1, P.p);   /* printed before the sheet lands */
    chart.el.style.opacity = fin.toFixed(3);
    chart.el.style.display = fin > 0.002 ? 'block' : 'none';
    if (fin <= 0.002) return;
    const px = pit * U, gap = (STATS.slots[1] - STATS.slots[0]) * px;
    /* the full labels where the longest of them fits between two bars, else the short ones */
    if (chart.wide === null || chart.gap !== gap) {
      const widest = (font, list) => { c.font = font; return Math.max(...list.map((t) => c.measureText(t).width)); };
      chart.wide = gap > 16 + Math.max(widest('500 12px "JetBrains Mono", ui-monospace, monospace', STATS.top), widest('11px "JetBrains Mono", ui-monospace, monospace', STATS.sub));
      chart.gap = gap;
      chart.el.classList.toggle('narrow', !chart.wide);
      chart.cols.forEach((q) => { q.lab.style.width = Math.max(40, gap - 12).toFixed(0) + 'px'; });
    }
    const hotSize = Math.max(13, Math.min(24, gap * 0.14)).toFixed(0) + 'px', size = Math.max(11, Math.min(14, gap * 0.09)).toFixed(0) + 'px';
    chart.cols.forEach((q) => {
      const i = q.slot, xc = -CW / 2 + (i + 0.5) * pit;
      const lx = X(xc), ly = Y(base) + 10;
      if (lx !== q.x || ly !== q.y) { q.lab.style.transform = `translate3d(${lx.toFixed(1)}px,${ly.toFixed(1)}px,0) translateX(-50%)`; q.x = lx; q.y = ly; }
      /* each count is printed over its bar once the bar's last row has landed */
      const pos = bars[i];
      q.val.style.visibility = pos >= 1 ? 'visible' : 'hidden';
      if (pos < 1) return;
      const vy = Y(base + pct[i] * HH) - 8;
      q.val.style.transform = `translate3d(${lx.toFixed(1)}px,${vy.toFixed(1)}px,0) translate(-50%,-100%)`;
      q.val.style.fontSize = i === hot ? hotSize : size;
      q.val.classList.toggle('hot', i === hot);
    });
    /* the scale, at the left end of each guide, where there is room beside the chart */
    const room = X(-CW / 2 - 0.03) > 46;
    chart.ticks.forEach((t, k) => {
      t.style.visibility = room ? 'visible' : 'hidden';
      if (room) t.style.transform = `translate3d(${(X(-CW / 2 - 0.03) - 8).toFixed(1)}px,${Y(base + HH * (k + 1) * 0.25).toFixed(1)}px,0) translate(-100%,-50%)`;
    });
    if (chart.cap) {
      chart.cap.style.visibility = room ? 'visible' : 'hidden';
      chart.cap.style.transform = `translate3d(${X(-CW / 2 - 0.03).toFixed(1)}px,${(Y(base + HH) - 22).toFixed(1)}px,0) translate(-100%,-100%)`;
    }
    chart.meta.style.transform = `translate3d(${X(-CW / 2 - 0.03).toFixed(1)}px,${(Y(base) + 56).toFixed(1)}px,0)`;
  }

  /* ---------- instruments ---------- */
  const idEl = $('.hud-id'), markEl = $('.hud-mark');
  let lastId = '', lastRail = -1, lastPr = '';
  function hud(s) {
    /* the name at the top left while the first frame is still dark; the mark steps in as the white-out gives way
       to the second section. While it is out of sight it is out of the tab order. */
    const a = (1 - ss(0.10, 0.42, s)).toFixed(3), b = ss(0.55, 0.92, s).toFixed(3);
    if (a + b !== lastId) {
      idEl.style.setProperty('--type', a); idEl.style.setProperty('--mark', b);
      const on = +b > 0.5;
      idEl.classList.toggle('is-mark', on);
      if (on) markEl.removeAttribute('tabindex'); else markEl.setAttribute('tabindex', '-1');
      markEl.toggleAttribute('aria-hidden', !on);
      lastId = a + b;
    }
    let r = 0;
    for (let i = 0; i < RAIL.length; i++) if (s >= RAIL[i].on) r = i;
    if (r !== lastRail) {
      railLinks.forEach((x, i) => { x.classList.toggle('on', i === r); if (i === r) x.setAttribute('aria-current', 'location'); else x.removeAttribute('aria-current'); });
      lastRail = r; lastPr = '';
    }
    /* how far through its section the journey is, drawn in its rule */
    const a0 = RAIL[r].on, a1 = r + 1 < RAIL.length ? RAIL[r + 1].on : TOTAL;
    const pr = clamp((s - a0) / Math.max(1e-3, a1 - a0)).toFixed(3);
    if (pr !== lastPr && railLinks[r]) { railLinks[r].style.setProperty('--pr', pr); lastPr = pr; }
  }
  /* the address follows the place once the scroll comes to rest */
  let restT = 0;
  function writeHash() {
    if (mode === 'static') return;
    const y = scrollY + 0.5 * H;
    let id = '';
    for (const p of pages) if (p.id && p.at * SH <= y) id = p.id;
    if (id === 'hero') id = '';
    /* past the film the address is the Floor's */
    if (scrollY > (TOTAL + 0.5) * SH) { if (!/^#(floor|floor-form|how-it-works|q-)/.test(location.hash)) setHash('floor', true); return; }
    /* the form's address stands for the last frame */
    if (id === 'end' && location.hash === '#join') return;
    if (id !== location.hash.slice(1)) setHash(id, true);
  }
  addEventListener('scroll', () => { clearTimeout(restT); restT = setTimeout(writeHash, 450); }, { passive: true });

  /* a held clock, for looking at one moment (LI.set) */
  let held = false;

  /* ---------- the inks of the rail ----------
     The ring of the section you are in: ink where the ground under it is light, white where it is dark, keyed by one
     device pixel in the other ink where the ground is both (RAIL_INK; keys d dark, l light, m mixed). A dot: its own
     color where that reads at 3:1 or more on the ground under it; where it does not, keyed by one device pixel in
     ink (i), in white (w) or in both (b) as the ground asks (DOT_KEY, one line for each dot: a key from each place
     on). Both are set along the journey, for the side rail and for the phone's strip, as read from the field's own
     frames on several window shapes; where the shapes differ, the stronger key. While the button carries the reader
     to the end the film runs dark: the ring is white and each dot keyed as on the night. */
  const RAIL_INK = {
    side: [
      ['hero:0', 'd'], ['hero:0.48', 'dm'], ['hero:0.88', 'l'], ['rel:0.978', 'lm'], ['rel:0.988', 'd'], ['tunnel:0.222', 'dm'],
      ['tunnel:0.604', 'lm'], ['tunnel:0.761', 'dm'], ['land:0.005', 'lm'], ['land:0.233', 'dm'], ['land:0.69', 'lm'],
      ['land:0.748', 'dm'], ['land:0.805', 'lm'], ['eye:0.106', 'dm'], ['eye:0.328', 'lm'], ['paper:0.686', 'l'],
      ['cove:0.059', 'lm'], ['cove:0.15', 'd'], ['cove:0.295', 'dm'], ['cove:0.423', 'lm'], ['cove:0.605', 'd'],
      ['cove:0.786', 'dm'], ['cove:0.823', 'l'], ['sky:0.093', 'dm'], ['sky:0.181', 'lm'], ['sky:0.256', 'dm'], ['sky:0.3', 'l'],
      ['sky:0.463', 'lm'], ['sky:0.478', 'l'], ['sky:0.819', 'dm'], ['space:0.1', 'l'], ['space:0.291', 'lm'], ['space:0.413', 'l'],
      ['space:0.587', 'lm'], ['space:0.691', 'd'],
    ],
    strip: [
      ['hero:0', 'd'], ['hero:0.48', 'dm'], ['hero:0.88', 'l'], ['rel:0.978', 'lm'], ['rel:0.988', 'd'], ['tunnel:0.465', 'lm'],
      ['tunnel:0.483', 'd'], ['tunnel:0.657', 'dm'], ['tunnel:0.674', 'd'], ['tunnel:0.813', 'lm'], ['tunnel:0.83', 'd'],
      ['tunnel:0.987', 'l'], ['land:0.671', 'lm'], ['land:0.976', 'd'], ['eye:0.172', 'lm'], ['paper:0.595', 'l'],
      ['sky:0.063', 'lm'], ['sky:0.107', 'l'], ['sky:0.833', 'dm'], ['sky:0.967', 'd'], ['space:0.343', 'dm'], ['space:0.396', 'l'],
      ['space:0.657', 'lm'], ['space:0.674', 'd'],
    ],
  };
  const DOT_KEY = {
    side: [
      'hero:0 n, hero:0.48 b, hero:0.96 i, rel:0.988 n, tunnel:0.187 b, paper:0.668 i, cove:0.732 b, cove:0.75 i, sky:0.078 b, sky:0.241 i, sky:0.819 b, space:0.03 n, space:0.326 b, space:0.413 i, space:0.657 b, space:0.726 n',
      'hero:0 n, hero:0.48 b, hero:0.88 i, rel:0.988 n, tunnel:0.204 b, paper:0.668 i, cove:0.368 b, cove:0.423 i, cove:0.75 b, cove:0.786 i, sky:0.078 b, sky:0.241 i, sky:0.819 b, space:0.013 n, space:0.326 b, space:0.413 i, space:0.657 b, space:0.726 n',
      'hero:0 w, hero:0.24 b, hero:0.88 i, rel:0.988 n, tunnel:0.204 b, eye:0.239 i, eye:0.417 b, eye:0.639 i, eye:0.906 b, paper:0.668 i, cove:0.368 b, cove:0.477 i, cove:0.75 b, cove:0.786 i, sky:0.093 b, sky:0.3 i, sky:0.537 b, sky:0.552 i, sky:0.848 b, space:0.048 n, space:0.309 b, space:0.413 i, space:0.657 b, space:0.761 n',
      'hero:0 w, hero:0.48 b, hero:0.88 n, rel:0.968 i, rel:0.988 n, tunnel:0.152 w, tunnel:0.204 b, paper:0.668 i, paper:0.977 n, cove:0.059 i, cove:0.368 b, cove:0.514 i, cove:0.768 b, cove:0.786 i, sky:0.093 b, sky:0.3 i, sky:0.819 b, space:0.413 i, space:0.587 b, space:0.709 w',
      'hero:0 n, hero:0.48 b, hero:0.88 i, rel:0.988 n, tunnel:0.204 i, tunnel:0.257 b, tunnel:0.935 n, land:0.138 b, eye:0.461 i, eye:0.906 b, paper:0.668 i, cove:0.15 n, cove:0.441 b, cove:0.805 i, sky:0.093 b, sky:0.3 i, sky:0.848 b, space:0.396 i, space:0.587 b, space:0.709 n',
      'hero:0 w, hero:0.48 b, hero:0.88 n, rel:0.968 i, rel:0.988 n, tunnel:0.135 w, tunnel:0.204 b, paper:0.668 i, paper:0.977 n, cove:0.077 i, cove:0.368 b, cove:0.55 i, cove:0.786 b, cove:0.805 i, sky:0.093 b, sky:0.344 i, sky:0.774 b, space:0.43 i, space:0.587 b, space:0.709 w',
      'hero:0 n, hero:0.48 b, hero:0.96 i, rel:0.988 n, tunnel:0.204 i, tunnel:0.257 b, eye:0.639 i, eye:0.906 b, paper:0.668 i, cove:0.15 n, cove:0.35 i, cove:0.368 b, cove:0.805 i, sky:0.093 b, sky:0.3 i, sky:0.819 b, space:0.1 i, space:0.291 b, space:0.413 i, space:0.587 b, space:0.709 n',
      'hero:0 w, hero:0.48 b, hero:0.88 n, rel:0.968 b, rel:0.998 n, tunnel:0.135 w, tunnel:0.204 b, paper:0.668 i, paper:0.995 n, cove:0.059 b, cove:0.823 i, sky:0.093 b, sky:0.344 i, sky:0.463 b, sky:0.493 i, sky:0.774 b, space:0.1 i, space:0.291 b, space:0.43 i, space:0.587 b, space:0.709 w',
      'hero:0 w, hero:0.48 b, hero:0.88 n, rel:0.968 b, rel:0.988 w, tunnel:0.204 b, paper:0.668 i, paper:0.995 n, cove:0.059 b, cove:0.823 i, sky:0.093 b, sky:0.344 i, sky:0.463 b, sky:0.641 i, sky:0.774 b, space:0.1 i, space:0.291 b, space:0.448 i, space:0.587 b, space:0.709 w',
    ],
    strip: [
      'hero:0 n, hero:0.48 b, hero:0.96 i, rel:0.988 b, rel:0.998 n, tunnel:0.257 w, tunnel:0.378 b, tunnel:0.622 w, tunnel:0.883 b, tunnel:0.97 i, land:0.652 b, paper:0.577 i, sky:0.048 b, sky:0.093 i, sky:0.448 b, sky:0.641 i, sky:0.833 b, sky:0.981 n, space:0.343 b, space:0.396 i, space:0.657 b, space:0.674 n',
      'hero:0 n, hero:0.48 b, hero:0.88 i, rel:0.978 b, rel:0.988 n, tunnel:0.257 w, tunnel:0.378 b, tunnel:0.97 i, land:0.671 b, land:0.976 n, eye:0.194 b, paper:0.595 i, sky:0.048 b, sky:0.093 i, sky:0.833 b, sky:0.981 n, space:0.343 b, space:0.396 i, space:0.657 b, space:0.674 n',
      'hero:0 n, hero:0.48 b, hero:0.88 i, rel:0.978 b, rel:0.988 n, tunnel:0.257 w, tunnel:0.274 b, tunnel:0.987 i, land:0.671 b, land:0.976 n, eye:0.172 b, eye:0.683 i, eye:0.861 b, paper:0.595 i, sky:0.048 b, sky:0.093 i, sky:0.833 b, sky:0.981 n, space:0.343 b, space:0.396 i, space:0.674 n',
      'hero:0 n, hero:0.48 b, hero:0.88 n, rel:0.978 b, rel:0.998 n, tunnel:0.239 w, tunnel:0.274 b, tunnel:0.917 w, tunnel:0.97 i, land:0.671 b, land:0.976 w, eye:0.172 b, paper:0.595 i, paper:0.977 n, cove:0.077 i, sky:0.048 b, sky:0.093 i, sky:0.833 b, space:0.013 n, space:0.326 b, space:0.396 i, space:0.657 b, space:0.691 n',
      'hero:0 n, hero:0.48 b, hero:0.96 i, rel:0.988 n, tunnel:0.361 i, tunnel:0.378 b, tunnel:0.465 w, tunnel:0.552 n, tunnel:0.691 i, tunnel:0.709 b, tunnel:0.97 i, land:0.671 b, land:0.976 n, eye:0.15 b, eye:0.639 i, eye:0.906 b, paper:0.595 i, sky:0.048 b, sky:0.093 i, sky:0.819 b, sky:0.981 n, space:0.343 b, space:0.396 i, space:0.674 n',
      'hero:0 n, hero:0.48 b, hero:0.88 n, rel:0.978 b, rel:0.998 n, tunnel:0.222 w, tunnel:0.274 b, tunnel:0.448 w, tunnel:0.604 b, tunnel:0.9 w, tunnel:0.97 i, land:0.671 b, land:0.976 w, eye:0.15 b, paper:0.595 i, paper:0.977 n, cove:0.077 i, sky:0.063 b, sky:0.107 i, sky:0.759 b, sky:0.981 w, space:0.048 n, space:0.309 b, space:0.396 i, space:0.657 b, space:0.674 w, space:0.778 n',
      'hero:0 n, hero:0.48 b, hero:0.88 i, rel:0.988 n, tunnel:0.257 w, tunnel:0.378 b, tunnel:0.987 i, land:0.671 b, land:0.976 n, eye:0.15 b, eye:0.661 i, eye:0.906 b, paper:0.595 i, sky:0.063 b, sky:0.107 i, sky:0.833 b, sky:0.981 n, space:0.343 b, space:0.396 i, space:0.674 n',
      'hero:0 w, hero:0.48 b, hero:0.88 n, rel:0.978 b, rel:0.998 n, tunnel:0.222 w, tunnel:0.378 b, tunnel:0.535 w, tunnel:0.674 b, tunnel:0.9 w, tunnel:0.97 i, land:0.671 b, paper:0.595 i, paper:0.977 n, cove:0.077 i, sky:0.063 b, sky:0.107 i, sky:0.463 n, sky:0.611 i, sky:0.759 b, sky:0.981 w, space:0.065 n, space:0.309 b, space:0.396 i, space:0.657 b, space:0.674 w',
      'hero:0 w, hero:0.48 b, hero:0.88 n, rel:0.978 b, rel:0.988 w, tunnel:0.257 b, tunnel:0.274 w, tunnel:0.465 b, tunnel:0.483 w, tunnel:0.622 b, tunnel:0.97 i, land:0.671 b, land:0.976 w, eye:0.172 b, paper:0.632 n, cove:0.077 i, sky:0.063 b, sky:0.107 i, sky:0.759 b, sky:0.967 w, space:0.343 b, space:0.448 i, space:0.657 b, space:0.674 w',
    ],
  };
  const inkAt = {}, keyAt = {};
  for (const k in RAIL_INK) inkAt[k] = RAIL_INK[k].map(([a, key]) => [at(a), key]);
  for (const k in DOT_KEY) keyAt[k] = DOT_KEY[k].map((line) => line.split(',').map((x) => { const [a, key] = x.trim().split(' '); return [at(a), key]; }));
  /* a dot's key on the night, for the run to the end */
  const lumOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  const nightKey = RAIL.map((r) => ((lumOf(r.color) + 0.05) / (0.0033 + 0.05) >= 3 ? 'n' : 'w'));
  const stripQ = matchMedia('(max-width: 760px)'), hudEl = $('.hud');
  const find = (T, v) => { let key = T[0][1]; for (const [a, k] of T) { if (v >= a - 1e-6) key = k; else break; } return key; };
  let railSeen = '';
  const dotSeen = [];
  function railInk(v) {
    const kind = stripQ.matches ? 'strip' : 'side', dark = run && veilV > 0.5;
    const key = dark ? 'd' : find(inkAt[kind], v);
    if (key !== railSeen) {
      railSeen = key;
      hudEl.classList.toggle('on-light', key[0] === 'l');
      hudEl.classList.toggle('on-mixed', key.length > 1);
    }
    const K = keyAt[kind];
    railLinks.forEach((a, i) => {
      const k = dark ? nightKey[i] : K[i] ? find(K[i], v) : 'b';
      if (k === dotSeen[i]) return;
      dotSeen[i] = k;
      a.classList.toggle('k-i', k === 'i'); a.classList.toggle('k-w', k === 'w'); a.classList.toggle('k-b', k === 'b');
    });
  }
  root.style.setProperty('--dpx', (1 / (window.devicePixelRatio || 1)).toFixed(3) + 'px');

  /* ---------- reduced motion: one composed still per beat ----------
     Each still is a place on the journey at its title, with its clock set. Nothing travels, zooms, flashes, falls
     or shakes: a cut replaces one still with the next, and cuts come at most three times a second whatever the
     scroll's speed. The planes each stand, at rest, in the still nearest their own place. */
  const STILLS = [
    /* I to VIII */
    { at: 'hero:0' }, { at: 'rel:+0.95' }, { at: 'rel:+2.3' }, { at: 'rel:+3.8' }, { at: 'rel:+5.45' }, { at: 'rel:+6.85' },
    { at: 'rel:+7.825' },
    { at: 'tunnel:0.085' }, { at: 'tunnel:0.175' }, { at: 'tunnel:0.262' }, { at: 'tunnel:0.345' }, { at: 'tunnel:0.424' },
    { at: 'tunnel:0.498' }, { at: 'tunnel:0.568' },
    { at: 'land:0.30' }, { at: 'eye:0.30' }, { at: 'eye:0.47' }, { at: 'eye:0.63' }, { at: 'eye:0.78' },
    { at: 'paper:+1.05' }, { at: 'paper:0.80' },
    /* the count: every bar in place, the large figure on the headline result */
    { at: 'stats:0.45', bars: 'all' },
    /* IX: the cove, the first sky line, then the end's six rests (END.still, where each of its steps comes to rest) */
    { at: 'cove:0.40' }, { at: 'sky:0.34' },
    ...END.still.map((x) => ({ s: END.start + x * END.len, end: x })),
  ].map((d) => ({ ...d, s: d.s ?? at(d.at), time: d.time ?? 12 }));
  const nearest = (v) => { let k = 0; for (let i = 1; i < STILLS.length; i++) if (Math.abs(STILLS[i].s - v) < Math.abs(STILLS[k].s - v)) k = i; return k; };
  /* a plane stands in the still nearest its place, and in any other still that falls inside its hold */
  for (const p of planes) {
    const k = nearest(p.at);
    p.own = STILLS.map((st, i) => i === k || Math.abs(st.s - p.at) <= p.hold);
  }
  let still = -1, drawn = -1, cutAt = -1e9;
  function drawStill(k) {
    const st = STILLS[k], S = st.s;
    still = drawn = k;
    s = sR = prevS = S; time = st.time; intro = printT = 1; mx = my = mxT = myT = 0; star = -1; flow = 0; tEnd = END_STILL_T;
    const P = params(S);
    P.front = 99;
    /* no speed drawn into a still */
    P.fg = 0;
    P.rm = true;
    endFin(endOf(S));
    printTitle(99);
    if (st.bars) { stepBars(0, P, true, 1); hot = STATS.slots[STATS.slots.length - 1]; setBig(hot, false); } else stepBars(0, P, true);
    /* the chrome lines are painted at the size they stand at */
    const was = settling;
    settling = true;
    updatePlanes(S, 0, 0, k);
    settling = was;
    platesUpdate();
    /* I's disc where it is set, and its warp, as in the live film */
    P.heroC = heroC;
    P.warp = hwFrame(P);
    render(P);
    railInk(S);
    placeWords(P);
    drawNet(P);
    hud(S);
    heroDisc(P, 1, 0, 0);
    splitAt(P);
    LI.state = { s: S, P, star, mode, still: k };
    if (P.id !== sceneId) { sceneId = P.id; document.body.dataset.scene = sceneId; }
    const end = S > TOTAL - 0.12;
    if (end !== atEnd) { atEnd = end; document.body.classList.toggle('at-end', end); if (!end) leaveEnd(); }
  }

  /* ---------- the page without WebGL ---------- */
  function enterStatic(atBoot) {
    const y = scrollY + 0.5 * H;
    let id = '';
    for (const p of pages) if (p.id && p.at * SH <= y) id = p.id;
    stopRun();
    mode = 'static';
    root.classList.add('static');
    root.classList.remove('boards');
    root.classList.remove('stills');
    idEl.style.setProperty('--type', 1); idEl.style.setProperty('--mark', 0);
    markEl.setAttribute('tabindex', '-1');
    /* the rail lights the page in view */
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => {
        for (const e of es) if (e.isIntersecting) {
          const i = RAIL.findIndex((r) => r.id === e.target.id);
          if (i >= 0) railLinks.forEach((x, j) => { x.classList.toggle('on', j === i); if (j === i) x.setAttribute('aria-current', 'location'); else x.removeAttribute('aria-current'); });
        }
      }, { rootMargin: '-45% 0px -45% 0px' });
      pages.forEach((p) => p.id && io.observe(p.el));
    }
    if (atBoot) return;
    const el = id && document.getElementById(id);
    if (el) el.scrollIntoView(); else scrollTo(0, 0);
  }

  /* ---------- loop ---------- */
  let s = 0, sR = 0, mxT = 0, myT = 0, mx = 0, my = 0, intro = 0, ready = false, last = performance.now(), time = 0;
  /* the end's clock runs down to a stop on the last frame; in a still it holds one authored moment */
  const END_STILL_T = 3.4;
  let tEnd = END_STILL_T, sPrev = 0, sVel = 0;
  const finEl = $('.fin');
  let lastFin = '';
  /* the last frame: once the pull back has settled the wordmark prints from its foot, then the line under it */
  function endFin(e) {
    if (!finEl) return;
    const e6 = e >= 0 ? (e - END.b[5]) / END.shares[5] : 0;
    const fa = ss(0.58, 0.80, e6), fb = ss(0.78, 0.94, e6);
    const k = fa.toFixed(3) + fb.toFixed(3);
    if (k !== lastFin) {
      finEl.style.setProperty('--fa', fa.toFixed(3)); finEl.style.setProperty('--fb', fb.toFixed(3));
      if (joinEl) joinEl.style.setProperty('--fa', fa.toFixed(3));
      lastFin = k;
    }
  }
  /* a comet goes up the sky ahead of the eye as it leaves the water, once the cove's headline has gone: its flight
     is the scroll from cove:0.64 to cove:0.94, so it stops where the reader stops and goes back if they go back */
  const STAR_A = at('cove:0.64'), STAR_B = at('cove:0.94');
  let star = -1, prevS = 0, lastT = 0;
  /* how fast the journey runs, in screens a second, signed and eased; none in a still */
  let flow = 0;
  addEventListener('pointermove', (e) => {
    if (mode !== 'live') return;
    mxT = (e.clientX - W / 2) / U; myT = -(e.clientY - H / 2) / U;
  }, { passive: true });

  /* ---------- I: the first disc's light prints the title ----------
     Once the disc has begun to grow, its light leaves the rim and runs out past the corners of the screen. The
     title (both its inks: the variables are set on its stage) is masked to the circle the light has reached, and the shader draws the same front (uFront), so every
     letter prints as the light passes it. Radii in u, from the disc's center. */
  const titleEl = $('.hero-title');
  let printT = 0, lastFront = '';
  function frontOf() {
    const f = clamp((printT - 0.12) / 0.8);
    if (f >= 1) return 99;
    const r0 = 0.285 * ss(0, 1, intro), far = Math.hypot(asp / 2, hy) + 0.25;
    return r0 + (far - r0) * f;   /* at one speed, as light spreads */
  }
  function printTitle(fr) {
    if (!titleEl) return;
    if (fr >= 50) {
      if (lastFront !== 'all') { ['--fx', '--fy', '--fr0', '--fr1'].forEach((k) => titleEl.parentNode.style.removeProperty(k)); lastFront = 'all'; }
      return;
    }
    const x = W / 2 + mx * 0.012 * U, y = H / 2 - (0.01 + my * 0.012) * U, R = fr * U;
    const k = `${x.toFixed(1)} ${y.toFixed(1)} ${R.toFixed(1)}`;
    if (k === lastFront) return;
    titleEl.parentNode.style.setProperty('--fx', x.toFixed(1) + 'px');
    titleEl.parentNode.style.setProperty('--fy', y.toFixed(1) + 'px');
    titleEl.parentNode.style.setProperty('--fr0', Math.max(0, R - 0.6).toFixed(1) + 'px');
    titleEl.parentNode.style.setProperty('--fr1', (R + 0.6).toFixed(1) + 'px');
    lastFront = k;
  }

  function render(P) {
    if (!field || !field.ready) return;
    if (afterEl && afterEl.getBoundingClientRect().top <= 0) return;   /* covered by the Floor */
    if (P.orbs) P.orbs.forEach((q, i) => orbBuf.set(q, i * 3));
    else if (P.heroTo) orbBuf.set(P.heroTo, 0);
    boardUpdate();
    field.render({ ...P, time, tEnd, mx, my, intro, orbBuf, unit: U * dpr, hx: asp / 2, hy, bars, pct, fore, shake, hot, star, plateR, plateA: plateA.v, lineR, lineA: lineA.v, kind, land, chartH: CHART.HH,
      boardK: BOARD.up ? BOARD.k : null, bd: BOARD.bd, bdS: BOARD.st });
  }
  function step(dt) {
    if (field && field.ratio !== dpr) dpr = field.ratio;   /* the field steps its buffer down when frames run slow */
    if (run && mode === 'live') runStep(); else if (run) stopRun();
    const sT = clamp(scrollY / SH, 0, TOTAL);
    if (mode === 'stills') {
      const k = nearest(sT), now = performance.now();
      if ((k !== still && now - cutAt >= 340) || drawn !== still || still < 0) {
        if (k !== still) cutAt = now;
        drawStill(k);
      }
      return;
    }
    /* the camera glides after the scroll; the words follow it closely; a jump of more than two screens from rest
       (a key, a link, a reload) is a cut */
    if (Math.abs(sT - lastT) > 2 || run) s = sR = sT;
    lastT = sT;
    s += (sT - s) * (1 - Math.exp(-dt * 9));
    if (Math.abs(sT - s) < 1e-4) s = sT;
    sR += (sT - sR) * (1 - Math.exp(-dt * 24));
    if (Math.abs(sT - sR) < 1e-4) sR = sT;
    mx += (mxT - mx) * (1 - Math.exp(-dt * 4));
    my += (myT - my) * (1 - Math.exp(-dt * 4));
    if (!held) {
      time += dt;
      if (ready) { intro = Math.min(1, intro + dt / 2.6); printT = Math.min(1, printT + dt / 2.6); }
    }
    star = s > STAR_A && s < STAR_B ? (s - STAR_A) / (STAR_B - STAR_A) : -1;
    /* a held clock holds the rate too, so LI.set({ flow, hold: true }) draws a fixed rate */
    if (dt > 0 && !held) flow += ((s - prevS) / dt - flow) * (1 - Math.exp(-dt * 10));
    prevS = s;
    /* how fast the journey is moving, in screens a second: the end's flares dim when it is fast, so a fling
       or a jump to the last frame never strings them together */
    if (dt > 0) { sVel += (Math.abs(s - sPrev) / dt - sVel) * (1 - Math.exp(-dt * 10)); }
    sPrev = s;
    const e = endOf(s);
    const P = params(s);
    P.front = P.id === 'hero' ? frontOf() : 99;
    /* with the warp the title is simply there; it is not printed by the light's front */
    printTitle(WARP ? 99 : P.front);
    P.heroC = heroC;
    P.warp = hwFrame(P);
    const stop = e >= 0 ? ss(0.86, 0.985, e) : 0;
    if (!held) tEnd += dt * (1 - stop);
    P.fg = run ? 0 : 1 - ss(2.5, 6, sVel);
    P.rm = false;
    stepBars(dt, P, false);
    updatePlanes(sR, mx, my);
    platesUpdate();
    const dark = filmHeld();
    if (!dark) render(P);
    if (dark !== heldShown) { heldShown = dark; document.body.classList.toggle('film-held', dark); }
    railInk(s);
    endFin(e);
    placeWords(P);
    drawNet(P);
    hud(sT);
    heroDisc(P, intro, mx, my);
    splitAt(P);
    LI.state = { s, P, star, mode, still: -1 };
    /* which scene is up, for the few styles that depend on it */
    if (P.id !== sceneId) { sceneId = P.id; document.body.dataset.scene = sceneId; }
    /* the last frame is up */
    const end = s > TOTAL - 0.12;
    if (end !== atEnd) { atEnd = end; document.body.classList.toggle('at-end', end); if (!end) leaveEnd(); }
  }
  let sceneId = '', atEnd = false;
  /* going back up from the last frame: the form leaves with it, and so does the caret, unless a run is taking it there */
  function leaveEnd() {
    if (run || !joinEl) return;
    const a = document.activeElement;
    if (a && a !== document.body && joinEl.contains(a)) a.blur();
  }
  /* The film is drawn full-screen behind everything. Once the Floor has covered it, or the tab is hidden, a frame
     drawn is a frame nobody sees: the loop stops there and starts again on the way back. */
  const afterEl = document.querySelector('.after');
  let resting = false;
  const covered = () => document.hidden || (!!afterEl && afterEl.getBoundingClientRect().top <= 0);
  function wake() { if (mode === 'static' || !resting || covered()) return; resting = false; last = performance.now(); requestAnimationFrame(frame); }
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', wake);
  document.addEventListener('visibilitychange', wake);
  function frame(now) {
    if (mode === 'static') return;
    if (covered()) { resting = true; return; }
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
  }
  function setMode() {
    if (mode === 'static') return;
    mode = reduceQ.matches ? 'stills' : 'live';
    root.classList.toggle('stills', mode === 'stills');
    still = drawn = -1;
    if (mode === 'live') { s = sR = lastT = clamp(scrollY / SH, 0, TOTAL); intro = printT = 1; }
  }
  if (reduceQ.addEventListener) reduceQ.addEventListener('change', setMode);

  /* jump without easing, for looking at one place */
  LI.jump = (v) => { scrollTo(0, v * SH); s = sR = prevS = lastT = sPrev = v; sVel = 0; if (mode === 'stills') { still = -1; cutAt = -1e9; } step(0.016); };
  /* set the clock, the intro, the pointer; hold: keep the clock where it is set */
  /* settle: everything at rest, as it stands; the bars dropped, the chrome painted at the size shown */
  let settling = false;
  LI.set = (o) => {
    if ('intro' in o) intro = printT = o.intro;
    if ('time' in o) time = o.time;
    if ('hold' in o) held = !!o.hold;
    if ('mx' in o) mx = mxT = o.mx;
    if ('my' in o) my = myT = o.my;
    if ('flow' in o) flow = o.flow;   /* for looking: the journey's rate, screens a second */
    if ('runAt' in o && run) run.fix = o.runAt;   /* for looking: hold the run to the form at one moment, 0 to 1 */
    if (o.settle && mode === 'live') stepBars(0, params(s), true);
    settling = !!o.settle;
    if (mode === 'stills') drawn = -1;
    step(0);
    settling = false;
  };
  LI.toJoin = toJoin;
  LI.SCENES = SCENES; LI.at = at; LI.TOTAL = TOTAL; LI.STILLS = STILLS; LI.END = END;

  /* the digits 1 to 9 in JetBrains Mono, one to a square, for the sheet's cells (set again once the face has loaded) */
  function setDigits() {
    if (!field || !field.ready) return;
    const S = 128, cv = document.createElement('canvas');
    cv.width = S * 9; cv.height = S;
    const x = cv.getContext('2d');
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.font = '500 120px "JetBrains Mono", ui-monospace, monospace';
    for (let i = 1; i <= 9; i++) {
      const m = x.measureText(String(i));
      x.fillText(String(i), (i - 0.5) * S, S / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    }
    field.digits(cv);
  }
  function boot() {
    if (mode === 'static') {
      /* the reading copy keeps its ids: the rail and the button are plain links to its pages */
      resize();
      enterStatic(true);
      document.body.classList.add('ready');
      return;
    }
    root.classList.toggle('stills', mode === 'stills');
    resize();
    /* an address on arrival: land on its page */
    const h = location.hash.slice(1), pg = /^(floor|how-it-works|q-)/.test(h) ? { at: TOTAL } : pageOf[h];   /* the Floor's addresses open on the last frame */
    if (LI.late) { s = sR = prevS = lastT = clamp(scrollY / SH, 0, TOTAL); intro = printT = 1; }
    else if (pg) { scrollTo(0, pg.at * SH); s = sR = prevS = lastT = pg.at; }
    requestAnimationFrame(frame);
    setTimeout(() => {
      const t0 = performance.now();
      let told = false;
      /* where the hero's still has been standing in for a slow start (LI.held, story-load.js), the film comes in as
         it stands there, without the opening it would otherwise grow from (the picture and the headline's print) */
      const done = () => { if (told) return; told = true; if (LI.held) intro = printT = 1; ready = true; drawn = -1; document.body.classList.add('ready'); };
      const fail = (err) => { console.error('field build failed', err); if (mode !== 'static') enterStatic(); done(); };
      field.onfail = fail;
      if (field.failed) { fail(new Error('program link failed')); return; }
      const use = (logo) => {
        const cs = logo.eyeR / 0.6;
        let up = false;
        /* the field is ready once its program has linked (story/field.js): the digits, the headline masks and the
           boards' faces are set then, as they are when the faces load */
        field.onready = () => { if (up) return; up = true; setDigits(); for (const q of plateOf) q.mask = null; plateUp = null; BOARD.cv = null; BOARD.up = false; done(); };
        field.load(logo, LI.buildRamps(), [logo.eyeC[0] / (1 - cs), logo.eyeC[1] / (1 - cs), cs], LI.buildSprites());
        LI.logo = { eyeC: logo.eyeC, eyeR: logo.eyeR, cs, ms: Math.round(performance.now() - t0) };
        if (field.ready) field.onready();
      };
      /* the mark's fields: in a worker where there is one (src/js/story-load.js), on this thread where there is not */
      (LI.logoOffThread ? LI.logoOffThread() : Promise.reject(new Error('no worker'))).catch(() => LI.buildLogo()).then(use).catch(fail);
    }, 60);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => {
    resize();
    setDigits();
    /* redraw the headline masks and the boards' faces in the real faces */
    for (const q of plateOf) q.mask = null;
    plateUp = null;
    BOARD.cv = null; BOARD.up = false;
  });
  /* the chrome lines are laid out once their face has loaded, and painted while the page is idle */
  if (LI.chrome) LI.chrome.whenFonts(() => { measure(); setTimeout(LI.chrome.prepare, 1200); });
  boot();
})();
