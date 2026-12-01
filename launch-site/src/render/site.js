/* The site's pages: research, whitepaper, Field Notes, essay, legal. Pure: (content, ctx) → HTML string. */
import { esc, href, inline, figure, figureRef, longDate, monthYear, ARROW, BRAND, MARK_ONLY } from './util.js';
import { blocks, block, faqItem, downloadCard, figureTable } from './blocks.js';

/* ---------- the frame every page shares ---------- */

export function head(ctx, { title, description, jsonld, extraCss = [] }) {
  const r = ctx.root || '';
  const s = ctx.settings;
  const canonical = s.canonical_origin ? `\n<link rel="canonical" href="${esc(s.canonical_origin + '/' + ctx.path)}">` : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description || '')}">${s.indexing ? '' : '\n<meta name="robots" content="noindex">'}${canonical}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description || '')}">
<meta property="og:type" content="${ctx.ogType || 'website'}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${r}${BRAND.isotype}" type="image/svg+xml">
<link rel="preload" href="${r}assets/fonts/montserrat-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${r}src/styles/site.css">
<link rel="stylesheet" href="${r}src/styles/footer.css">${extraCss.map((c) => `\n<link rel="stylesheet" href="${r}${c}">`).join('')}
<script>document.documentElement.classList.add('js');</script>${jsonld ? `\n<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : ''}
</head>`;
}

export function navLinks(ctx) {
  const items = ctx.settings.nav.filter((n) => !n.cta);
  return items.map((n) => {
    const here = ctx.path && n.target === ctx.section;
    return `<a href="${esc(href(n.target, ctx))}"${here ? ' aria-current="page"' : ''}>${esc(n.label)}</a>`;
  }).join('');
}

export function header(ctx) {
  const r = ctx.root || '';
  const cta = ctx.settings.nav.find((n) => n.cta);
  return `<a class="skip" href="#main">Skip to content</a>
<header class="hd${ctx.emboss ? ' knob-ink' : ''}">
  ${MARK_ONLY
    ? `<a class="hd-logo is-iso" href="${r || './'}"><img src="${r}${BRAND.isotype}" alt="Mindgut" width="34" height="33"></a>`
    : `<a class="hd-logo" href="${r || './'}"><picture><source media="(max-width: 439px)" srcset="${r}${BRAND.isotype}" width="34" height="33"><img src="${r}${BRAND.lockup}" alt="Mindgut" width="140" height="${Math.round(140 / BRAND.lockupRatio)}"></picture></a>`}
  <nav class="hd-nav" aria-label="Site">${navLinks(ctx)}</nav>
  <div class="hd-right">
    <details class="hd-menu"><summary><span>Menu</span></summary><nav aria-label="Site menu">${navLinks(ctx)}</nav></details>
    <a class="btn sm" href="${esc(href(cta.target, ctx))}" data-ev="nav"><span>${esc(cta.label)}</span><span class="knob">${ARROW}</span></a>
  </div>
</header>`;
}

export function footer(ctx) {
  const r = ctx.root || '';
  const s = ctx.settings;
  return `<footer class="ft" id="footer">
  <div class="ft-field">
    <canvas class="ft-cv" data-seed="${s.footer_field.seed}" role="img" aria-label="A thermal field: the Helix."></canvas>
    <div class="ft-bar" aria-hidden="true"><p class="lab">${esc(s.footer_field.caption)}</p><canvas class="ft-cb"></canvas><div class="ft-ax"><span class="ft-mk"></span></div><div class="ft-tk"><span>0</span><span>.2</span><span>.4</span><span>.6</span><span>.8</span><span>1</span></div></div>
  </div>
  <div class="ft-in">
    ${MARK_ONLY
      ? `<a class="ft-logo is-iso" href="${r || './'}"><img src="${r}${BRAND.isotypeOnBlack}" alt="Mindgut" width="44" height="${Math.round(44 / BRAND.isotypeRatio)}" loading="lazy"></a>`
      : `<a class="ft-logo" href="${r || './'}"><img src="${r}${BRAND.lockupOnBlack}" alt="Mindgut" width="168" height="${Math.round(168 / BRAND.lockupRatio)}" loading="lazy"></a>`}
    <nav class="ft-nav" aria-label="Footer">${s.footer_links.map((l) => `<a href="${esc(href(l.target, ctx))}">${esc(l.label)}</a>`).join('')}<a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a></nav>
    <details class="trust">
      <summary><span>${esc(s.data_trust.label)}</span></summary>
      <ul>${s.data_trust.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
    </details>
    <p class="ft-att">${esc(s.footer_attribution)}</p>
    <p class="ft-legal">${esc(s.footer_legal)}</p>
  </div>
</footer>`;
}

