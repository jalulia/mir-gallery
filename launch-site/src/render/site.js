/* The site's pages: research, whitepaper, Field Notes, essay, questions, legal. Pure: (content, ctx) → HTML string.
   The layout is the interiors proof's (launch-site-interiors_V02): a black plate, sections on a 12-column sheet, the
   green back cover. */
import { esc, href, inline, figure, figureRef, note, noteText, longDate, monthYear, ARROW, BRAND, MARK_ONLY, BAR_LOCKUP } from './util.js';
import { blocks, block, faqItem, downloadCard } from './blocks.js';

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
<link rel="stylesheet" href="${r}src/styles/proof.css">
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

/* The mark for the top bar: the lockup, and the isotype alone where the bar has no room for the lettering. */
export function barMark(ctx, onBlack) {
  const r = ctx.root || '';
  const iso = onBlack ? BRAND.isotypeOnBlack : BRAND.isotype, lock = onBlack ? BRAND.lockupNomarkOnBlack : BRAND.lockupNomark;
  const alt = onBlack ? '' : 'Mindgut';
  if (!BAR_LOCKUP) return `<img src="${r}${iso}" alt="${alt}" width="${Math.round(46 * BRAND.isotypeRatio)}" height="46">`;
  return `<picture class="${onBlack ? 'on-ink' : 'on-sheet'}"${onBlack ? ' aria-hidden="true"' : ''}><source media="(max-width: 519px)" srcset="${r}${iso}" width="${Math.round(46 * BRAND.isotypeRatio)}" height="46"><img src="${r}${lock}" alt="${alt}" width="${Math.round(46 * BRAND.lockupNomarkRatio)}" height="46"></picture>`;
}

/* The top bar, the story page's own in size and place (site.css). Over a plate the mark is white. */
export function header(ctx) {
  const r = ctx.root || '';
  const cta = ctx.settings.nav.find((n) => n.cta);
  return `<a class="skip" href="#main">Skip to content</a>
<header class="hd${ctx.plate ? ' over-ink' : ''}">
  <a class="hd-logo" href="${r || './'}">${barMark(ctx, false)}${barMark(ctx, true)}</a>
  <nav class="hd-nav" aria-label="Site">${navLinks(ctx)}</nav>
  <div class="hd-right">
    <details class="hd-menu"><summary><span>Menu</span></summary><nav aria-label="Site menu">${navLinks(ctx)}</nav></details>
    <a class="btn sm flood" href="${esc(href(cta.target, ctx))}" data-ev="nav"><span class="btn-l">${esc(cta.label)}</span><span class="knob" aria-hidden="true">${ARROW}</span></a>
  </div>
</header>`;
}

/* The back cover: a low band of the green stock (painted by src/js/paper.js) with the rocket car alone, the labels
   at its foot. The Floor ends on it too. */
export function footer(ctx) {
  const r = ctx.root || '';
  const s = ctx.settings;
  const car = `${r}src/landing/assets/everyday-rocketcar`;
  return `<footer class="back" id="footer" aria-label="Site footer">
  <canvas class="back-paper" aria-hidden="true"></canvas>
  <div class="racecar"><img src="${car}-1000.webp" srcset="${car}-1000.webp 1000w, ${car}-2000.webp 2000w" sizes="(max-width: 720px) 52vw, 16vw" alt="${esc(s.footer_car_alt || '')}" width="1000" height="374" loading="lazy"></div>
  <div class="colophon">
    <p>${esc(s.footer_copyright)}<br>${esc(s.footer_attribution)}</p>
    <nav class="links" aria-label="Footer">${s.footer_links.map((l) => `<a href="${esc(href(l.target, ctx))}">${esc(l.label)}</a>`).join('')}<a href="mailto:${esc(s.contact_email)}">${esc(s.contact_email)}</a></nav>
  </div>
</footer>`;
}

export function scripts(ctx) {
  const r = ctx.root || '';
  const s = ctx.settings;
  const cfg = { waitlist: s.waitlist, analytics: s.analytics.endpoint, path: ctx.path || '' };
  return `<script>window.MG_SITE = ${JSON.stringify(cfg).replace(/</g, '\\u003c')};</script>${ctx.plate ? `\n<script src="${r}src/js/presence.js" defer></script>` : ''}
<script src="${r}src/landing/js/btn.js" defer></script>
<script src="${r}src/js/paper.js" defer></script>
<script src="${r}src/js/site.js" defer></script>`;
}

