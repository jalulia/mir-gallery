/* The waitlist buttons: an ink pill with the label on the left and a round lime knob holding an arrow on the right.
   Under the knob a grain ramp (ST-29: one lime-to-green ramp read along a tilted, swirled coordinate at a jittered
   position, so the grain gathers where the ramp is steep), painted once per size in device pixels and never
   animated; the pill shows it in the knob at rest and floods with it on hover and focus (styles.css, .btn). */
(function () {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mulberry = (seed) => { let a = (seed | 0) || 1; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hashI = (x, y, s) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  /* a ramp of stops [t, r, g, b] read at 1024 places */
  const lut = (stops) => {
    const N = 1024, L = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const t = i / N; let k = 0;
      while (k < stops.length - 2 && stops[k + 1][0] <= t) k++;
      const a = stops[k], b = stops[k + 1], f = clamp((t - a[0]) / (b[0] - a[0] || 1), 0, 1);
      for (let c = 0; c < 3; c++) L[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f;
    }
    return L;
  };
  const RAMP = lut([[0, 222, 241, 128], [0.35, 214, 239, 108], [0.6, 208, 236, 96], [0.74, 198, 232, 98], [0.87, 112, 186, 102], [1, 18, 107, 61], [1.01, 18, 107, 61]]);
  function ramp(w, h, dpr, seed) {
    const Wp = Math.max(1, Math.round(w * dpr)), Hp = Math.max(1, Math.round(h * dpr));
    const c = document.createElement('canvas'); c.width = Wp; c.height = Hp;
    const g = c.getContext('2d'), im = g.createImageData(Wp, Hp), q = im.data, rnd = mulberry(seed * 6151 + 17);
    const th = ((10 + rnd() * 10) * Math.PI) / 180, ca = Math.cos(th), sa = Math.sin(th), ph = rnd() * 6.28, fq = 0.7 * (0.8 + 0.4 * rnd());
    const jit = 1.2 * dpr * 2.45, gz = 1.1 * 2.45, asp = Wp / Hp;
    for (let y = 0; y < Hp; y++) for (let x = 0; x < Wp; x++) {
      const n1 = hashI(x, y, seed) + hashI(x, y, seed + 7) - 1, n2 = hashI(x + 37, y, seed) + hashI(x + 37, y, seed + 7) - 1;
      const X = (x + 0.5 + n1 * jit) / Hp, Y = (y + 0.5 + n2 * jit) / Hp, U = (X * ca + Y * sa) / asp, V = -X * sa + Y * ca;
      const sv = clamp(0.02 + 0.98 * Math.pow(Math.max(0, U), 2.3) + 0.05 * (V - 0.5) + 0.035 * Math.sin(Math.PI * (fq * V + U * 2) + ph), 0, 0.999);
      const k = ((sv * 1024) | 0) * 3, o = (y * Wp + x) * 4, n = n1 * gz;
      q[o] = clamp(RAMP[k] + n, 0, 255); q[o + 1] = clamp(RAMP[k + 1] + n, 0, 255); q[o + 2] = clamp(RAMP[k + 2] + n, 0, 255); q[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  /* one canvas per button at its size in device px, painted again only when that size changes */
  function paint() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    document.querySelectorAll('.btn').forEach((b, i) => {
      const r = b.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const key = `${Math.round(r.width)}x${Math.round(r.height)}@${dpr}`;
      if (b.dataset.k === key) return;
      b.dataset.k = key;
      b.querySelectorAll('canvas').forEach((c) => c.remove());
      const c = ramp(r.width, r.height, dpr, 3 + i * 11);
      c.setAttribute('aria-hidden', 'true');
      b.insertBefore(c, b.firstChild);
      b.classList.add('has-cv');
    });
  }
  let pt = 0;
  const later = () => { clearTimeout(pt); pt = setTimeout(paint, 200); };
  addEventListener('resize', later);
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(paint);
  /* a button that was out of sight when painted (the form before the last frame) is painted once it has a size */
  if ('ResizeObserver' in window) { const ro = new ResizeObserver(later); document.querySelectorAll('.btn').forEach((b) => ro.observe(b)); }
  (window.LI = window.LI || {}).paintButtons = paint;
})();