export function scripts(ctx) {
  const r = ctx.root || '';
  const s = ctx.settings;
  const cfg = { waitlist: s.waitlist, analytics: s.analytics.endpoint, path: ctx.path || '' };
  return `<script>window.MG_SITE = ${JSON.stringify(cfg).replace(/</g, '\\u003c')};</script>
<script src="${r}src/js/thermal.js" defer></script>
<script src="${r}src/js/site.js" defer></script>`;
}

function page(ctx, meta, body) {
  return `${head(ctx, meta)}
<body class="${esc(ctx.bodyClass || '')}">
${header(ctx)}
<main id="main">
${body}
</main>
${footer(ctx)}
${scripts(ctx)}
</body>
</html>
`;
}

/* ---------- components ---------- */

export function indexRow(row, ctx) {
  const metric = row.metric
    ? `<span class="row-m"><span class="m-v">${row.metric.figure ? esc(figure(ctx, row.metric.figure).display) : esc(row.metric.text)}</span><span class="lab">${esc(row.metric.unit)}</span></span>`
    : '<span class="row-m"></span>';
  const inner = `<span class="row-n lab" aria-hidden="true">${esc(row.index)}</span><span class="row-t">${esc(row.title)}</span><span class="row-d">${esc(row.summary || '')}</span>${metric}`;
  if (!row.href) return `<li><div class="row is-off">${inner}<span class="row-chip lab">${esc(row.chip || '')}</span></div></li>`;
  return `<li><a class="row" href="${esc(href(row.href, ctx))}">${inner}<span class="row-go">${ARROW}</span></a></li>`;
}

export function emboss(ctx, which, alt) {
  const r = ctx.root || '';
  return `<div class="emboss"><img src="${r}assets/brand/emboss/${which}-wide.jpg" alt="${esc(alt)}" width="2200" height="1237" fetchpriority="high"></div>`;
}

function supersededBanner(wp, current, ctx) {
  return `<p class="banner" role="note">This is version ${esc(wp.version)}. It was superseded by <a href="${esc((ctx.root || '') + 'research/whitepaper/' + current.version + '/')}">version ${esc(current.version)}</a>.</p>`;
}

function citeThis(wp) {
  const year = wp.date.slice(0, 4);
  const authors = wp.authors.join(', ');
  const apa = `${authors}. (${year}). ${wp.title} (Version ${wp.version}).`;
  const key = 'mindgut' + year + 'mir';
  const bib = `@techreport{${key},\n  title = {${wp.title}},\n  author = {${wp.authors.join(' and ')}},\n  year = {${year}},\n  note = {Version ${wp.version}}\n}`;
  return `<details class="cite-this"><summary><span>Cite this</span></summary>
  <p class="lab">APA</p><div class="cmd"><pre><code>${esc(apa)}</code></pre><button type="button" class="copy" data-copy="${esc(apa)}" hidden>Copy</button></div>
  <p class="lab">BibTeX</p><div class="cmd"><pre><code>${esc(bib)}</code></pre><button type="button" class="copy" data-copy="${esc(bib)}" hidden>Copy</button></div>
</details>`;
}

/* ---------- pages ---------- */

