/* From content documents to the full set of built files. Pure: the build script, the checks and the Workroom's
   preview all call this, so a draft previews exactly as it will publish. */
import { landingPage, storyScript, storyScreens, storyField, storyWorker, storyWarm } from './landing.js';
import { storyMark } from './mark.js';
import { researchPage, whitepaperPage, essaysPage, essayPage, legalPage, faqPage } from './site.js';

export function assemble(docs) {
  /* an archived essay, question or whitepaper version stays in the Workroom and is left out of every page */
  const kept = (list) => (list || []).filter((x) => !x.archived);
  docs = { ...docs, essays: { ...docs.essays, items: kept(docs.essays.items) }, faq: { ...docs.faq, groups: docs.faq.groups.map((g) => ({ ...g, items: kept(g.items) })) } };
  const whitepapers = kept(Object.keys(docs).filter((k) => k.startsWith('whitepaper-')).map((k) => docs[k])).sort((a, b) => (a.date < b.date ? 1 : -1));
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
  out.set('index.html', landingPage(sources.landing, c, { ...ctx, storyScreens: storyScreens(sources.main), storyMark: !!sources.isotype, storyField: !!sources.field }));
  if (sources.isotype) out.set('story/logo.js', storyMark(sources.isotype));   /* the story's mark, from Antares' isotype */
  out.set('story/main.js', storyScript(sources.main, c, ctx));
  if (sources.field) { out.set('story/field.js', storyField(sources.field)); out.set('story/warm-worker.js', storyWarm(sources.field)); }   /* the WebGL wrapper, made not to hold the main thread */
  out.set('story/logo-worker.js', storyWorker(sources.isotype ? 'logo.js' : '../src/landing/assets/logo.js'));
  out.set('research/index.html', researchPage(c, at('research/', 1)));
  for (const wp of c.whitepapers) out.set(`research/whitepaper/${wp.version}/index.html`, whitepaperPage(wp, c, at(`research/whitepaper/${wp.version}/`, 3)));
  out.set('essays/index.html', essaysPage(c, at('essays/', 1)));
  for (const e of c.essays.items) if (e.status === 'published') out.set(`essays/${e.slug}/index.html`, essayPage(e, c, at(`essays/${e.slug}/`, 2)));
  for (const l of c.legal) out.set(`${l.slug}/index.html`, legalPage(l, c, at(`${l.slug}/`, 1)));
  out.set('faq/index.html', faqPage(c, at('faq/', 1)));
  if (sources.hashes) out.set('build.json', JSON.stringify({ documents: sources.hashes }, null, 1) + '\n');
  return out;
}
