/* Browser acceptance tests for the public site.
   node test.mjs --base http://localhost:4173 [--only axe|nav|pill|load|nojs|cookies]
   axe      0 serious or critical findings on every template at 390 / 820 / 1440 (A-12)
   nav      every nav item and Skip Intro reach their targets from every frame, in the same tab; /#floor loads the
            Floor without building or playing the story (A-17)
   pill     on a phone, no line of the film's type sits under the Skip Intro pill
   nojs     every public page reads in full with JavaScript off (A-14)
   cookies  no page sets a cookie or writes to storage (A-19) */
import { chromium } from 'playwright-core';
import { AxeBuilder } from '@axe-core/playwright';
import { existsSync } from 'node:fs';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4173').replace(/\/$/, '');
const ONLY = arg('--only', '');
const EXTRA = (arg('--pages', '') || '').split(',').filter(Boolean);
const ANALYTICS = arg('--analytics', '');   /* a real event endpoint: the pages are served with it set, to prove no cookie is kept */
const CHROME = process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => existsSync(p));
const GL = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const PAGES = ['', 'research/', 'essays/', 'faq/', 'terms/', 'privacy/', ...EXTRA];
const SIZES = [[390, 844], [820, 1180], [1440, 900]];
const SCENES = ['hero:0', 'rel:+3.8', 'tunnel:0.3', 'land:0.30', 'eye:0.5', 'paper:+1.05', 'stats:0.62', 'cove:0.40', 'sky:0.34', 'space:1'];

const browser = await chromium.launch({ executablePath: CHROME, args: [...GL, '--ignore-gpu-blocklist', '--enable-gpu'] });
const results = [];
const pass = (id, msg) => results.push(['PASS', id, msg]);
const fail = (id, msg) => results.push(['FAIL', id, msg]);
const ready = (page) => page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 30000 });

