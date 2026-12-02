/* Download-only publishing and retirement through the existing client contract; entirely local. */
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import AxeBuilder from '@axe-core/playwright';
import { mockTeam } from './workroom-mock.mjs';
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome'].find(existsSync)});
const context=await browser.newContext({viewport:{width:1440,height:900}});await mockTeam(context);const page=await context.newPage();
try {
await page.goto('http://127.0.0.1:4174/workroom/');await page.waitForSelector('#publish');await page.click('#v-content');await page.getByRole('navigation',{name:'Content',exact:true}).getByRole('button',{name:'Downloads',exact:true}).click();
await page.getByRole('textbox',{name:'Download title',exact:true}).fill('Whitepaper PDF');await page.getByRole('combobox',{name:'Download source'}).selectOption('link');await page.getByRole('textbox',{name:'Download link',exact:true}).fill('https://drive.google.com/file/d/local-fixture/view');await page.click('#dl-save');await page.waitForSelector('[data-resource="downloads:whitepaper-pdf"]');
assert.equal(await page.locator('#publish').innerText(),'Publish 1 page');
const publish=async()=>{await page.click('#publish');const axe=await new AxeBuilder({page}).include('dialog').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();assert.deepEqual(axe.violations.map(v=>v.id),[]);await page.getByRole('textbox',{name:'What changed',exact:true}).fill('Local download check');for(const c of await page.locator('dialog .msg.warn input').all())await c.check();await page.locator('dialog .publish').click();await page.waitForFunction(()=>document.querySelector('#publish')?.disabled&&document.querySelector('#job')?.textContent.startsWith('Live'));};
await publish();assert.equal(await page.locator('[data-resource="downloads:whitepaper-pdf"] .status-tag').innerText(),'Live');
let calls=await page.evaluate(()=>window.__mock.calls.filter(c=>c.name==='publish'));assert.equal(calls.length,1);assert.deepEqual(calls[0].body.document_ids,[]);assert.equal(calls[0].body.registry,true);
const row=page.locator('[data-resource="downloads:whitepaper-pdf"]');await row.locator('.item-toggle').click();await row.getByRole('switch',{name:'Shown on site'}).uncheck();await page.waitForFunction(()=>document.querySelector('[data-resource="downloads:whitepaper-pdf"] .status-tag')?.textContent==='Archived');assert.equal(await page.locator('#publish').innerText(),'Publish 1 page');await publish();assert.equal(await row.locator('.status-tag').innerText(),'Archived');assert.equal(await row.count(),1);
console.log('PASS download-only publish uses registry:true with no document IDs');console.log('PASS publish dialog accessibility');console.log('PASS archived download stays in Workroom and clears from the publish queue');
} finally {await browser.close();}
