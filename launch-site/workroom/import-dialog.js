import { fileImport, pastedImport, googleDocAddress, readGoogleDoc, googleDocTabs, googleDocImport, safeImportLink } from './document-import.js';

/* A read-only staging area. Only the final action hands blocks to the draft editor. */
export function importDialog({ h, type = 'essay', target = null, version = '1.0', resume = null, getToken, connect, apply }) {
  let method = resume?.method || 'link', imported = null, google = null, request = null, busy = false;
  let title = '', selectedTab = '', mode = target?.bodyLength ? 'append' : 'replace';
  const error = h('p', { class: 'msg', role: 'alert', hidden: true });
  const status = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite' });
  const source = h('div', { class: 'field-stack' }), review = h('div', { class: 'import-review', hidden: true });
  const tabs = h('div', { class: 'import-methods', role: 'group', 'aria-label': 'Import from' });
  const cancel = h('button', { class: 'b', onclick: close }, 'Cancel');
  const back = h('button', { class: 'b', hidden: true, onclick: () => { imported = null; google = null; file.value = ''; showSource(); } }, 'Back');
  const submit = h('button', { class: 'b solid', onclick: read }, 'Preview import');
  const footer = h('div', { class: 'dlg-f' }, cancel, back, h('span', { class: 'grow' }), submit);
  const dlg = h('dialog', { class: 'import-dialog' }, h('div', { class: 'dlg' },
    h('div', { class: 'dlg-h' }, h('h2', null, 'Import document'), h('p', { class: 'mut' }, target ? `Add text to “${target.title}”.` : 'Bring a document into an essay or whitepaper draft.')),
    h('div', { class: 'dlg-b' }, error, tabs, source, status, review), footer));
  const link = h('input', { type: 'url', 'aria-label': 'Google Docs link', placeholder: 'https://docs.google.com/document/d/…/edit', value: resume?.url || '', oninput: () => { error.hidden = true; connectButton.hidden = true; } });
  const file = h('input', { type: 'file', accept: '.pdf,.md,.markdown,.txt', 'aria-label': 'Document file', onchange: read });
  const paste = h('div', { class: 'rich-input import-paste', contenteditable: 'true', role: 'textbox', 'aria-label': 'Paste document text', 'aria-multiline': 'true', onpaste: e => {
    e.preventDefault(); e.stopPropagation();
    try { imported = pastedImport(e.clipboardData.getData('text/html'), e.clipboardData.getData('text/plain')); showReview(); }
    catch (e) { fail(e); }
  } });
  const connectButton = h('button', { class: 'b', hidden: true, onclick: async () => {
    try {
      googleDocAddress(link.value); setBusy(true, 'Saving your changes before connecting…');
      await connect({ url: link.value.trim(), method: 'link', type, target, version });
    } catch (e) { fail(e); setBusy(false); }
  } }, 'Connect Google Docs');
  function close() { request?.abort(); dlg.close(); dlg.remove(); }
  dlg.addEventListener('cancel', e => { if (busy && submit.textContent === 'Importing…') e.preventDefault(); else close(); });
  function fail(e) { error.hidden = false; error.textContent = e.name === 'AbortError' ? 'Reading took too long. Try again, or choose another import method.' : e.message || 'The document could not be read. Try again.'; }
  function setBusy(value, message = '') {
    busy = value; submit.disabled = value || (imported && !imported.blocks.length); cancel.disabled = value && message === 'Importing…';
    tabs.querySelectorAll('button').forEach(b => b.disabled = value); source.querySelectorAll('input,button').forEach(b => b.disabled = value);
    status.textContent = message;
  }
  function showSource() {
    review.hidden = true; source.hidden = false; tabs.hidden = false; back.hidden = true; status.textContent = ''; error.hidden = true;
    submit.textContent = 'Preview import'; submit.hidden = method === 'file';
    tabs.replaceChildren(...[['link', 'Google Docs'], ['file', 'Upload file'], ['paste', 'Paste text']].map(([value, label]) => h('button', { class: 'b', 'aria-pressed': String(method === value), onclick: () => { method = value; showSource(); } }, label)));
    const label = (name, control) => h('label', { class: 'f' }, h('span', null, name), control);
    if (method === 'link') source.replaceChildren(label('Google Docs link', link), h('p', { class: 'hint' }, 'Use a document you can open with your Google account. The original stays in Google Docs.'), connectButton);
    if (method === 'file') source.replaceChildren(label('Choose a document', file), h('p', { class: 'hint' }, 'PDF, Markdown (.md) or plain text (.txt). Up to 20 MB. PDFs need selectable text.'), h('p', { class: 'hint' }, 'Files are read on your device. Add a PDF in Downloads separately if visitors should be able to download it.'));
    if (method === 'paste') source.replaceChildren(h('p', { class: 'hint' }, 'In Google Docs, select the text, copy it, then paste here.'), paste);
  }
  async function read() {
    if (busy) return;
    if (imported) return commit();
    error.hidden = true; setBusy(true, 'Reading document…');
    request = new AbortController(); const timeout = setTimeout(() => request.abort(), 25000);
    try {
      if (method === 'file') { if (!file.files[0]) return; imported = await fileImport(file.files[0], text => { status.textContent = text; }, request.signal); }
      else if (method === 'paste') imported = pastedImport('', paste.innerText);
      else {
        const loaded = await readGoogleDoc(link.value, await getToken(), request.signal);
        google = loaded.data; selectedTab = loaded.tab;
        selectGoogleTab();
      }
      if (dlg.isConnected) showReview();
    } catch (e) { if (dlg.isConnected) { fail(e); connectButton.hidden = !e.connect; } }
    finally { clearTimeout(timeout); setBusy(false); }
  }
  function selectGoogleTab() {
    try { imported = googleDocImport(google, selectedTab); selectedTab = imported.tab; }
    catch (e) { if (!e.empty) throw e; imported = { title: google.title || '', blocks: [], notes: ['This tab has no text to import. Choose another tab.'] }; }
  }
  function previewBlock(b) {
    const text = value => {
      const source = String(value || ''), parts = []; let offset = 0;
      for (const m of source.matchAll(/\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g)) {
        parts.push(source.slice(offset, m.index));
        parts.push(m[1] ? h('strong', null, m[1]) : m[2] ? h('code', null, m[2]) : safeImportLink(m[4]) ? h('a', { href: safeImportLink(m[4]), target: '_blank', rel: 'noopener noreferrer' }, m[3]) : m[3]);
        offset = m.index + m[0].length;
      }
      parts.push(source.slice(offset)); return parts;
    };
    if (b.type === 'divider') return h('hr');
    if (b.type === 'table') return h('div', { class: 'import-table' }, h('table', { class: 't' }, h('thead', null, h('tr', null, b.columns.map(c => h('th', { scope: 'col' }, text(c))))), h('tbody', null, b.rows.map(r => h('tr', null, h('th', { scope: 'row' }, text(r.label)), r.cells.map(c => h('td', null, text(c))))))));
    return h(b.type === 'heading' ? 'h3' : b.type === 'quote' ? 'blockquote' : b.type === 'code' ? 'pre' : 'p', null, text(b.text));
  }
  function showReview() {
    error.hidden = true; status.textContent = ''; source.hidden = true; tabs.hidden = true; review.hidden = false; back.hidden = false; submit.hidden = false;
    title = imported.title || (method === 'paste' ? '' : 'Untitled document');
    const controls = h('div', { class: 'field-stack' });
    const input = (name, value, oninput) => h('label', { class: 'f' }, h('span', null, name), h('input', { type: 'text', 'aria-label': name, value, oninput: e => oninput(e.target.value) }));
    const versionField = input('Version', version, v => version = v); versionField.hidden = type !== 'whitepaper';
    if (!target) controls.append(h('label', { class: 'f' }, h('span', null, 'Create as'), h('select', { 'aria-label': 'Create as', onchange: e => { type = e.target.value; versionField.hidden = type !== 'whitepaper'; } }, h('option', { value: 'essay', selected: type === 'essay' }, 'Essay'), h('option', { value: 'whitepaper', selected: type === 'whitepaper' }, 'Whitepaper version'))), input('Page title', title, v => title = v), versionField);
    else if (target.bodyLength) controls.append(h('label', { class: 'f' }, h('span', null, 'Add this text'), h('select', { 'aria-label': 'Add this text', onchange: e => { mode = e.target.value; updateAction(); } }, h('option', { value: 'append', selected: mode === 'append' }, 'Add to the end'), h('option', { value: 'replace', selected: mode === 'replace' }, 'Replace body'))));
    if (google) {
      const docTabs = googleDocTabs(google);
      if (docTabs.length > 1) controls.prepend(h('label', { class: 'f' }, h('span', null, 'Document tab'), h('select', { 'aria-label': 'Document tab', onchange: e => {
        try { selectedTab = e.target.value; selectGoogleTab(); showReview(); } catch (e) { fail(e); }
      } }, docTabs.map(t => h('option', { value: t.id, selected: t.id === selectedTab }, t.title)))), h('p', { class: 'hint' }, 'Only the selected tab will be imported.'));
    }
    const words = imported.blocks.map(b => b.text || (b.columns || []).join(' ') + ' ' + (b.rows || []).map(r => [r.label, ...r.cells].join(' ')).join(' ')).join(' ').match(/\S+/g)?.length || 0;
    review.replaceChildren(...[controls,
      imported.notes.length ? h('div', { class: 'import-notes' }, h('h3', null, 'Review these details'), h('ul', null, imported.notes.map(note => h('li', null, note)))) : null,
      h('div', { class: 'import-preview-heading' }, h('h3', null, 'Preview'), h('span', { class: 'mut' }, `${words.toLocaleString()} words`)),
      h('div', { class: 'import-preview', tabindex: '0', role: 'region', 'aria-label': 'Imported text preview' }, imported.blocks.map(previewBlock)),
      h('p', { class: 'hint' }, google ? 'This copies the current text. Comments and unaccepted suggestions stay in Google Docs. Later edits there do not sync here.' : 'The text will be editable in the Workroom. Fonts and spacing follow the site.')].filter(Boolean));
    updateAction();
    dlg.querySelector('.dlg-b').scrollTop = 0;
  }
  function updateAction() {
    submit.disabled = !imported.blocks.length;
    submit.textContent = target ? (target.bodyLength ? mode === 'replace' ? 'Replace body' : 'Add to page' : 'Import text') : 'Create draft';
  }
  async function commit() {
    if (!imported.blocks.length) return;
    if (!target && !title.trim()) { fail(new Error('Give the page a title.')); return; }
    if (!target && type === 'essay' && [...title.trim()].length > 90) { fail(new Error('Use a page title of 90 characters or fewer.')); return; }
    error.hidden = true; setBusy(true, 'Importing…'); submit.textContent = 'Importing…'; back.disabled = true;
    try { await apply({ type, title: title.trim(), version: version.trim(), blocks: imported.blocks, target, mode }); close(); }
    catch (e) { fail(e); setBusy(false); back.disabled = false; updateAction(); }
  }
  document.body.append(dlg); showSource(); dlg.showModal();
  if (resume?.error) fail(new Error('Google Docs was not connected. Try again, or use Upload file or Paste text.'));
  else if (resume?.url) read();
  return dlg;
}
