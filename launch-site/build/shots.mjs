/* Screenshots for review and for the landing fidelity check.
   node shots.mjs --base http://localhost:4173 [--out .shots] [--only story|site|fidelity]
   story     the landing at six scene positions and the Floor, at 1440 / 820 / 390
   site      every site template, full page, at 1440 / 820 / 390
   fidelity  the built landing beside the source page (src/landing/index.html), scene by scene, with a pixel count */
import { chromium } from 'playwright-core';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4173').replace(/\/$/, '');
const OUT = resolve(arg('--out', '.shots'));
const ONLY = arg('--only', '');
const CHROME = process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => existsSync(p));
const SIZES = [[1440, 900], [820, 1180], [390, 844]];
const SCENES = (arg('--scenes', '') || 'hero:0,rel:+3.8,land:0.30,stats:0.62,cove:0.40,space:1').split(',');
const SITE = ['research/', 'essays/', 'faq/', 'terms/', 'privacy/'];
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, args: (process.env.SHOTS_GL === 'software' ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-gl=angle']).concat(['--force-color-profile=srgb', '--ignore-gpu-blocklist', '--enable-gpu']) });
const name = (s) => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home';

async function open(url, w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, errors };
}

/* hold the film on one authored moment: the place, the clock, the pointer at rest, everything settled */
async function scene(page, spec) {
  await page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 30000 });
  await page.evaluate((s) => { const LI = window.LI; LI.jump(LI.at(s)); LI.set({ intro: 1, time: 4, hold: true, mx: 0, my: 0, flow: 0, settle: true }); }, spec);
  /* the last frame's own clock runs down to a stop; it is compared once it has stopped */
  await page.waitForTimeout(spec.startsWith('space') ? 6000 : 1500);
  await page.evaluate(() => window.LI.set({ settle: true }));
  await page.waitForTimeout(300);
}

const log = [];
if (!ONLY || ONLY === 'story') {
  for (const [w, h] of SIZES) {
    const { ctx, page, errors } = await open(BASE + '/', w, h);
    for (const s of SCENES) { await scene(page, s); await page.screenshot({ path: join(OUT, `story-${w}-${name(s)}.png`) }); }
    await page.evaluate(() => { document.getElementById('floor').scrollIntoView(); });
    await page.waitForTimeout(900);
    await page.screenshot({ path: join(OUT, `story-${w}-floor.png`) });
    await page.evaluate(() => { document.getElementById('how-it-works').open = true; document.getElementById('how-it-works').scrollIntoView(); });
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(OUT, `story-${w}-drawer.png`) });
    await page.evaluate(() => { document.getElementById('footer').scrollIntoView(); });
    await page.waitForTimeout(900);
    await page.screenshot({ path: join(OUT, `story-${w}-footer.png`) });
    log.push({ page: 'story', width: w, errors });
    await ctx.close();
  }
}
if (!ONLY || ONLY === 'site') {
  const extra = (arg('--pages', '') || '').split(',').filter(Boolean);
  for (const p of [...SITE, ...extra]) for (const [w, h] of SIZES) {
    const { ctx, page, errors } = await open(`${BASE}/${p}`, w, h);
    await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); });
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(OUT, `site-${w}-${name(p)}.png`), fullPage: true });
    log.push({ page: p, width: w, errors });
    await ctx.close();
  }
}
if (ONLY === 'fidelity') {
  const rows = [];
  for (const [w, h] of SIZES) {
    const a = await open(BASE + '/src/landing/index.html', w, h), b = await open(BASE + '/', w, h);
    /* the intended differences are the top bar and the pill; they are covered on both sides before comparing */
    const mask = async (page) => page.addStyleTag({ content: '.hud-over, .skip-intro, .rail, .fin, .join { visibility: hidden !important; }' });
    for (const s of SCENES) {
      const fa = join(OUT, `fid-${w}-${name(s)}-source.png`), fb = join(OUT, `fid-${w}-${name(s)}-built.png`);
      /* one film at a time, in front, each caught the same interval after it arrives: the last frame's clock runs on
         real time, so the two are only comparable at the same moment of their own run */
      const take = async (x, path) => { await x.page.bringToFront(); await scene(x.page, s); if (path) await x.page.screenshot({ path }); return x.page.screenshot(); };
      await take(a, fa); await take(b, fb);
      await mask(a.page); await mask(b.page);
      const ba = await take(a), bb = await take(b);
      const diff = await b.page.evaluate(async ([x, y]) => {
        const load = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = u; });
        const [i1, i2] = [await load(x), await load(y)];
        const px = (i) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
        const d1 = px(i1), d2 = px(i2); let n = 0;
        for (let k = 0; k < d1.length; k += 4) if (Math.abs(d1[k] - d2[k]) + Math.abs(d1[k + 1] - d2[k + 1]) + Math.abs(d1[k + 2] - d2[k + 2]) > 24) n++;
        return { differing: n, total: d1.length / 4 };
      }, ['data:image/png;base64,' + ba.toString('base64'), 'data:image/png;base64,' + bb.toString('base64')]);
      rows.push({ width: w, scene: s, ...diff, share: +(diff.differing / diff.total * 100).toFixed(3) });
      await a.page.addStyleTag({ content: '.hud-over, .skip-intro, .rail, .fin, .join { visibility: visible !important; }' });
      await b.page.addStyleTag({ content: '.hud-over, .skip-intro, .rail, .fin, .join { visibility: visible !important; }' });
    }
    log.push({ page: 'fidelity', width: w, errors: [...a.errors, ...b.errors] });
    await a.ctx.close(); await b.ctx.close();
  }
  writeFileSync(join(OUT, 'fidelity.json'), JSON.stringify(rows, null, 1));
  for (const r of rows) console.log(`${String(r.width).padStart(4)}  ${r.scene.padEnd(11)} ${String(r.differing).padStart(8)} px differ (${r.share}%)`);
}
await browser.close();
writeFileSync(join(OUT, `log-${ONLY || 'all'}.json`), JSON.stringify(log, null, 1));
const bad = log.filter((l) => l.errors.length);
for (const l of bad) console.log(`errors on ${l.page} @${l.width}: ${[...new Set(l.errors)].join(' | ')}`);
console.log(`shots in ${OUT}${bad.length ? '' : ' · no console or network errors'}`);
