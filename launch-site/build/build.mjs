/* Builds the public site from content/*.json. Same input, same bytes.
   node build.mjs [--out DIR] [--overlay DIR]
   --out      write the built pages somewhere else (a preview); src/ and assets/ are linked into it
   --overlay  read extra or replacement content files from DIR (unpublished drafts, kept out of the repo) */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, symlinkSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { landingPage, storyScript } from '../src/render/landing.js';
import { researchPage, whitepaperPage, essaysPage, essayPage, legalPage } from '../src/render/site.js';

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const OUT = arg('--out') ? resolve(arg('--out')) : SITE;
const OVERLAY = arg('--overlay') ? resolve(arg('--overlay')) : null;

function load() {
  const docs = {};
  const dirs = [join(SITE, 'content'), OVERLAY].filter(Boolean);
  for (const dir of dirs) for (const f of readdirSync(dir).sort()) if (f.endsWith('.json')) docs[f.replace(/\.json$/, '')] = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  return docs;
}

export function assemble(docs) {
  const whitepapers = Object.keys(docs).filter((k) => k.startsWith('whitepaper-')).map((k) => docs[k]).sort((a, b) => (a.date < b.date ? 1 : -1));
  const downloadsList = (docs.downloads?.items || []).filter((d) => !d.archived);
  const c = {
    landing: docs.landing, sheets: docs.sheets, faq: docs.faq, research: docs.research, essays: docs.essays,
    legal: [docs['legal-terms'], docs['legal-privacy']],
    whitepapers, whitepaper_current: whitepapers.find((w) => w.status === 'current') || null,
    downloads: Object.fromEntries(downloadsList.map((d) => [d.slug, d])),
    downloads_list: downloadsList.filter((d) => d.listed !== false),
  };
  const ctx = {
    settings: docs.settings,
    figures: Object.fromEntries(docs.figures.figures.map((f) => [f.key, f])),
    media: Object.fromEntries((docs.media?.items || []).filter((m) => !m.archived).map((m) => [m.id, m])),
    downloads: c.downloads,
  };
  return { c, ctx };
}

export function pages(c, ctx, sources) {
  const out = new Map();
  const at = (path, depth) => ({ ...ctx, path, root: '../'.repeat(depth) });
  out.set('index.html', landingPage(sources.landing, c, ctx));
  out.set('story/main.js', storyScript(sources.main, c, ctx));
  out.set('research/index.html', researchPage(c, at('research/', 1)));
  for (const wp of c.whitepapers) out.set(`research/whitepaper/${wp.version}/index.html`, whitepaperPage(wp, c, at(`research/whitepaper/${wp.version}/`, 3)));
  out.set('essays/index.html', essaysPage(c, at('essays/', 1)));
  for (const e of c.essays.items) if (e.status === 'published') out.set(`essays/${e.slug}/index.html`, essayPage(e, c, at(`essays/${e.slug}/`, 2)));
  for (const l of c.legal) out.set(`${l.slug}/index.html`, legalPage(l, c, at(`${l.slug}/`, 1)));
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { c, ctx } = assemble(load());
  const sources = { landing: readFileSync(join(SITE, 'src/landing/index.html'), 'utf8'), main: readFileSync(join(SITE, 'src/landing/js/main.js'), 'utf8') };
  const built = pages(c, ctx, sources);
  if (OUT !== SITE) {
    mkdirSync(OUT, { recursive: true });
    for (const d of ['src', 'assets', 'media', 'downloads']) if (!existsSync(join(OUT, d))) symlinkSync(join(SITE, d), join(OUT, d));
  }
  for (const [path, html] of built) {
    const file = join(OUT, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html);
  }
  console.log(`Built ${built.size} files into ${OUT}`);
  for (const p of built.keys()) console.log('  ' + p);
}