if (!ONLY || ONLY === 'axe') {
  let bad = 0;
  for (const p of PAGES) for (const [w, h] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/${p}`, { waitUntil: 'load' });
    if (!p) { await ready(page); await page.evaluate(() => { window.LI.jump(window.LI.TOTAL); document.getElementById('floor').scrollIntoView(); document.getElementById('how-it-works').open = true; document.querySelectorAll('.fsheet').forEach((d) => { d.open = true; }); }); await page.waitForTimeout(500); }
    else { await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; })); await page.waitForTimeout(700); }
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    for (const v of serious) { bad++; fail('A-12', `${p || '/'} @${w}: ${v.id} (${v.impact}) × ${v.nodes.length} · ${v.nodes[0].target.join(' ')} · ${v.nodes[0].failureSummary.split('\n')[1] || ''}`.slice(0, 300)); }
    await ctx.close();
  }
  if (!bad) pass('A-12', `axe: 0 serious or critical on ${PAGES.length} templates × ${SIZES.length} widths`);
}

if (!ONLY || ONLY === 'nav') {
  for (const [w, h] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    let popups = 0; ctx.on('page', () => { popups++; });
    await page.goto(BASE + '/', { waitUntil: 'load' }); await ready(page);
    const state = () => page.evaluate(() => ({ floorTop: Math.round(document.getElementById('floor').getBoundingClientRect().top), y: Math.round(scrollY), end: Math.round(window.LI.TOTAL * innerHeight), hash: location.hash, focus: document.activeElement && document.activeElement.id, skipShown: getComputedStyle(document.querySelector('.skip-intro')).visibility !== 'hidden' }));
    const click = async (label) => {
      if (w < 820) { await page.click('.hud-menu summary'); await page.click(`.hud-menu nav a:text-is("${label}")`); }
      else await page.click(`.hud-nav a:text-is("${label}")`);
      await page.waitForTimeout(350);
    };
    let ok = true; const miss = (m) => { ok = false; fail('A-17', `@${w}: ${m}`); };
    for (const s of SCENES) {
      const go = () => page.evaluate((x) => window.LI.jump(window.LI.at(x)), s);
      await go(); await click('What It Is'); let st = await state();
      if (Math.abs(st.floorTop) > 2) miss(`What It Is from ${s}: Floor top at ${st.floorTop}`);
      await go(); await page.waitForTimeout(150);
      st = await state(); if (!st.skipShown && s !== 'space:1') miss(`Skip Intro hidden at ${s}`);
      await page.click('.skip-intro'); await page.waitForTimeout(350);
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.skip-intro')).visibility === 'hidden', null, { timeout: 1500 }).catch(() => {});   /* the pill fades over .3s; a busy frame can stretch that */
      st = await state();
      if (Math.abs(st.floorTop) > 2) miss(`Skip Intro from ${s}: Floor top at ${st.floorTop}`);
      if (st.skipShown) miss(`Skip Intro still showing on the Floor (from ${s})`);
      await go(); await page.click('.hud-cta'); await page.waitForTimeout(350); st = await state();
      if (st.focus !== 'wl-name') miss(`Join Waitlist from ${s}: focus on "${st.focus}"`);
      await click('Story'); st = await state();
      if (st.y !== 0) miss(`Story from the Floor (after ${s}): scroll at ${st.y}`);
    }
    for (const [label, want] of [['Research', '/research/'], ['Field Notes', '/essays/']]) {
      await page.goto(BASE + '/', { waitUntil: 'load' }); await ready(page);
      await click(label); await page.waitForLoadState('load');
      if (!page.url().endsWith(want)) miss(`${label} opened ${page.url()}`);
    }
    await page.goto(BASE + '/', { waitUntil: 'load' });
    const signIn = await page.getAttribute('.hud-nav a:text-is("Sign In")', 'href');
    if (signIn !== 'https://mindgut.io/login') miss(`Sign In points at ${signIn}`);
    if (popups) miss(`${popups} link(s) opened a new tab`);
    /* a direct address: the Floor, with the film never having played a frame before it */
    const direct = await ctx.newPage();
    await direct.addInitScript(() => { window.__seen = []; const t = setInterval(() => { if (window.LI && document.body && document.body.dataset.scene) { const s = document.body.dataset.scene; if (window.__seen[window.__seen.length - 1] !== s) window.__seen.push(s); } }, 16); setTimeout(() => clearInterval(t), 6000); });
    await direct.goto(BASE + '/#floor', { waitUntil: 'load' }); await direct.waitForTimeout(1500);
    const d = await direct.evaluate(() => ({ top: Math.round(document.getElementById('floor').getBoundingClientRect().top), seen: window.__seen, built: !!(window.LI && window.LI.jump) }));
    if (d.built) miss('/#floor: the film was built before the reader went up to it');
    if (Math.abs(d.top) > 2) miss(`/#floor: Floor top at ${d.top}`);
    if (d.seen.some((x) => x !== 'space')) miss(`/#floor: the film showed ${d.seen.join(' → ')} on the way`);
    /* from a site page, the nav reaches the Floor on the landing */
    const sub = await ctx.newPage();
    await sub.goto(BASE + '/research/', { waitUntil: 'load' });
    if (w < 820) await sub.click('.hd-menu summary');
    await sub.click(`${w < 820 ? '.hd-menu nav' : '.hd-nav'} a:text-is("What It Is")`); await sub.waitForLoadState('load'); await sub.waitForTimeout(1200);
    const sTop = await sub.evaluate(() => Math.round(document.getElementById('floor').getBoundingClientRect().top));
    if (!sub.url().endsWith('/#floor') || Math.abs(sTop) > 2) miss(`research → What It Is: ${sub.url()}, Floor top at ${sTop}`);
    if (ok) pass('A-17', `@${w}: nav, Join Waitlist and Skip Intro reach their targets from ${SCENES.length} frames, same tab; /#floor lands on the Floor`);
    await ctx.close();
  }
}

