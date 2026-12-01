/* Body blocks: paragraph, heading, quote, image, figure-ref, table, code, callout, download, divider. */
import { esc, inline, figure, figureRef, citation, bytes, longDate, slug, ARROW } from './util.js';

export function downloadCard(d, ctx) {
  const external = !!d.release_url;
  const url = external ? d.release_url : (ctx.root || '') + d.file;
  const meta = [d.version && `v${d.version}`, d.date && longDate(d.date), d.kind && d.kind.toUpperCase(), bytes(d.bytes)].filter(Boolean).join(' · ');
  return `<div class="dl">
  <a class="dl-a" href="${esc(url)}"${external ? '' : ' download'}><span class="dl-t">${esc(d.title)}</span><span class="dl-go">${ARROW}</span></a>
  <p class="dl-m">${esc(meta)}</p>
  ${d.sha256 ? `<p class="dl-h"><span class="lab">SHA-256</span> <code title="${esc(d.sha256)}">${esc(d.sha256.slice(0, 12))}…</code><button type="button" class="copy" data-copy="${esc(d.sha256)}" hidden>Copy full</button></p>` : ''}
</div>`;
}

export function figureTable(t, ctx) {
  const head = t.columns.map((c, i) => `<th scope="col">${esc(c)}${t.column_notes?.[i] ? `<span>${esc(t.column_notes[i])}</span>` : ''}</th>`).join('');
  const rows = t.rows.map((r) => {
    const cells = r.cells.map((c) => {
      const isKey = ctx.figures[c] !== undefined;
      const body = isKey ? figureRef(ctx, c) : inline(c, ctx);
      return `<td class="${r.text ? 'txt' : 'num'}${r.best ? ' best' : ''}">${body}</td>`;
    }).join('');
    return `<tr><th scope="row">${esc(r.label)}</th>${cells}</tr>`;
  }).join('\n      ');
  return `<div class="ftab-wrap" tabindex="0" role="region" aria-label="${esc(t.title || 'Results')}">
  <table class="ftab"${t.columns.length > 3 ? ` style="min-width:${t.columns.length * 150}px"` : ''}>
    ${t.caption ? `<caption>${esc(t.caption)}</caption>` : ''}
    <thead><tr>${head}</tr></thead>
    <tbody>
      ${rows}
    </tbody>
  </table>
</div>`;
}

export function block(b, ctx) {
  switch (b.type) {
    case 'paragraph': return `<p>${inline(b.text, ctx)}</p>`;
    case 'heading': { const l = b.level === 3 ? 3 : 2; const id = b.id || slug(b.text); ctx.toc?.push({ id, text: b.text, level: l }); return `<h${l} id="${esc(id)}">${inline(b.text, ctx)}</h${l}>`; }
    case 'quote': return `<blockquote><p>${inline(b.text, ctx)}</p>${b.cite ? `<footer>${inline(b.cite, ctx)}</footer>` : ''}</blockquote>`;
    case 'image': {
      const m = ctx.media?.[b.media];
      if (!m) throw new Error(`Image block points at media "${b.media}", which is not published.`);
      if (!m.alt) throw new Error(`Media "${b.media}" has no alt text.`);
      if (!m.reviewed) throw new Error(`Media "${b.media}" has not been marked reviewed.`);
      return `<figure class="img ${esc(b.width || 'text')}"><img src="${esc((ctx.root || '') + m.variants[1000])}" srcset="${esc((ctx.root || '') + m.variants[1000])} 1000w, ${esc((ctx.root || '') + m.variants[2000])} 2000w" sizes="(max-width: 820px) 100vw, 820px" alt="${esc(m.alt)}" width="${m.width}" height="${m.height}" loading="lazy">${b.caption || m.caption ? `<figcaption>${inline(b.caption || m.caption, ctx)}</figcaption>` : ''}</figure>`;
    }
    case 'figure-ref': { const f = figure(ctx, b.key); return `<p class="metric-block"><span class="m-v">${figureRef(ctx, b.key)}</span><span class="lab">${esc(b.label || f.label)}</span></p>`; }
    case 'table': return figureTable(b, ctx);
    case 'code': return `<div class="cmd"><pre><code>${esc(b.text)}</code></pre><button type="button" class="copy" data-copy="${esc(b.text)}" hidden>Copy</button></div>`;
    case 'callout': return `<aside class="callout ${b.tone === 'warning' ? 'warning' : 'note'}"><p>${inline(b.text, ctx)}</p></aside>`;
    case 'download': { const d = ctx.downloads?.[b.slug]; if (!d) throw new Error(`Download "${b.slug}" is not published.`); return downloadCard(d, ctx); }
    case 'divider': return '<hr>';
    default: throw new Error(`Unknown block type "${b.type}".`);
  }
}

export const blocks = (list, ctx) => (list || []).map((b) => block(b, ctx)).join('\n');

/* A question and its answer, with an address of its own. */
export function faqItem(q, ctx) {
  return `<details class="slip" id="q-${esc(q.slug)}">
  <summary><span>${esc(q.question)}</span></summary>
  <div class="slip-a">${blocks(q.answer, ctx)}<p class="slip-l"><a href="#q-${esc(q.slug)}">Link to this question</a></p></div>
</details>`;
}

export { citation };
