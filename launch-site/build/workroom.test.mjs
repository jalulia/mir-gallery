/* The Workroom, on a device with no database connected: what an editor sees and what Publish would do.
   node workroom.test.mjs --base http://localhost:4174 [--shots DIR]
   Covers the editing half of A-07 (a Tier A and a Tier B field reach both the reading copy and the stage in the
   preview), A-09 (a figure that is not in the registry blocks, with the key named), the Tier B look rule, and the
   Draft / Live wording on every screen. Publishing itself needs the team database and is tested there. */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('--base', 'http://localhost:4174').replace(/\/$/, '');
const SHOTS = arg('--shots', '') ? resolve(arg('--shots')) : null;
const CHROME = process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => existsSync(p));
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: CHROME, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-gl=angle', '--ignore-gpu-blocklist', '--enable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
const results = [];
const check = (id, ok, msg) => results.push([ok ? 'PASS' : 'FAIL', id, msg]);
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, name + '.png') }); };

await page.goto(BASE + '/workroom/', { waitUntil: 'load' });
/* nothing before sign-in but the mark and one button */
const gate = await page.evaluate(() => ({ text: document.body.innerText.trim(), buttons: document.querySelectorAll('button').length, noindex: !!document.querySelector('meta[name="robots"][content*="noindex"]') }));
check('gate', gate.buttons === 1 && gate.noindex && !/Landing and Floor|Field Notes|Research/.test(gate.text), `before sign-in: one button, noindex, no content (“${gate.text.replace(/\n+/g, ' · ').slice(0, 90)}”)`);
await shot('workroom-1-gate');
await page.click('button');
await page.waitForSelector('#publish', { timeout: 30000 });
const frame = () => page.frameLocator('#page');
await page.waitForFunction(() => { const w = document.querySelector('#page')?.contentWindow; return w && w.document.body && w.document.body.classList.contains('ready'); }, null, { timeout: 40000 });

/* a clean start: Live, nothing to publish */
const clean = await page.evaluate(() => ({ publish: document.querySelector('#publish').textContent, disabled: document.querySelector('#publish').disabled, strip: document.querySelector('#strip').innerText, states: [...document.querySelectorAll('.list .state')].map((s) => s.textContent) }));
check('clarity', clean.disabled && /Nothing to publish/.test(clean.publish) && /^Live\. Visitors see/.test(clean.strip) && clean.states.every((s) => s === 'Live'), `clean start: “${clean.publish}”; strip: “${clean.strip.slice(0, 70)}”`);
await shot('workroom-2-live-page');

/* edit a Tier A field (the Floor statement) and a Tier B field (the hero lead) */
const fill = async (field, value, nth = 0) => { const el = page.locator(`.field[data-field="${field}"]`).locator('input[type="text"], textarea').nth(nth); await el.fill(value); };
await fill('floor.statement', 'A workspace where your AI remembers you.');
await fill('hero.lead', 'Has an AI ever said to you');
await page.waitForTimeout(2600);
await page.waitForFunction(() => { const w = document.querySelector('#page')?.contentWindow; return w && w.document.body && w.document.body.classList.contains('ready') && w.document.querySelector('.floor .statement'); }, null, { timeout: 40000 });
const preview = await page.evaluate(() => { const d = document.querySelector('#page').contentDocument; return { statement: d.querySelector('.floor .statement').textContent, read: d.querySelector('#hero .lead').textContent, stage: d.querySelector('.hero-lead span').textContent }; });
check('A-07', preview.statement === 'A workspace where your AI remembers you.' && preview.read === 'Has an AI ever said to you' && preview.stage === 'Has an AI ever said to you', `preview drawn from the draft: Floor statement, and the hero lead in both the reading copy and the stage`);
const after = await page.evaluate(() => ({ publish: document.querySelector('#publish').textContent, disabled: document.querySelector('#publish').disabled, strip: document.querySelector('#strip').innerText, save: document.querySelector('#save').textContent, state: document.querySelector('.list button[aria-current="true"] .state').textContent }));
check('clarity', !after.disabled && /^Publish 1 page$/.test(after.publish) && /^Editing a draft\. Visitors see/.test(after.strip) && /unpublished changes \(2\)/.test(after.state) && /Saved/.test(after.save), `after two edits: “${after.publish}”, “${after.state}”, save state “${after.save}”; the word Publish appears only on the button`);
await shot('workroom-3-editing');