if (!ONLY || ONLY === 'pill') {
  /* on a phone, no line of the film's type sits under the Skip Intro pill, or within 4px of it, in any frame */
  for (const [w, h] of [[390, 844], [360, 740]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto(BASE + '/', { waitUntil: 'load' }); await ready(page); await page.waitForTimeout(900);
    const under = [];
    for (const sc of ['hero:0', 'rel:+1.2', 'rel:+2.6', 'rel:+3.8', 'rel:+5.45', 'rel:+6.6', 'tunnel:0.3', 'land:0.30', 'eye:0.5', 'paper:+1.05', 'stats:0.62', 'cove:0.40', 'sky:0.34']) {
      await page.evaluate((x) => { window.LI.jump(window.LI.at(x)); window.LI.set({ intro: 1, hold: true, settle: true }); }, sc); await page.waitForTimeout(400);
      const hit = await page.evaluate(() => {
        const pill = document.querySelector('.skip-intro').getBoundingClientRect(), out = [];
        const tw = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
        for (let n; (n = tw.nextNode());) {
          if (!n.textContent.trim()) continue;
          let o = 1; for (let e = n.parentElement; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); o *= cs.visibility === 'hidden' ? 0 : +cs.opacity; }
          if (o < 0.3) continue;
          const r = document.createRange(); r.selectNodeContents(n);
          for (const q of r.getClientRects()) if (q.width > 2 && q.right > pill.left - 4 && q.left < pill.right + 4 && q.bottom > pill.top - 4 && q.top < pill.bottom + 4) { out.push(n.textContent.trim().slice(0, 32)); break; }
        }
        return out;
      });
      if (hit.length) under.push(`${sc}: “${hit[0]}”`);
    }
    const tap = await page.evaluate(() => { const a = document.querySelector('.skip-intro'), r = a.getBoundingClientRect(), b = getComputedStyle(a, '::before'); return r.height + (b.content !== 'none' ? -2 * parseFloat(b.top) : 0); });
    if (under.length) fail('pill', `@${w}: type under the Skip Intro pill at ${under.join('; ')}`);
    else if (tap < 44) fail('pill', `@${w}: the pill takes a touch over only ${tap}px`);
    else pass('pill', `@${w}: no type under the Skip Intro pill in 13 frames; it takes a touch over ${tap}px`);
    await ctx.close();
  }
}

if (!ONLY || ONLY === 'load') {
  /* while the story's scripts are still on their way, the Floor and footer must be far below the first screen */
  for (const [w, h] of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    await page.route('**/*.js', async (route) => { await new Promise((r) => setTimeout(r, 2000)); route.continue(); });
    page.goto(BASE + '/', { waitUntil: 'commit' }).catch(() => {});
    await page.waitForSelector('#floor', { state: 'attached', timeout: 15000 }); await page.waitForTimeout(600);
    const early = await page.evaluate(() => ({ top: Math.round(document.getElementById('floor').getBoundingClientRect().top), vh: innerHeight, ready: document.body.classList.contains('ready') }));
    await ready(page); await page.waitForTimeout(300);
    const late = await page.evaluate(() => ({ top: Math.round(document.getElementById('floor').getBoundingClientRect().top), y: Math.round(scrollY) }));
    if (early.ready) fail('load', `@${w}: the scripts had already run, so the first paint was not measured`);
    else if (early.top < early.vh * 10 || Math.abs(early.top - late.top) > early.vh) fail('load', `@${w}: before the scripts run the Floor is ${early.top}px from the top (after: ${late.top}px)`);
    else pass('load', `@${w}: before the story's scripts run, the Floor is ${early.top}px down, where it stays (${late.top}px after)`);
    await ctx.close();
  }
}

