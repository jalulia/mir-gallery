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

await page.goto(BASE + '/workroom/?device', { waitUntil: 'load' });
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
await fill('floor.statement', 'where your AI remembers you.', 1);   /* the statement is a lead and its quieter rest; this edits the rest */
await fill('hero.lead', 'Has an AI ever said to you');
await page.waitForTimeout(2600);
await page.waitForFunction(() => { const w = document.querySelector('#page')?.contentWindow; return w && w.document.body && w.document.body.classList.contains('ready') && w.document.querySelector('.floor .statement'); }, null, { timeout: 40000 });
const preview = await page.evaluate(() => { const d = document.querySelector('#page').contentDocument; return { statement: d.querySelector('.floor .statement').textContent, read: d.querySelector('#hero .lead').textContent, stage: d.querySelector('.hero-lead span').textContent }; });
check('A-07', preview.statement === 'An enduring second mind where your AI remembers you.' && preview.read === 'Has an AI ever said to you' && preview.stage === 'Has an AI ever said to you', `preview drawn from the draft: Floor statement, and the hero lead in both the reading copy and the stage`);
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
/* A-11 (the local half): a file over 20 MB is hashed in the browser, not uploaded, and needs a release address */
{
  const { writeFileSync, rmSync } = await import('node:fs'); const { createHash, randomBytes } = await import('node:crypto'); const { tmpdir } = await import('node:os');
  const big = join(tmpdir(), 'mg-package-test.zip'); const bytes = randomBytes(21 * 1024 * 1024); writeFileSync(big, bytes);
  const want = createHash('sha256').update(bytes).digest('hex');
  await page.click('.seg button:nth-child(2)'); await page.click('.col .list button:has-text("Downloads")');
  await page.setInputFiles('input[type="file"]', big);
  await page.waitForFunction(() => document.querySelector('#dl-info')?.dataset.sha, null, { timeout: 30000 });
  const got = await page.evaluate(() => ({ sha: document.querySelector('#dl-info').dataset.sha, note: document.querySelector('.msg.warn').innerText }));
  check('A-11', got.sha === want && /over the 20 MB/.test(got.note) && /not uploaded/.test(got.note), `a 21 MB file: SHA-256 computed in the browser equals the one computed on disk (${got.sha.slice(0, 12)}…); it asks for a release address and does not upload`);
  rmSync(big);
}
/* image variants are made in the browser at 1000 and 2000 px, as webp */
{
  const v = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 3000; c.height = 1500; const g = c.getContext('2d'); g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, 3000, 1500); g.fillStyle = '#fff'; g.fillRect(200, 200, 900, 400);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const out = await window.WORKROOM_FILES.variants(new File([blob], 'still.png', { type: 'image/png' }));
    const size = async (b) => { const i = await createImageBitmap(b); return [i.width, i.height, b.type]; };
    return { w: out.width, a: await size(out.files[1000]), b: await size(out.files[2000]) };
  });
  check('media', v.w === 3000 && v.a.join() === '1000,500,image/webp' && v.b.join() === '2000,1000,image/webp', `a 3000 px image becomes webp at ${v.a[0]} and ${v.b[0]} px`);
}
/* long bodies are edited as blocks */
{
  /* first put Research back to what is live: its draft was broken on purpose above, and a draft that cannot be drawn stops every preview */
  page.once('dialog', (d) => d.accept());
  await page.click('.col .list button:has-text("Pages")'); await page.click('.list button:has-text("Research")'); await page.click('button:has-text("Discard changes")');
  await page.waitForTimeout(300);
  await page.click('.list button:has-text("Privacy")');
  const before = await page.locator('fieldset.blk').count();
  await page.selectOption('select[aria-label="Add a block"]', 'heading');
  await page.waitForTimeout(300);
  const after = await page.locator('fieldset.blk').count();
  await page.locator('fieldset.blk').last().locator('input[type="text"], textarea').first().fill('What we collect');
  await page.waitForTimeout(2400);
  await page.click('button:has-text("Preview in Live page")');
  await page.waitForFunction(() => document.querySelector('#page')?.contentDocument?.querySelector('.doc-body h2'), null, { timeout: 20000 });
  const h2 = await page.evaluate(() => document.querySelector('#page').contentDocument.querySelector('.doc-body h2').textContent);
  check('blocks', after === before + 1 && h2 === 'What we collect', `a heading block added in Content shows on the Privacy page’s preview (“${h2}”)`);
}

