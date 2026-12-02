/* The chapter plate's field: PL-55 Listening field, ported from drawPresence in Mindgut-Worlds-V2 (Mir's presence).
   A square-dot lattice, 5 px pitch; a dot prints where hash(x, y) < (wave + 1) × 0.35. The wave is Mir's state:
     listening  sin(35·r − t)                         rings from the center (lime)
     reaching   sin(20·(x + y) − 2t) · cos(20·r)      diagonal waves reaching out (white)
     rest       sin(12·x) · sin(6·y) · 0.35           a low swell, smaller dots (lime, quiet)
   One state per page (data-state). For legibility the field thins to nothing under the title and statement:
   coverage is scaled by a mask that is zero over the text block and full toward the far edge.
   The wave moves slowly; it pauses off screen, in a hidden tab, and under reduced motion. */
(function () {
  const hash = (a, b = 0) => { let n = Math.imul(a + 1, 374761393) + Math.imul(b + 1, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const INK = { listening: [200, 226, 51, 1], reaching: [251, 251, 247, 0.62], rest: [200, 226, 51, 0.7] };
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function field(canvas) {
    const plate = canvas.parentElement, text = plate.querySelector('[data-keep-clear]');
    const state = canvas.dataset.state || 'listening', ink = INK[state] || INK.listening;
    let pts = null, W = 0, H = 0, dpr = 1, ctx = canvas.getContext('2d'), raf = 0, on = false, last = 0;

    function layout() {
      const b = plate.getBoundingClientRect(); W = Math.round(b.width); H = Math.round(b.height);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      /* the keep-clear box: the title and statement, padded */
      const t = text ? text.getBoundingClientRect() : null;
      const kx0 = t ? t.left - b.left - 24 : 0, ky0 = t ? t.top - b.top - 24 : 0, kx1 = t ? t.right - b.left + 24 : 0, ky1 = t ? t.bottom - b.top + 24 : 0;
      const fall = Math.max(120, W * 0.18);
      const list = [];
      for (let y = 6; y < H - 6; y += 5) for (let x = 6; x < W - 6; x += 5) {
        /* distance outside the keep-clear box, eased to 0..1 */
        const dx = Math.max(kx0 - x, 0, x - kx1), dy = Math.max(ky0 - y, 0, y - ky1), d = Math.hypot(dx, dy);
        const m = Math.min(1, d / fall); if (m <= 0) continue;
        list.push(x, y, hash(x, y), m * m * (3 - 2 * m));
      }
      pts = new Float32Array(list);
    }

    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = `rgba(${ink[0]},${ink[1]},${ink[2]},${ink[3]})`;
      const sp = still ? 0 : t * 0.0002, s = state === 'rest' ? 1 : 1.7;
      for (let i = 0; i < pts.length; i += 4) {
        const x = pts[i], y = pts[i + 1], nx = x / W, ny = y / H, a = Math.hypot(nx - 0.5, ny - 0.5);
        const v = state === 'listening' ? Math.sin(a * 35 - sp * 2)
          : state === 'reaching' ? Math.sin((nx + ny) * 20 - sp * 4) * Math.cos(a * 20)
          : Math.sin(nx * 12 + sp) * Math.sin(ny * 6) * 0.35;
        if (pts[i + 2] < (v + 1) * 0.35 * pts[i + 3]) ctx.fillRect(x, y, s, s);
      }
    }

    function loop(t) { if (!on) return; if (t - last > 48) { draw(t); last = t; } raf = requestAnimationFrame(loop); }   /* about 20 frames a second */
    function start() { if (still) return; if (!on) { on = true; raf = requestAnimationFrame(loop); } }
    function stop() { on = false; cancelAnimationFrame(raf); }

    layout(); draw(performance.now());
    let seen = false;   /* on screen: a tab that comes back starts the field only if the plate is in view */
    new IntersectionObserver((es) => { seen = es[0].isIntersecting; seen && !document.hidden ? start() : stop(); }).observe(plate);
    document.addEventListener('visibilitychange', () => (document.hidden || !seen ? stop() : start()));
    let tm; addEventListener('resize', () => { clearTimeout(tm); tm = setTimeout(() => { layout(); draw(performance.now()); }, 150); });
    if (document.fonts) document.fonts.ready.then(() => { layout(); draw(performance.now()); });
  }
  document.querySelectorAll('canvas[data-state]').forEach(field);
})();
