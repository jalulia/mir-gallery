/* Guide screenshots use sample drafts in the same browser-local stand-in as the regression tests. */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { mockTeam } from './workroom-mock.mjs';
const out = new URL('../workroom/guide/images/', import.meta.url); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync) });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 920 }, deviceScaleFactor: 2 }); await mockTeam(ctx);
const page = await ctx.newPage();
const shot = (name, locator = page) => locator.screenshot({ path: new URL(name + '.png', out).pathname });
const section = async name => { await page.click('#v-content'); await page.getByRole('navigation', { name: 'Content', exact: true }).getByRole('button', { name, exact: true }).click(); };
try {
  await page.goto('http://127.0.0.1:4174/workroom/'); await page.waitForSelector('#v-content');
  await section('Essays'); await page.screenshot({ path: new URL('overview.png', out).pathname, clip: { x: 0, y: 0, width: 1100, height: 520 } });
  await page.locator('.content-toolbar .import-document').click(); await shot('import-source', page.locator('dialog'));
  await page.getByRole('button', { name: 'Upload file', exact: true }).click();
  await page.getByLabel('Document file', { exact: true }).setInputFiles({ name: 'Shared memory.md', mimeType: 'text/markdown', buffer: Buffer.from('# Shared memory\n\nIdeas become useful when **we can return to them**.\n\n## Keep the context\n\nStart with a question. Keep the source alongside the answer.\n\n## Make room for revision\n\nA useful record can change as we learn more.\n\n[Read the source](https://example.com/research)') });
  await page.getByRole('button', { name: 'Create draft', exact: true }).waitFor(); await shot('import-review', page.locator('dialog'));
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.locator('.add-page').click(); await page.getByRole('textbox', { name: 'Page title', exact: true }).fill('Shared memory'); await shot('add-page', page.locator('dialog'));
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await section('Downloads'); await page.getByRole('textbox', { name: 'Download title', exact: true }).fill('Mindgut whitepaper'); await page.getByLabel('Download source', { exact: true }).selectOption('link'); await page.getByRole('textbox', { name: 'Download link', exact: true }).fill('https://drive.google.com/file/d/your-file/view'); await page.getByRole('textbox', { name: 'Version', exact: true }).fill('1.0'); await shot('download', page.locator('fieldset'));
  await page.keyboard.press('ControlOrMeta+k'); await page.getByRole('textbox', { name: 'Jump to', exact: true }).fill('Edit landing opener'); await page.keyboard.press('Enter'); await page.locator('.field[data-field="hero.lead"] textarea').fill('Have you heard an AI say');
  for (const width of [1440, 820, 390]) { await page.getByRole('group', { name: 'Preview width' }).getByRole('button', { name: String(width), exact: true }).click(); await page.waitForFunction(w => document.querySelector('[data-check="hero.lead"]')?.title.split('. Required')[0].includes(String(w)), width); }
  await page.screenshot({ path: new URL('live.png', out).pathname, clip: { x: 0, y: 0, width: 1100, height: 700 } });
  await page.click('#publish'); await page.getByRole('textbox', { name: 'What changed', exact: true }).fill('Updated the landing opener.');
  for (const checkbox of await page.locator('dialog .msg.warn input').all()) await checkbox.check();
  await shot('publish', page.locator('dialog'));
  console.log('Saved 7 guide screenshots. No hosted changes.');
} finally { await browser.close(); }