/* typing directly on the live page: a plain line, a two-part story line, Esc, and a site page */
{
  const ready = () => page.waitForFunction(() => { const w = document.querySelector('#page')?.contentWindow; return w && w.document.body && w.document.body.classList.contains('ready') && w.document.querySelector('[data-wr-path]'); }, null, { timeout: 40000 });
  const value = (field, nth = 0) => page.locator(`.field[data-field="${field}"]`).locator('input[type="text"], textarea').nth(nth).inputValue();
  /* the Floor statement is a lead/emphasis pair: read it as the page shows it */
  const pair = async (field) => `${await value(field, 0)} ${await value(field, 1)}`;
  await page.click('#v-live'); await page.click('.col .list button:has-text("Landing and Floor")');
  await page.click('.widths button:has-text("Fit")');   /* unscaled, so the test's clicks land where a person's would */
  await ready();
  const f = page.frameLocator('#page');
  const MAC = process.platform === 'darwin', LINE_END = MAC ? 'Meta+ArrowRight' : 'End', TEXT_END = MAC ? 'Meta+ArrowDown' : 'Control+End';
  await page.locator('.field[data-field="floor.statement"] button:has-text("Show on the Floor")').click();
  const before = await pair('floor.statement');
  await f.locator('.floor .statement').click(); await page.keyboard.press(TEXT_END); await page.keyboard.type(' Typed on the page.'); await page.keyboard.press('Enter');
  const typed = await pair('floor.statement');
  await f.locator('.floor .statement').click(); await page.keyboard.type('zzz'); await page.keyboard.press('Escape');
  const afterEsc = await pair('floor.statement');
  await page.waitForTimeout(1200); await ready();
  const shown = await page.evaluate(() => document.querySelector('#page').contentDocument.querySelector('.floor .statement').textContent);
  check('typing', typed === before + ' Typed on the page.' && afterEsc === typed && shown === typed, `a click on the Floor statement edits it in place; Enter saves (“…${typed.slice(-22)}”); Esc leaves it as it was`);

  /* leaving one line and going straight into the next: the page must not be redrawn under the second edit */
  await page.evaluate(() => { document.querySelector('#page').contentWindow.__samePage = true; });
  await f.locator('.floor .statement').click(); await page.keyboard.press(TEXT_END); await page.keyboard.type(' One.'); await page.keyboard.press('Enter');
  await f.locator('.wl-priv').click(); await page.keyboard.press(TEXT_END); await page.keyboard.type(' Two'); await page.waitForTimeout(1600); await page.keyboard.type(' three.');
  const mid = await page.evaluate(() => { const w = document.querySelector('#page').contentWindow, e = w.document.querySelector('.wr-edit'); return { same: w.__samePage === true, editing: !!e, text: e ? e.textContent : '' }; });
  await page.keyboard.press('Enter');
  const priv = await value('join.privacy');
  check('typing', mid.same && mid.editing && mid.text.endsWith(' Two three.') && priv.endsWith(' Two three.'), `going straight from one line to the next, the page is not redrawn under the second edit (still typing after 1.6 s: ${mid.editing}; saved “…${priv.slice(-11)}”)`);

  /* undo and redo walk the steps back and forward */
  const undoTitle = await page.locator('#undo').getAttribute('title');
  await page.click('#undo'); await page.waitForTimeout(300); const u1 = await value('join.privacy');
  await page.click('#undo'); await page.waitForTimeout(300); const u2 = await pair('floor.statement');
  await page.click('#redo'); await page.waitForTimeout(300); const r1 = await pair('floor.statement');
  await page.click('#redo'); await page.waitForTimeout(300); const r2 = await value('join.privacy');
  check('undo', /^Undo: Landing and Floor · Form · line under the form/.test(undoTitle) && !u1.endsWith('three.') && u2 === typed && r1 === typed + ' One.' && r2.endsWith(' Two three.'), `Undo names what it will undo (“${undoTitle}”), steps back through both edits, and Redo brings them back` + (process.env.DEBUG ? ' ' + JSON.stringify({ u1: u1.slice(-30), u2: u2.slice(-30), typed: typed.slice(-30), r1: r1.slice(-30), r2: r2.slice(-30) }) : ''));
  await page.waitForTimeout(1300); await ready();

  const coveLead = await value('cove.title', 0), coveEm = await value('cove.title', 1);
  await page.locator('.field[data-field="cove.title"] button:has-text("Show in story")').click(); await page.waitForTimeout(900);
  await f.locator('.cove-title h2 em').click({ force: true }); await page.keyboard.press(LINE_END);   /* the plane lets the pointer through; the Workroom finds the line under the press */ await page.keyboard.type('!'); await page.keyboard.press('Enter');
  const lead = await value('cove.title', 0), em = await value('cove.title', 1);
  check('typing', lead === coveLead && em === coveEm + '!', `a two-part story line keeps its parts when typed on the page (lead “${lead}”, emphasis “${em}”)`);

  await page.waitForTimeout(1200);
  await page.click('.col .list button:has-text("Field Notes")');
  await page.waitForFunction(() => document.querySelector('#page')?.contentDocument?.querySelector('h1[data-wr-path]'), null, { timeout: 30000 });
  const tag = await page.evaluate(() => { const d = document.querySelector('#page').contentDocument; return { h1: d.querySelector('h1').dataset.wrPath, nav: [...d.querySelectorAll('.hd-nav a')].find((a) => a.textContent === 'Field Notes')?.dataset.wrPath || '' }; });
  await f.locator('h1').click(); await page.keyboard.press(TEXT_END); await page.keyboard.type(' 2'); await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => document.querySelector('#page')?.contentDocument?.querySelector('h1')?.textContent === 'Field Notes 2', null, { timeout: 30000 });
  check('typing', tag.h1 === 'essays:title' && tag.nav.startsWith('settings:nav.'), `on a site page the title edits the page’s own document and the same words in the nav edit Settings (${tag.h1}; ${tag.nav})`);
}