export function researchPage(c, ctx) {
  ctx = { ...ctx, section: 'research/', emboss: true, bodyClass: 'p-research' };
  const wp = c.whitepaper_current;
  const faq = (c.faq.groups.find((g) => g.id === 'benchmark') || { items: [] }).items;
  const dls = c.downloads_list || [];
  const kit = ctx.settings.kit;
  const parts = [];
  parts.push(`<section class="sec" aria-labelledby="h-receipt">
  <h2 class="sec-h" id="h-receipt">${esc(c.research.receipt.title)}</h2>
  ${figureTable(c.research.receipt, ctx)}
</section>`);
  if (wp) parts.push(`<section class="sec" aria-labelledby="h-wp">
  <h2 class="sec-h" id="h-wp">${esc(c.research.sections.whitepaper)}</h2>
  <ul class="rows">${indexRow({ index: `v${wp.version}`, title: wp.title, summary: longDate(wp.date), href: `research/whitepaper/${wp.version}/` }, ctx)}</ul>
</section>`);
  if (dls.length) parts.push(`<section class="sec" aria-labelledby="h-dl">
  <h2 class="sec-h" id="h-dl">${esc(c.research.sections.downloads)}</h2>
  <div class="dls">${dls.map((d) => downloadCard(d, ctx)).join('\n')}</div>
</section>`);
  if (kit && kit.public) parts.push(`<section class="sec" aria-labelledby="h-kit">
  <h2 class="sec-h" id="h-kit">${esc(c.research.sections.kit)}</h2>
  <ul class="rows">${indexRow({ index: 'GitHub', title: kit.label, summary: '', href: kit.href }, ctx)}</ul>
</section>`);
  if (faq.length) parts.push(`<section class="sec" aria-labelledby="h-faq">
  <h2 class="sec-h" id="h-faq">${esc(c.research.sections.faq)}</h2>
  ${faq.map((q) => faqItem(q, ctx)).join('\n')}
</section>`);
  const jsonld = faq.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer.map((b) => b.text || '').join(' ') } })) } : null;
  return page(ctx, { title: c.research.seo.title, description: c.research.seo.description, jsonld }, `${emboss(ctx, 'mir-face', 'Mir · Face, embossed on green paper.')}
<div class="wrap">
  <h1 class="h1">${esc(c.research.title)}</h1>
  <div class="lead">${blocks(c.research.lead, ctx)}</div>
  ${parts.join('\n')}
</div>`);
}

export function whitepaperPage(wp, c, ctx) {
  ctx = { ...ctx, section: 'research/', bodyClass: 'p-reader', ogType: 'article', toc: [] };
  const body = blocks(wp.body, ctx);
  const current = c.whitepaper_current;
  const toc = ctx.toc.filter((t) => t.level === 2);
  const tocHtml = toc.map((t) => `<li><a href="#${esc(t.id)}">${esc(t.text)}</a></li>`).join('');
  const older = (c.whitepapers || []).filter((v) => v.version !== wp.version);
  const pdf = wp.pdf ? c.downloads?.[wp.pdf] : null;
  const kit = ctx.settings.kit;
  const jsonld = { '@context': 'https://schema.org', '@type': 'ScholarlyArticle', headline: wp.title, datePublished: wp.date, version: wp.version, author: wp.authors.map((a) => ({ '@type': 'Organization', name: a })) };
  return page(ctx, { title: `${wp.title} · Mindgut`, description: (wp.abstract?.[0]?.text || '').replace(/\{\{[^}]+\}\}/g, '').slice(0, 155), jsonld }, `<div class="wrap reader">
  ${wp.status === 'superseded' && current ? supersededBanner(wp, current, ctx) : ''}
  <p class="chip-row"><span class="chip">v${esc(wp.version)} · ${esc(monthYear(wp.date))}</span></p>
  <h1 class="h1 rd-h">${esc(wp.title)}</h1>
  <p class="rd-by">${esc(wp.authors.join(', '))}</p>
  <div class="lead">${blocks(wp.abstract, ctx)}</div>
  <div class="rd-act">
    ${pdf ? downloadCard(pdf, ctx) : ''}
    ${kit && kit.public ? `<a class="btn line" href="${esc(kit.href)}"><span>${esc(kit.label)}</span><span class="knob">${ARROW}</span></a>` : ''}
    ${citeThis(wp)}
  </div>
  <div class="rd-grid">
    <nav class="rd-rail" aria-label="Contents"><details open><summary><span class="lab">Contents</span></summary><ol>${tocHtml}</ol></details></nav>
    <article class="prose">
${body}
    </article>
  </div>
  ${older.length ? `<section class="sec" aria-labelledby="h-older"><h2 class="sec-h" id="h-older">All versions</h2><ul class="rows">${older.map((v) => indexRow({ index: `v${v.version}`, title: v.title, summary: longDate(v.date), href: `research/whitepaper/${v.version}/` }, ctx)).join('')}</ul></section>` : ''}
</div>`);
}

