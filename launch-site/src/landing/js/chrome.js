/* IX · the two lines in the sky, lettered in chrome.
   Airbrush chrome has no silver in it: a letter is painted as what it would reflect. Above its horizon it shows
   the sky over it, deepened; below, what lies under it; a white line where the two meet; a band of the scene's
   accent light on the faces turned at one angle; a hard highlight from the key light; a keyline in the scene's
   dark ink; up to six four-point glints on the corners turned to the sun; grain last.
   Each line is painted once for each size it is seen at, in device pixels, and kept. The plane's own transform
   carries the picture, so a canvas is shown at its own size or smaller, never enlarged. The words stay in the
   page for screen readers; only their picture is drawn here. */
(function () {
  'use strict';
  const LI = (window.LI = window.LI || {});
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const FACE = (px) => `800 ${px.toFixed(3)}px Montserrat`;   /* ExtraBold: chrome needs the mass to carry its bevel (the rest of the story's display type is Medium) */

  /* what each line reflects, from the inks of its own scene */
  const ENV = {
    /* ST-33's spray sky in the sky scene's own inks. Above the horizon: the sky deepened overhead (#123A9E, #2F67D8)
       to its own blue (#5E9CED), the pink spray edge (#FAA8A3) and the white haze. Below: the clouds the line passes
       over: the dark cloud's ultramarine (#102A9C) hugging the horizon, so it breaks hard, then the sky blue and the white
       clouds' blue. The page lime is its accent light; ramp 18's ink is the keyline. */
    coast: {
      sky: [[0, '#123a9e'], [0.35, '#2f67d8'], [0.74, '#5e9ced'], [0.9, '#faa8a3'], [1, '#fafaf7']],
      ground: [[0, '#102a9c'], [0.16, '#2f67d8'], [0.42, '#5e9ced'], [0.7, '#bfd6f5'], [1, '#fafaf7']],
      key: '#0e0d14', fill: '#b6e654', glint: ['#ffffff', '#fafaf7', '#b6e654'],
    },
    /* over the green road: ST-22's sky deepened above; below, what the line passes over: the dark cloud's ultramarine
       (#102A9C, the shade ink of the second sky's clouds) hugging the horizon so it breaks hard, as the first sky's
       line does, then the road's ramp; its rim ink, its lime helix */
    coil: {
      sky: ['#0a4f8a', '#3f9bd6', '#bfeeff'],
      ground: [[0, '#102a9c'], [0.14, '#033d2a'], [0.42, '#046243'], [0.7, '#00b339'], [1, '#8fe6a6']],
      key: '#046243', fill: '#a8e91c', glint: ['#ffee00', '#ffffff', '#a8e91c'],
    },
  };
  /* the key light for the highlight: up and to the right, toward the viewer */
  const LD = (() => { const v = [0.55, -0.62, 0.56], l = Math.hypot(...v); return v.map((x) => x / l); })();
  const HV = (() => { const v = [LD[0], LD[1], LD[2] + 1], l = Math.hypot(...v); return v.map((x) => x / l); })();
  const HZ = 0.5;                                   /* the horizon, as a share of the cap height from its top */
  const GLINT_R = [0.95, 0.6, 0.8, 0.5, 0.7, 0.55]; /* glint radii, in cap heights */
  const TILE = 256;                                 /* level px painted per slice */
  const PITCH = 1.34;                               /* rows: baseline to baseline, in cap heights */
  const keyline = (cap) => Math.max(2, Math.round(cap * 0.035));   /* device px, for a cap height in device px */

  /* ---------- small tools ---------- */
  function hash(x, y, s) {
    let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(s | 0, 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /* value noise on a lattice of cell px, smoothstepped, centered on 0 */
  function vnoise(x, y, cell, s) {
    const gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy);
    let fx = gx - x0, fy = gy - y0;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = hash(x0, y0, s), b = hash(x0 + 1, y0, s), c = hash(x0, y0 + 1, s), d = hash(x0 + 1, y0 + 1, s);
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy - 0.5;
  }
  /* a ramp: stops as inks evenly spaced, or as [position, ink]; kept as positions and [r,g,b, r,g,b, ...] */
  const flat = (list) => {
    const st = list.map((v, i) => (Array.isArray(v) ? v : [i / (list.length - 1), v]));
    return { at: Float32Array.from(st.map((v) => v[0])), c: Float32Array.from(st.flatMap((v) => hex(v[1]))) };
  };
  function rampInto(o, R, t) {
    const at = R.at, c = R.c, n = at.length - 1;
    t = clamp(t, 0, 1);
    let i = 0;
    while (i < n - 1 && t > at[i + 1]) i++;
    const f = clamp((t - at[i]) / (at[i + 1] - at[i]), 0, 1), j = i * 3;
    o[0] = c[j] + (c[j + 3] - c[j]) * f; o[1] = c[j + 1] + (c[j + 4] - c[j + 1]) * f; o[2] = c[j + 2] + (c[j + 5] - c[j + 2]) * f;
  }
  function canvas(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  function alphaOf(c, w, h) {
    const d = c.getContext('2d').getImageData(0, 0, w, h).data, a = new Float32Array(w * h);
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
    return a;
  }

  /* Felzenszwalb's exact distance transform: for every pixel inside the letters (a >= .5), the distance to the
     nearest pixel outside them */
  function insideDistance(a, w, h) {
    const INF = 1e20, f = new Float64Array(w * h);
    for (let i = 0; i < f.length; i++) f[i] = a[i] < 0.5 ? 0 : INF;
    const n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n), d = new Float64Array(n);
    const dt = (len) => {
      let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < len; q++) {
        let p = v[k], s = (g[q] + q * q - (g[p] + p * p)) / (2 * q - 2 * p);
        while (s <= z[k]) { k--; p = v[k]; s = (g[q] + q * q - (g[p] + p * p)) / (2 * q - 2 * p); }
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + g[p]; }
    };
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) g[y] = f[y * w + x]; dt(h); for (let y = 0; y < h; y++) f[y * w + x] = d[y]; }
    for (let y = 0; y < h; y++) { const o = y * w; for (let x = 0; x < w; x++) g[x] = f[o + x]; dt(w); for (let x = 0; x < w; x++) f[o + x] = d[x]; }
    const out = new Float32Array(w * h);
    for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(f[i]);
    return out;
  }
  /* a 3 x 3 box, twice: the bevel's normals come out smooth instead of stepped */
  function soften(src, w, h) {
    const a = Float32Array.from(src), b = new Float32Array(src.length);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < h; y++) {
        const o = y * w;
        for (let x = 0; x < w; x++) b[o + x] = (a[o + Math.max(0, x - 1)] + a[o + x] + a[o + Math.min(w - 1, x + 1)]) / 3;
      }
      for (let y = 0; y < h; y++) {
        const o = y * w, up = Math.max(0, y - 1) * w, dn = Math.min(h - 1, y + 1) * w;
        for (let x = 0; x < w; x++) a[o + x] = (b[up + x] + b[o + x] + b[dn + x]) / 3;
      }
    }
    return a;
  }

  /* ---------- one line ---------- */
  function Line(el, opts) {
    this.el = el;
    this.env = ENV[el.dataset.chrome] || ENV.coil;
    this.R = { sky: flat(this.env.sky), ground: flat(this.env.ground), key: hex(this.env.key), fill: hex(this.env.fill), glint: this.env.glint.map(hex) };
    this.sun = (el.dataset.sun || '0,0').split(',').map(Number);
    this.text = el.textContent.trim().toUpperCase();
    /* data-break: how many words go on the first row, where the line is set on two (default: the most even split) */
    this.brk = parseInt(el.dataset.break, 10) || 0;
    this.top = opts.top || 3.32;
    this.low = opts.low || 0.55;
    this.G = null; this.key = ''; this.levels = []; this.cur = -1; this.dpr = 1; this.changed = -1e9; this.prepared = false; this.close = false;
    this.seed = 1 + Math.floor(hash(this.text.length, this.text.charCodeAt(0), 7) * 997);
  }

  /* the rows a line is set on: one, or two broken at a word (data-break, else the most even split) */
  Line.prototype.rowsOf = function (n) {
    const w = this.text.split(/\s+/);
    if (n < 2 || w.length < 2) return [this.text];
    let k = this.brk;
    if (!(k > 0 && k < w.length)) {
      let best = 1e9;
      for (let j = 1; j < w.length; j++) {
        const d = Math.max(inkAt100(w.slice(0, j).join(' ')), inkAt100(w.slice(j).join(' ')));
        if (d < best) { best = d; k = j; }
      }
    }
    return [w.slice(0, k).join(' '), w.slice(k).join(' ')];
  };
  /* how many rows the page's rules give this line (--chr-rows, set by the stylesheet below a width) */
  const rowsWanted = (el) => (parseInt(getComputedStyle(el).getPropertyValue('--chr-rows'), 10) === 2 ? 2 : 1);
  /* the face at 100 px: a row's ink width, and the cap height */
  let meas = null;
  const at100 = () => { if (!meas) meas = canvas(8, 8).getContext('2d'); meas.font = FACE(100); return meas; };
  const inkAt100 = (t) => { const m = at100().measureText(t); return m.actualBoundingBoxLeft + m.actualBoundingBoxRight; };
  const capAt100 = () => at100().measureText('H').actualBoundingBoxAscent;
  /* the longest row at 100 px: this line's, or on two rows the longest of every line set on two */
  Line.prototype.widest = function (n) {
    let w = Math.max(...this.rowsOf(n).map(inkAt100));
    if (n > 1) for (const o of lines) if (o !== this && !o.dead && rowsWanted(o.el) === n) w = Math.max(w, ...o.rowsOf(n).map(inkAt100));
    return w;
  };

  /* Where the picture goes and how large it is painted. Called with the plane at rest (no transform): its box is
     the box the line had as type, so the plane moves exactly as before. On one row the letters are as wide as the
     words were set, less a hair, and keep the left edge that gives them; on two rows (narrow screens) the longest row
     of the pair fills the box, which the stylesheet sets to the measure between the side gutters, keyline and all. lim.right:
     no letter (keyline included) past this x, at rest; the letters then end short, from the same left edge.
     The picture is centered on the box's height, on whole device pixels. */
  /* back to the place the page's rules give the plane, before it is measured */
  Line.prototype.release = function () { const st = this.el.style; st.translate = ''; st.left = ''; st.top = ''; };
  Line.prototype.place = function (rect, W, H, U, lim) {
    if (!fontsOk || this.dead) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cs = getComputedStyle(this.el), padL = parseFloat(cs.paddingLeft);
    const words = rect.width - padL - parseFloat(cs.paddingRight), aL = rect.left + padL;
    const rows = rowsWanted(this.el), right = lim && lim.right < Infinity ? lim.right : Infinity;
    /* the grid things are placed on: whole CSS px where they are whole device px too, else device px */
    const unit = Math.abs(dpr - Math.round(dpr)) < 1e-3 ? 1 : 1 / dpr;
    /* the letters' left edge and their width, keyline outside both (a first guess at its width, then the real one);
       where they must stay inside an edge, a grid unit is kept for the snap to the grid */
    let inkLeft, inkW;
    const fit = (kl) => {
      if (rows > 1) { inkLeft = aL + kl + unit / 2; inkW = words - 2 * kl - unit; }
      else { inkLeft = aL + 0.01 * words; inkW = 0.98 * words; }
      inkW = Math.max(8, Math.min(inkW, right - kl - unit - inkLeft));
    };
    fit(0);
    fit(keyline((inkW * dpr * capAt100()) / this.widest(rows)) / dpr);
    const key = [inkW.toFixed(2), rows, W, H, dpr].join('|');
    if (key !== this.key || !this.G) {
      this.key = key; this.dpr = dpr; this.unit = unit;
      this.layout(inkW, dpr, rows);
    }
    /* The level-1 canvas lands on device pixels when the plane is at rest. The compositor puts a moving plane's
       layer on whole pixels and then applies its transform, so a fraction in either would shift the picture: the
       plane is set at its measured place, on whole device pixels, with no percentage offset, and the canvas sits
       a whole number of device pixels inside it. */
    const G = this.G, snap = (v) => Math.round(v / this.unit) * this.unit;
    const pl = snap(rect.left), pt = snap(rect.top), st = this.el.style;
    st.translate = 'none'; st.left = pl + 'px'; st.top = pt + 'px';
    /* the frame's left, so the letters' left edge falls at inkLeft (the letters sit centered in their frame) */
    G.ox = snap(inkLeft - pl - (G.Wd / 2 - G.blockW / 2) / dpr); G.oy = snap(rect.height / 2 - G.Hd / dpr / 2);
    const left = pl + G.ox, top = pt + G.oy;
    /* the sun, in level-1 px of this canvas */
    G.sun = [((W / 2 + this.sun[0] * U) - left) * dpr, ((H / 2 - this.sun[1] * U) - top) * dpr];
    /* the part of the line that can be on screen at each scale above 1: the picture's center sits cx from the
       screen's, and the plane scales about its own center, which is where the screen's center stays put */
    G.cx = left + G.Wd / dpr / 2 - W / 2; G.W = W;
    /* where the letters are at rest, keyline included, in CSS px (for status) */
    const kl = keyline(G.cap) / dpr, ix = left + (G.Wd / 2 - G.blockW / 2) / dpr, iy = top + (G.Hd / 2 - G.blockH / 2) / dpr;
    G.geo = { rows: G.rows.map((r) => r.t), cap: +(G.cap / dpr).toFixed(2), left: +(ix - kl).toFixed(2), right: +(ix + G.blockW / dpr + kl).toFixed(2),
      top: +(iy - kl).toFixed(2), bottom: +(iy + G.blockH / dpr + kl).toFixed(2), lim: right < Infinity ? +right.toFixed(2) : null };
    for (const L of this.levels) this.position(L);
    if (G.sunKey !== G.sun.map(Math.round).join()) { G.sunKey = G.sun.map(Math.round).join(); G.glints = null; this.drop(); }
  };

  /* inkW: how wide the letters are (CSS px) at their widest row. Where the lines are set on two rows, they share
     one size, the size at which the longest row of any of them fills the measure, so the pair reads at one size. */
  Line.prototype.layout = function (inkW, dpr, n) {
    const rows = this.rowsOf(n);
    const S1 = (100 * inkW * dpr) / this.widest(n);
    const c = canvas(8, 8).getContext('2d');
    c.font = FACE(S1);
    const cap = c.measureText('H').actualBoundingBoxAscent;
    const R = rows.map((t) => { const m = c.measureText(t); return { t, inkL: m.actualBoundingBoxLeft, inkR: m.actualBoundingBoxRight }; });
    const blockW = Math.max(...R.map((r) => r.inkL + r.inkR)), pitch = cap * PITCH, blockH = cap + pitch * (R.length - 1);
    const gm = Math.ceil(cap * Math.max(...GLINT_R)) + 3;
    /* the frame, a whole number of grid units across and down */
    const g = this.unit * dpr, whole = (v) => Math.ceil(v / g) * g;
    this.G = {
      S1, cap, rows: R, blockW, blockH, pitch,
      Wd: Math.round(whole(blockW + 2 * gm)), Hd: Math.round(whole(blockH + 2 * gm)), glints: null, sunKey: '',
    };
    this.drop();
    /* while a window is being resized, sizes are painted when it rests, not on every step */
    this.changed = performance.now();
    clearTimeout(this.requeue);
    if (this.prepared) this.requeue = setTimeout(() => this.enqueue(), 300);
  };
  /* the sizes of this line into the idle queue, the reading size first; the two large ones only while the line
     is near (they hold most of the memory) */
  Line.prototype.enqueue = function () {
    if (!this.G || this.dead) return;
    this.prepared = true;
    for (const i of this.close ? [1, 2, 0, 3] : [1, 0]) if (!this.levels[i].ready) queue.push([this, this.levels[i]]);
    kick();
  };
  /* u: screens from the line's place. Within four, its large sizes are painted while the page is idle; past
     eight, they are let go. */
  Line.prototype.near = function (u) {
    if (!this.G || this.dead) return;
    const a = u < 0 ? -u : u;
    if (a < 4 && !this.close) { this.close = true; if (this.prepared) this.enqueue(); }
    else if (a > 8 && this.close) {
      this.close = false;
      for (const i of [2, 3]) {
        const L = this.levels[i];
        if (L.cv) { L.cv.width = 0; L.cv.height = 0; L.cv.remove(); }
        L.cv = null; L.ready = false; L.job = null;
        if (this.cur === i) this.cur = -1;
      }
    }
  };

  /* throw away every painted size (the line was resized) */
  Line.prototype.drop = function () {
    for (const L of this.levels) { if (L.cv) L.cv.remove(); }
    const t = this.top, mid = Math.sqrt(t);
    this.levels = [this.low, 1, mid, t].map((f, i, all) => ({ f, prev: i ? all[i - 1] : 0, cv: null, ready: false, job: null }));
    this.cur = -1;
  };

  /* level f: full height, and across only what can be on screen while it is the one shown */
  Line.prototype.frame = function (L) {
    const G = this.G, f = L.f, dpr = this.dpr;
    const Wf = Math.ceil(G.Wd * f), Hf = Math.ceil(G.Hd * f);
    let x0 = 0, x1 = Wf;
    if (f > 1.001) {
      /* visible half-width at the smallest scale this level serves, plus the pointer's drift, in level px */
      const half = (G.W / (2 * L.prev) + 40) * dpr * f, mid = Wf / 2 - G.cx * dpr * f;
      x0 = clamp(Math.floor(mid - half), 0, Wf); x1 = clamp(Math.ceil(mid + half), 0, Wf);
    }
    return { Wf, Hf, x0, x1 };
  };

  Line.prototype.position = function (L) {
    if (!L.cv) return;
    const G = this.G, dpr = this.dpr, f = L.f, fr = L.fr;
    /* the level's frame is centered where the level-1 frame is centered */
    const cx = G.ox + G.Wd / dpr / 2, cy = G.oy + G.Hd / dpr / 2;
    const s = 1 / (f * dpr);
    const st = L.cv.style;
    st.left = (cx - (fr.Wf / 2 - fr.x0) * s).toFixed(4) + 'px';
    st.top = (cy - (fr.Hf / 2) * s).toFixed(4) + 'px';
    st.width = ((fr.x1 - fr.x0) * s).toFixed(4) + 'px';
    st.height = (fr.Hf * s).toFixed(4) + 'px';
  };

  /* the letters at level f, as a band of alpha with margin m around the columns [x0, x1). Rows are set flush
     left, the block centered in the frame. */
  Line.prototype.mask = function (f, fr, x0, x1, m, stroke) {
    const G = this.G, S = G.S1 * f, cap = G.cap * f, bh2 = (G.blockH * f) / 2, pitch = G.pitch * f;
    const by0 = Math.max(0, Math.floor(fr.Hf / 2 - bh2 - m - cap * 0.06)), by1 = Math.min(fr.Hf, Math.ceil(fr.Hf / 2 + bh2 + m + cap * 0.06));
    const bx0 = Math.max(0, x0 - m), bx1 = Math.min(fr.Wf, x1 + m), bw = bx1 - bx0, bh = by1 - by0;
    const left = fr.Wf / 2 - (G.blockW * f) / 2 - bx0, top = fr.Hf / 2 - bh2;
    const at = G.rows.map((r, k) => [r.t, left + r.inkL * f, top + k * pitch + cap - by0]);
    const cv = canvas(bw, bh), c = cv.getContext('2d', { willReadFrequently: true });
    c.font = FACE(S); c.textBaseline = 'alphabetic'; c.fillStyle = '#fff';
    for (const [t, x, y] of at) c.fillText(t, x, y);
    const a = alphaOf(cv, bw, bh);
    let k = null;
    if (stroke > 0) {
      c.clearRect(0, 0, bw, bh);
      c.lineJoin = 'round'; c.lineWidth = stroke * 2; c.strokeStyle = '#fff';
      for (const [t, x, y] of at) c.strokeText(t, x, y);
      for (const [t, x, y] of at) c.fillText(t, x, y);
      k = alphaOf(cv, bw, bh);
    }
    return { a, k, bx0, by0, bw, bh, top, cap, pitch, n: at.length };
  };

  /* Glints: on convex corners whose outward normal faces the sun, best first, kept apart; found once on the
     level-1 picture and carried to the other sizes, so every size shows the same six */
  Line.prototype.findGlints = function () {
    const G = this.G, fr = this.frame({ f: 1, prev: 0 });
    const M = this.mask(1, fr, 0, fr.Wf, 4, 0), a = M.a, w = M.bw, h = M.bh;
    const din = soften(insideDistance(a, w, h), w, h);
    const S = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += a[y * w + x] >= 0.5 ? 1 : 0; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + r; } }
    const box = (x0, y0, x1, y1) => S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0];
    const cap = G.cap, r = Math.round(clamp(cap * 0.08, 4, 22)), cand = [];
    const sx0 = G.sun[0] - M.bx0, sy0 = G.sun[1] - M.by0;
    for (let y = r + 1; y < h - r - 1; y++) for (let x = r + 1; x < w - r - 1; x++) {
      const i = y * w + x;
      if (a[i] < 0.5 || din[i] > 1.6) continue;
      const frac = box(x - r, y - r, x + r + 1, y + r + 1) / ((2 * r + 1) * (2 * r + 1));
      if (frac >= 0.32) continue;
      const gx = din[i + 1] - din[i - 1], gy = din[i + w] - din[i - w], gl = Math.hypot(gx, gy) + 1e-6;
      const sx = sx0 - x, sy = sy0 - y, sl = Math.hypot(sx, sy) + 1e-6;
      const face = (-gx * sx - gy * sy) / (gl * sl);
      if (face > 0.25) cand.push([0.34 - frac + 0.12 * face, x + M.bx0 + 0.5, y + M.by0 + 0.5]);
    }
    cand.sort((p, q) => q[0] - p[0]);
    const pick = [], gap = cap * 2.2;
    for (const c of cand) {
      if (pick.every((p) => Math.hypot(p[1] - c[1], p[2] - c[2]) > gap)) pick.push(c);
      if (pick.length >= 6) break;
    }
    /* positions as offsets from the frame's center, in level-1 px */
    G.glints = pick.map((p, k) => ({ x: p[1] - fr.Wf / 2, y: p[2] - fr.Hf / 2, R: cap * GLINT_R[k], tint: this.R.glint[k % 3] }));
  };

  /* Paint level L, a slice at a time (a generator: each yield is a place to stop and give the frame back). */
  Line.prototype.paint = function* (L) {
    const G = this.G, f = L.f, dpr = this.dpr;
    if (!G.glints) { this.findGlints(); yield; }
    const fr = this.frame(L);
    L.fr = fr;
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, fr.x1 - fr.x0); cv.height = fr.Hf;
    cv.setAttribute('aria-hidden', 'true');
    const ctx = cv.getContext('2d');
    const cap = G.cap * f;
    const KL = Math.max(2, Math.round(G.cap * 0.035 * f));       /* keyline, whole device px */
    const B = Math.max(6, cap * 0.1);                              /* bevel width */
    const m = Math.ceil(B + KL + 4);
    const R = this.R, SKY = R.sky, GR = R.ground, KEY = R.key, FILL = R.fill;
    const prof = (d) => { const t = d >= B ? 1 : d / B; return Math.sqrt(1 - (1 - t) * (1 - t)) * B; };
    const c = new Float32Array(3);
    const grainCell = 34.5 * dpr * f, seed = this.seed;
    const amp = 3.1 / 255;
    const glints = G.glints.map((g) => ({ x: fr.Wf / 2 + g.x * f, y: fr.Hf / 2 + g.y * f, R: g.R * f, w: (1.1 + g.R * 0.006) * f, t: g.tint }));

    for (let tx0 = fr.x0; tx0 < fr.x1; tx0 += TILE) {
      const tx1 = Math.min(fr.x1, tx0 + TILE), tw = tx1 - tx0;
      const M = this.mask(f, fr, tx0, tx1, m, KL);
      const a = M.a, k = M.k, w = M.bw;
      const dist = insideDistance(a, w, M.bh);
      yield;
      const din = soften(dist, w, M.bh);
      const img = ctx.createImageData(tw, fr.Hf), d = img.data;
      /* the letters and their keyline */
      const yA = Math.max(M.by0 + 1, 0), yB = Math.min(M.by0 + M.bh - 1, fr.Hf);
      for (let y = yA; y < yB; y++) {
        /* each row is its own object with its own horizon: a pixel belongs to the nearer row */
        const yr = y + 0.5 - M.top, row = M.n > 1 ? clamp(Math.floor((yr - M.cap / 2) / M.pitch + 0.5), 0, M.n - 1) : 0;
        const by = y - M.by0, u0 = (yr - row * M.pitch) / M.cap;
        for (let x = tx0; x < tx1; x++) {
          const bx = x - M.bx0;
          if (bx < 1 || bx >= w - 1) continue;
          const i = by * w + bx, al = a[i], kl = k[i] > al ? k[i] : al;
          if (kl <= 0) continue;
          let pr = KEY[0] * (kl - al), pg = KEY[1] * (kl - al), pb = KEY[2] * (kl - al);
          if (al > 0) {
            const hx = prof(din[i + 1]) - prof(din[i - 1]), hy = prof(din[i + w]) - prof(din[i - w]);
            let nx = -hx * 0.5, ny = -hy * 0.5, nz = 1;
            const nl = Math.sqrt(nx * nx + ny * ny + 1); nx /= nl; ny /= nl; nz /= nl;
            /* what it reflects: the sky over the horizon, the ground under it, the bevel bending the line */
            const v = u0 + ny * 0.6;
            if (v < HZ) { const t = (v + 0.15) / (HZ + 0.15), s = clamp(t, 0, 1); rampInto(c, SKY, s * s * (3 - 2 * s)); }
            else rampInto(c, GR, (v - HZ) / 0.62);
            let q = Math.exp(-((v - HZ) / 0.018) * ((v - HZ) / 0.018));
            c[0] += (1 - c[0]) * q; c[1] += (1 - c[1]) * q; c[2] += (1 - c[2]) * q;
            /* the accent light on faces at one angle, stronger on those turned to the light */
            const az = nz < 0 ? -nz : nz;
            q = Math.exp(-((az - 0.42) / 0.07) * ((az - 0.42) / 0.07)) * 0.5 * (nx > 0 ? 1 : 0.35);
            c[0] += (FILL[0] - c[0]) * q; c[1] += (FILL[1] - c[1]) * q; c[2] += (FILL[2] - c[2]) * q;
            /* the key light's highlight, on the bevel only */
            if (din[i] < B) {
              const nh = nx * HV[0] + ny * HV[1] + nz * HV[2];
              if (nh > 0) { q = Math.pow(nh, 60) * 0.85; c[0] += (1 - c[0]) * q; c[1] += (1 - c[1]) * q; c[2] += (1 - c[2]) * q; }
            }
            const ka = 1 - al;
            pr = c[0] * al + pr * ka; pg = c[1] * al + pg * ka; pb = c[2] * al + pb * ka;
          }
          const A = al + (kl - al), o = ((y * tw) + (x - tx0)) * 4;
          /* stored unpremultiplied; the light and the grain are added below */
          d[o] = (pr / A) * 255 + 0.5; d[o + 1] = (pg / A) * 255 + 0.5; d[o + 2] = (pb / A) * 255 + 0.5; d[o + 3] = A * 255 + 0.5;
        }
      }
      yield;
      /* the glints: light added on the letters, light alone where they reach past them */
      for (const g of glints) {
        if (g.x + g.R < tx0 || g.x - g.R > tx1) continue;
        const gx0 = Math.max(tx0, Math.floor(g.x - g.R)), gx1 = Math.min(tx1 - 1, Math.ceil(g.x + g.R));
        const gy0 = Math.max(0, Math.floor(g.y - g.R)), gy1 = Math.min(fr.Hf - 1, Math.ceil(g.y + g.R));
        const Rd = g.R * 0.42, sc = 2 * (g.R * 0.05) * (g.R * 0.05), sh = 2 * (g.R * 0.22) * (g.R * 0.22);
        const tr = 1 + (g.t[0] - 1) * 0.45, tg = 1 + (g.t[1] - 1) * 0.45, tb = 1 + (g.t[2] - 1) * 0.45;
        for (let y = gy0; y <= gy1; y++) for (let x = gx0; x <= gx1; x++) {
          const dx = x + 0.5 - g.x, dy = y + 0.5 - g.y, ax = dx < 0 ? -dx : dx, ay = dy < 0 ? -dy : dy, r2 = dx * dx + dy * dy;
          const ex = 1 - ax / g.R, ey = 1 - ay / g.R;
          let arm = 0;
          if (ex > 0) arm += Math.exp(-ay / g.w) * Math.pow(ex, 2.2);
          if (ey > 0) arm += Math.exp(-ax / g.w) * Math.pow(ey, 2.2);
          const uu = (dx + dy) * 0.7071, vv = (dx - dy) * 0.7071, au = uu < 0 ? -uu : uu, av = vv < 0 ? -vv : vv;
          const eu = 1 - au / Rd, ev = 1 - av / Rd;
          let diag = 0;
          if (eu > 0) diag += Math.exp(-av / g.w) * eu * eu;
          if (ev > 0) diag += Math.exp(-au / g.w) * ev * ev;
          const I = 0.95 * (arm * 0.9 + diag * 0.55 + Math.exp(-r2 / sc) * 1.2 + 0.35 * Math.exp(-r2 / sh));
          if (I < 0.002) continue;
          const o = ((y * tw) + (x - tx0)) * 4, A0 = d[o + 3] / 255;
          const A1 = A0 + Math.min(1, I) * (1 - A0);
          const r = (d[o] / 255) * A0 + I * tr, gg = (d[o + 1] / 255) * A0 + I * tg, b = (d[o + 2] / 255) * A0 + I * tb;
          d[o] = Math.min(1, r / A1) * 255 + 0.5; d[o + 1] = Math.min(1, gg / A1) * 255 + 0.5; d[o + 2] = Math.min(1, b / A1) * 255 + 0.5; d[o + 3] = A1 * 255 + 0.5;
        }
      }
      /* grain last, one device px, static: on the letters and the keyline only */
      for (let y = yA; y < yB; y++) {
        const by = y - M.by0;
        for (let x = tx0; x < tx1; x++) {
          const bx = x - M.bx0;
          if (bx < 1 || bx >= w - 1) continue;
          const i = by * w + bx;
          if ((k[i] > a[i] ? k[i] : a[i]) <= 0) continue;
          const o = ((y * tw) + (x - tx0)) * 4;
          const n = ((hash(x, y, seed) + hash(x, y, seed + 31) - 1) * 2.0 + vnoise(x, y, grainCell, seed + 5) * 1.2) * amp * 255;
          d[o] += n; d[o + 1] += n; d[o + 2] += n;
        }
      }
      ctx.putImageData(img, tx0 - fr.x0, 0);
      yield;
    }
    cv.style.display = 'none';
    this.el.appendChild(cv);
    L.cv = cv;
    this.position(L);
    L.ready = true;
    L.job = null;
  };

  /* run a level to the end, now */
  Line.prototype.finish = function (L) {
    if (L.ready) return;
    if (!L.job) L.job = this.paint(L);
    while (!L.job.next().done);
  };

  /* Show the size for scale sc: the smallest painted size at or above it. A size not yet painted is painted now
     if nothing near it is ready; otherwise the nearest ready one stands in and the size goes to the front of the
     queue. */
  Line.prototype.show = function (sc, settle) {
    if (!this.G || !fontsOk || this.dead) return;
    try { this.pick(sc, settle); } catch (e) { this.fail(e); }
  };
  /* if the picture cannot be made, the words come back as type on their bar */
  Line.prototype.fail = function (e) {
    this.dead = true;
    for (const L of this.levels) if (L.cv) L.cv.remove();
    this.el.classList.remove('chr');
    console.warn('chrome letters unavailable; the line is set as type', e);
  };
  Line.prototype.pick = function (sc, settle) {
    const Ls = this.levels;
    let want = Ls.length - 1;
    for (let i = 0; i < Ls.length; i++) if (Ls[i].f >= sc - 1e-6) { want = i; break; }
    if (!Ls[want].ready) {
      const resizing = performance.now() - this.changed < 250;
      if (settle || (!resizing && !Ls.some((L) => L.ready))) this.finish(Ls[want]);
      else { queue.unshift([this, Ls[want]]); kick(); }
    }
    let use = -1;
    if (Ls[want].ready) use = want;
    else {
      for (let i = want + 1; i < Ls.length && use < 0; i++) if (Ls[i].ready) use = i;
      for (let i = want - 1; i >= 0 && use < 0; i--) if (Ls[i].ready) use = i;
    }
    if (use !== this.cur) {
      if (this.cur >= 0 && Ls[this.cur] && Ls[this.cur].cv) Ls[this.cur].cv.style.display = 'none';
      if (use >= 0) Ls[use].cv.style.display = 'block';
      this.cur = use;
    }
  };

  /* ---------- the queue: sizes are painted while the page is idle ---------- */
  const queue = [];
  let running = false;
  const later = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 400 }) : (fn) => setTimeout(() => fn({ timeRemaining: () => 8, didTimeout: false }), 30);
  function kick() { if (!running && queue.length) { running = true; later(work); } }
  function work(dl) {
    const end = performance.now() + Math.max(4, Math.min(12, dl.timeRemaining ? dl.timeRemaining() : 8));
    while (queue.length && performance.now() < end) {
      const [line, L] = queue[0];
      if (L.ready || !line.levels.includes(L) || (!line.close && L.f > 1.001)) { queue.shift(); continue; }
      if (line.dead) { queue.shift(); continue; }
      try {
        if (!L.job) L.job = line.paint(L);
        if (L.job.next().done) queue.shift();
      } catch (e) { queue.shift(); line.fail(e); }
    }
    running = false;
    kick();
  }

  let fontsOk = false;
  const lines = [];
  LI.chrome = {
    /* a plane whose words are chrome; returns null where the page cannot draw them (the words then keep their bar) */
    line(el, opts) {
      try {
        if (!el.textContent.trim() || !document.createElement('canvas').getContext('2d')) return null;
        const L = new Line(el, opts || {});
        el.classList.add('chr');
        lines.push(L);
        return L;
      } catch (e) { return null; }
    },
    /* paint every size of every line while the page is idle, the reading size first */
    prepare() {
      if (!fontsOk) return;
      for (const ln of lines) ln.enqueue();
    },
    /* what is painted so far: each line's sizes, their scale and canvas size in device px; geo: its rows, cap height
       and the letters' box at rest (keyline included), in CSS px */
    status() {
      return lines.map((ln) => ({ text: ln.text, dead: !!ln.dead, cap: ln.G && ln.G.cap, geo: ln.G && ln.G.geo, glints: ln.G && ln.G.glints && ln.G.glints.length,
        levels: ln.levels.map((L) => ({ f: +L.f.toFixed(3), ready: L.ready, w: L.cv ? L.cv.width : 0, h: L.cv ? L.cv.height : 0 })) }));
    },
    whenFonts(fn) {
      const go = () => { fontsOk = true; fn(); };
      if (!document.fonts || !document.fonts.load) { go(); return; }
      document.fonts.load(FACE(100), 'AGMNORSTW').then(go, go);
    },
  };
})();
