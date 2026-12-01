/* The footer's field: the ST-30 thermal field (jalulia/tools, technique study 30), in the port made for
   the Mindgut footer. One wrapped scalar field read through the measured cyclic loop and cut by a cell grid; the
   colorbar under it is the same lookup over one turn, so it is the field's true scale. Deterministic for a seed. */
(function () {
  var MG = {};
  MG.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  MG.mulberry = function (seed) { var a = (seed | 0) || 1; return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  MG.hashI = function (x, y, s) { var h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  MG.THERMAL = [[0, 1, 2, 108], [.077, 61, 25, 148], [.137, 108, 13, 149], [.187, 147, 5, 152], [.229, 179, 2, 151], [.269, 209, 1, 142], [.318, 238, 1, 112], [.354, 245, 4, 71], [.371, 243, 46, 63], [.402, 249, 76, 43], [.429, 250, 99, 26], [.459, 250, 123, 13], [.498, 251, 152, 5], [.548, 248, 186, 10], [.575, 220, 184, 46], [.617, 175, 179, 73], [.663, 124, 170, 97], [.706, 67, 160, 118], [.754, 4, 145, 148], [.817, 2, 115, 166], [.866, 3, 87, 165], [.908, 2, 62, 158], [.939, 4, 42, 147], [.969, 6, 22, 131], [1, 1, 2, 108]];
  MG.lut = function (stops) { var N = 1024, L = new Float32Array(N * 3); for (var i = 0; i < N; i++) { var t = i / N, k = 0; while (k < stops.length - 2 && stops[k + 1][0] <= t) k++; var a = stops[k], b = stops[k + 1], f = MG.clamp((t - a[0]) / (b[0] - a[0] || 1), 0, 1); for (var c = 0; c < 3; c++) L[i * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f; } return L; };
  MG.thermalField = function (W, H, seed, cols) {
    var u = W / 768, rnd = MG.mulberry(seed * 7907 + 31), rD = MG.mulberry(seed * 7907 + 101), rC = MG.mulberry(seed * 7907 + 211), P = { cols: cols || 6.5, rowH: 768 / (cols || 6.5) * 1.1, temp: .94, warm: .445, span: .92, tilt: -.47, cellNoise: .006, shifts: .14, shiftAmt: .12, flares: .16, lineW: 1.6, lineDark: .5, merge: .1, jog: .12 };
    var xs = [0], cw = W / P.cols, x = 0; while (x < W) { x += cw * (.9 + .2 * rnd()); xs.push(Math.min(W, x)); } if (W - xs[xs.length - 2] < cw * .45) xs.splice(xs.length - 2, 1); xs[xs.length - 1] = W;
    var ys = [0], y = P.rowH * u * (.4 + .1 * rnd()); while (y < H) { ys.push(y); y += P.rowH * u * (.9 + .2 * rnd()); } ys.push(H);
    var nc = xs.length - 1, nr = ys.length - 1, colOf = new Int32Array(W), rowOf = new Int32Array(H), c, r;
    for (x = 0, c = 0; x < W; x++) { while (c < nc - 1 && x + .5 >= xs[c + 1]) c++; colOf[x] = c; } for (y = 0, r = 0; y < H; y++) { while (r < nr - 1 && y + .5 >= ys[r + 1]) r++; rowOf[y] = r; }
    var vGone = new Uint8Array((nc + 1) * nr), hJog = new Float32Array(nc * (nr + 1)); for (r = 0; r < nr; r++) for (c = 1; c < nc; c++) vGone[r * (nc + 1) + c] = rnd() < P.merge ? 1 : 0; for (r = 1; r < nr; r++) for (c = 0; c < nc; c++) hJog[r * nc + c] = rnd() < P.jog ? (rnd() < .5 ? -1 : 1) * (3 + 3 * rnd()) * u : 0;
    var bl = []; for (var k = 0; k < 5; k++) bl.push({ x: rD() * W, y: rD() * H * .85, a: (k < 2 ? 1 : rD() < .5 ? -1 : 1) * (.25 + .3 * rD()), sx: (.18 + .22 * rD()) * W * .93, sy: (.25 + .35 * rD()) * W * .93 });
    bl[0].x = W * (.12 + .16 * rD()); bl[0].y = H * (.36 + .14 * rD()); bl[0].sx = .34 * W; bl[0].sy = .6 * H; bl[1].x = W * (.7 + .2 * rD()); bl[1].y = H * (.86 + .1 * rD()); bl[1].sx = .42 * W; bl[1].sy = .5 * H;
    var shift = new Float32Array(nc * nr), flare = []; for (r = 0; r < nr; r++) for (c = 0; c < nc; c++) { var kk = r * nc + c, q = rC(), qs = rC(), qa = rC(), qn = rC(), f2 = rC(), fs = rC(), fa = rC(), fb = rC(); shift[kk] = (qn - .5) * 2 * P.cellNoise; if (q < P.shifts) shift[kk] += (qs < .5 ? -1 : 1) * P.shiftAmt * (.4 + .6 * qa); if (f2 < P.flares) flare.push({ k: kk, side: (fs * 4) | 0, a: (fa < .5 ? -1 : 1) * (.08 + .1 * fb) }); }
    var F = new Float32Array(W * H), Lm = new Float32Array(W * H).fill(1), i;
    for (y = 0, i = 0; y < H; y++) { r = rowOf[y]; for (x = 0; x < W; x++, i++) {
      var T = P.temp + P.tilt * (x / W - .5) - .1 * P.tilt * (y / H);
      for (q = 2; q < 5; q++) { var b = bl[q], ddx = (x - b.x) / b.sx, ddy = (y - b.y) / b.sy; T += b.a * P.span * Math.exp(-.5 * (ddx * ddx + ddy * ddy)); }
      for (q = 0; q < 2; q++) { b = bl[q]; ddx = (x - b.x) / b.sx; ddy = (y - b.y) / b.sy; var r2 = ddx * ddx + ddy * ddy, w = Math.exp(-.5 * r2 * r2); T += ((q ? 1 : 1 + P.warm) - T) * w; }
      F[i] = T + shift[r * nc + colOf[x]]; } }
    flare.forEach(function (fl) { var c2 = fl.k % nc, r3 = (fl.k / nc) | 0, w2 = 14 * u; for (var yy = Math.floor(ys[r3]); yy < Math.min(H, Math.ceil(ys[r3 + 1])); yy++) for (var xx = Math.floor(xs[c2]); xx < Math.min(W, Math.ceil(xs[c2 + 1])); xx++) { if (colOf[xx] !== c2 || rowOf[yy] !== r3) continue; var dd = [yy + .5 - ys[r3], xs[c2 + 1] - xx - .5, ys[r3 + 1] - yy - .5, xx + .5 - xs[c2]][fl.side]; F[yy * W + xx] += fl.a * Math.exp(-dd / w2); } });
    var lw = Math.max(1, P.lineW * u * 1.2);
    function mul(xx, yy, a) { if (xx < 0 || yy < 0 || xx >= W || yy >= H || a <= 0) return; var o = yy * W + xx; Lm[o] = Math.min(Lm[o], 1 - P.lineDark * a); }
    for (c = 1; c < nc; c++) for (r = 0; r < nr; r++) if (!vGone[r * (nc + 1) + c]) for (y = Math.floor(ys[r]); y < Math.ceil(ys[r + 1]); y++) for (var xx = Math.floor(xs[c] - lw); xx <= Math.ceil(xs[c] + lw); xx++) mul(xx, y, MG.clamp(lw / 2 + .5 - Math.abs(xx + .5 - xs[c]), 0, 1));
    for (r = 1; r < nr; r++) for (c = 0; c < nc; c++) { var yl = ys[r] + hJog[r * nc + c]; for (x = Math.floor(xs[c]); x < Math.ceil(xs[c + 1]); x++) for (var yy2 = Math.floor(yl - lw); yy2 <= Math.ceil(yl + lw); yy2++) mul(x, yy2, MG.clamp(lw / 2 + .5 - Math.abs(yy2 + .5 - yl), 0, 1)); }
    var Nz = new Float32Array(W * H); for (i = 0; i < Nz.length; i++) Nz[i] = MG.hashI(i % W, (i / W) | 0, seed) + MG.hashI(i % W, (i / W) | 0, seed + 7) - 1;
    return { W: W, H: H, F: F, L: Lm, N: Nz };
  };

  var TL = MG.lut(MG.THERMAL);
  function paint(cv, T, phase) {
    var g = cv.getContext('2d'), im = g.createImageData(T.W, T.H), q = im.data, n = T.W * T.H;
    for (var i = 0, o = 0; i < n; i++, o += 4) {
      var t = T.F[i] + phase + T.N[i] * .004; t -= Math.floor(t);
      var k = (t * 1024 | 0) * 3, L = T.L[i], gn = T.N[i] * 8;
      q[o] = MG.clamp(TL[k] * L + gn, 0, 255); q[o + 1] = MG.clamp(TL[k + 1] * L + gn, 0, 255); q[o + 2] = MG.clamp(TL[k + 2] * L + gn, 0, 255); q[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }
  function bar(cb) {
    cb.width = 512; cb.height = 2;
    var cg = cb.getContext('2d'), ci = cg.createImageData(512, 2);
    for (var i = 0; i < 512; i++) for (var row = 0; row < 2; row++) { var k = (i * 2) * 3, o = (row * 512 + i) * 4; ci.data[o] = TL[k]; ci.data[o + 1] = TL[k + 1]; ci.data[o + 2] = TL[k + 2]; ci.data[o + 3] = 255; }
    cg.putImageData(ci, 0, 0);
  }
  window.MG_THERMAL = { field: MG.thermalField, paint: paint, bar: bar };
})();
