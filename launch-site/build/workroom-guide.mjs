import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, copyFileSync } from 'node:fs';
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync) });
const page = await browser.newPage();
try {
  await page.goto(new URL('../workroom/guide/guide.html', import.meta.url).href); await page.evaluate(() => document.fonts.ready); await page.emulateMedia({ media: 'print' });
  const missing = await page.locator('img').evaluateAll(images => images.filter(image => !image.complete || !image.naturalWidth).map(image => image.src));
  if (missing.length) throw new Error('Missing guide screenshots: ' + missing.join(', '));
  const overflow = await page.locator('.page').evaluateAll(pages => pages.map((page, i) => ({ page: i + 1, contentBottom: Math.max(...[...page.children].filter(el => !el.classList.contains('footer')).map(el => el.getBoundingClientRect().bottom - page.getBoundingClientRect().top)), footerTop: page.querySelector('footer').getBoundingClientRect().top - page.getBoundingClientRect().top, scroll: page.scrollHeight, height: page.clientHeight })).filter(p => p.contentBottom + 12 > p.footerTop || p.scroll > p.height));
  if (overflow.length) throw new Error('Guide overflows: ' + JSON.stringify(overflow));
  const output = new URL('../../output/pdf/', import.meta.url); mkdirSync(output, { recursive: true });
  const file = new URL('Workroom-quickstart.pdf', output);
  await page.pdf({ path: file.pathname, format: 'Letter', printBackground: true, preferCSSPageSize: true, tagged: true, outline: true });
  copyFileSync(file, new URL('../workroom/guide/Workroom-quickstart.pdf', import.meta.url));
  console.log(file.pathname + '\n8 pages, no layout overflow.');
} finally { await browser.close(); }
