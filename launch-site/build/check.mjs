/* Checks on the content and the built site. Exit 1 on any FAIL.
   node check.mjs            everything that must hold on every commit
   node check.mjs --launch   also the launch blockers (staging marks, indexing, the waitlist endpoint) */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { resolve, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { SCHEMAS, validate } from './schemas.mjs';
import { assemble, pages, load } from './build.mjs';

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LAUNCH = process.argv.includes('--launch');
const out = [];
const say = (level, rule, msg) => out.push([level, rule, msg]);
const read = (p) => readFileSync(join(SITE, p), 'utf8');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

function walk(dir, skip = []) {
  const files = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (skip.includes(e.name) || e.name === '.DS_Store') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) files.push(...walk(p, skip)); else files.push(p);
  }
  return files;
}

/* 1 · content matches its schema */
const docs = {};
for (const f of readdirSync(join(SITE, 'content')).sort()) {
  if (!f.endsWith('.json')) continue;
  const name = f.replace(/\.json$/, '');
  try { docs[name] = JSON.parse(read('content/' + f)); } catch (e) { say('FAIL', 'schema', `${f}: not valid JSON (${e.message})`); continue; }
  const schema = SCHEMAS[name] || (name.startsWith('legal-') ? SCHEMAS.legal : name.startsWith('whitepaper-') ? SCHEMAS.whitepaper : null);
  if (!schema) { if (!['sheets', 'media', 'downloads'].includes(name)) say('WARN', 'schema', `${f}: no schema`); continue; }
  for (const e of validate(docs[name], schema)) say('FAIL', 'schema', `${f} ${e}`);
}

/* 2 · the build runs, is reproducible, and the committed pages are current */
let built = null, used = null;
try {
  const sources = { landing: read('src/landing/index.html'), main: read('src/landing/js/main.js'), field: read('src/landing/js/field.js'), isotype: read('assets/brand/mindgut-isotype-positive.svg'), hashes: load([join(SITE, 'content')]).hashes };
  const run = () => { const { c, ctx } = assemble(docs); ctx.used = new Set(); return { map: pages(c, ctx, sources), used: ctx.used }; };
  const a = run(), b = run();
  built = a.map; used = a.used;
  for (const [p, html] of a.map) if (b.map.get(p) !== html) say('FAIL', 'reproducible', `${p}: two builds of the same input differ`);
  for (const [p, html] of a.map) {
    if (!existsSync(join(SITE, p))) say('FAIL', 'stale', `${p}: not built yet (run node build.mjs)`);
    else if (read(p) !== html) say('FAIL', 'stale', `${p}: differs from a fresh build (run node build.mjs)`);
  }
} catch (e) { say('FAIL', 'build', e.message); }

/* 3 · the landing source is still the copy that was handed over */
const manifestFile = join(SITE, 'build/landing-source.sha256.json');
if (existsSync(manifestFile)) {
  const m = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const now = walk(join(SITE, 'src/landing'));
  for (const [p, h] of Object.entries(m.files)) { const f = join(SITE, 'src/landing', p); if (!existsSync(f)) say('FAIL', 'landing-source', `${p}: missing`); else if (sha(readFileSync(f)) !== h) say('FAIL', 'landing-source', `${p}: changed since it was copied in`); }
  for (const f of now) if (!(relative(join(SITE, 'src/landing'), f) in m.files)) say('FAIL', 'landing-source', `${relative(SITE, f)}: not part of the source copy`);
} else say('WARN', 'landing-source', 'no manifest (build/landing-source.sha256.json)');

