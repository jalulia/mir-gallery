/* Local-only review evidence. node workroom-shots.mjs --phase before|after */
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
const arg = (n,d) => process.argv.includes(n) ? process.argv[process.argv.indexOf(n)+1] : d;
const phase = arg('--phase','after'), base = arg('--base','http://127.0.0.1:4174');
const out = new URL(`../workroom/proof/${phase}/`,import.meta.url).pathname; mkdirSync(out,{recursive:true});
const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome'].find(existsSync),args:['--use-angle=metal']});
const ctx = await browser.newContext({viewport:{width:1440,height:900}});
await ctx.route('https://**',r=>r.abort());
const page = await ctx.newPage();
await page.goto(base+'/workroom/?device'); await page.getByRole('button',{name:'Open on this device'}).click(); await page.waitForSelector('#page');
const capture = async name => {for(const width of [1440,1100,820,390]){await page.setViewportSize({width,height:900}); await page.waitForTimeout(500);
  if(phase==='after'&&name==='questions')await page.locator('[data-item="groups.0.items.0"]').evaluate(el=>el.scrollIntoView({block:'start'}));
  if(name==='live'){await page.waitForFunction(()=>{const f=document.querySelector('#page');return f?.contentDocument?.body.classList.contains('ready');},null,{timeout:40000});await page.locator('#page').evaluate(f=>{const w=f.contentWindow;if(w.LI){w.LI.jump(w.LI.at('hero:0'));w.LI.set({intro:1,time:4,hold:true,mx:0,my:0,flow:0,settle:true});}});await page.waitForTimeout(1000);}
  await page.screenshot({path:`${out}${name}-${width}.png`});} await page.setViewportSize({width:1440,height:900});};
await page.click('#v-content'); await page.getByRole('navigation',{name:'Content',exact:true}).getByRole('button',{name:phase==='before'?'FAQ':'Questions',exact:true}).click();
if(phase==='after') await page.locator('[data-item="groups.0.items.0"] > .item-head .item-toggle').click();
await capture('questions');
await page.getByRole('navigation',{name:'Content',exact:true}).getByRole('button',{name:'Pages',exact:true}).click();
if(phase==='before') await page.locator('.list button').filter({hasText:'Research'}).click(); else await page.selectOption('#document-picker','research');
await capture('research');
await page.getByRole('navigation',{name:'Content',exact:true}).getByRole('button',{name:'Essays',exact:true}).click(); await capture('essays');
await page.click('#v-live');
if(phase==='before') await page.locator('.list button').filter({hasText:'Landing and Floor'}).click(); else await page.selectOption('#page-picker','');
if(phase==='after') await page.selectOption('#field-picker','hero.lead');
await page.locator('.field[data-field="hero.lead"] input,.field[data-field="hero.lead"] textarea').first().fill('Has an AI ever said to you');
if(phase==='before') await page.locator('.field[data-field="hero.lead"] button').first().click(); else await page.locator('.field[data-field="hero.lead"] .locate').click();
await page.waitForTimeout(2200); await capture('live'); await page.click('#publish'); await capture('publish');
await browser.close(); console.log(`Captured ${phase}: 20 screenshots.`);
