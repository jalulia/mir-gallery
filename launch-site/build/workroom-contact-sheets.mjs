/* Compose review sheets using the repository's Playwright. Source captures stay beside the sheets. */
import { chromium } from 'playwright-core';
import { existsSync, writeFileSync } from 'node:fs';
const dir=new URL('../workroom/proof/',import.meta.url).pathname;
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome'].find(existsSync)});
const states=[['questions','Questions · one expanded'],['research','Research'],['essays','Essays list'],['live','Live page · layout-sensitive field'],['publish','Publish review']];
for(const width of [1440,1100,820,390]){
  const tile=width===390?390:680;
  const html=`<!doctype html><meta charset="utf-8"><title>Workroom — ${width}px</title><style>*{box-sizing:border-box}body{margin:0;padding:24px;background:#fbfbf7;color:#0b0b0b;font:14px system-ui}h1{font-size:24px;margin:0 0 8px}p{margin:0 0 24px;color:#555}.labels,.pair{display:grid;grid-template-columns:repeat(2,${tile}px);gap:16px}.labels{font-weight:600;margin:0 0 12px}section{margin-bottom:24px}h2{font-size:16px;margin:16px 0 10px}img{width:${tile}px;height:auto;border:1px solid #ddd;display:block}</style><h1>Workroom · ${width}px</h1><p>Before / after · local device mode · no live publishing</p><div class="labels"><div>Before</div><div>After</div></div>${states.map(([id,title])=>`<section><h2>${title}</h2><div class="pair"><img src="before/${id}-${width}.png"><img src="after/${id}-${width}.png"></div></section>`).join('')}`;
  writeFileSync(dir+`contact-${width}.html`,html);const page=await browser.newPage({viewport:{width:tile*2+64,height:900}});await page.goto('file://'+dir+`contact-${width}.html`);await page.screenshot({path:dir+`contact-${width}.png`,fullPage:true});await page.close();
}
await browser.close();console.log('Created four before/after contact sheets.');
