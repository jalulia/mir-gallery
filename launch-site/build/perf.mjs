/* Main-thread and WebGL cost of the story page, measured in a real browser.
   node perf.mjs --base http://localhost:4174 [--dpr 2] [--seconds 10] [--limit 200]
   For / and /#floor at 1440 x 900 it records, for the given number of seconds after navigation starts:
     long tasks     every main-thread task over 50 ms (PerformanceObserver 'longtask'); none may exceed --limit ms
     draws          every WebGL draw call, and whether the Floor filled the screen when it was made; none may be
                    made while it does
     buffer         the story canvas's size in pixels, against the window's (the ratio is capped at 1.5)
   Chrome only: Safari has no long-task API and takes no automation without a setting. For Safari (or any browser),
   open build/perf.html there: it measures the same things with a timer and shows the result on the page.
   perf.html?cold measures a first visit, when the browser has never compiled the film's shader. */
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4174').replace(/\/$/, '');
const DPR = +arg('--dpr', 2), SECONDS = +arg('--seconds', 10), LIMIT = +arg('--limit', 200);
const CHROME = process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => existsSync(p));
const GL = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

/* runs in the page before anything else: the same probe perf-safari.mjs injects */
export const PROBE = `(() => {
  const P = (window.__perf = { tasks: [], draws: 0, covered: 0, gaps: [], t0: performance.now() });
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) P.tasks.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); P.api = true; } catch (e) { P.api = false; }
  /* where there is no long-task API, the gap between timer turns stands in for it */
  let last = performance.now();
  setInterval(() => { const n = performance.now(), g = n - last - 16; if (g > 50) P.gaps.push([Math.round(last), Math.round(g)]); last = n; }, 16);
  const covered = () => { const f = document.getElementById('floor'); return !!f && f.getBoundingClientRect().top <= 0; };
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    for (const k of ['drawArrays', 'drawElements']) {
      const f = C.prototype[k];
      C.prototype[k] = function () { P.draws++; if (covered()) P.covered++; return f.apply(this, arguments); };
    }
  }
})();`;

const results = [];
const check = (ok, msg) => results.push([ok ? 'PASS' : 'FAIL', msg]);

if (process.argv[1] && /(^|\/)perf\.mjs$/.test(process.argv[1])) {
  const browser = await chromium.launch({ executablePath: CHROME, args: [...GL, '--ignore-gpu-blocklist', '--enable-gpu'] });
  for (const path of ['/', '/#floor']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: DPR });
    const page = await ctx.newPage();
    await page.addInitScript(PROBE);
    await page.goto(BASE + path, { waitUntil: 'commit' });
    await page.waitForTimeout(SECONDS * 1000);
    const r = await page.evaluate(() => {
      const c = document.getElementById('gl'), P = window.__perf;
      return { ...P, cw: c ? c.width : 0, ch: c ? c.height : 0, w: innerWidth, h: innerHeight, floorTop: Math.round(document.getElementById('floor').getBoundingClientRect().top), built: !!(window.LI && window.LI.jump) };
    });
    const worst = r.tasks.reduce((m, t) => Math.max(m, t[1]), 0);
    const ratio = r.cw / r.w;
    check(worst <= LIMIT, `${path}  longest main-thread task ${worst} ms (limit ${LIMIT}); ${r.tasks.length} over 50 ms: ${r.tasks.map((t) => `${t[1]}@${t[0]}`).join(' ') || 'none'}`);
    check(r.covered === 0, `${path}  ${r.covered} WebGL draws while the Floor filled the screen (${r.draws} draws in all)`);
    check(ratio <= 1.5 + 0.01, `${path}  story buffer ${r.cw} x ${r.ch} in a ${r.w} x ${r.h} window at ${DPR}x: ${ratio.toFixed(2)} buffer px per CSS px`);
    if (path === '/#floor') check(Math.abs(r.floorTop) <= 2 && !r.built, `${path}  the Floor is up (top at ${r.floorTop}px) and the story ${r.built ? 'was built anyway' : 'has not been built'}`);
    await ctx.close();
  }
  await browser.close();
  for (const [l, m] of results) console.log(`${l} perf  ${m}`);
  const fails = results.filter((r) => r[0] === 'FAIL').length;
  console.log(`\nperf (Chrome, ${DPR}x): ${fails} FAIL, ${results.length - fails} PASS`);
  process.exit(fails ? 1 : 0);
}