/* Unpublish, Archive and Restore: named buttons, a consequence in words, and the page follows */
{
  const rows = () => page.evaluate(() => document.querySelector('#page').contentDocument.querySelectorAll('ol.index > li').length);
  const chips = () => page.evaluate(() => [...document.querySelector('#page').contentDocument.querySelectorAll('ol.index > li')].map((li) => (li.querySelector('a.ti-a') ? 'link' : 'forthcoming')).join());
  const notesReady = () => page.waitForFunction(() => document.querySelector('#page')?.contentDocument?.querySelector('ol.index'), null, { timeout: 30000 });
  const toEssays = async () => { await page.click('#v-content'); await page.click('.col .list button:has-text("Essays")'); };
  const toPreview = async () => { await page.click('#v-live'); await page.click('.col .list button:has-text("Field Notes")'); await page.waitForTimeout(1300); await notesReady(); };
  await toEssays();
  const item = () => page.locator('.editor fieldset:has(> .acts)').first();   /* the first essay in the list */
  const first = item();
  const offered = await first.locator('.act').allInnerTexts();
  await first.locator('button:has-text("List as published")').click();
  await toPreview(); const published = await chips();
  await toEssays();
  page.once('dialog', (d) => d.accept());
  const unpub = await item().locator('.act:has(button:has-text("Unpublish"))').innerText();
  await item().locator('button:has-text("Unpublish")').click();
  await toPreview(); const unpublished = await chips();
  await toEssays();
  page.once('dialog', (d) => d.accept());
  await item().locator('button:has-text("Archive")').click();
  await toPreview(); const archived = await rows();
  await toEssays();
  await item().locator('button:has-text("Restore")').click();
  await toPreview(); const restored = await rows();
  check('unpublish', /List as published/.test(offered.join()) && /Archive/.test(offered.join()) && published.startsWith('link') && /Removes \/essays\/.+ from the site at the next publish/.test(unpub) && unpublished.startsWith('forthcoming') && archived === 2 && restored === 3,
    `an essay can be listed as published, unpublished (“${unpub.split('\n').pop().slice(0, 58)}…”), archived (${archived} of 3 listed) and restored (${restored})`);
}
/* a paste from Google Docs becomes this site's blocks and marks, and nothing else */
{
  const html = `<meta charset='utf-8'><b style="font-weight:normal;" id="docs-internal-guid-1"><h2 dir="ltr" style="line-height:1.38"><span style="font-size:16pt;font-family:Arial;color:#000;font-weight:400">What we collect</span></h2><p dir="ltr"><span style="font-weight:400">We read </span><span style="font-weight:700">every note</span><span style="font-weight:400"> personally, see </span><a href="https://www.google.com/url?q=https://mindgut.io/privacy/&amp;sa=D"><span style="color:#1155cc;text-decoration:underline">the policy</span></a><span>.</span></p><ul><li dir="ltr"><p dir="ltr"><span style="font-style:italic">One</span><span> thing</span></p></li></ul><script>window.__pwned = 1</script><img src="x" onerror="window.__pwned = 1"><p><span style="font-size:30pt;color:red">Loud</span></p></b>`;
  const out = await page.evaluate((h) => ({ blocks: window.WORKROOM_PASTE(h), pwned: !!window.__pwned }), html);
  const want = [{ type: 'heading', level: 2, text: 'What we collect' }, { type: 'paragraph', text: 'We read **every note** personally, see [the policy](https://mindgut.io/privacy/).' }, { type: 'paragraph', text: '• *One* thing' }, { type: 'paragraph', text: 'Loud' }];
  await page.click('#v-content'); await page.click('.col .list button:has-text("Pages")'); await page.click('.list button:has-text("Privacy")');
  const before = await page.locator('fieldset.blk').count();
  await page.locator('fieldset.blk').first().locator('input[type="text"], textarea').first().evaluate((el, h) => { el.focus(); const dt = new DataTransfer(); dt.setData('text/html', h); dt.setData('text/plain', 'x'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, html);
  await page.waitForTimeout(300);
  const after = await page.locator('fieldset.blk').count();
  check('paste', JSON.stringify(out.blocks) === JSON.stringify(want) && !out.pwned && after === before + 4, `Google Docs HTML becomes ${out.blocks.length} clean blocks (heading, bold, a real link, a list item); fonts, colors, the script and the image are dropped; pasting into a block adds them (${before} → ${after})`);
}
/* figures: edit one, see it waiting to be published, and retire one that is in use only with a replacement */
{
  await page.click('.col .list button:has-text("Figures")');
  await page.locator('tr[data-figure="lme_s.recall"] button:has-text("Edit")').click();
  await page.locator('dialog label:has-text("Shows as") input').fill('95.0%');
  await page.click('#fig-save'); await page.waitForTimeout(300);
  const shown = await page.locator('tr[data-figure="lme_s.recall"] td').nth(1).innerText();
  await page.click('#publish');
  const dlg = await page.evaluate(() => [...document.querySelectorAll('dialog .chg')].map((c) => c.innerText.replace(/\n+/g, ' ')).find((t) => t.startsWith('Figures')) || '');
  await page.click('dialog .b:not(.publish)');
  await page.locator('tr[data-figure="lme_m.qa"] button:has-text("Retire")').click();
  const blocked = await page.locator('#fig-retire').isDisabled(), why = await page.locator('dialog .msg').innerText();
  await page.selectOption('#fig-replacement', 'lme_s.qa'); await page.click('#fig-retire'); await page.waitForTimeout(400);
  const status = await page.locator('tr[data-figure="lme_m.qa"] .fig-status').innerText();
  const still = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => k.startsWith('mg-workroom:')).map((k) => localStorage.getItem(k))).includes('lme_m.qa"') );
  check('figures', shown === '95.0%' && /lme_s\.recall\.display.*94\.9%.*95\.0%/.test(dlg) && blocked && /in use/.test(why) && /^Retired/.test(status),
    `an edited figure shows as waiting to be published (“${dlg.slice(0, 60)}…”); a figure in use cannot be retired until its replacement is picked, then reads “${status.split('\n')[0]}”`);
}

/* put the device back as it was */
await page.evaluate(() => { Object.keys(localStorage).filter((k) => k.startsWith('mg-workroom:')).forEach((k) => localStorage.removeItem(k)); });

check('console', errors.length === 0, errors.length ? `console errors: ${[...new Set(errors)].join(' | ')}` : 'no console errors');
await browser.close();
for (const [l, id, m] of results) console.log(`${l} ${id.padEnd(8)} ${m}`);
const fails = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\nworkroom: ${fails} FAIL, ${results.length - fails} PASS`);
process.exit(fails ? 1 : 0);