function page(ctx, meta, body) {
  return `${head(ctx, meta)}
<body class="${esc(ctx.bodyClass || '')}">
${header(ctx)}
<main id="main"${ctx.plate ? '' : ' class="bare"'}>
${body}
</main>
${footer(ctx)}
${scripts(ctx)}
</body>
</html>
`;
}

/* ---------- components ---------- */

/* A display title closes with a full stop. The stop is set by the sheet (.stop::after, site.css), so the title's text
   stays the content's own words: a reader's copy and paste, a search, and the Workroom's typing in place all see them. */
const stop = (t) => (/[.?!…:]$/.test(String(t).trim()) ? '' : ' stop');
const no = (i) => String(i).padStart(2, '0');
const secLabel = (i, text) => `<span class="label">${no(i)} <span class="sep">/</span> ${esc(text)}</span>`;
const fn = (n) => `<sup class="fn"><a href="#n${n}" aria-label="Note ${n}">${n}</a></sup>`;

/* The black plate a page opens with: its title, one statement (the second clause a step quieter), and behind them
   Mir's presence field in one state (src/js/presence.js). */
export function plate(ctx, { title, statement, state }) {
  const st = statement || {};
  return `<section class="plate" aria-labelledby="t">
  <canvas data-state="${esc(state)}" aria-hidden="true"></canvas>
  <div class="wrap">
    <div class="keep" data-keep-clear>
      <h1 class="display${stop(title)}" id="t">${esc(title)}</h1>
      ${st.lead || st.rest ? `<p class="statement">${esc(st.lead || '')}${st.rest ? ` <span class="rest">${esc(st.rest)}</span>` : ''}</p>` : ''}
    </div>
  </div>
</section>`;
}

/* a section in the sheet's grammar: label and heading in columns 1 to 4, content in 6 to 12 */
function section(i, label, heading, body, id) {
  return `<section class="sec wrap"${id ? ` id="${esc(id)}"` : ''}${heading ? ` aria-labelledby="h-${esc(id)}"` : ''}>
  <div class="grid">
    <div class="sec-head">${secLabel(i, label)}${heading ? `<h2 class="h2" id="h-${esc(id)}">${esc(heading)}</h2>` : ''}</div>
    <div class="sec-body">${body}</div>
  </div>
</section>`;
}

export function indexRow(row, ctx) {
  const metric = row.metric
    ? `<span class="row-m"><span class="m-v">${row.metric.figure ? esc(figure(ctx, row.metric.figure).display) : esc(row.metric.text)}</span><span class="lab">${esc(row.metric.unit)}</span></span>`
    : '<span class="row-m"></span>';
  const inner = `<span class="row-n lab" aria-hidden="true">${esc(row.index)}</span><span class="row-t">${esc(row.title)}</span><span class="row-d">${esc(row.summary || '')}</span>${metric}`;
  if (!row.href) return `<li><div class="row is-off">${inner}<span class="row-chip lab">${esc(row.chip || '')}</span></div></li>`;
  return `<li><a class="row" href="${esc(href(row.href, ctx))}">${inner}<span class="row-go">${ARROW}</span></a></li>`;
}

