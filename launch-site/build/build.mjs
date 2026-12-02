/* Builds the public site from content/*.json. Same input, same bytes.
   node build.mjs [--out DIR] [--overlay DIR]
   --out      write the built pages somewhere else (a preview); src/ and assets/ are linked into it
   --overlay  read extra or replacement content files from DIR (unpublished drafts, kept out of the repo) */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, symlinkSync, rmSync, rmdirSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { assemble, pages } from '../src/render/assemble.js';

export { assemble, pages };

const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const OUT = arg('--out') ? resolve(arg('--out')) : SITE;
const OVERLAY = arg('--overlay') ? resolve(arg('--overlay')) : null;

/* content files, and the SHA-256 of each as it stands on disk (build.json: how a publish is known to be live) */
export function load(dirs = [join(SITE, 'content'), OVERLAY].filter(Boolean)) {
  const docs = {}, hashes = {};
  for (const dir of dirs) for (const f of readdirSync(dir).sort()) if (f.endsWith('.json')) {
    const raw = readFileSync(join(dir, f));
    docs[f.replace(/\.json$/, '')] = JSON.parse(raw.toString('utf8'));
    hashes[f.replace(/\.json$/, '')] = createHash('sha256').update(raw).digest('hex');
  }
  return { docs, hashes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { docs, hashes } = load();
  const { c, ctx } = assemble(docs);
  const sources = { landing: readFileSync(join(SITE, 'src/landing/index.html'), 'utf8'), main: readFileSync(join(SITE, 'src/landing/js/main.js'), 'utf8'), field: readFileSync(join(SITE, 'src/landing/js/field.js'), 'utf8'), isotype: readFileSync(join(SITE, 'assets/brand/mindgut-isotype-positive.svg'), 'utf8'), hashes };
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
  /* A page that is no longer built is taken away: an unpublished essay, an archived whitepaper version. Only the
     two folders of per-item pages are swept, and only their generated index.html files. */
  for (const dir of ['essays', 'research/whitepaper']) {
    const root = join(OUT, dir); if (!existsSync(root)) continue;
    for (const e of readdirSync(root, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const page = `${dir}/${e.name}/index.html`;
      if (built.has(page) || !existsSync(join(OUT, page))) continue;
      rmSync(join(OUT, page));
      try { rmdirSync(join(root, e.name)); } catch { /* the folder holds something else; it stays */ }
      console.log('  removed ' + page);
    }
  }
  console.log(`Built ${built.size} files into ${OUT}`);
  for (const p of built.keys()) console.log('  ' + p);
}