/* the Publish dialog: before and after for each field; Tier B blocks until looked at; off without the database */
await page.click('#publish');
const dlg1 = await page.evaluate(() => { const d = document.querySelector('dialog'); return { title: d.querySelector('h2').textContent, diffs: [...d.querySelectorAll('.diff')].map((x) => x.innerText.replace(/\n+/g, ' → ')), msgs: [...d.querySelectorAll('.msg')].map((x) => x.innerText), go: d.querySelector('.b.publish').disabled }; });
check('publish', dlg1.diffs.length === 2 && dlg1.diffs.some((x) => /Opener · lead.*Have you ever heard an AI say.*Has an AI ever said to you/.test(x)) && dlg1.msgs.some((m) => /layout-sensitive/.test(m)) && dlg1.go, `dialog “${dlg1.title}”: ${dlg1.diffs.length} fields with before and after; the Tier B line blocks until looked at`);
await shot('workroom-4-publish-dialog');
await page.click('dialog .b:not(.publish)');
await page.locator('.field[data-field="hero.lead"] input[type="checkbox"]').check();
await page.click('#publish');
const dlg2 = await page.evaluate(() => [...document.querySelectorAll('dialog .msg')].map((x) => x.innerText));
check('publish', !dlg2.some((m) => /layout-sensitive/.test(m)) && dlg2.some((m) => /Publish is off/.test(m)), 'after “Looked at all three” the block clears; with no database the dialog says Publish is off');
await page.click('dialog .b:not(.publish)');

/* A-09: a figure that is not in the registry blocks, and the key is named */
await page.click('.seg button:nth-child(2)');
await page.click('.list button:has-text("Pages")');
await page.click('.list button:has-text("Research")');
await shot('workroom-5-content');
await page.click('button:has-text("Raw JSON")');
const raw = page.locator('textarea.raw');
await raw.fill((await raw.inputValue()).replace('{{lme_s.qa}}', '{{lme_s.made_up}}'));
await raw.dispatchEvent('change');
await page.waitForTimeout(400);
await page.click('#publish');
const dlg3 = await page.evaluate(() => [...document.querySelectorAll('dialog .msg')].map((x) => x.innerText));
check('A-09', dlg3.some((m) => /lme_s\.made_up/.test(m) && /not in the registry/.test(m)), `a figure that is not in the registry blocks, key named: “${(dlg3.find((m) => /made_up/.test(m)) || '').slice(0, 90)}”`);
await shot('workroom-6-blocked');
await page.click('dialog .b:not(.publish)');

/* drafts survive a closed tab */
await page.waitForTimeout(1800);
await page.reload({ waitUntil: 'load' }); await page.click('button'); await page.waitForSelector('#publish');
const kept = await page.evaluate(() => document.querySelector('#publish').textContent);
check('drafts', /^Publish \d+ pages?$/.test(kept), `after a reload the drafts are still there: “${kept}”`);
/* put the device back as it was */
await page.evaluate(() => { Object.keys(localStorage).filter((k) => k.startsWith('mg-workroom:')).forEach((k) => localStorage.removeItem(k)); });

check('console', errors.length === 0, errors.length ? `console errors: ${[...new Set(errors)].join(' | ')}` : 'no console errors');
await browser.close();
for (const [l, id, m] of results) console.log(`${l} ${id.padEnd(8)} ${m}`);
const fails = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\nworkroom: ${fails} FAIL, ${results.length - fails} PASS`);
process.exit(fails ? 1 : 0);
