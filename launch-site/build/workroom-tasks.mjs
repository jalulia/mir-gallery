/* Timed scripted interaction runs. Keyboard runs use Tab/shortcuts and typing only; mouse runs click/fill.
   Publishing uses mockTeam: no request can reach a hosted service. Times describe these local scripts. */
import { chromium } from 'playwright-core';
import { existsSync, writeFileSync } from 'node:fs';
import { mockTeam } from './workroom-mock.mjs';
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome'].find(existsSync),args:['--use-angle=metal']});
const base=process.argv.includes('--base')?process.argv[process.argv.indexOf('--base')+1]:'http://127.0.0.1:4174';
const results=[];
for(const mode of ['mouse','keyboard']) {
  const ctx=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'America/New_York'});await mockTeam(ctx);const page=await ctx.newPage();await page.goto(base+'/workroom/');await page.waitForSelector('#publish');
  let clicks=0;
  const click=async locator=>{clicks++;await locator.click();};
  const tabTo=async selector=>{for(let i=0;i<120;i++){if(await page.evaluate(s=>document.activeElement?.matches(s),selector))return;await page.keyboard.press('Tab');}throw Error('Cannot reach '+selector+' by Tab');};
  const jump=async text=>{await page.keyboard.press('ControlOrMeta+k');await page.keyboard.type(text);await page.keyboard.press('Enter');};
  const start=()=>{clicks=0;return performance.now();};
  const finish=(name,t,detail='')=>{const seconds=+(performance.now()-t).toFixed(0)/1000;results.push({mode,task:name,seconds,clicks,detail});if(seconds>=60)throw Error(`${name} exceeded 60s`);console.log(JSON.stringify(results.at(-1)));};
  let t=start();
  if(mode==='keyboard'){await jump('Edit landing opener');await page.waitForFunction(()=>document.activeElement?.matches('.field[data-field="hero.lead"] textarea'));}
  const opener=page.locator('.field[data-field="hero.lead"] textarea');
  if(mode==='mouse'){clicks++;await opener.fill('Have you heard an AI say');}else{await tabTo('.field[data-field="hero.lead"] textarea');await page.keyboard.press('ControlOrMeta+a');await page.keyboard.type('Have you heard an AI say');}
  finish('Fix landing opener',t);
  // Required three-width review, recorded separately from typing time.
  for(const width of [1440,820,390]){if(mode==='mouse')await page.getByRole('group',{name:'Preview width'}).getByRole('button',{name:String(width),exact:true}).click();else{await page.keyboard.press(`Alt+${[1440,820,390].indexOf(width)+1}`);}await page.waitForFunction(w=>document.querySelector('[data-check="hero.lead"]')?.title.split('. Required')[0].includes(String(w)),width);}
  t=start();
  if(mode==='keyboard'){await jump('Add question');await page.keyboard.type('Can I keep my work?');await tabTo('[data-item="groups.0.items.4"] [contenteditable=true]');await page.keyboard.type('Your work stays yours. Take it with you.');}
  else {await click(page.locator('.jump'));await click(page.locator('dialog').getByRole('button',{name:'Add question',exact:true}));await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Question');await page.keyboard.type('Can I keep my work?');await click(page.getByRole('textbox',{name:'Answer',exact:true}).last());await page.keyboard.type('Your work stays yours. Take it with you.');}
  finish('Add question and two-sentence answer',t,mode==='mouse'?'Jump to → Add question; question receives focus, then click the answer.':'');
  t=start();const item=page.locator('[data-item="groups.0.items.4"]');
  if(mode==='mouse'){await click(item.getByRole('switch',{name:'Shown on site'}));}else{await tabTo('[data-item="groups.0.items.4"] input[role=switch]');await page.keyboard.press('Space');}
  await page.waitForFunction(()=>document.querySelector('[data-item="groups.0.items.4"] .status-tag')?.textContent==='Archived');finish('Archive question',t);
  t=start();
  if(mode==='mouse')await click(page.locator('#publish'));else await page.keyboard.press('ControlOrMeta+Shift+p');
  if(mode==='mouse'){await page.keyboard.type('Local workflow test');for(const c of await page.locator('dialog .msg.warn input').all())await click(c);await click(page.locator('dialog .publish'));}
  else {for(const c of await page.locator('dialog .msg.warn input').all()){await tabTo('dialog .msg.warn input:not(:checked)');await page.keyboard.press('Space');}await tabTo('dialog input[aria-label="What changed"]');await page.keyboard.type('Local workflow test');await tabTo('dialog .publish');await page.keyboard.press('Enter');}
  await page.waitForFunction(()=>window.__mock.calls.some(c=>c.name==='publish'));
  finish('Publish with local mock',t,'Includes the existing methods-detail acknowledgment; width review completed beforehand.');
  const calls=await page.evaluate(()=>window.__mock.calls);if(calls.filter(c=>c.name==='publish').length!==1)throw Error('Unexpected publish call count');
  await page.waitForFunction(()=>document.querySelector('#job')?.textContent.startsWith('Live'));
  // A small PDF upload exercises the unchanged upload/upsert contract without uploading anywhere.
  await jump('Content · Downloads');await page.getByRole('textbox',{name:'Download title',exact:true}).fill('Uploaded PDF');await page.setInputFiles('input[type=file]',{name:'whitepaper.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 local fixture')});await page.waitForFunction(()=>document.querySelector('#dl-info')?.dataset.sha);await page.click('#dl-save');
  if(await page.evaluate(()=>window.__mock.uploads.length)!==1)throw Error('PDF upload not recorded by mock');
  await ctx.close();
}
const editor=await browser.newContext();await mockTeam(editor,'editor');const page=await editor.newPage();await page.goto(base+'/workroom/');await page.waitForSelector('#v-content');await page.click('#v-content');await page.getByLabel('Document options',{exact:true}).click();if(await page.getByRole('button',{name:'Raw JSON',exact:true}).count())throw Error('Non-owner can see Raw JSON');await editor.close();
await browser.close();writeFileSync(new URL('../workroom/proof/timed-tasks.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