if (built) {
  const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
  const figs = docs.figures.figures;
  const verified = figs.filter((f) => f.status === 'verified').map((f) => f.display);
  /* ownership statements, not results: approved by Julia 2026-12-02 */
  const locked = [...docs.settings.data_trust.points, 'You own 100% of your prompts', 'You retain 100% ownership of all inputs'];
  for (const [p, html] of built) {
    if (!p.endsWith('.html')) continue;
    /* 4 · every number that reads as a result traces to a verified figure */
    let t = text(html);
    for (const l of locked) t = t.split(l).join(' ');
    for (const m of t.matchAll(/~?\$?\d[\d,.]*(?:–\d[\d,.]*)?\s?(?:%|×)|~\d[\d.]*\s?(?:s|ms)\b/g)) {
      const tok = m[0].trim().replace(/\s+(?=[%×])/, '');   /* a figure and its sign may be set in separate spans */
      if (!verified.some((d) => d.includes(tok) || tok.includes(d))) say('FAIL', 'figures', `${p}: "${tok}" is not a verified figure in the registry`);
    }
    /* 5 · links: same tab, and every local target exists */
    if (/\starget\s*=/.test(html)) say('FAIL', 'links', `${p}: a link sets target; every link opens in the same tab`);
    const base = dirname(join(SITE, p));
    for (const m of html.matchAll(/\s(?:href|src)="([^"#?]+)[^"]*"/g)) {
      const h = m[1];
      if (/^(https?:|mailto:|data:)/.test(h)) continue;
      const target = resolve(base, h);
      const ok = existsSync(target) && (statSync(target).isFile() || existsSync(join(target, 'index.html')));
      const willBuild = built.has(relative(SITE, target)) || built.has(join(relative(SITE, target), 'index.html'));
      if (!ok && !willBuild) say('FAIL', 'links', `${p}: ${h} points at nothing`);
    }
    for (const m of html.matchAll(/\ssrcset="([^"]+)"/g)) for (const part of m[1].split(',')) { const h = part.trim().split(/\s+/)[0]; if (!existsSync(resolve(base, h))) say('FAIL', 'links', `${p}: ${h} (srcset) points at nothing`); }
    /* 6 · the page never sits behind the gallery's reading gate, and stays out of search until told otherwise */
    if (html.includes('id="protected-content"')) say('FAIL', 'plaintext', `${p}: is encrypted`);
    if (!docs.settings.indexing && !html.includes('<meta name="robots" content="noindex">')) say('FAIL', 'noindex', `${p}: no noindex while indexing is off`);
    /* 7 · weight: HTML, CSS and script, gzipped, without fonts and images */
    let weight = gzipSync(html).length;
    const seen = new Set();
    const add = (h) => { const f = resolve(base, h.split(/[?#]/)[0]); if (seen.has(f) || !existsSync(f)) return; seen.add(f); const body = built.get(relative(SITE, f)) ?? readFileSync(f); weight += gzipSync(body).length; if (f.endsWith('.css')) for (const i of String(body).matchAll(/@import url\("([^"]+)"\)/g)) { const g = resolve(dirname(f), i[1]); if (!seen.has(g) && existsSync(g)) { seen.add(g); weight += gzipSync(readFileSync(g)).length; } } };
    for (const m of html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)) add(m[1]);
    for (const m of html.matchAll(/<script src="([^"]+)"/g)) add(m[1]);
    const kb = (weight / 1024).toFixed(1);
    if (weight > 120 * 1024) say(p === 'index.html' ? 'WARN' : 'FAIL', 'weight', `${p}: ${kb} KB gzip of HTML, CSS and script (budget 120 KB)${p === 'index.html' ? '; the story’s own scripts, moved in unchanged' : ''}`);
    else say('NOTE', 'weight', `${p}: ${kb} KB gzip`);
    /* launch blockers */
    if (html.includes('assets/brand/staging-r/')) say(LAUNCH ? 'FAIL' : 'NOTE', 'registered-mark', `${p}: uses a staging mark that carries ®; swap in the ™ files before launch`);
  }
  say('NOTE', 'figures', `figures rendered: ${[...used].sort().join(', ')}`);
}

/* 8 · nothing under launch-site is encrypted, and the gallery's tool walks around it */
for (const f of walk(SITE, ['node_modules', '.preview', '.shots'])) if (f.endsWith('.html') && readFileSync(f, 'utf8').includes('id="protected-content"')) say('FAIL', 'plaintext', `${relative(SITE, f)}: contains id="protected-content"`);
const protect = resolve(SITE, '../tools/protect.mjs');
if (existsSync(protect) && !readFileSync(protect, 'utf8').includes("entry.name==='launch-site'")) say('FAIL', 'plaintext', 'tools/protect.mjs does not skip launch-site');

/* 9 · color rules that a script can hold */
for (const f of readdirSync(resolve(SITE, 'src/styles')).filter((n) => n.endsWith('.css')).map((n) => 'src/styles/' + n)) {
  const css = read(f);
  /* no italics anywhere on the site's own sheets */
  if (/font-style:\s*(italic|oblique)|font:\s*(italic|oblique)\b/.test(css.replace(/\/\*[\s\S]*?\*\//g, ''))) say('FAIL', 'type', `${f}: sets italic type`);
  const cream = (css.match(/#F4F0E6/gi) || []).length;
  if (cream) say('WARN', 'cream', `${f}: ${cream} use(s) of cream; each needs a reason in the receipt`);
  for (const banned of ['#ECEEEC', '#D0EC60', '#126B3D']) if (css.toUpperCase().includes(banned)) say('FAIL', 'color', `${f}: ${banned} is retired`);
  if (/font-weight:\s*(700|800|900)|font:\s*(700|800|900)/.test(css)) say('FAIL', 'type', `${f}: a weight above 600`);
}

if (LAUNCH) {
  if (!docs.settings.waitlist.open || !docs.settings.waitlist.endpoint) say('FAIL', 'launch', 'the waitlist has no endpoint or is closed');
  if (!docs.settings.kit.public) say('FAIL', 'launch', 'the verification repo is not marked public');
  if (!docs.landing.floor.glimpse) say('FAIL', 'launch', 'the Floor has no workspace still');
  if (!docs.settings.social_image) say('FAIL', 'launch', 'no share card is set');
  if (docs.landing.frames.status !== 'confirmed') say('WARN', 'launch', 'the frame map is unconfirmed');
}

const order = { FAIL: 0, WARN: 1, NOTE: 2 };
out.sort((a, b) => order[a[0]] - order[b[0]]);
for (const [l, r, m] of out) console.log(`${l.padEnd(4)} ${r.padEnd(16)} ${m}`);
const n = (l) => out.filter((x) => x[0] === l).length;
console.log(`\ncheck${LAUNCH ? ' --launch' : ''}: ${n('FAIL')} FAIL, ${n('WARN')} WARN, ${n('NOTE')} NOTE`);
process.exit(n('FAIL') ? 1 : 0);
