/* The back cover's stock, painted rather than photographed, so it is sharp at any width and on any screen.
   The technique is the tools gallery's paper tooth (jalulia/tools, library/items/content/_engines/paper.js,
   Comp.paperTooth): a value for every pixel of the sheet, then fibres laid over it, at the screen's own pixels.
   Here the value is multiplied through the stock's green (#AED234, the mean of Antares' Circuits sheet) and kept
   low, and the fibres carry the sheet: felt, in slight relief, mostly along the sheet, a few across it.
   One sheet, the size of the footer, never a tile: nothing repeats. Painted once the footer is near, and again only
   when its size changes. Without this script the footer is the flat green (footer.css). */
(function () {
  'use strict';
  var mulberry = function (seed) { var a = seed | 0; return function () { a = (a + 0x6d2b79f5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  var STOCK = [174, 210, 52], TOOTH = 0.085, SEED = 4141;

  function paint(cv) {
    var r = cv.parentElement.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    /* the screen's own pixels, up to 3 to a CSS px; a very large sheet steps down before it costs a long task */
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    while (dpr > 1 && r.width * r.height * dpr * dpr > 4.2e6) dpr -= 0.5;
    var W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (cv.width === W && cv.height === H) return;
    cv.width = W; cv.height = H;
    var x = cv.getContext('2d'), rnd = mulberry(SEED), img = x.createImageData(W, H), d = img.data;
    /* the tooth: every pixel a little lighter or darker than the stock (two draws, so most sit near it) */
    for (var i = 0; i < d.length; i += 4) {
      var k = 1 + (rnd() + rnd() - 1) * TOOTH;
      d[i] = Math.min(255, STOCK[0] * k); d[i + 1] = Math.min(255, STOCK[1] * k); d[i + 2] = Math.min(255, STOCK[2] * k); d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    /* the fibres: what makes it paper and not noise. Each is one device pixel wide and lies in relief, a light
       edge with its shade a pixel under it, as felt-marked stock catches light from above. Most run along the
       sheet, bending a little; a few lie across it. */
    var n = Math.round((r.width * r.height) / 105);
    x.lineWidth = 1; x.lineCap = 'round';
    var stroke = function (px, py, ex, ey, cx, cy, style) { x.strokeStyle = style; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(cx, cy, ex, ey); x.stroke(); };
    for (var j = 0; j < n; j++) {
      var along = rnd() < 0.8, a = along ? (rnd() - 0.5) * 0.6 : rnd() * Math.PI;
      var len = (along ? 12 + rnd() * rnd() * 90 : 5 + rnd() * 16) * dpr, px = rnd() * W, py = rnd() * H, bend = (rnd() - 0.5) * 0.4 * len;
      var ex = px + Math.cos(a) * len, ey = py + Math.sin(a) * len, cx = (px + ex) / 2 - Math.sin(a) * bend, cy = (py + ey) / 2 + Math.cos(a) * bend;
      var k2 = 0.45 + rnd() * 0.55;
      stroke(px, py, ex, ey, cx, cy, 'rgba(226, 246, 132, ' + (0.2 * k2).toFixed(3) + ')');
      stroke(px, py + 1, ex, ey + 1, cx, cy + 1, 'rgba(78, 112, 14, ' + (0.17 * k2).toFixed(3) + ')');
    }
    cv.classList.add('is-on');
  }

  var sheets = Array.prototype.slice.call(document.querySelectorAll('canvas.back-paper'));
  if (!sheets.length || !sheets[0].getContext) return;
  sheets.forEach(function (cv) {
    var near = false, t = 0;
    var later = function () { clearTimeout(t); t = setTimeout(function () { if (near) paint(cv); }, 180); };
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { near = es[es.length - 1].isIntersecting; if (near) paint(cv); }, { rootMargin: '900px 0px' }).observe(cv.parentElement);
    else { near = true; paint(cv); }
    addEventListener('resize', later);
  });
})();
