/* The mark as distance fields.
   The logo paths are drawn once, then turned into signed distances
   (Felzenszwalb & Huttenlocher, with sub-pixel edges). The shader reads
   four fields at 1024 px: the outline, the ink, the eyes, the mouth; plus
   one far field at 256 px that reaches two logo-heights past the mark, and the
   same four again at 1024 px over the eighth of the mark the eye zooms into. */
(function () {
  const LI = (window.LI = window.LI || {});
  const INF = 1e20;

  function edt1d(grid, offset, stride, n, f, v, z) {
    v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = grid[offset];
    for (let q = 1, k = 0, s = 0; q < n; q++) {
      f[q] = grid[offset + q * stride];
      const q2 = q * q;
      do {
        const r = v[k];
        s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2;
      } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    for (let q = 0, k = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      const r = v[k], qr = q - r;
      grid[offset + q * stride] = f[r] + qr * qr;
    }
  }
  function edt(grid, n, f, v, z) {
    for (let x = 0; x < n; x++) edt1d(grid, x, n, n, f, v, z);
    for (let y = 0; y < n; y++) edt1d(grid, y * n, 1, n, f, v, z);
  }
  /* rgba: white-on-black coverage. Returns distance in pixels, positive outside. */
  function sdf(rgba, n) {
    const outer = new Float64Array(n * n), inner = new Float64Array(n * n);
    for (let i = 0; i < n * n; i++) {
      const a = rgba[i * 4] / 255;
      if (a >= 1) { outer[i] = 0; inner[i] = INF; }
      else if (a <= 0) { outer[i] = INF; inner[i] = 0; }
      else { const d = 0.5 - a; outer[i] = d > 0 ? d * d : 0; inner[i] = d < 0 ? d * d : 0; }
    }
    const f = new Float64Array(n), v = new Uint16Array(n), z = new Float64Array(n + 1);
    edt(outer, n, f, v, z); edt(inner, n, f, v, z);
    const out = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) out[i] = Math.sqrt(outer[i]) - Math.sqrt(inner[i]);
    return out;
  }
  /* Draw paths into an n×n square that spans ±half logo-heights around the mark's center, or around c. */
  function raster(n, half, paths, at) {
    const L = window.MG_LOGO;
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000'; x.fillRect(0, 0, n, n);
    const k = n / (L.h * 2 * half);
    const cx = at ? at[0] * L.h * k : 0, cy = at ? at[1] * L.h * k : 0;
    x.setTransform(0.1 * k, 0, 0, -0.1 * k, n / 2 - (L.w / 2) * k - cx, n / 2 + (L.h / 2) * k + cy);
    x.fillStyle = '#fff';
    for (const p of paths) x.fill(new Path2D(p.d), p.rule || 'nonzero');
    return x.getImageData(0, 0, n, n).data;
  }

  LI.HD = 0.586;
  LI.HF = 2.0;

  LI.buildLogo = function () {
    const L = window.MG_LOGO, N = 1024, NF = 256, HD = LI.HD, HF = LI.HF;
    const s1 = sdf(raster(N, HD, [{ d: L.sil }]), N);
    const s2 = sdf(raster(N, HD, [{ d: L.ink, rule: 'evenodd' }]), N);
    const s3 = sdf(raster(N, HD, [{ d: L.eyeL }, { d: L.eyeR }]), N);
    const s4 = sdf(raster(N, HD, [{ d: L.mouth }]), N);
    const u = (2 * HD) / N;
    const tex = new Float32Array(N * N * 4);
    for (let i = 0; i < N * N; i++) {
      tex[i * 4] = s1[i] * u; tex[i * 4 + 1] = s2[i] * u; tex[i * 4 + 2] = s3[i] * u; tex[i * 4 + 3] = s4[i] * u;
    }
    /* the deepest point of the left eye: where a smaller mark can live */
    let best = 0, bi = 0, y0 = N, y1 = 0;
    const xmax = Math.floor(N * 0.5);
    for (let y = 0; y < N; y++) for (let x = 0; x < xmax; x++) {
      const i = y * N + x;
      if (s3[i] < 0) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (s3[i] < best) { best = s3[i]; bi = i; }
    }
    /* and the right eye's: the two openings the end looks through */
    let best2 = 0, bi2 = 0;
    for (let y = 0; y < N; y++) for (let x = xmax; x < N; x++) { const i = y * N + x; if (s3[i] < best2) { best2 = s3[i]; bi2 = i; } }
    const eyeC2 = [(((bi2 % N) + 0.5) / N - 0.5) * 2 * HD, -((Math.floor(bi2 / N) + 0.5) / N - 0.5) * 2 * HD];
    const eyeY = -(((y0 + y1) / 2 + 0.5) / N - 0.5) * 2 * HD;
    const ex = ((bi % N) + 0.5) / N, ey = (Math.floor(bi / N) + 0.5) / N;
    const eyeC = [(ex - 0.5) * 2 * HD, -(ey - 0.5) * 2 * HD];
    const eyeR = -best * u;

    const sf = sdf(raster(NF, HF, [{ d: L.sil }]), NF);
    const uf = (2 * HF) / NF;
    const ftex = new Float32Array(NF * NF * 4);
    for (let i = 0; i < NF * NF; i++) { ftex[i * 4] = sf[i] * uf; ftex[i * 4 + 3] = 1; }
    /* the same four fields over one eighth of the span, around the point every level of the eye zooms to, for
       the levels drawn many times their size */
    const cs = eyeR / 0.6, fix = [eyeC[0] / (1 - cs), eyeC[1] / (1 - cs)], HN = HD / 8, NN = 1024;
    const n1 = sdf(raster(NN, HN, [{ d: L.sil }], fix), NN);
    const n2 = sdf(raster(NN, HN, [{ d: L.ink, rule: 'evenodd' }], fix), NN);
    const n3 = sdf(raster(NN, HN, [{ d: L.eyeL }, { d: L.eyeR }], fix), NN);
    const n4 = sdf(raster(NN, HN, [{ d: L.mouth }], fix), NN);
    const un = (2 * HN) / NN;
    const ntex = new Float32Array(NN * NN * 4);
    const cl = (v) => Math.max(-4, Math.min(4, v));
    for (let i = 0; i < NN * NN; i++) {
      /* a field with nothing of its shape in this window (the mouth) is endless here: held to +-4, within half float */
      ntex[i * 4] = cl(n1[i] * un); ntex[i * 4 + 1] = cl(n2[i] * un); ntex[i * 4 + 2] = cl(n3[i] * un); ntex[i * 4 + 3] = cl(n4[i] * un);
    }
    return { N, tex, NF, ftex, NN, ntex, eyeC, eyeC2, eyeR, eyeY };
  };
})();