/* The receipt as a spec table: values right-aligned, the best row larger, and a row whose two splits agree set once. */
function receiptTable(t, labels, ctx) {
  const value = (c) => (ctx.figures[c] !== undefined ? (note(ctx, c), esc(figure(ctx, c).display)) : inline(c, ctx));
  const shown = (c) => (ctx.figures[c] !== undefined ? ctx.figures[c].display : c);
  /* a short reading with a number in it is set as a value; a phrase is set as text */
  const kind = (r, c) => (!r.text || (/\d/.test(shown(c)) && shown(c).length <= 12) ? 'v' : 't');
  const head = t.columns.map((c, i) => `<th scope="col"><span class="label">${esc(c)}</span>${t.column_notes?.[i] ? `<span class="note">${esc(t.column_notes[i])}</span>` : ''}</th>`).join('');
  const rows = t.rows.map((r) => {
    const both = r.cells.length > 1 && r.cells.every((c) => c === r.cells[0]);
    const cells = both
      ? `<td class="${kind(r, r.cells[0])} both" colspan="${r.cells.length}">${value(r.cells[0])}<span class="x">${esc(labels.both)}</span></td>`
      : r.cells.map((c) => `<td class="${kind(r, c)}">${value(c)}</td>`).join('');
    return `<tr${r.best ? ' class="best"' : ''}><th scope="row">${esc(r.label)}</th>${cells}</tr>`;
  }).join('\n        ');
  return `<div class="receipt-wrap"><table class="receipt">
      <thead><tr>${head}</tr></thead>
      <tbody>
        ${rows}
      </tbody>
    </table></div>`;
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
  ctx = { ...ctx, section: 'research/', plate: true, bodyClass: 'p-research', notes: [] };
  const R = c.research, L = { both: 'Both splits', download: 'Download', read: 'Read', forthcoming: 'Forthcoming', ...(R.labels || {}) };
  const S = { benchmark: 'Benchmark', receipt: 'Receipt', ...R.sections };
  const wp = c.whitepaper_current;
  const faq = (c.faq.groups.find((g) => g.id === 'benchmark') || { items: [] }).items;
  const dls = c.downloads_list || [];
  const kit = ctx.settings.kit;
  const trust = ctx.settings.data_trust;
  let i = 0;
  const parts = [];

  /* 01: the lede on the left, the receipt's best row as two figures on the right */
  const lede = blocks(R.lead, ctx);
  const ledeNotes = ctx.notes.map((_, k) => fn(k + 1)).join('');
  const best = R.receipt.rows.find((r) => r.best);
  const figs = best ? best.cells.map((key, k) => {
    const f = figure(ctx, key), n = note(ctx, key), m = /^(.*?)(%?)$/.exec(f.display);
    return `<div class="kfig"><div class="label"><span>${esc(R.receipt.columns[k + 1])}</span><span>${esc((R.receipt.column_notes?.[k + 1] || '').split(' / ')[0])}</span></div><div class="num" data-figure="${esc(key)}">${esc(m[1])}${m[2] ? '<span class="pct">%</span>' : ''}</div><div class="what">${esc(best.label)}${fn(n)}</div></div>`;
  }).join('') : '';
  parts.push(`<section class="sec wrap" id="benchmark">
  <div class="grid">
    <span class="label sec-label">${no(++i)} <span class="sep">/</span> ${esc(S.benchmark)}</span>
    <div class="split-l"><div class="lede">${lede.replace(/<\/p>(?![\s\S]*<\/p>)/, `${ledeNotes}</p>`)}</div></div>
    <div class="split-r"><div class="figs">${figs}</div></div>
  </div>
</section>`);

  /* 02: the receipt, with the whitepaper as the view's one cream card */
  const card = wp
    ? `<a class="card" href="${esc((ctx.root || '') + 'research/whitepaper/' + wp.version + '/')}"><span class="label">${esc(L.read)}</span><span class="label state">v${esc(wp.version)} · ${esc(monthYear(wp.date))}</span><span class="h">${esc(S.whitepaper)}</span></a>`
    : `<div class="card"><span class="label">${esc(L.download)}</span><span class="label state">${esc(L.forthcoming)}</span><span class="h">${esc(S.whitepaper)}</span></div>`;
  const table = receiptTable(R.receipt, L, ctx);
  parts.push(`<section class="sec wrap" id="receipt" aria-labelledby="h-receipt">
  <div class="grid">
    <div class="sec-head">${secLabel(++i, S.receipt)}<h2 class="h2${stop(R.receipt.title)}" id="h-receipt">${esc(R.receipt.title)}</h2>${card}</div>
    <div class="sec-body">${table}</div>
    <div class="notes" role="note">${ctx.notes.map((n, k) => `<span class="n" id="n${k + 1}">${k + 1}</span><span>${esc(noteText(n))}</span>`).join('')}</div>
  </div>
</section>`);

  /* 03: Data Trust, a numbered row */
  parts.push(`<section class="sec wrap" id="trust">
  <div class="grid">
    ${trust.headline
      ? `<div class="sec-head">${secLabel(++i, trust.label)}<h2 class="h2" id="h-trust">${esc(trust.headline)}</h2></div>${trust.lead ? `<div class="sec-body"><p class="lede">${esc(trust.lead)}</p></div>` : ''}`
      : `<div class="trust-head">${secLabel(++i, trust.label)}</div>`}
    <ol class="rules">${trust.points.map((p, k) => `<li><span class="n label">${no(k + 1)}</span><span class="t">${esc(p)}</span>${trust.bodies?.[k] ? `<p class="b">${esc(trust.bodies[k])}</p>` : ''}</li>`).join('')}</ol>
  </div>
</section>`);

  if (dls.length) parts.push(section(++i, S.downloads, null, `<div class="dls">${dls.map((d) => downloadCard(d, ctx)).join('\n')}</div>`, 'downloads'));
  if (kit && kit.public) parts.push(section(++i, S.kit, null, `<ul class="rows">${indexRow({ index: 'GitHub', title: kit.label, summary: '', href: kit.href }, ctx)}</ul>`, 'kit'));
  if (faq.length) parts.push(section(++i, S.faq, null, faq.map((q) => faqItem(q, ctx)).join('\n'), 'questions'));
  const jsonld = faq.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer.map((b) => b.text || '').join(' ') } })) } : null;
  return page(ctx, { title: R.seo.title, description: R.seo.description, jsonld }, `${plate(ctx, { title: R.title, statement: R.plate, state: 'reaching' })}
${parts.join('\n')}`);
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
  ctx = { ...ctx, section: 'essays/', plate: true, bodyClass: 'p-essays' };
  const E = c.essays;
  const rows = E.items.map((e, i) => {
    const out = e.status === 'published';
    return `<li><span class="no">${no(i + 1)}</span><h2 class="ti">${out ? `<a class="ti-a" href="${esc((ctx.root || '') + 'essays/' + e.slug + '/')}">${esc(e.title)}</a>` : esc(e.title)}</h2><p class="dk">${esc(e.dek)}</p><span class="st label">${esc(out ? E.labels.read : E.labels.forthcoming)}</span></li>`;
  }).join('\n');
  return page(ctx, { title: E.seo.title, description: E.seo.description }, `${plate(ctx, { title: E.title, statement: E.plate, state: 'listening' })}
<section class="sec wrap">
  <div class="grid"><ol class="index" aria-label="${esc(E.title)}">
${rows}
  </ol></div>
</section>`);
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
  ctx = { ...ctx, section: 'faq/', plate: true, bodyClass: 'p-faq' };
  const items = (c.faq.groups.find((g) => g.id === 'product') || { items: [] }).items;
  const jsonld = items.length ? { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer.map((b) => (b.text || '').replace(/\{\{[^}]+\}\}/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')).join(' ') } })) } : null;
  return page(ctx, { title: c.faq.page.seo.title, description: c.faq.page.seo.description, jsonld }, `${plate(ctx, { title: c.faq.page.title, statement: c.faq.page.plate, state: 'rest' })}
${items.map((q, i) => `<section class="sec wrap q" id="q-${esc(q.slug)}" aria-labelledby="h-q-${esc(q.slug)}">
  <div class="grid">
    <div class="sec-head"><span class="label">${no(i + 1)}</span><h2 class="h2" id="h-q-${esc(q.slug)}">${esc(q.question)}</h2></div>
    <div class="sec-body q-a">${blocks(q.answer, ctx)}</div>
  </div>
</section>`).join('\n')}`);
}

/* Terms and Privacy: a title page on the sheet, the date in a metadata column, the text in a measured column. */
export function legalPage(l, c, ctx) {
  ctx = { ...ctx, section: `${l.slug}/`, bodyClass: 'p-legal' };
  return page(ctx, { title: l.seo.title, description: l.seo.description }, `<section class="sec wrap doc">
  <h1 class="display doc-title${stop(l.title)}">${esc(l.title)}</h1>
  <div class="grid">
    <dl class="doc-meta"><dt class="label">Updated</dt><dd>${esc(longDate(l.updated))}</dd></dl>
    <div class="doc-body">
${blocks(l.body, ctx)}
    </div>
  </div>
</section>`);
}

export { figureRef };
