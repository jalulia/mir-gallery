import { chromium } from 'playwright-core';
const D = '.shots/copy'; import { mkdirSync } from 'node:fs'; mkdirSync(D, { recursive: true });
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal'] });
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  await p.goto('http://localhost:4175/#floor', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  await p.evaluate(() => document.getElementById('floor').scrollIntoView());
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${D}/floor-${w}.png` });
  for (const [n, u, sel] of [['trust', 'research/', '#trust'], ['terms', 'terms/', null], ['privacy', 'privacy/', null]]) {
    await p.goto('http://localhost:4175/' + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
    if (sel) { await p.evaluate((s) => document.querySelector(s).scrollIntoView(), sel); await p.waitForTimeout(400); await p.screenshot({ path: `${D}/${n}-${w}.png`, fullPage: false }); }
    else await p.screenshot({ path: `${D}/${n}-${w}.png`, fullPage: true });
  }
  await ctx.close();
}
await b.close();