export function essaysPage(c, ctx) {
  ctx = { ...ctx, section: 'essays/', emboss: true, bodyClass: 'p-essays' };
  const rows = c.essays.items.map((e) => indexRow({
    index: e.kicker, title: e.title, summary: e.dek,
    href: e.status === 'published' ? `essays/${e.slug}/` : null,
    chip: e.status === 'published' ? '' : c.essays.labels.forthcoming,
  }, ctx)).join('\n');
  return page(ctx, { title: c.essays.seo.title, description: c.essays.seo.description }, `${emboss(ctx, 'mir-circuits', 'Mir · Circuits, embossed on green paper.')}
<div class="wrap">
  <h1 class="h1">${esc(c.essays.title)}</h1>
  <ul class="rows notes">
${rows}
  </ul>
</div>`);
}

export function essayPage(e, c, ctx) {
  ctx = { ...ctx, section: 'essays/', bodyClass: 'p-reader', ogType: 'article', toc: [] };
  const jsonld = { '@context': 'https://schema.org', '@type': 'Article', headline: e.title, datePublished: e.date, author: (e.authors || []).map((a) => ({ '@type': 'Person', name: a })) };
  return page(ctx, { title: (e.seo && e.seo.title) || `${e.title} · Mindgut`, description: (e.seo && e.seo.description) || e.dek, jsonld }, `<div class="wrap reader">
  <p class="chip-row"><span class="chip">${esc(e.kicker)}</span></p>
  <h1 class="h1 rd-h">${esc(e.title)}</h1>
  <p class="lead">${inline(e.dek, ctx)}</p>
  <p class="rd-by">${esc([(e.authors || []).join(', '), longDate(e.date)].filter(Boolean).join(' · '))}</p>
  ${e.hero ? block({ type: 'image', media: e.hero, width: 'wide' }, ctx) : ''}
  <article class="prose solo">
${blocks(e.body, ctx)}
  </article>
</div>`);
}

/* The product questions, each with its answer and an address of its own (#q-…). The Floor links here. */
export function faqPage(c, ctx) {
  ctx = { ...ctx, section: 'faq/', bodyClass: 'p-faq' };
  const items = (c.faq.groups.find((g) => g.id === 'product') || { items: [] }).items;
  const jsonld = items.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer.map((b) => (b.text || '').replace(/\{\{[^}]+\}\}/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')).join(' ') } })) } : null;
  return page(ctx, { title: c.faq.page.seo.title, description: c.faq.page.seo.description, jsonld }, `<div class="wrap reader">
  <h1 class="h1 rd-h">${esc(c.faq.page.title)}</h1>
  <div class="qa">
${items.map((q) => `    <section class="q" id="q-${esc(q.slug)}">
      <h2>${esc(q.question)}</h2>
      <div class="q-a">${blocks(q.answer, ctx)}</div>
    </section>`).join('\n')}
  </div>
</div>`);
}

export function legalPage(l, c, ctx) {
  ctx = { ...ctx, section: `${l.slug}/`, bodyClass: 'p-legal' };
  return page(ctx, { title: l.seo.title, description: l.seo.description }, `<div class="wrap reader">
  <h1 class="h1 rd-h">${esc(l.title)}</h1>
  <p class="rd-by">Updated ${esc(longDate(l.updated))}</p>
  <article class="prose solo">
${blocks(l.body, ctx)}
  </article>
</div>`);
}

export { figureRef };
