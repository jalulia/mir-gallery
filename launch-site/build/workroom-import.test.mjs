/* Real browser parsing and draft flows; Google/Supabase are local stand-ins, all other HTTPS is blocked. */
import { chromium } from 'playwright-core';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { mockTeam } from './workroom-mock.mjs';
const BASE = process.env.WORKROOM_BASE || 'http://127.0.0.1:4174';
const chrome = process.env.CHROME_BIN || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
const browser = await chromium.launch({ executablePath: chrome });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await mockTeam(context);
const page = await context.newPage(), errors = [];
page.on('pageerror', e => errors.push(e.message));
let count = 0;
const check = (name, value = true) => { assert.ok(value, name); console.log('PASS ' + name); count++; };
const fixture = {
  title: 'Shared memory', tabs: [{ tabProperties: { tabId: 't.first', title: 'Essay' }, documentTab: {
    body: { content: [
      { paragraph: { paragraphStyle: { namedStyleType: 'TITLE' }, elements: [{ textRun: { content: 'Shared memory\n' } }] } },
      { paragraph: { elements: [{ textRun: { content: 'Ideas become useful when ' } }, { textRun: { content: 'we can return to them', textStyle: { bold: true } } }, { textRun: { content: '.\n' } }] } },
      { paragraph: { paragraphStyle: { namedStyleType: 'HEADING_1' }, elements: [{ textRun: { content: 'What changes\n' } }] } },
      { paragraph: { bullet: { listId: 'list1' }, elements: [{ textRun: { content: 'Keep the context.\n' } }] } },
      { paragraph: { bullet: { listId: 'list1' }, elements: [{ textRun: { content: 'Make it available.\n' } }, { footnoteReference: { footnoteId: 'fn1' } }] } },
      { table: { tableRows: ['Topic|Action', 'Memory|Review'].map(row => ({ tableCells: row.split('|').map(text => ({ content: [{ paragraph: { elements: [{ textRun: { content: text + '\n' } }] } }] })) })) } },
      { paragraph: { elements: [{ inlineObjectElement: { inlineObjectId: 'image1' } }] } },
      { paragraph: { elements: [{ textRun: { content: 'Source', textStyle: { link: { url: 'https://example.com/research' } } } }] } },
    ] }, lists: { list1: { listProperties: { nestingLevels: [{ glyphType: 'DECIMAL', startNumber: 3 }] } } },
    footnotes: { fn1: { content: [{ paragraph: { elements: [{ textRun: { content: 'A note from the source.\n' } }] } }] } },
  }, childTabs: [{ tabProperties: { tabId: 't.second', title: 'Appendix' }, documentTab: { body: { content: [{ paragraph: { elements: [{ textRun: { content: 'Only the appendix text.\n' } }] } }] } } }] }],
};
const md = '# Working with memory\n\nAn **editable** introduction with a [source](https://example.com).\n\n## Keep the context\n\n1. First step\n2. Second step\n\n> A useful quotation.\n\n| Topic | Action |\n| --- | --- |\n| Context | Keep it |\n\n```js\nconst idea = 1;\n```\n\n![Diagram](https://example.com/image.png)';
function pdfFixture(text = 'A small PDF with selectable text.') {
  const stream = text ? `BT /F1 12 Tf 50 750 Td (${text}) Tj ET` : '';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
  let data = '%PDF-1.4\n', offsets = [0];
  objects.forEach((o, i) => { offsets.push(Buffer.byteLength(data)); data += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(data);
  data += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(data);
}
const content = async section => { await page.click('#v-content'); if (await page.locator('.nav-toggle').isVisible()) await page.locator('.nav-toggle').click(); await page.getByRole('navigation', { name: 'Content', exact: true }).getByRole('button', { name: section, exact: true }).click(); };
const open = async () => { await content('Essays'); await page.locator('.content-toolbar').getByRole('button', { name: 'Import document', exact: true }).click(); };
const upload = async (name, buffer, mimeType = 'text/plain') => { await page.getByRole('button', { name: 'Upload file', exact: true }).click(); await page.getByLabel('Document file', { exact: true }).setInputFiles({ name, mimeType, buffer }); };
const close = () => page.getByRole('button', { name: 'Cancel', exact: true }).click();
try {
  await page.goto(BASE + '/workroom/'); await page.waitForSelector('#v-content');
  const parsed = await page.evaluate(async ({ md, fixture }) => { const p = await import('./document-import.js'); return { md: p.markdownImport(md), doc: p.googleDocImport(fixture), tabs: p.googleDocTabs(fixture), other: p.googleDocImport(fixture, 't.second'), txt: p.plainImport('One\r\nline.\r\n\r\nTwo.'), pasted: p.pastedImport('<b style="font-weight:400"><h1>Title</h1><p>Text <span style="font-weight:700">bold</span></p><ol start="4"><li>Four<ul><li>Nested</li></ul></li><li>Five</li></ol><table><tr><td>Heading</td><td>Value</td></tr><tr><td>Row</td><td>Cell</td></tr></table><script>alert(1)</script><img src=x onerror=alert(1)></b>') }; }, { md, fixture });
  check('Markdown title, bold, links, headings, table, quote and code', parsed.md.title === 'Working with memory' && parsed.md.blocks.some(b => b.type === 'table') && parsed.md.blocks.some(b => b.type === 'quote') && parsed.md.blocks.some(b => b.type === 'code') && parsed.md.blocks[0].text.includes('**editable**'));
  check('Markdown images have an explicit import note', parsed.md.notes.some(n => n.includes('Images')));
  check('Google Docs title, headings, ordered list start, footnotes and tables', parsed.doc.title === 'Shared memory' && parsed.doc.blocks.some(b => b.text === '3. Keep the context.') && parsed.doc.blocks.some(b => b.text?.includes('[1] A note')) && parsed.doc.blocks.some(b => b.type === 'table'));
  check('Google Docs image loss is reported', parsed.doc.notes.some(n => n.includes('Images')));
  check('Nested document tabs are selectable and isolated', parsed.tabs.length === 2 && parsed.other.blocks.length === 1 && parsed.other.blocks[0].text === 'Only the appendix text.');
  check('Windows text retains paragraph boundaries', parsed.txt.blocks.length === 2 && parsed.txt.blocks[0].text === 'One\nline.');
  check('Pasted Docs keeps bold, nested lists and tables without scripts', parsed.pasted.title === 'Title' && parsed.pasted.blocks.some(b => b.text === 'Text **bold**') && parsed.pasted.blocks.some(b => b.text === '4. Four') && parsed.pasted.blocks.some(b => b.text === '• Nested') && parsed.pasted.blocks.some(b => b.type === 'table') && !JSON.stringify(parsed.pasted).includes('alert(1)'));
  const security = await page.evaluate(async () => { const p = await import('./document-import.js'); return { links: ['javascript:alert(1)', 'data:text/html,hi', 'https://example.com/a(b)'].map(p.safeImportLink), invalid: ['https://evil.com/document/d/1234567890/edit', 'https://docs.google.com.evil.com/document/d/1234567890/edit', 'https://docs.google.com/document/d/e/published'].map(u => { try { p.googleDocAddress(u); return false; } catch { return true; } }), raw: p.plainImport('{{untrusted.figure}}').blocks[0].text }; });
  check('Import URLs reject unsafe schemes and spoofed Google hosts', security.links[0] === '' && security.links[1] === '' && security.invalid.every(Boolean) && security.links[2].includes('%28'));
  check('Source braces cannot become verified figure references', !security.raw.includes('{{'));
  const originalCount = await page.evaluate(() => window.__mock.rows.documents.find(d => d.id === 'essays').draft.items.length);
  await open(); await upload('memory.md', Buffer.from(md)); await page.getByRole('button', { name: 'Create draft', exact: true }).waitFor();
  check('Preview does not create or save a page', await page.evaluate(() => window.__mock.rows.documents.find(d => d.id === 'essays').draft.items.length) === originalCount);
  check('Import dialog has no accessibility violations', (await new AxeBuilder({ page }).include('dialog').analyze()).violations.length === 0);
  mkdirSync(new URL('../workroom/proof/import/', import.meta.url), { recursive: true });
  await page.screenshot({ path: new URL('../workroom/proof/import/preview-1440.png', import.meta.url).pathname });
  await close(); check('Cancel leaves the draft untouched', await page.evaluate(() => window.__mock.rows.documents.find(d => d.id === 'essays').draft.items.length) === originalCount);
  await open(); await upload('memory.md', Buffer.from(md)); await page.getByRole('button', { name: 'Create draft', exact: true }).click();
  await page.waitForFunction(n => window.__mock.rows.documents.find(d => d.id === 'essays').draft.items.length === n + 1, originalCount);
  check('Imported essay autosaves as Draft', await page.evaluate(() => window.__mock.rows.documents.find(d => d.id === 'essays').draft.items.at(-1).status) === 'forthcoming');
  await page.click('#undo'); await page.waitForFunction(n => window.__mock.rows.documents.find(d => d.id === 'essays').draft.items.length === n, originalCount);
  check('Undo removes a new essay import'); await page.click('#redo');
  const importedRow = page.locator(`[data-item="items.${originalCount}"]`);
  await importedRow.getByRole('button', { name: 'Import document', exact: true }).click(); await upload('addition.txt', Buffer.from('A final paragraph.'));
  check('Existing body defaults to append', await page.getByLabel('Add this text', { exact: true }).inputValue() === 'append');
  await page.getByRole('button', { name: 'Add to page', exact: true }).click();
  await page.waitForFunction(() => window.__mock.rows.documents.find(d => d.id === 'essays').draft.items.at(-1).body.at(-1)?.text === 'A final paragraph.');
  const beforeReplace = await page.evaluate(() => window.__mock.rows.documents.find(d => d.id === 'essays').draft.items.at(-1));
  await importedRow.getByRole('button', { name: 'Import document', exact: true }).click(); await upload('replacement.txt', Buffer.from('Replacement body.'));
  await page.getByLabel('Add this text', { exact: true }).selectOption('replace'); await page.getByRole('button', { name: 'Replace body', exact: true }).click();
  await page.waitForFunction(() => window.__mock.rows.documents.find(d => d.id === 'essays').draft.items.at(-1).body[0]?.text === 'Replacement body.');
  check('Replace changes only the body', await page.evaluate(() => window.__mock.rows.documents.find(d => d.id === 'essays').draft.items.at(-1).title) === beforeReplace.title);
  await page.click('#undo'); await page.waitForFunction(n => window.__mock.rows.documents.find(d => d.id === 'essays').draft.items.at(-1).body.length === n, beforeReplace.body.length);
  check('Undo restores the whole previous body');
  await open(); await upload('sample.pdf', pdfFixture(), 'application/pdf'); await page.getByRole('button', { name: 'Create draft', exact: true }).waitFor();
  check('Real PDF.js extracts selectable text', (await page.getByRole('region', { name: 'Imported text preview' }).innerText()).includes('selectable text'));
  check('PDF review explains text-only import', (await page.locator('.import-notes').innerText()).includes('text only'));
  await close(); await open(); await upload('scan.pdf', pdfFixture(''), 'application/pdf');
  await page.getByRole('alert').filter({ hasText: 'no selectable text' }).waitFor(); check('Scanned PDF has an actionable message'); await close();
  await open(); await upload('broken.pdf', Buffer.from('%PDF-1.4 broken'), 'application/pdf'); await page.getByRole('alert').filter({ hasText: 'could not be read as a PDF' }).waitFor(); check('Invalid PDF is recoverable'); await close();
  await open(); await upload('too-big.txt', Buffer.alloc(20 * 1024 * 1024 + 1)); await page.getByRole('alert').filter({ hasText: '20 MB' }).waitFor(); check('Large files are rejected before parsing'); await close();
  await content('Whitepaper'); await page.locator('.content-toolbar').getByRole('button', { name: 'Import document', exact: true }).click(); await upload('paper.txt', Buffer.from('A short whitepaper body.'));
  check('Whitepaper import offers a version', await page.getByLabel('Create as', { exact: true }).inputValue() === 'whitepaper');
  await page.getByLabel('Version', { exact: true }).fill('9.0'); await page.getByRole('button', { name: 'Create draft', exact: true }).click(); await page.waitForFunction(() => window.__mock.rows.documents.some(d => d.id === 'whitepaper-9.0'));
  check('Whitepaper import uses the existing document schema', await page.evaluate(() => window.__mock.rows.documents.find(d => d.id === 'whitepaper-9.0').draft.body[0]?.text) === 'A short whitepaper body.');
  await open(); await page.getByLabel('Google Docs link', { exact: true }).fill('https://docs.google.com/document/d/1234567890_sample/edit'); await page.getByRole('button', { name: 'Preview import', exact: true }).click();
  await page.getByRole('button', { name: 'Connect Google Docs', exact: true }).waitFor(); check('Private Docs requests connection only when needed');
  await page.getByRole('button', { name: 'Connect Google Docs', exact: true }).click();
  await page.waitForFunction(() => window.__mock.oauth.length);
  const oauth = await page.evaluate(() => ({ call: window.__mock.oauth[0], pending: JSON.parse(sessionStorage.getItem('mg-workroom:pending-import')), published: window.__mock.published }));
  check('OAuth asks only for Docs read access and retains import destination', oauth.call.options.scopes === 'https://www.googleapis.com/auth/documents.readonly' && oauth.pending.url.includes('1234567890_sample') && oauth.pending.email === 'editor@example.test' && !oauth.published);
  await page.reload(); await page.waitForSelector('.import-dialog'); check('Import dialog resumes after Google sign-in'); await close();
  await page.evaluate(() => { window.__mock.providerToken = 'local-docs-token'; });
  let requests = [];
  await context.route('https://docs.googleapis.com/**', route => { requests.push({ url: route.request().url(), auth: route.request().headers().authorization }); return route.fulfill({ json: fixture, headers: { 'Access-Control-Allow-Origin': '*' } }); });
  await open(); await page.getByLabel('Google Docs link', { exact: true }).fill('https://docs.google.com/document/d/1234567890_sample/edit?tab=t.second'); await page.getByRole('button', { name: 'Preview import', exact: true }).click(); await page.getByLabel('Document tab', { exact: true }).waitFor();
  check('Google link opens its selected tab', await page.getByLabel('Document tab', { exact: true }).inputValue() === 't.second' && (await page.getByRole('region', { name: 'Imported text preview' }).innerText()).includes('appendix'));
  await page.getByLabel('Document tab', { exact: true }).selectOption('t.first'); check('Tab selection updates the preview', (await page.getByRole('region', { name: 'Imported text preview' }).innerText()).includes('Keep the context'));
  check('Google request is read-only and excludes pending suggestions', requests.length === 1 && requests[0].auth === 'Bearer local-docs-token' && requests[0].url.includes('PREVIEW_WITHOUT_SUGGESTIONS'));
  await page.getByRole('button', { name: 'Create draft', exact: true }).click();
  await page.waitForFunction(() => window.__mock.rows.documents.find(d => d.id === 'essays').draft.items.some(i => i.title === 'Shared memory'));
  check('Google Doc becomes an editable draft');
  for (const [status, reason, message] of [[401, 'UNAUTHENTICATED', 'Connect Google Docs'], [403, 'ACCESS_TOKEN_SCOPE_INSUFFICIENT', 'Connect Google Docs'], [403, 'PERMISSION_DENIED', 'cannot open that document']]) {
    await context.unroute('https://docs.googleapis.com/**');
    await context.route('https://docs.googleapis.com/**', route => route.fulfill({ status, json: { error: { details: [{ reason }] } } }));
    await open(); await page.getByLabel('Google Docs link', { exact: true }).fill('https://docs.google.com/document/d/1234567890_sample/edit'); await page.getByRole('button', { name: 'Preview import', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: message }).waitFor(); check('Google error recovery: ' + reason); await close();
  }
  await context.unroute('https://docs.googleapis.com/**');
  await context.route('https://docs.googleapis.com/**', route => route.fulfill({ json: { ...fixture, tabs: [{ tabProperties: { tabId: 't.empty', title: 'Empty tab' }, documentTab: { body: { content: [] } } }, ...fixture.tabs] } }));
  await open(); await page.getByLabel('Google Docs link', { exact: true }).fill('https://docs.google.com/document/d/1234567890_sample/edit?tab=t.empty'); await page.getByRole('button', { name: 'Preview import', exact: true }).click(); await page.getByLabel('Document tab', { exact: true }).waitFor();
  check('An empty Google tab cannot create an empty draft', await page.getByRole('button', { name: 'Create draft', exact: true }).isDisabled());
  await page.getByLabel('Document tab', { exact: true }).selectOption('t.first'); check('Another tab can be chosen without starting again', await page.getByRole('button', { name: 'Create draft', exact: true }).isEnabled()); await close();
  await context.unroute('https://docs.googleapis.com/**');
  await context.route('https://docs.googleapis.com/**', route => route.fulfill({ status: 403, json: { error: { details: [{ reason: 'SERVICE_DISABLED' }] } } }));
  await open(); await page.getByLabel('Google Docs link', { exact: true }).fill('https://docs.google.com/document/d/1234567890_sample/edit'); await page.getByRole('button', { name: 'Preview import', exact: true }).click(); await page.getByRole('alert').filter({ hasText: 'team admin' }).waitFor(); check('Disabled Google API offers a working fallback');
  await page.getByRole('button', { name: 'Paste text', exact: true }).click();
  await page.getByRole('textbox', { name: 'Paste document text' }).evaluate(el => { const data = new DataTransfer(); data.setData('text/html', '<h1>Pasted document</h1><p>Clean <strong>text</strong> from Docs.</p>'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); });
  check('Pasting a document goes straight to review', await page.getByLabel('Page title', { exact: true }).inputValue() === 'Pasted document');
  for (const width of [1440, 1100, 820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    check('Import fits at ' + width, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('dialog').getBoundingClientRect().right <= innerWidth));
    if (width === 390) await page.screenshot({ path: new URL('../workroom/proof/import/preview-390.png', import.meta.url).pathname });
  }
  check('Mobile import dialog has no accessibility violations', (await new AxeBuilder({ page }).include('dialog').analyze()).violations.length === 0);
  await close(); check('No publish or file upload occurred', await page.evaluate(() => !window.__mock.published && !window.__mock.uploads.length));
  check('No browser errors', errors.length === 0);
  console.log(`\n${count} import checks passed.`);
} finally { await browser.close(); }