if (!ONLY || ONLY === 'nojs') {
  const ctx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  let ok = true;
  for (const p of PAGES) {
    const page = await ctx.newPage();
    await page.goto(`${BASE}/${p}`, { waitUntil: 'load' });
    const r = await page.evaluate(() => {
      const vis = (el) => { const s = getComputedStyle(el), b = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && b.width > 2 && b.height > 2; };
      const hidden = [];
      for (const el of document.querySelectorAll('main h1, main h2, main p, main li, main td, main th, .floor h2, .floor label, .floor summary, .ft p, .ft a, .hd-nav a, .hud-nav a, .hud-menu summary, .hd-menu summary')) {
        if (el.closest('details:not([open])') && !el.closest('summary')) continue;
        if (el.closest('[aria-hidden="true"], .stage, .fig-cite, .wl-hp, .rd-rail')) continue;
        if (el.closest('.read .fig')) continue;   /* the words in the discs: in the stills, and kept as text for screen readers by the story itself */
        if (el.closest('.hd-nav, .hud-nav') && innerWidth >= 820 === false) continue;
        if (el.closest('.hd-menu, .hud-menu') && innerWidth >= 820) continue;
        if (!el.textContent.trim()) continue;
        if (!vis(el)) hidden.push((el.tagName + ' ' + el.textContent.trim().slice(0, 40)));
      }
      return { hidden, words: document.body.innerText.split(/\s+/).length };
    });
    if (r.hidden.length) { ok = false; fail('A-14', `${p || '/'}: hidden without script: ${r.hidden.slice(0, 5).join(' | ')}`); }
    await page.close();
  }
  if (ok) pass('A-14', `every page reads in full with JavaScript off (${PAGES.length} pages)`);
  await ctx.close();
}

if (!ONLY || ONLY === 'cookies') {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  let ok = true;
  let beacons = 0;
  if (ANALYTICS) {
    /* serve each page with the analytics endpoint filled in, as it will be once Settings names it */
    await ctx.route((u) => u.origin === new URL(BASE).origin && (u.pathname.endsWith('/') || u.pathname.endsWith('.html')), async (route) => {
      const r = await route.fetch(); const body = (await r.text()).replace('"analytics":""', `"analytics":${JSON.stringify(ANALYTICS)}`);
      await route.fulfill({ response: r, body });
    });
    await ctx.addInitScript(() => { window.MG_FORCE_ANALYTICS = true; });   /* a local address is otherwise not counted as a visit */
    ctx.on('request', (r) => { if (r.url() === ANALYTICS) beacons++; });   /* sent; from a local address the function answers 403, and its gateway still offers its cookie */
  }
  for (const p of PAGES) {
    const page = await ctx.newPage();
    await page.goto(`${BASE}/${p}?utm_source=test`, { waitUntil: 'load' }); await page.waitForTimeout(ANALYTICS ? 2500 : 600);
    const store = await page.evaluate(() => ({ cookie: document.cookie, local: localStorage.length, session: sessionStorage.length }));
    if (store.cookie || store.local || store.session) { ok = false; fail('A-19', `${p || '/'}: cookie "${store.cookie}", localStorage ${store.local}, sessionStorage ${store.session}`); }
    await page.close();
  }
  const kept = await ctx.cookies();
  if (kept.length) { ok = false; fail('A-19', `the browser kept cookies: ${kept.map((c) => `${c.name} (${c.domain})`).join(', ')}`); }
  if (ANALYTICS && !beacons) { ok = false; fail('A-19', 'no event request reached the analytics endpoint'); }
  if (ok) pass('A-19', ANALYTICS ? `no page sets a cookie or writes to storage; ${beacons} event requests went to the endpoint and the browser kept no cookie from it` : 'no page sets a cookie or writes to storage');
  await ctx.close();
}

await browser.close();
for (const [l, id, m] of results) console.log(`${l} ${id}  ${m}`);
const fails = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\ntest: ${fails} FAIL, ${results.length - fails} PASS`);
process.exit(fails ? 1 : 0);
