/* Imports produce the existing body blocks. No renderer changes, remote file proxy, or source writes. */
import { marked } from './vendor/marked-18.4.0.js';

export const DOCS_SCOPE = 'https://www.googleapis.com/auth/documents.readonly';
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_TEXT = 1000000;
const normal = text => String(text || '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
// A source document's braces must never become a reference to the site's verified figures registry.
const literal = text => normal(text).replace(/\{\{/g, '{\u200b{');
export function safeImportLink(value) {
  try {
    const url = new URL(value);
    if (url.hostname === 'www.google.com' && url.pathname === '/url') return safeImportLink(url.searchParams.get('q') || url.searchParams.get('url'));
    if (!['https:', 'http:', 'mailto:'].includes(url.protocol)) return '';
    return url.href.replace(/[()"'<>`]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  } catch { return ''; }
}
function mark(text, delimiter) {
  return text.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, before, body, after) => body ? before + delimiter + body + delimiter + after : text);
}
const linked = (text, url) => text.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, before, body, after) => before + `[${body.replace(/\]/g, '］')}](${url})` + after);
const blockText = b => b.text || (b.type === 'table' ? [b.columns.join(' | '), ...b.rows.map(r => [r.label, ...r.cells].join(' | '))].join('\n') : '');
function result(title, blocks, notes = []) {
  if (!blocks.length) throw Object.assign(new Error('No text to import. Choose a document with text, or paste the text from Google Docs.'), { empty: true });
  if (JSON.stringify(blocks).length > MAX_TEXT) throw new Error('This document is too long to import at once. Split it into smaller documents.');
  return { title: title.trim(), blocks, notes: [...new Set(notes)] };
}
export function plainImport(text, title = '') {
  text = normal(text).replace(/^\ufeff/, '');
  if (text.length > MAX_TEXT) throw new Error('This document is too long to import at once. Split it into smaller documents.');
  return result(title, text.split(/\n\s*\n/).map(s => ({ type: 'paragraph', text: literal(s.trim()) })).filter(b => b.text));
}

export function markdownImport(text, title = '') {
  if (text.length > MAX_TEXT) throw new Error('This document is too long to import at once. Split it into smaller documents.');
  const notes = new Set(), blocks = [];
  const inline = tokens => (tokens || []).map(t => {
    const content = t.tokens ? inline(t.tokens) : literal(t.text || '');
    if (t.type === 'strong') return mark(content, '**');
    if (t.type === 'codespan') return mark(content.replace(/`/g, '′'), '`');
    if (t.type === 'link') { const url = safeImportLink(t.href); if (!url) notes.add('Some links could not be imported. Check links in the preview.'); return url ? `[${content.replace(/\]/g, '］')}](${url})` : content; }
    if (t.type === 'image') { notes.add('Images were left out. Add them in Media after importing.'); return t.text ? literal(t.text) : ''; }
    if (t.type === 'html') { notes.add('HTML formatting was left out.'); return ''; }
    if (t.type === 'br') return '\n';
    if (t.type === 'del') notes.add('Strikethrough was removed; the text is included.');
    return content;
  }).join('');
  const walk = (tokens, prefix = '') => {
    for (const t of tokens) {
      if (t.type === 'space' || t.type === 'def') continue;
      if (t.type === 'heading') {
        const text = inline(t.tokens).replace(/\*\*/g, '');
        if (!blocks.length && t.depth === 1) { title = text; continue; }
        blocks.push({ type: 'heading', level: t.depth <= 2 ? 2 : 3, text });
      } else if (t.type === 'paragraph' || t.type === 'text') {
        const text = prefix + inline(t.tokens || [{ type: 'text', text: t.text }]);
        if (text.trim()) blocks.push({ type: 'paragraph', text });
      } else if (t.type === 'list') {
        t.items.forEach((item, i) => walk(item.tokens, (t.ordered ? `${Number(t.start) + i}. ` : '• ')));
        if (t.items.some(item => item.tokens.some(token => token.type === 'list'))) notes.add('Lists use simple bullets or numbers. Check nested lists.');
      } else if (t.type === 'blockquote') {
        const start = blocks.length; walk(t.tokens);
        for (const b of blocks.slice(start)) if (b.type === 'paragraph') b.type = 'quote';
      } else if (t.type === 'code') blocks.push({ type: 'code', text: normal(t.text) });
      else if (t.type === 'hr') blocks.push({ type: 'divider' });
      else if (t.type === 'table') blocks.push({ type: 'table', columns: t.header.map(c => inline(c.tokens).replace(/\*\*/g, '')), rows: t.rows.map(row => ({ label: inline(row[0]?.tokens).replace(/\*\*/g, ''), cells: row.slice(1).map(c => inline(c.tokens)), text: true })) });
      else if (t.type === 'html') notes.add('HTML blocks were left out.');
      else { if (t.text) blocks.push({ type: 'paragraph', text: literal(t.text) }); notes.add('Some formatting was simplified. Check the preview.'); }
    }
  };
  walk(marked.lexer(normal(text)));
  return result(title, blocks, [...notes]);
}

export function googleDocAddress(value) {
  try {
    const url = new URL(value.trim());
    const id = url.pathname.match(/^\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{10,200})(?:\/|$)/)?.[1];
    if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com' || !id || url.username || url.password) throw new Error();
    return { id, tab: url.searchParams.get('tab') || '', url: `https://docs.google.com/document/d/${id}/edit` };
  } catch { throw new Error('Paste a Google Docs link, such as docs.google.com/document/d/…/edit.'); }
}
export async function readGoogleDoc(value, token, signal) {
  const address = googleDocAddress(value);
  if (!token) throw Object.assign(new Error('Connect Google Docs to read this document.'), { connect: true });
  let response, data;
  try {
    response = await fetch(`https://docs.googleapis.com/v1/documents/${address.id}?includeTabsContent=true&suggestionsViewMode=PREVIEW_WITHOUT_SUGGESTIONS`, {
      headers: { Authorization: `Bearer ${token}` }, credentials: 'omit', redirect: 'error', cache: 'no-store', referrerPolicy: 'no-referrer', signal,
    });
    data = await response.json();
  } catch (e) { if (e.name === 'AbortError') throw e; throw new Error('Google Docs could not be reached. Check your connection, or use Paste text.'); }
  if (!response.ok) {
    const reason = data.error?.details?.find(d => d.reason)?.reason;
    if (response.status === 401 || reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' || /insufficient.*scope/i.test(data.error?.message || '')) throw Object.assign(new Error('Connect Google Docs to allow reading this document.'), { connect: true });
    if (reason === 'SERVICE_DISABLED' || reason === 'API_DISABLED') throw new Error('Google Docs import needs to be enabled by your team admin. You can use Paste text now.');
    if (response.status === 403 || response.status === 404) throw new Error('This Google account cannot open that document. Check the link and access in Google Docs, or use Paste text.');
    if (response.status === 429) throw new Error('Google is busy. Try again in a moment, or use Paste text.');
    throw new Error('The document could not be read. Try again, or use Paste text.');
  }
  return { data, tab: address.tab };
}
export function googleDocTabs(data) {
  const tabs = [];
  const walk = list => { for (const t of list || []) { if (t.documentTab) tabs.push({ id: t.tabProperties?.tabId || '', title: t.tabProperties?.title || 'Document', content: t.documentTab }); walk(t.childTabs); } };
  walk(data.tabs);
  return tabs.length ? tabs : [{ id: '', title: 'Document', content: data }];
}
export function googleDocImport(data, tabId = '') {
  const tabs = googleDocTabs(data), tab = tabs.find(t => t.id === tabId) || tabs[0], source = tab.content;
  let title = data.title || '', footnotes = [], blocks = [], counters = {};
  const notes = new Set();
  const inline = elements => (elements || []).map(e => {
    if (e.textRun) {
      const style = e.textRun.textStyle || {};
      let text = literal(e.textRun.content);
      if (style.bold) text = mark(text, '**');
      if (style.strikethrough) notes.add('Strikethrough was removed; the text is included.');
      if (style.baselineOffset && style.baselineOffset !== 'NORMAL') notes.add('Superscript and subscript use normal text. Check equations and references.');
      if (style.link) { const url = safeImportLink(style.link.url); if (url) text = linked(text, url); else notes.add('Internal document links were left out. Their text is included.'); }
      return text;
    }
    if (e.footnoteReference) {
      const id = e.footnoteReference.footnoteId;
      if (!footnotes.includes(id)) footnotes.push(id);
      return `[${footnotes.indexOf(id) + 1}]`;
    }
    if (e.inlineObjectElement) { notes.add('Images and drawings were left out. Add them in Media after importing.'); return ''; }
    if (e.horizontalRule) return '';
    if (e.pageBreak || e.columnBreak) return ' ';
    if (e.richLink) { const r = e.richLink.richLinkProperties || {}, url = safeImportLink(r.uri); return url ? `[${literal(r.title || 'Link')}](${url})` : literal(r.title || ''); }
    if (e.person) return literal(e.person.personProperties?.name || e.person.personProperties?.email || '');
    notes.add('Some embedded content could not be imported. Check equations and special elements in the source.'); return '';
  }).join('').trim();
  const walk = (content, out) => {
    for (const el of content || []) {
      if (el.paragraph) {
        const p = el.paragraph; let text = inline(p.elements);
        if (p.positionedObjectIds?.length) notes.add('Images and drawings were left out. Add them in Media after importing.');
        if (!text) { if (p.elements?.some(e => e.horizontalRule)) out.push({ type: 'divider' }); continue; }
        const heading = p.paragraphStyle?.namedStyleType || '';
        if (!out.length && heading === 'TITLE') { title = text.replace(/\*\*/g, ''); continue; }
        if (/^HEADING_[1-6]$/.test(heading)) out.push({ type: 'heading', level: +heading.slice(-1) <= 2 ? 2 : 3, text: text.replace(/\*\*/g, '') });
        else {
          if (p.bullet) {
            const { listId, nestingLevel = 0 } = p.bullet, key = listId + ':' + nestingLevel;
            const level = source.lists?.[listId]?.listProperties?.nestingLevels?.[nestingLevel] || {};
            const ordered = level.glyphType && !['NONE', 'GLYPH_TYPE_UNSPECIFIED'].includes(level.glyphType);
            counters[key] = (counters[key] ?? ((level.startNumber || 1) - 1)) + 1;
            Object.keys(counters).filter(k => k.startsWith(listId + ':') && +k.split(':').at(-1) > nestingLevel).forEach(k => delete counters[k]);
            text = `${ordered ? counters[key] + '.' : '•'} ${text}`;
            if (nestingLevel || (ordered && level.glyphType !== 'DECIMAL')) notes.add('Lists use simple bullets or numbers. Check nested lists.');
          }
          out.push({ type: 'paragraph', text });
        }
      } else if (el.table) {
        const rows = el.table.tableRows.map(row => row.tableCells.map(cell => {
          if ((cell.tableCellStyle?.columnSpan || 1) > 1 || (cell.tableCellStyle?.rowSpan || 1) > 1) notes.add('Merged table cells were simplified. Check the table.');
          const nested = []; walk(cell.content, nested); if (nested.some(b => b.type === 'table')) notes.add('Nested tables were converted to text inside their cells.'); return nested.map(blockText).join('\n');
        }));
        if (rows.length) out.push({ type: 'table', columns: rows[0].map(t => t.replace(/\*\*/g, '')), rows: rows.slice(1).map(row => ({ label: (row[0] || '').replace(/\*\*/g, ''), cells: row.slice(1), text: true })) });
        notes.add('The first table row becomes the column headings. Check table headings and cells.');
      } else if (el.tableOfContents) notes.add('The Google Docs contents list was left out. The site builds its own from headings.');
    }
  };
  walk(source.body?.content, blocks);
  if (footnotes.length) {
    blocks.push({ type: 'heading', level: 2, text: 'Notes' });
    footnotes.forEach((id, i) => { const parts = []; walk(source.footnotes?.[id]?.content, parts); if (!parts.length) notes.add('A footnote could not be read. Check the source.'); blocks.push({ type: 'paragraph', text: `[${i + 1}] ${parts.map(blockText).join(' ')}` }); });
  }
  if (Object.keys(source.headers || {}).length || Object.keys(source.footers || {}).length) notes.add('Page headers and footers were left out.');
  return { ...result(title, blocks, [...notes]), tab: tab.id };
}

export function pastedImport(html, plain = '') {
  if (!html) return plainImport(plain);
  if (html.length > MAX_TEXT * 4) throw new Error('This selection is too long to import at once. Copy a smaller section.');
  const notes = new Set();
  if (/<(?:img|svg|canvas)\b/i.test(html)) notes.add('Images and drawings were left out. Add them in Media after importing.');
  const clean = window.DOMPurify.sanitize(html, { ALLOWED_TAGS: ['p','br','b','strong','em','i','a','h1','h2','h3','h4','h5','h6','ul','ol','li','blockquote','code','pre','hr','span','div','table','thead','tbody','tr','td','th'], ALLOWED_ATTR: ['href','style','start','colspan','rowspan'], ALLOW_DATA_ATTR: false });
  const root = document.createElement('template'); root.innerHTML = clean;
  const renderInline = node => {
    if (node.nodeType === 3) return literal(node.nodeValue);
    if (node.nodeType !== 1) return '';
    let text = [...node.childNodes].map(renderInline).join('');
    if (node.nodeName === 'BR') return '\n';
    const weight = node.style.fontWeight;
    if (weight === 'bold' || +weight >= 600 || (/^(B|STRONG)$/.test(node.nodeName) && weight !== 'normal' && weight !== '400')) text = mark(text, '**');
    if (node.nodeName === 'CODE') text = mark(text.replace(/`/g, '′'), '`');
    if (node.nodeName === 'A') { const url = safeImportLink(node.getAttribute('href')); if (url) text = linked(text, url); }
    return text;
  };
  let title = '', blocks = [], loose = '';
  const flush = () => { if (loose.trim()) blocks.push({ type: 'paragraph', text: loose.trim() }); loose = ''; };
  const walk = (parent, prefix = '') => {
    for (const node of parent.childNodes) {
      if (node.nodeType !== 1) { loose += renderInline(node); continue; }
      const tag = node.nodeName;
      if (/^(H[1-6]|P|LI|BLOCKQUOTE|PRE|HR|UL|OL|DIV|TABLE)$/.test(tag) || node.querySelector('p,h1,h2,h3,ul,ol,table')) {
        flush();
        const text = renderInline(node).trim();
        if (/^H[1-6]$/.test(tag)) { if (!blocks.length && tag === 'H1') title = text.replace(/\*\*/g, ''); else if (text) blocks.push({ type: 'heading', level: tag < 'H3' ? 2 : 3, text: text.replace(/\*\*/g, '') }); }
        else if (tag === 'TABLE') {
          const rows = [...node.rows].map(row => [...row.cells].map(cell => { if (cell.colSpan > 1 || cell.rowSpan > 1) notes.add('Merged table cells were simplified. Check the table.'); return renderInline(cell).trim(); }));
          if (rows.length) blocks.push({ type: 'table', columns: rows[0].map(t => t.replace(/\*\*/g, '')), rows: rows.slice(1).map(row => ({ label: (row[0] || '').replace(/\*\*/g, ''), cells: row.slice(1), text: true })) });
          notes.add('The first table row becomes the column headings. Check table headings and cells.');
        } else if (tag === 'UL' || tag === 'OL') { [...node.children].forEach((li, i) => { const nested = [...li.children].filter(n => /^(UL|OL)$/.test(n.nodeName)); const copy = li.cloneNode(true); [...copy.querySelectorAll('ul,ol')].forEach(n => n.remove()); const text = renderInline(copy).trim(); if (text) blocks.push({ type: 'paragraph', text: `${tag === 'OL' ? (Number(node.start) || 1) + i + '.' : '•'} ${text}` }); nested.forEach(n => walk({ childNodes: [n] })); }); if (node.querySelector('ul,ol')) notes.add('Lists use simple bullets or numbers. Check nested lists.'); }
        else if (tag === 'PRE') blocks.push({ type: 'code', text: node.textContent.trim() });
        else if (tag === 'HR') blocks.push({ type: 'divider' });
        else if (tag === 'P' || tag === 'LI' || tag === 'BLOCKQUOTE') { if (text) blocks.push({ type: tag === 'BLOCKQUOTE' ? 'quote' : 'paragraph', text: prefix + text }); }
        else { walk(node, prefix); flush(); }
      } else loose += renderInline(node);
    }
  };
  walk(root.content); flush();
  return result(title, blocks, [...notes]);
}

export async function fileImport(file, progress = () => {}, signal) {
  if (!file || file.size > MAX_FILE_BYTES) throw new Error('Choose a file up to 20 MB.');
  const ext = file.name.split('.').at(-1).toLowerCase(), title = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  if (ext === 'md' || ext === 'markdown') return markdownImport(await file.text(), title);
  if (ext === 'txt') return plainImport(await file.text(), title);
  if (ext !== 'pdf') throw new Error('Choose a PDF, Markdown (.md), or plain text (.txt) file.');
  const pdfjs = await import('./vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, useSystemFonts: false, disableFontFace: true });
  const abort = () => { task.destroy(); };
  signal?.addEventListener('abort', abort, { once: true });
  let pdf;
  try {
    pdf = await task.promise;
    if (pdf.numPages > 200) throw new Error('Choose a PDF with 200 pages or fewer, or split it into smaller files.');
    const pages = [], empty = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      signal?.throwIfAborted();
      progress(`Reading page ${n} of ${pdf.numPages}…`);
      const page = await pdf.getPage(n), content = await page.getTextContent();
      let text = '', last = null;
      for (const item of content.items) {
        if (!('str' in item)) continue;
        if (last && Math.abs(item.transform[5] - last.transform[5]) > Math.max(item.height, last.height) * 1.6) text += '\n\n';
        else if (last && Math.abs(item.transform[5] - last.transform[5]) > 2) text += '\n';
        else if (last && text && !/\s$/.test(text) && !/^\s/.test(item.str) && item.transform[4] - (last.transform[4] + last.width) > 1) text += ' ';
        text += item.str; if (item.hasEOL) text += '\n'; last = item;
      }
      if (!text.trim()) empty.push(n); else pages.push(text.trim());
      if (pages.join('').length > MAX_TEXT) throw new Error('This PDF is too long to import at once. Split it into smaller files.');
      page.cleanup();
    }
    if (!pages.length) throw new Error('This PDF has no selectable text. Use a text version or a scan with text recognition, then import again.');
    const imported = plainImport(pages.join('\n\n'), title);
    imported.notes.push('PDF import copies text only. Check reading order, paragraph breaks, tables and equations. Add images in Media.');
    if (empty.length) imported.notes.push(`No text was found on ${empty.length === 1 ? 'page' : 'pages'} ${empty.join(', ')}. Those pages were left out.`);
    return imported;
  } catch (e) {
    if (e.name === 'PasswordException') throw new Error('This PDF needs a password. Use an unlocked copy or export its text.');
    if (e.name === 'InvalidPDFException') throw new Error('This file could not be read as a PDF. Try exporting it again.');
    throw e;
  } finally { signal?.removeEventListener('abort', abort); await task.destroy(); }
}
