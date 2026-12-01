/* Color ramps. Every tone on the page is one lookup into this table:
   a distance or a level goes in, a color comes out. Stops are mixed in OKLab. */
(function () {
  const LI = (window.LI = window.LI || {});

  const hex = (h) => [0, 2, 4].map((i) => parseInt(h.replace('#', '').slice(i, i + 2), 16) / 255);
  const toLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const toS = (c) => {
    c = Math.max(0, Math.min(1, c));
    return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  };
  function toOk(rgb) {
    const [r, g, b] = rgb.map(toLin);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }
  function fromOk(o) {
    const l = (o[0] + 0.3963377774 * o[1] + 0.2158037573 * o[2]) ** 3;
    const m = (o[0] - 0.1055613458 * o[1] - 0.0638541728 * o[2]) ** 3;
    const s = (o[0] - 0.0894841775 * o[1] - 1.291485548 * o[2]) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ].map(toS);
  }

  LI.ROWS = 24;
  LI.rampDefs = [
    /* 0-6  the seven discs, rim to core: each runs its own heat path, from the rim it is known by to a hotter core */
    [[0, '#ff7abf'], [0.5, '#ff3d77'], [1, '#e8173a']],
    [[0, '#ffd23f'], [0.5, '#ff9d2e'], [1, '#ff4d6d']],
    [[0, '#4cc9f0'], [0.55, '#1c6bff'], [1, '#ff4fd0']],
    [[0, '#ff8a1f'], [0.5, '#ff4d6d'], [1, '#f0214f']],
    [[0, '#a9dcb6'], [0.5, '#b6e654'], [1, '#f6ef22']],
    [[0, '#8a6bff'], [0.5, '#2b59ff'], [1, '#0a1d6b']],
    [[0, '#ff4fd0'], [0.5, '#ff1744'], [1, '#ffe66b']],
    /* 7   the first disc */
    [[0, '#ff8ccb'], [0.45, '#ff3d77'], [1, '#f5123b']],
    /* 8   night ground */
    [[0, '#06050c'], [0.35, '#0c0918'], [0.7, '#1a0f33'], [1, '#2b1552']],
    /* 9   contour lines */
    [[0, '#ff9ad0'], [1, '#7a5cff']],
    /* 10-12 lit edges of the corridor, three stocks */
    [[0, '#ffc247'], [0.16, '#ff8fc4'], [0.42, '#2b59ff'], [0.72, '#081238'], [1, '#03050f']],
    [[0, '#ffe0a8'], [0.16, '#ff5a4d'], [0.4, '#a8237a'], [0.72, '#160b33'], [1, '#04040e']],
    [[0, '#eaff7a'], [0.18, '#39e6c4'], [0.44, '#1c6bff'], [0.74, '#0a1040'], [1, '#03050f']],
    /* 13  shadowed edges */
    [[0, '#6f8fc4'], [0.25, '#2f469c'], [0.6, '#0b1236'], [1, '#03050f']],
    /* 14-17 ink of each nested level: edge glow to depth */
    [[0, '#3d2059'], [0.3, '#17112c'], [1, '#0b0a12']],
    [[0, '#8a2be2'], [0.4, '#3d0f96'], [1, '#150640']],
    [[0, '#2f7bff'], [0.4, '#1432c0'], [1, '#070f4a']],
    [[0, '#d81b60'], [0.4, '#7a1045'], [1, '#2a0618']],
    /* 18  the numbered inks */
    [[0, '#0e0d14'], [0.22, '#2a1456'], [0.45, '#a31d8f'], [0.66, '#ff4d6d'], [0.84, '#ff9d2e'], [1, '#ffe66b']],
    /* 19  dawn sky, horizon to zenith */
    [[0, '#ffd9a3'], [0.22, '#ff8552'], [0.45, '#e2477d'], [0.72, '#6a2fa0'], [1, '#1b154d']],
    /* 20  the last disc */
    [[0, '#ffd68a'], [0.5, '#ff6a4d'], [1, '#f0214f']],
    /* 21  rings of heat, cold to hot, in the page's own inks */
    [[0, '#1c6bff'], [0.17, '#4cc9f0'], [0.32, '#39e6c4'], [0.46, '#b6e654'], [0.6, '#f6ef22'], [0.74, '#ff8a1f'], [0.87, '#ff1744'], [1, '#ff4fd0']],
    [[0, '#000000'], [1, '#ffffff']],
    [[0, '#000000'], [1, '#ffffff']],
  ];

  LI.buildRamps = function () {
    const W = 256, H = LI.ROWS, data = new Uint8Array(W * H * 4), fdata = new Float32Array(W * H * 4);
    LI.rampDefs.forEach((stops, row) => {
      const S = stops.map(([t, h]) => [t, toOk(hex(h))]);
      for (let x = 0; x < W; x++) {
        const t = x / (W - 1);
        let i = 0;
        while (i < S.length - 2 && t > S[i + 1][0]) i++;
        const a = S[i], b = S[i + 1];
        const u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0] || 1)));
        const c = fromOk([0, 1, 2].map((k) => a[1][k] + (b[1][k] - a[1][k]) * u));
        const o = (row * W + x) * 4;
        data[o] = Math.round(c[0] * 255);
        data[o + 1] = Math.round(c[1] * 255);
        data[o + 2] = Math.round(c[2] * 255);
        data[o + 3] = 255;
        fdata[o] = c[0]; fdata[o + 1] = c[1]; fdata[o + 2] = c[2]; fdata[o + 3] = 1;
      }
    });
    /* data in bytes; fdata the same ramps unrounded, for a half-float texture */
    return { W, H, data, fdata };
  };

  /* CSS gradient of one ramp, for swatches drawn in the DOM */
  LI.rampCss = function (row, steps) {
    const out = [];
    const S = LI.rampDefs[row].map(([t, h]) => [t, toOk(hex(h))]);
    for (let n = 0; n < steps; n++) {
      const t = n / (steps - 1);
      let i = 0;
      while (i < S.length - 2 && t > S[i + 1][0]) i++;
      const a = S[i], b = S[i + 1];
      const u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0] || 1)));
      const c = fromOk([0, 1, 2].map((k) => a[1][k] + (b[1][k] - a[1][k]) * u));
      out.push(`rgb(${c.map((v) => Math.round(v * 255)).join(',')})`);
    }
    return out;
  };
})();
