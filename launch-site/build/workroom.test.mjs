/* Workroom regressions through /workroom/?device. Publish is exercised separately with an in-browser stand-in.
   Keeps the original baseline's rendering, validation, persistence, upload/hash, paste, inline edit,
   undo/redo, archive and figure checks, with the redesigned interactions and label/responsive coverage. */
import { chromium } from 'playwright-core';
import AxeBuilder from '@axe-core/playwright';
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { SCHEMAS } from '../src/render/schemas.js';
import { labelFor } from '../workroom/labels.js';
const arg=(n,d)=>process.argv.includes(n)?process.argv[process.argv.indexOf(n)+1]:d;
const BASE=arg('--base','http://127.0.0.1:4174'), SHOTS=arg('--shots','');
if(SHOTS)mkdirSync(SHOTS,{recursive:true});
const chrome=process.env.CHROME_BIN||['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(existsSync);
const browser=await chromium.launch({executablePath:chrome,args:process.platform==='darwin'?['--use-angle=metal']:[]});
const ctx=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'America/New_York'});
const page=await ctx.newPage(),errors=[],results=[];
page.on('pageerror',e=>errors.push(e.stack||String(e)));
await ctx.route('https://**',r=>r.abort()); // no hosted reads or writes
const check=(name,ok,detail='')=>{results.push({name,ok,detail});console.log(`${ok?'PASS':'FAIL'} ${name} ${detail}`);};
const ready=()=>page.waitForFunction(()=>document.querySelector('#page')?.contentDocument?.querySelector('[data-wr-path]') && (!document.querySelector('#page').contentDocument.querySelector('#stage') || document.querySelector('#page').contentDocument.body.classList.contains('ready')),null,{timeout:30000});
const jump=async query=>{await page.keyboard.press('ControlOrMeta+k');await page.getByRole('textbox',{name:'Jump to',exact:true}).fill(query);await page.keyboard.press('Enter');};
const content=async section=>{await page.click('#v-content');if(await page.locator('.nav-toggle').isVisible())await page.locator('.nav-toggle').click();await page.getByRole('navigation',{name:'Content',exact:true}).getByRole('button',{name:section,exact:true}).click();};
const doc=async id=>{await content('Pages');await page.selectOption('#document-picker',id);};
const field=async id=>{await page.selectOption('#field-picker',id);return page.locator(`.field[data-field="${id}"]`).getByRole('textbox').first();};
const close=()=>page.getByRole('button',{name:'Not now',exact:true}).click();
const options=async name=>{await page.getByLabel('Document options',{exact:true}).click();await page.getByRole('button',{name,exact:true}).click();};
try {
  // Labels cover every schema property and shipped content path. Structural id/limits/timing never render.
  const missing=[];
  const schemaWalk=(s,path='')=>{for(const[k,v]of Object.entries(s.properties||{})){const p=path?path+'.'+k:k;if(!labelFor(p))missing.push(p);schemaWalk(v,p);}if(s.items)schemaWalk(s.items,path+'.0');};
  Object.values(SCHEMAS).forEach(s=>schemaWalk(s));
  const walk=(v,path='')=>{if(path.startsWith('limits')||path.startsWith('frames'))return;if(Array.isArray(v))return v.forEach(x=>walk(x,path+'.0'));if(v&&typeof v==='object')for(const[k,x]of Object.entries(v)){const p=path?path+'.'+k:k;if(!labelFor(p))missing.push(p);walk(x,p);}};
  for(const f of readdirSync(new URL('../content/',import.meta.url)).filter(f=>f.endsWith('.json')))walk(JSON.parse(readFileSync(new URL('../content/'+f,import.meta.url))));
  check('label coverage',missing.length===0,[...new Set(missing)].join(', '));
  await page.goto(BASE+'/workroom/?device');
  check('gate',await page.getByRole('button').count()===1&&await page.locator('meta[name=robots]').getAttribute('content')==='noindex,nofollow');
  await page.getByRole('button',{name:'Open on this device'}).click();await ready();
  check('clean state',await page.locator('#publish').isDisabled()&&/Live\. Visitors see/.test(await page.locator('#strip').innerText()));
  check('selected section',await page.locator('.field').count()===2&&!/Tier A|Tier B|Looked at all three/.test(await page.locator('#insp').innerText()));
  await page.selectOption('#field-picker','floor.statement');await page.locator('.field[data-field="floor.statement"]').getByRole('textbox').nth(0).fill('A workspace where your AI remembers you.'); /* the Floor's headline */
  await(await field('hero.lead')).fill('Has an AI ever said to you');
  await page.waitForTimeout(1000);await ready();
  const rendered=await page.locator('#page').evaluate(f=>({statement:f.contentDocument.querySelector('.floor .statement').textContent,read:f.contentDocument.querySelector('#hero .lead').textContent,stage:f.contentDocument.querySelector('.hero-lead span').textContent}));
  check('A-07 draft rendering',rendered.statement==='A workspace where your AI remembers you.'&&rendered.read===rendered.stage&&rendered.read==='Has an AI ever said to you');
  check('publish count',await page.locator('#publish').innerText()==='Publish 1 page');
  check('Tier B tooltip',/blocked.*check 3 widths/i.test(await page.locator('#publish').getAttribute('title')));
  await page.click('#publish');
  check('publish gate',await page.locator('dialog .diff').count()===2&&await page.locator('dialog .publish').isDisabled()&&/check 3 widths/.test(await page.locator('dialog').innerText()));
  await close();
  for(const width of [1440,820,390]) {await page.getByRole('group',{name:'Preview width'}).getByRole('button',{name:String(width),exact:true}).click();await ready();await page.waitForTimeout(350);}
  await page.waitForFunction(()=>document.querySelector('[data-check="hero.lead"]')?.textContent==='Checked');
  check('automatic widths',await page.locator('[data-check="hero.lead"]').innerText()==='Checked');
  await page.click('#publish');check('device publish remains off',!/check 3 widths/.test(await page.locator('dialog').innerText())&&/Publish is off/.test(await page.locator('dialog').innerText()));await close();
  await(await field('hero.lead')).fill('Have you heard an AI say');
  check('checks reset after edit',await page.locator('[data-check="hero.lead"]').innerText()==='Check 3 widths');
  await page.click('#undo');check('checks reset after undo',await page.locator('[data-check="hero.lead"]').innerText()==='Check 3 widths');
  await page.click('#redo');check('undo / redo',await page.locator('.field[data-field="hero.lead"] textarea').inputValue()==='Have you heard an AI say');
  // Raw JSON remains owner-only and invalid figures still stop publishing.
  await doc('research');await options('Raw JSON');const raw=page.getByRole('textbox',{name:'Raw JSON',exact:true});
  await raw.fill((await raw.inputValue()).replace('{{lme_s.qa}}','{{lme_s.made_up}}'));await raw.dispatchEvent('change');await page.click('#publish');
  check('A-09 unknown figure',/lme_s.made_up.*not in the registry/.test(await page.locator('dialog').innerText()));await close();
  page.once('dialog',d=>d.accept());await options('Discard changes');
  // Repeated rows: keyboard, drag, archive/restore, duplicate/delete, and adding an answer.
  await content('Questions');
  const row=path=>page.locator(`[data-item="${path}"]`),first=row('groups.0.items.0');
  const original=await first.locator('.item-toggle').first().innerText();
  await first.locator('.drag-handle').focus();await page.keyboard.press('ControlOrMeta+ArrowDown');
  check('keyboard reorder',await row('groups.0.items.1').locator('.item-toggle').first().innerText()===original);
  await row('groups.0.items.1').locator('.drag-handle').dragTo(row('groups.0.items.0').locator('.item-toggle').first());
  check('drag reorder',await first.locator('.item-toggle').first().innerText()===original,await page.locator('[data-item^="groups.0.items."] .item-toggle').allInnerTexts());
  await first.locator('.item-toggle').first().click();await first.getByRole('switch',{name:'Shown on site'}).uncheck();
  check('archive',await first.locator('.status-tag').first().innerText()==='Archived');
  await first.getByRole('switch',{name:'Shown on site'}).check();
  check('restore',await first.locator('.status-tag').first().innerText()==='Live');
  const nQ=await page.locator('[data-item^="groups.0.items."]').count();   /* however many questions the group holds */
  await first.locator('summary').first().click();await first.getByRole('button',{name:'Duplicate',exact:true}).click();
  const beforeDelete=await page.locator('[data-item^="groups.0.items."]').count();
  await row('groups.0.items.1').locator('summary').first().click();page.once('dialog',d=>d.accept());await row('groups.0.items.1').getByRole('button',{name:'Delete',exact:true}).click();
  check('duplicate and delete',beforeDelete===nQ+1&&await page.locator('[data-item^="groups.0.items."]').count()===nQ);
  await page.click('#add-question');const added=row(`groups.0.items.${nQ}`);await added.getByRole('textbox',{name:'Question',exact:true}).fill('Can I keep my work?');await added.getByRole('textbox',{name:'Answer',exact:true}).fill('Your work stays yours. You can take it with you.');
  await page.waitForTimeout(1700);const kept=await page.evaluate(()=>JSON.parse(localStorage.getItem('mg-workroom:faq')).draft);
  check('new question',kept.groups[0].items[nQ].answer[0].text==='Your work stays yours. You can take it with you.'&&kept.groups[0].items[nQ].slug.length>0);
  await added.getByRole('textbox',{name:'Answer',exact:true}).click();await page.keyboard.press('ControlOrMeta+a');await page.keyboard.press('ControlOrMeta+b');
  await page.waitForTimeout(1700);check('bold answer',await page.evaluate(()=>JSON.parse(localStorage.getItem('mg-workroom:faq')).draft.groups[0].items.at(-1).answer[0].text.startsWith('**')));
  // No raw visible labels and all inputs programmatically labeled, across every content document.
  const bad=[];
  for(const [section,document]of [['Pages','landing'],['Pages','sheets'],['Pages','research'],['Pages','legal-terms'],['Pages','legal-privacy'],['Questions',null],['Essays',null],['Settings',null]]) {
    await content(section);if(document)await page.selectOption('#document-picker',document);
    bad.push(...await page.locator('[data-label-path]').evaluateAll(nodes=>nodes.flatMap(n=>{const path=n.dataset.labelPath,label=(n.querySelector('.content-label .n')||n).textContent.trim();const key=path.split('.').at(-1);return label===key||label==='Additional content'?[path+': '+label]:[];})));
  }
  check('no raw schema labels',bad.length===0,bad.join(', '));
  await doc('legal-privacy');const blockCount=await page.locator('.blk').count();await page.locator('.block-inserter select').last().selectOption('heading');await page.locator('.blk').last().getByRole('textbox',{name:'Heading',exact:true}).fill('What we collect');
  await options('Open in Live page');await ready();check('body blocks',await page.locator('#page').evaluate(f=>[...f.contentDocument.querySelectorAll('.doc-body h2')].some((h)=>h.textContent==='What we collect')));
  // Paste still produces existing schema blocks; unwanted styling/scripts and italic marks are removed.
  const paste=await page.evaluate(()=>window.WORKROOM_PASTE('<h2>What we collect</h2><p>We read <b>every note</b>, see <a href="https://mindgut.io/privacy/">the policy</a>.</p><ul><li><i>One</i> thing</li></ul><script>window.__pwned=1</script>'));
  check('Google Docs paste',JSON.stringify(paste)===JSON.stringify([{type:'heading',level:2,text:'What we collect'},{type:'paragraph',text:'We read **every note**, see [the policy](https://mindgut.io/privacy/).'},{type:'paragraph',text:'• One thing'}])&&!await page.evaluate(()=>!!window.__pwned));
  // Click to select the inspector; double-click preserves the existing inline typing / Escape behavior.
  await page.selectOption('#page-picker','');await page.getByRole('button',{name:'Fit',exact:true}).click();await field('floor.statement');await page.locator('.field[data-field="floor.statement"] .locate').click();await ready();
  const floor=page.frameLocator('#page').locator('.floor .statement');await floor.click();check('click to edit',await page.locator('.field.sel').getAttribute('data-field')==='floor.statement');
  await floor.dblclick();await page.keyboard.press('ControlOrMeta+a');await page.keyboard.type('A workspace that remembers.');await page.keyboard.press('Enter');
  check('inline typing',(await page.locator('.field[data-field="floor.statement"] textarea').evaluateAll(t=>t.map(x=>x.value).filter(Boolean).join(' ')))==='A workspace that remembers.',(await page.locator('.field[data-field="floor.statement"] textarea').evaluateAll(t=>t.map(x=>x.value).filter(Boolean).join(' '))));
  await floor.dblclick();await page.keyboard.type('zzz');await page.keyboard.press('Escape');check('inline Escape',(await page.locator('.field[data-field="floor.statement"] textarea').evaluateAll(t=>t.map(x=>x.value).filter(Boolean).join(' ')))==='A workspace that remembers.',(await page.locator('.field[data-field="floor.statement"] textarea').evaluateAll(t=>t.map(x=>x.value).filter(Boolean).join(' '))));
  await page.click('#undo');await page.click('#redo');check('inline undo/redo',(await page.locator('.field[data-field="floor.statement"] textarea').evaluateAll(t=>t.map(x=>x.value).filter(Boolean).join(' ')))==='A workspace that remembers.',(await page.locator('.field[data-field="floor.statement"] textarea').evaluateAll(t=>t.map(x=>x.value).filter(Boolean).join(' '))));
  await field('cove.title');await page.locator('.field[data-field="cove.title"] .locate').click();await page.waitForTimeout(500);
  const cove=page.frameLocator('#page').locator('.cove-title h2');await cove.locator('em').dblclick({force:true});await page.keyboard.press(process.platform==='darwin'?'Meta+ArrowDown':'Control+End');await page.keyboard.type('!');await page.keyboard.press('Enter');
  check('two-part inline text',await page.locator('.field[data-field="cove.title"]').getByRole('textbox',{name:'Emphasis',exact:true}).inputValue()==='has no intuition.!');
  // Essay publish/archive/restore uses the unchanged forthcoming/published/archived representation.
  await content('Essays');const essay=page.locator('[data-item="items.0"]');await essay.locator('.item-toggle').first().click();await essay.getByRole('combobox',{name:'Publication status',exact:true}).selectOption('published');
  await options('Open in Live page');await ready();check('essay can be live',await page.locator('#page').evaluate(f=>!!f.contentDocument.querySelector('ol.index .ti-a')));
  await content('Essays');await essay.getByRole('switch',{name:'Shown on site'}).uncheck();await options('Open in Live page');await ready();check('essay archive removes page',await page.locator('#page').evaluate(f=>f.contentDocument.querySelectorAll('ol.index>li').length)===2);
  await content('Essays');await essay.getByRole('switch',{name:'Shown on site'}).check();await essay.getByRole('combobox',{name:'Publication status'}).selectOption('forthcoming');await options('Open in Live page');await ready();check('essay restore and draft',await page.locator('#page').evaluate(f=>f.contentDocument.querySelectorAll('ol.index>li').length)===3);
  const routing=await page.locator('#page').evaluate(f=>({title:f.contentDocument.querySelector('h1')?.dataset.wrPath,nav:[...f.contentDocument.querySelectorAll('.hd-nav a')].find(a=>a.textContent==='Field Notes')?.dataset.wrPath}));
  check('page vs shared navigation fields',routing.title==='essays:title'&&routing.nav?.startsWith('settings:nav.'),JSON.stringify(routing));
  await page.frameLocator('#page').locator('h1').click();check('page click focuses inspector',await page.locator('.field.sel').getAttribute('data-field')==='title');
  await content('Pages');await page.getByRole('button',{name:'+ Add page',exact:true}).click();await page.getByRole('textbox',{name:'Page title',exact:true}).fill('A new essay');await page.getByRole('button',{name:'Create draft',exact:true}).click();check('add essay page',await page.locator('[data-item="items.3"]').getByRole('textbox',{name:'Title',exact:true}).inputValue()==='A new essay');
  // Figures: edits join the publish review, used figures need a replacement before retirement.
  await content('Figures');let figure=page.locator('[data-figure="lme_s.recall"]');await figure.locator('.item-toggle').click();await figure.getByRole('textbox',{name:'Shows as',exact:true}).fill('95.0%');await figure.getByRole('button',{name:'Save figure',exact:true}).click();
  await page.click('#publish');check('figure diff',/94.9%/.test(await page.locator('dialog').innerText())&&/95.0%/.test(await page.locator('dialog').innerText()));await close();
  figure=page.locator('[data-figure="lme_m.qa"]');await figure.locator('summary').first().click();await figure.getByRole('button',{name:'Archive',exact:true}).click();check('figure in-use gate',await page.locator('#fig-retire').isDisabled());await page.selectOption('#fig-replacement','lme_s.qa');await page.click('#fig-retire');check('figure retirement',await figure.locator('.status-tag').innerText()==='Archived');
  // Hashing, image variants, external download links and new whitepaper pages.
  await content('Downloads');const bytes=Buffer.alloc(21*1024*1024,7);await page.setInputFiles('input[type=file]',{name:'large.pdf',mimeType:'application/pdf',buffer:bytes});await page.waitForFunction(()=>document.querySelector('#dl-info')?.dataset.sha);
  const {createHash}=await import('node:crypto');check('A-11 oversized file',await page.locator('#dl-info').getAttribute('data-sha')===createHash('sha256').update(bytes).digest('hex')&&/not uploaded/.test(await page.locator('.msg.warn').innerText()));
  await content('Downloads');await page.getByRole('textbox',{name:'Download title',exact:true}).fill('Whitepaper PDF');await page.getByRole('combobox',{name:'Download source'}).selectOption('link');await page.getByRole('textbox',{name:'Download link',exact:true}).fill('https://drive.google.com/file/d/local-test/view');await page.click('#dl-save');
  check('Drive link draft',await page.locator('[data-resource="downloads:whitepaper-pdf"]').count()===1&&/Publish/.test(await page.locator('#publish').innerText()));
  await content('Whitepaper');await page.getByRole('button',{name:'+ Add page',exact:true}).click();await page.getByRole('textbox',{name:'Page title',exact:true}).fill('The memory whitepaper');await page.getByRole('button',{name:'Create draft',exact:true}).click();await page.getByRole('combobox',{name:'PDF download',exact:true}).selectOption('whitepaper-pdf');
  await options('Open in Live page');await ready();check('new whitepaper with PDF',await page.locator('#page').evaluate(f=>f.contentDocument.querySelector('.dl-a')?.href)==='https://drive.google.com/file/d/local-test/view');
  await content('Whitepaper');await page.getByRole('switch',{name:'Shown on site'}).uncheck();check('whitepaper archived',await page.getByRole('switch',{name:'Shown on site'}).isChecked()===false);await page.getByRole('switch',{name:'Shown on site'}).check();
  const variants=await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=3000;c.height=1500;const b=await new Promise(r=>c.toBlob(r,'image/png'));const out=await window.WORKROOM_FILES.variants(new File([b],'test.png',{type:'image/png'}));const a=await createImageBitmap(out.files[1000]),d=await createImageBitmap(out.files[2000]);return [a.width,a.height,d.width,d.height,out.files[1000].type];});check('image variants',variants.join()==='1000,500,2000,1000,image/webp');
  await page.waitForTimeout(1700);await page.reload();await page.getByRole('button',{name:'Open on this device'}).click();await page.waitForSelector('#publish');await content('Whitepaper');check('drafts survive reload',/The memory whitepaper/.test(await page.locator('.editor').innerText()));
  // Responsive layout, autogrow, labels, contrast, and no italic UI. Exclude the real site inside the iframe.
  await doc('research');
  for(const width of [1440,1100,820,390]) {await page.setViewportSize({width,height:900});await page.waitForTimeout(400);const layout=await page.evaluate(()=>({body:document.documentElement.scrollWidth<=innerWidth,editor:document.querySelector('.editor-col').scrollWidth<=document.querySelector('.editor-col').clientWidth,preview:!!document.querySelector('.content-preview'),italic:[...document.querySelectorAll('#work *,#top *')].some(e=>getComputedStyle(e).fontStyle==='italic')}));check(`layout ${width}`,layout.body&&layout.editor&&!layout.italic&&layout.preview===(width>=1280),JSON.stringify(layout));if(SHOTS)await page.screenshot({path:join(SHOTS,`content-${width}.png`)});}
  await page.setViewportSize({width:1440,height:900});await page.waitForTimeout(300);
  const axe=await new AxeBuilder({page}).include('#top').include('.sidebar').include('.editor').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();check('accessibility',axe.violations.length===0,axe.violations.map(v=>v.id+': '+v.nodes.map(n=>n.target.join()).join(',')).join(' | '));
  check('console',errors.length===0,errors.join(' | '));
} catch(e) {check('uncaught',false,e.stack);await page.screenshot({path:'/tmp/workroom-test-failure.png'});}
await browser.close();
const failed=results.filter(r=>!r.ok);console.log(`\nworkroom: ${failed.length} FAIL, ${results.length-failed.length} PASS`);process.exitCode=failed.length?1:0;
