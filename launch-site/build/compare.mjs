/* The interiors against their proof, side by side.
   node compare.mjs --base http://localhost:4174 --proof <folder of the proof's html> --out <folder>
   For research, essays, terms and the Floor (/#floor) at 1440 / 820 / 390 it writes one image per page and width: the proof on the left,
   the build on the right, full page. It also reports sideways scroll on every interior page at 390. */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4174').replace(/\/$/, ''), PROOF = arg('--proof', ''), OUT = resolve(arg('--out', '.shots/compare'));
const CHROME = process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => existsSync(p));
mkdirSync(OUT, { recursive: true });
const PAIRS = [['research', 'research.html', 'research/'], ['essays', 'essays.html', 'essays/'], ['terms', 'terms.html', 'terms/'], ['floor', 'floor.html', '#floor']];
const ALL = ['research/', 'essays/', 'faq/', 'terms/', 'privacy/', '#floor'];
const browser = await chromium.launch({ executablePath: CHROME });
let bad = 0;
for (const [w, h] of [[1440, 900], [820, 1180], [390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  // A built address that is a hash (#floor) is shot from that element to the page's foot, not the whole story above it.
  const shot = async (url) => {
    await page.goto(url, { waitUntil: 'networkidle' }); await page.evaluate(() => document.fonts.ready);
    await page.evaluate(async () => { for (const i of document.images) { i.loading = 'eager'; if (!i.complete) await new Promise((r) => { i.onload = i.onerror = r; }); } });
    await page.waitForTimeout(url.includes('#') ? 1200 : 300);
    const hash = new URL(url).hash;
    if (!hash || url.startsWith('file:')) return (await page.screenshot({ fullPage: true })).toString('base64');
    const clip = await page.evaluate((h) => { const el = document.querySelector(h); const y = el.getBoundingClientRect().top + scrollY; return { x: 0, y, width: innerWidth, height: document.documentElement.scrollHeight - y }; }, hash);
    return (await page.screenshot({ fullPage: true, clip })).toString('base64');
  };
  for (const [name, proof, built] of PAIRS) {
    if (!PROOF) break;
    const a = await shot(pathToFileURL(resolve(PROOF, proof)).href), b = await shot(`${BASE}/${built}`);
    if (built.startsWith('#')) await page.goto('about:blank');
    await page.setContent(`<body style="margin:0;display:flex;gap:16px;align-items:flex-start;background:#888"><img src="data:image/png;base64,${a}"><img src="data:image/png;base64,${b}"></body>`);
    await page.waitForTimeout(100);
    await page.screenshot({ path: resolve(OUT, `${name}-${w}.png`), fullPage: true });
  }
  if (w === 390) for (const p of ALL) {
    await page.goto(`${BASE}/${p}`, { waitUntil: 'networkidle' });
    const over = await page.evaluate(() => { scrollTo(9999, 0); const x = scrollX; scrollTo(0, 0); return { x, sw: document.documentElement.scrollWidth, w: innerWidth }; });
    const ok = over.x === 0 && over.sw <= over.w;
    if (!ok) bad++;
    console.log(`${ok ? 'PASS' : 'FAIL'} 390  ${p}: ${ok ? 'no sideways scroll' : `scrolls sideways (${over.sw}px wide in a ${over.w}px window)`}`);
  }
  await ctx.close();
}
await browser.close();
console.log(`\ncompare: images in ${OUT}; ${bad} FAIL`);
process.exit(bad ? 1 : 0);
