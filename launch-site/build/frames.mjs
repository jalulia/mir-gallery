/* Every text moment of the story, at 1440 / 820 / 390: a screenshot and the lines as they break.
   node frames.mjs --base http://localhost:4174 --out <folder>
   node frames.mjs --compare <before folder> <after folder> [--sheet <file.png>]
   The moments are the ones the Workroom lists (LANDING_FIELDS[].at, src/render/landing.js), plus the last frame.
   For each, the visible lines of the story's type are recorded word by word (lines.json). --compare lists every
   line whose words moved, and --sheet writes a contact sheet: before on the left, after on the right, one row per
   moment, the three widths across. */
import { chromium } from 'playwright-core';
import { mkdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { LANDING_FIELDS } from '../src/render/landing.js';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const CHROME = process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => existsSync(p));
const SIZES = [[1440, 900], [820, 1180], [390, 844]];
const MOMENTS = [...new Set([...LANDING_FIELDS.filter((f) => f.at).map((f) => f.at), 'space:1'])];
const slug = (s) => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');

/* runs in the page: the visible lines of the story's type. Line breaks come from layout, before any transform, so
   the copy's transforms and animations are switched off while it is read (and back on after); each block's words are
   then grouped into lines by their tops. */
const LINES = () => {
  /* what is on screen is judged as the reader sees it, transforms on: a word whose box shows in the window */
  const vis = (el) => { for (let n = el; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false; } return true; };
  const shown = new Set();
  for (const root of document.querySelectorAll('.t-copy')) {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (!n.nodeValue.trim() || !vis(n.parentElement)) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      if ([...r.getClientRects()].some((b) => b.width > 1 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth)) shown.add(n);
    }
  }
  const off = document.createElement('style');
  off.textContent = '.t-copy, .t-copy * { transform: none !important; translate: none !important; rotate: none !important; scale: none !important; animation: none !important; transition: none !important; }';
  document.head.appendChild(off);
  const blocks = new Map();
  for (const root of document.querySelectorAll('.t-copy')) {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (!shown.has(n)) continue;
      const block = n.parentElement.closest('h1, h2, h3, p, li, .say, .pl') || n.parentElement;
      const re = /\S+/g; let m;
      while ((m = re.exec(n.nodeValue))) {
        const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        for (const b of r.getClientRects()) {
          if (!b.width) continue;
          if (!blocks.has(block)) blocks.set(block, []);
          blocks.get(block).push({ t: b.top, h: b.height, l: b.left, r: b.right, w: m[0] });
          break;
        }
      }
    }
  }
  off.remove();
  const out = [];
  for (const [el, ws] of blocks) {
    let line = null;
    for (const w of ws) {
      if (!line || Math.abs(w.t - line.t) > w.h * 0.45) { line = { t: w.t, l: w.l, r: w.r, words: [] }; out.push({ block: (el.className && String(el.className).split(' ')[0]) || el.tagName, top: Math.round(w.t), line }); }
      line.words.push(w.w); line.l = Math.min(line.l, w.l); line.r = Math.max(line.r, w.r);
    }
  }
  return out.map((x) => ({ block: x.block, top: x.top, left: Math.round(x.line.l), right: Math.round(x.line.r), text: x.line.words.join(' ') })).sort((a, b) => a.top - b.top);
};

if (process.argv.includes('--compare')) {
  const i = process.argv.indexOf('--compare'), A = resolve(process.argv[i + 1]), B = resolve(process.argv[i + 2]);
  const a = JSON.parse(readFileSync(join(A, 'lines.json'))), b = JSON.parse(readFileSync(join(B, 'lines.json')));
  let moved = 0;
  for (const key of Object.keys(a)) {
    const la = (a[key] || []).map((x) => x.text), lb = (b[key] || []).map((x) => x.text);
    const gone = la.filter((t) => !lb.includes(t)), added = lb.filter((t) => !la.includes(t));
    if (gone.length || added.length) { moved++; console.log(`MOVED ${key}\n   was: ${gone.join(' ‖ ')}\n   now: ${added.join(' ‖ ')}`); }
  }
  console.log(`\nframes: ${moved} of ${Object.keys(a).length} moments break differently`);
  const SHEET = arg('--sheet', '');
  if (SHEET) {
    const browser = await chromium.launch({ executablePath: CHROME });
    const page = await (await browser.newContext({ viewport: { width: 4200, height: 800 }, deviceScaleFactor: 1 })).newPage();
    const img = (dir, f) => existsSync(join(dir, f)) ? pathToFileURL(join(dir, f)).href : '';
    const rows = MOMENTS.map((m) => `<tr><th>${m}</th>${SIZES.map(([w]) => { const f = `${w}-${slug(m)}.png`; const k = `${w} ${m}`; const la = (a[k] || []).map((x) => x.text), lb = (b[k] || []).map((x) => x.text), same = la.every((t) => lb.includes(t)) && lb.every((t) => la.includes(t)); return `<td><div class="pair${same ? '' : ' moved'}"><img src="${img(A, f)}"><img src="${img(B, f)}"></div></td>`; }).join('')}</tr>`).join('');
    const html = (`<style>body{margin:0;background:#1a1a1a;color:#eee;font:600 13px/1.3 Montserrat,Arial,sans-serif}table{border-collapse:collapse}th{padding:8px 12px;text-align:left;vertical-align:top;white-space:nowrap;letter-spacing:.06em}td{padding:6px;vertical-align:top}.pair{display:flex;gap:3px;outline:2px solid transparent}.pair.moved{outline-color:#ff8a7a}.pair img{display:block;height:300px;width:auto}thead th{font-size:12px;color:#aaa}</style><table><thead><tr><th></th>${SIZES.map(([w]) => `<th>${w}: before | after</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`);
    const file = resolve(SHEET).replace(/\.png$/, '.html'); writeFileSync(file, html);
    await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
    await page.waitForTimeout(500);
    await page.screenshot({ path: resolve(SHEET), fullPage: true });
    await browser.close();
    console.log(`sheet: ${resolve(SHEET)} (a red outline marks a moment whose lines moved)`);
  }
  process.exit(0);
}

const BASE = arg('--base', 'http://localhost:4174').replace(/\/$/, ''), OUT = resolve(arg('--out', '.shots/frames'));
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });
const lines = {};
for (const [w, h] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 30000 });
  for (const m of MOMENTS) {
    await page.evaluate((s) => { const LI = window.LI; LI.jump(LI.at(s)); LI.set({ intro: 1, time: 4, hold: true, mx: 0, my: 0, flow: 0, settle: true }); }, m);
    await page.waitForTimeout(m.startsWith('space') ? 6000 : 1500);
    await page.evaluate(() => window.LI.set({ settle: true }));
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(OUT, `${w}-${slug(m)}.png`) });
    lines[`${w} ${m}`] = await page.evaluate(LINES);
  }
  await ctx.close();
}
await browser.close();
writeFileSync(join(OUT, 'lines.json'), JSON.stringify(lines, null, 1));
console.log(`frames: ${MOMENTS.length} moments x ${SIZES.length} widths in ${OUT}`);
