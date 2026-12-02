/* The Workroom. Two views of the same documents: Live page (the real page, drawn from the draft) and Content
   (every field). Saving is automatic and changes nothing visitors see. Publish is the only control that does. */
import { assemble, pages } from '../src/render/assemble.js';
import { LANDING_FIELDS } from '../src/render/landing.js';
import { SCHEMAS, validate } from '../src/render/schemas.js';

const CFG = window.WORKROOM || {};
/* ?device opens the Workroom on this device only, with no sign-in: for trying it out. It cannot publish. */
const TEAM = !!(CFG.supabaseUrl && CFG.supabaseKey) && !new URLSearchParams(location.search).has('device');
const SITE = new URL('../', location.href).href;
const ADMIN_PATH = 'workroom';
const AUTOSAVE_MS = 1500;
const WIDTHS = [1440, 820, 390];
const $ = (s, r = document) => r.querySelector(s);

/* ---------- small DOM helper ---------- */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v; else if (k === 'checked') el.checked = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const clone = (x) => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const time = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const clock = (d = new Date()) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
function set(o, path, v) { const ks = path.split('.'); let a = o; for (const k of ks.slice(0, -1)) a = a[k] ??= {}; a[ks.at(-1)] = v; }

/* ---------- the documents ---------- */
const DOCS = [
  { id: 'landing', title: 'Landing and Floor', section: 'Pages' },
  { id: 'sheets', title: 'Floor drawer: What you get, Field books', section: 'Pages' },
  { id: 'research', title: 'Research', section: 'Pages' },
  { id: 'legal-terms', title: 'Terms', section: 'Pages' },
  { id: 'legal-privacy', title: 'Privacy', section: 'Pages' },
  { id: 'essays', title: 'Field Notes', section: 'Essays' },
  { id: 'faq', title: 'Questions', section: 'FAQ' },
  { id: 'settings', title: 'Settings', section: 'Settings' },
];
const SECTIONS = ['Pages', 'Essays', 'Whitepaper', 'FAQ', 'Figures', 'Downloads', 'Media', 'Inbox', 'Analytics', 'Settings', 'Team', 'Activity'];
const LIVE_PAGES = [
  { path: '', title: 'Landing and Floor', docs: ['landing', 'sheets', 'faq', 'settings'] },
  { path: 'research/', title: 'Research', docs: ['research', 'faq', 'settings'] },
  { path: 'essays/', title: 'Field Notes', docs: ['essays', 'settings'] },
  { path: 'faq/', title: 'Questions', docs: ['faq', 'settings'] },
  { path: 'terms/', title: 'Terms', docs: ['legal-terms', 'settings'] },
  { path: 'privacy/', title: 'Privacy', docs: ['legal-privacy', 'settings'] },
];

const S = {
  me: null, view: 'live', page: '', doc: 'landing', section: 'Pages', field: null, width: 1440,
  docs: new Map(),          /* id → { id, title, draft, version, live, liveAt, liveBy, status } */
  figures: [], liveFigures: [], media: [], downloads: [],
  sources: null, save: { state: 'saved', at: null }, looked: new Set(), job: null, raw: false,
};

/* ---------- the store: the team database, or this device ---------- */
const sb = TEAM ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey) : null;
const local = {
  key: (id) => `mg-workroom:${id}`,
  read(id) { try { return JSON.parse(localStorage.getItem(local.key(id))); } catch { return null; } },
  write(id, v) { localStorage.setItem(local.key(id), JSON.stringify(v)); },
};
async function fetchJson(path) { const r = await fetch(SITE + path, { cache: 'no-store' }); return r.ok ? r.json() : null; }

const store = {
  async load() {
    const ids = [...DOCS.map((d) => d.id)];
    const live = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await fetchJson(`content/${id}.json`)])));
    const rows = TEAM ? ((await sb.from('documents').select('*')).data || []) : [];
    for (const row of rows) if (!ids.includes(row.id)) { ids.push(row.id); live[row.id] = await fetchJson(`content/${row.id}.json`); }
    for (const id of ids) {
      const meta = DOCS.find((d) => d.id === id) || { id, title: id, section: id.startsWith('whitepaper-') ? 'Whitepaper' : 'Pages' };
      let row = rows.find((r) => r.id === id);
      if (TEAM && !row && live[id]) {
        const ins = await sb.from('documents').insert({ id, type: id.split('-')[0], title: meta.title, draft: live[id] }).select().single();
        row = ins.data;
      }
      const kept = TEAM ? null : local.read(id);
      S.docs.set(id, { ...meta, title: row?.title || meta.title, draft: clone(row?.draft ?? kept?.draft ?? live[id] ?? {}), version: row?.draft_version ?? kept?.version ?? 1,
        live: live[id], liveAt: row?.published_at || null, liveBy: row?.published_by || null, status: row?.status || 'draft', savedBy: row?.draft_updated_by || null });
      S.docs.get(id).snap = JSON.stringify(S.docs.get(id).draft);
    }
    const liveFigs = (await fetchJson('content/figures.json'))?.figures || [];
    S.liveFigures = liveFigs;
    if (TEAM) {
      let figs = (await sb.from('figures').select('*').order('key')).data || [];
      if (!figs.length && S.me.role === 'owner' && liveFigs.length) {
        await sb.from('figures').insert(liveFigs.map(({ verified_by, ...f }) => f));
        figs = (await sb.from('figures').select('*').order('key')).data || [];
      }
      S.figures = figs.length ? figs : liveFigs;
      S.media = (await sb.from('media').select('*').eq('archived', false)).data || [];
      S.downloads = (await sb.from('downloads').select('*').eq('archived', false)).data || [];
    } else { S.figures = local.read('figures')?.figures || liveFigs; S.downloads = local.read('downloads')?.items || []; }
    S.sources = { landing: await (await fetch(SITE + 'src/landing/index.html')).text(), main: await (await fetch(SITE + 'src/landing/js/main.js')).text(), field: await (await fetch(SITE + 'src/landing/js/field.js')).text(), isotype: await (await fetch(SITE + 'assets/brand/mindgut-isotype-positive.svg')).text() };
  },
  /* a save names the version it started from; if someone saved first, the database refuses it */
  async save(doc) {
    if (!TEAM) { doc.version += 1; local.write(doc.id, { draft: doc.draft, version: doc.version }); return { ok: true }; }
    const r = await sb.from('documents').update({ draft: doc.draft, draft_version: doc.version + 1 }).eq('id', doc.id).eq('draft_version', doc.version).select('draft_version');
    if (r.error || !r.data?.length) {
      const theirs = (await sb.from('documents').select('draft, draft_version, draft_updated_by').eq('id', doc.id).single()).data;
      return { ok: false, theirs };
    }
    doc.version = r.data[0].draft_version;
    return { ok: true };
  },
};

/* ---------- drafts, what is live, and what would change ---------- */
function contentSet(which) {
  const docs = {};
  for (const d of S.docs.values()) { const v = which === 'live' ? d.live : d.draft; if (v) docs[d.id] = v; }
  docs.figures = { figures: which === 'live' ? S.liveFigures : S.figures };
  docs.media = { items: S.media }; docs.downloads = { items: S.downloads };
  return docs;
}
function render(which) {
  const { c, ctx } = assemble(contentSet(which));
  return pages(c, ctx, S.sources);
}
/* The figures registry is published with everything else. It is compared by key, without the fields that only
   record who and when, so a change to a figure shows up as waiting to be published like any other edit. */
const FIG_FIELDS = ['label', 'value', 'display', 'unit', 'split', 'metric', 'reader_model', 'n_correct', 'n_total', 'source', 'locator', 'status', 'details_pending', 'notes'];
const figShape = (list) => Object.fromEntries((list || []).map((f) => [f.key, Object.fromEntries(FIG_FIELDS.map((k) => [k, f[k] ?? null]))]));
const registry = () => ({ id: 'figures', title: 'Figures', registry: true, draft: figShape(S.figures), live: figShape(S.liveFigures), status: 'published' });
const changed = () => { const docs = [...S.docs.values()].filter((d) => d.live ? !same(d.draft, d.live) : Object.keys(d.draft).length > 0); const r = registry(); return same(r.draft, r.live) ? docs : [...docs, r]; };
function flatten(v, path = '', out = {}) {
  if (v && typeof v === 'object') { for (const [k, x] of Object.entries(v)) flatten(x, path ? `${path}.${k}` : k, out); if (!Object.keys(v).length) out[path] = Array.isArray(v) ? '[]' : '{}'; }
  else out[path] = v === null || v === undefined ? '' : String(v);
  return out;
}
function diff(doc) {
  const a = flatten(doc.live || {}), b = flatten(doc.draft);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !k.startsWith('limits.') && a[k] !== b[k]).map((k) => ({ path: k, was: a[k] ?? '', now: b[k] ?? '' }));
}
function stateOf(doc) {
  if (doc.status === 'archived') return { text: 'Archived', changed: false };
  if (!doc.live) return { text: 'Draft only', changed: true };
  const n = diff(doc).length;
  return n ? { text: `Live, with unpublished changes (${n})`, changed: true } : { text: 'Live', changed: false };
}
/* pages whose built HTML would differ: this is the number on the Publish button */
function affectedPages() {
  let live, draft;
  try { live = render('live'); } catch { live = new Map(); }
  try { draft = render('draft'); } catch (e) { return { count: changed().length, error: e.message, paths: [] }; }
  const paths = [...draft.keys()].filter((p) => p.endsWith('.html') && draft.get(p) !== live.get(p));
  return { count: paths.length, paths, error: null };
}
function problems() {
  const out = [];
  for (const d of changed()) {
    if (d.registry) continue;
    const schema = SCHEMAS[d.id] || (d.id.startsWith('legal-') ? SCHEMAS.legal : d.id.startsWith('whitepaper-') ? SCHEMAS.whitepaper : null);
    if (schema) for (const e of validate(d.draft, schema)) out.push({ level: 'error', text: `${d.title}: ${e.replace(/^\$\.?/, '')}` });
    if (d.id === 'landing') for (const f of tierB(d)) if (!S.looked.has(f.id)) out.push({ level: 'error', text: `${f.label}: this line is layout-sensitive. Look at it at 1440, 820 and 390, then tick “Looked at all three”.` });
  }
  try { render('draft'); } catch (e) { out.push({ level: 'error', text: e.message }); }
  for (const f of S.figures) if (f.status === 'verified' && f.details_pending?.length) { out.push({ level: 'warn', text: 'Some verified figures still have methods detail pending. They publish with the note “Methods detail to follow.”' }); break; }
  return out;
}
function tierB(doc) {
  const lim = doc.draft.limits || {};
  return LANDING_FIELDS.filter((f) => (lim[f.id]?.tier || lim[f.id + '.sub']?.tier) === 'B' && !same(get(doc.draft, f.id), get(doc.live || {}, f.id)));
}

/* ---------- saving ---------- */
let saveTimer = 0;
const dirty = new Set();
/* ---------- undo and redo ----------
   Every change to a draft is kept as a step: the document as it was and as it became. Typing in one field within
   a moment is one step. Undo and Redo walk those steps for this sitting; nothing is published by either. */
const undone = [], redone = [];
function step(doc, own) {
  const now = JSON.stringify(doc.draft); if (doc.snap === undefined || now === doc.snap) { doc.snap = now; return; }
  const a = flatten(JSON.parse(doc.snap)), b = flatten(doc.draft), path = Object.keys({ ...a, ...b }).find((k) => a[k] !== b[k]) || '';
  const label = `${doc.title}${path ? ' · ' + fieldName(doc, path) : ''}`, last = undone.at(-1), t = Date.now();
  if (!own && last && !last.own && last.id === doc.id && last.label === label && t - last.t < 1500) { last.after = now; last.t = t; }   /* a line typed on the page and saved with Enter is always a step of its own */
  else { undone.push({ id: doc.id, before: doc.snap, after: now, label, t, own: !!own }); if (undone.length > 300) undone.shift(); }
  redone.length = 0; doc.snap = now;
}
function travel(from, to, side) {
  const e = from.pop(); if (!e) return;
  const doc = S.docs.get(e.id); if (!doc) return;
  doc.draft = JSON.parse(e[side]); doc.snap = e[side]; to.push(e);
  dirty.add(doc.id); S.save = { state: 'saving' }; clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, AUTOSAVE_MS);
  paint();
}
const undo = () => travel(undone, redone, 'before'), redo = () => travel(redone, undone, 'after');

/* opts.preview === false: the page already shows the change (it was typed there), so it is not drawn again */
function touch(doc, opts = {}) {
  step(doc, opts.own);
  dirty.add(doc.id); S.save = { state: 'saving' }; paintTop(); paintLists();
  clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, AUTOSAVE_MS);
  if (opts.preview !== false) schedulePreview();
}
async function saveNow() {
  clearTimeout(saveTimer);
  for (const id of [...dirty]) {
    const doc = S.docs.get(id);
    try {
      const r = navigator.onLine === false ? null : await store.save(doc);
      if (!r) { local.write(id, { draft: doc.draft, version: doc.version }); S.save = { state: 'offline' }; continue; }
      if (!r.ok) { conflict(doc, r.theirs); return; }
      dirty.delete(id);
    } catch { local.write(id, { draft: doc.draft, version: doc.version }); S.save = { state: 'offline' }; }
  }
  if (!dirty.size) S.save = { state: 'saved', at: new Date() };
  paintTop();
}
addEventListener('online', () => { if (dirty.size) saveNow(); });
function conflict(doc, theirs) {
  const mine = flatten(doc.draft), other = flatten(theirs.draft);
  const keys = Object.keys({ ...mine, ...other }).filter((k) => mine[k] !== other[k]);
  const pick = Object.fromEntries(keys.map((k) => [k, 'mine']));
  const dlg = h('dialog', null, h('div', { class: 'dlg' },
    h('div', { class: 'dlg-h' }, h('h2', null, `${theirs.draft_updated_by || 'Someone'} saved “${doc.title}” while you were editing`), h('p', { class: 'mut' }, 'Choose which value to keep for each field that differs. Nothing is lost until you choose.')),
    h('div', { class: 'dlg-b' }, keys.map((k) => h('div', { class: 'diff' }, h('span', { class: 'p' }, k),
      h('label', { class: 'chk' }, h('input', { type: 'radio', name: k, checked: true, onchange: () => { pick[k] = 'mine'; } }), 'Keep mine: ', mine[k] ?? ''),
      h('label', { class: 'chk' }, h('input', { type: 'radio', name: k, onchange: () => { pick[k] = 'theirs'; } }), 'Keep theirs: ', other[k] ?? '')))),
    h('div', { class: 'dlg-f' }, h('span', { class: 'grow' }), h('button', { class: 'b solid', onclick: () => {
      const merged = clone(theirs.draft);
      for (const k of keys) if (pick[k] === 'mine') set(merged, k, get(doc.draft, k));
      doc.draft = merged; doc.version = theirs.draft_version; dlg.close(); dlg.remove(); touch(doc); paint();
    } }, 'Save my choices'))));
  document.body.append(dlg); dlg.showModal();
}

/* ---------- sign-in ---------- */
const ERRORS = { domain: `Use your ${CFG.domain || 'impossibleoutcomes.co'} Google account.`, off: 'Your access is turned off. Ask Julia.', google: 'Google sign-in failed. Try again.' };
function gate(error) {
  const app = $('#app'); app.replaceChildren();
  app.append(h('div', { class: 'gate' }, h('div', { class: 'gate-in' },
    h('img', { src: '../assets/brand/mindgut-isotype-positive.svg', alt: 'Mindgut', width: 48, height: 47 }),
    TEAM ? h('button', { class: 'b solid', onclick: signIn }, 'Sign in with Google')
         : h('button', { class: 'b solid', onclick: () => start({ email: 'this device', name: 'This device', role: 'owner' }) }, 'Open on this device'),
    error ? h('p', { class: 'err', role: 'alert' }, ERRORS[error]) : null,
    TEAM ? null : h('p', { class: 'note' }, 'The team database is not connected yet. Drafts stay on this device, and Publish is off.'))));
}
async function signIn() {
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { hd: CFG.domain || 'impossibleoutcomes.co', prompt: 'select_account' } } });
  if (error) gate('google');
}
async function boot() {
  if (!TEAM) return gate();
  if (/[?#&]error=/.test(location.href)) { history.replaceState(null, '', location.pathname); return gate(/domain|impossibleoutcomes/i.test(decodeURIComponent(location.href)) ? 'domain' : 'google'); }
  const { data } = await sb.auth.getSession();
  if (!data.session) return gate();
  const email = (data.session.user.email || '').toLowerCase();
  const row = (await sb.from('editors').select('*').eq('email', email).maybeSingle()).data;
  if (!row) { await sb.auth.signOut(); return gate('domain'); }
  if (!row.active) { await sb.auth.signOut(); return gate('off'); }
  sb.rpc('launch_touch'); sb.rpc('launch_log', { action: 'sign_in' });
  sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') gate(); });
  start(row);
}
async function start(me) {
  S.me = me;
  $('#app').replaceChildren(h('div', { class: 'gate' }, h('p', { class: 'mut' }, 'Opening…')));
  await store.load();
  shell(); paint();
}

/* ---------- shell ---------- */
function shell() {
  const app = $('#app'); app.replaceChildren();
  app.append(h('div', { class: 'shell' },
    h('header', { class: 'top', id: 'top' }),
    h('div', { class: 'banner', id: 'banner' }, TEAM ? '' : 'Not connected to the team database. Changes stay on this device and cannot be published.'),
    h('main', { class: 'work', id: 'work' })));
  addEventListener('keydown', (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'k' && !e.shiftKey) { e.preventDefault(); palette(); }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveNow(); }
    if (mod && e.key.toLowerCase() === 'z' && !e.target.closest('input, textarea, select, [contenteditable]')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    if (mod && e.shiftKey && e.key.toLowerCase() === 'p') { e.preventDefault(); publishDialog(); }
  });
  addEventListener('beforeunload', (e) => { if (dirty.size) { saveNow(); e.preventDefault(); } });
}
/* The top bar is built once and then only updated, so a press on Publish is never lost to a redraw that an
   autosave or a field's change event happened to start between the press and the release. */
function paintTop() {
  const top = $('#top'); if (!top) return;
  if (!top.firstChild) top.append(...[
    h('div', { class: 'id' }, h('img', { src: '../assets/brand/mindgut-isotype-positive.svg', alt: '' }), 'Workroom'),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'View' },
      h('button', { id: 'v-live', onclick: () => { S.view = 'live'; paint(); } }, 'Live page'),
      h('button', { id: 'v-content', onclick: () => { S.view = 'content'; paint(); } }, 'Content')),
    h('button', { class: 'b sm', onclick: palette, title: 'Jump to a document (⌘K)' }, 'Jump to… ⌘K'),
    h('button', { class: 'b sm', id: 'undo', onclick: undo }, 'Undo'),
    h('button', { class: 'b sm', id: 'redo', onclick: redo }, 'Redo'),
    h('span', { class: 'grow' }),
    h('span', { class: 'save', id: 'save' }),
    h('span', { class: 'save', id: 'job' }),
    h('button', { class: 'b publish', id: 'publish', onclick: publishDialog }),
    h('span', { class: 'who' }, S.me.name || S.me.email),
    TEAM ? h('button', { class: 'b sm', onclick: async () => { await saveNow(); await sb.auth.signOut(); gate(); } }, 'Sign out') : null].filter(Boolean));
  const n = publishCount();
  $('#v-live').setAttribute('aria-pressed', String(S.view === 'live')); $('#v-content').setAttribute('aria-pressed', String(S.view === 'content'));
  $('#save').textContent = S.save.state === 'saving' ? 'Saving…' : S.save.state === 'offline' ? 'Offline · kept on this device' : S.save.at ? `Saved ${clock(S.save.at)}` : 'Saved';
  $('#job').textContent = S.job ? S.job.text : '';
  const u = $('#undo'), r = $('#redo');
  u.disabled = !undone.length; u.title = undone.length ? `Undo: ${undone.at(-1).label} (⌘Z)` : 'Nothing to undo';
  r.disabled = !redone.length; r.title = redone.length ? `Redo: ${redone.at(-1).label} (⇧⌘Z)` : 'Nothing to redo';
  const pub = $('#publish'); pub.disabled = n === 0; pub.textContent = n === 0 ? 'Nothing to publish' : `Publish ${n} ${n === 1 ? 'page' : 'pages'}`;
}
let countCache = { key: '', n: 0 };
function publishCount() {
  const key = JSON.stringify(changed().map((d) => [d.id, d.draft]));
  if (key !== countCache.key) countCache = { key, n: changed().length ? Math.max(1, affectedPages().count) : 0 };
  return countCache.n;
}
function paint() {
  const w = $('#work'), was = w.className, at = [...w.children].map((c) => c.scrollTop);
  let place = false; try { if (S.view === 'live' && $('#page')?.dataset.at === S.page) place = { y: $('#page').contentWindow.scrollY }; } catch { /* a new page: start at its top */ }
  paintTop(); w.className = `work ${S.view}`; w.replaceChildren(...(S.view === 'live' ? liveView() : contentView()));
  if (was === w.className) [...w.children].forEach((c, i) => { c.scrollTop = at[i] || 0; });   /* each column stays where it was scrolled */
  if (S.view === 'live') loadFrame(place);
}
function paintLists() { document.querySelectorAll('[data-state-for]').forEach((el) => { const st = stateOf(S.docs.get(el.dataset.stateFor)); el.textContent = st.text; el.classList.toggle('changed', st.changed); });
  document.querySelectorAll('[data-page-state]').forEach((el) => { const st = pageState(LIVE_PAGES.find((p) => (p.path || '/') === el.dataset.pageState)); el.textContent = st.text; el.classList.toggle('changed', st.changed); });
  const s = $('#strip'); if (s) s.replaceWith(strip()); }

/* ---------- Live page ---------- */
function pageState(p) {
  const ds = p.docs.map((id) => S.docs.get(id)).filter(Boolean), n = ds.reduce((a, d) => a + diff(d).length, 0);
  return n ? { text: `Live, with unpublished changes (${n})`, changed: true } : { text: 'Live', changed: false };
}
function strip() {
  const p = LIVE_PAGES.find((x) => x.path === S.page), st = pageState(p);
  const docs = p.docs.map((id) => S.docs.get(id)).filter((d) => d?.liveAt).sort((a, b) => (a.liveAt < b.liveAt ? 1 : -1));
  const when = docs[0] ? `the version published ${time(docs[0].liveAt)} by ${docs[0].liveBy}` : 'the version in the repository';
  return h('div', { class: 'strip', id: 'strip' },
    st.changed ? h('span', null, h('strong', null, 'Editing a draft. '), `Visitors see ${when}.`) : h('span', null, h('strong', null, 'Live. '), `Visitors see ${when}. Nothing here is waiting to be published.`),
    h('span', { class: 'grow', style: 'flex:1' }),
    h('a', { href: SITE + S.page }, 'View live'));
}
function liveView() {
  const pagesCol = h('nav', { class: 'col', 'aria-label': 'Pages' }, h('div', { class: 'col-h lab' }, 'Pages'),
    h('ul', { class: 'list' }, LIVE_PAGES.map((p) => { const st = pageState(p); return h('li', null, h('button', { 'aria-current': String(p.path === S.page), onclick: () => { S.page = p.path; S.field = null; paint(); } },
      h('span', { class: 't' }, p.title), h('span', { class: `state${st.changed ? ' changed' : ''}`, 'data-page-state': p.path || '/' }, st.text))); })));
  const stage = h('section', { class: 'col stagecol' }, strip(),
    h('div', { class: 'widths' }, h('span', { class: 'lab' }, 'Width'), WIDTHS.map((w) => h('button', { class: `b sm${S.width === w ? ' solid' : ''}`, onclick: () => { S.width = w; paint(); } }, String(w))),
      h('button', { class: `b sm${S.width === 0 ? ' solid' : ''}`, onclick: () => { S.width = 0; paint(); } }, 'Fit')),
    h('div', { class: 'frame', id: 'frame' }, h('iframe', { id: 'page', title: 'The page, drawn from the draft' })));
  return [pagesCol, stage, h('aside', { class: 'col', id: 'insp', 'aria-label': 'Fields' }, inspector())];
}
let previewTimer = 0;
let previewWaiting = false;
const typingOnPage = () => { try { return !!$('#page')?.contentDocument?.querySelector('.wr-edit'); } catch { return false; } };
/* The page is drawn again a moment after a change made in the inspector or in Content. It is never drawn again
   under a line that is being typed on the page: that redraw waits until the line is left. */
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => { if (S.view !== 'live') return; if (typingOnPage()) { previewWaiting = true; return; } previewWaiting = false; loadFrame(true); }, 700);
}
function loadFrame(keepPlace) {
  const frame = $('#page'), box = $('#frame'); if (!frame) return;
  if (typingOnPage()) { previewWaiting = true; return; }
  frame.style.height = '100px';
  const room = box.getBoundingClientRect(), w = S.width || Math.max(320, room.width - 28), scale = Math.min(1, (room.width - 28) / w);
  frame.style.width = w + 'px'; frame.style.height = Math.max(400, (room.height - 28) / scale) + 'px'; frame.style.zoom = scale;
  let html;
  try { html = render('draft').get(S.page ? S.page + 'index.html' : 'index.html'); } catch (e) { frame.srcdoc = `<body style="font:15px system-ui;padding:32px"><b>This draft cannot be drawn yet.</b><p>${e.message.replace(/</g, '&lt;')}</p></body>`; return; }
  const place = keepPlace && typeof keepPlace === 'object' ? keepPlace : keepPlace && frame.contentWindow ? { y: frame.contentWindow.scrollY } : null;
  /* The draft is written into the page from inside the page's own window, so it keeps the page's address and its
     relative links and files resolve as they do on the site. */
  const write = () => {
    const w = frame.contentWindow;
    frame.onload = () => { frame.onload = null; editLayer(frame); if (place) frame.contentWindow.scrollTo(0, place.y); if (S.field) show(S.field, true); };
    w.__draft = html;
    w.setTimeout(new w.Function('var h = window.__draft; document.open(); document.write(h); document.close();'), 0);
  };
  if (frame.dataset.at !== S.page) { frame.dataset.at = S.page; frame.onload = () => { frame.onload = null; write(); }; frame.src = SITE + S.page + '?edit'; } else write();
}
/* the edit layer lives only here: the public pages carry none of it */
/* ---------- typing on the page ----------
   Every plain line of the page's documents is found on the page by its own words, so a click on it edits it where
   it stands. Enter saves, Shift+Enter breaks the line where the field allows a break, Esc puts it back. Lines that
   carry links, bold or figures are edited in Content, where their marks are safe. */
const MARKS = /\*\*|\{\{|\]\(|`/;
const NOT_COPY = /(^|\.)(key|slug|id|type|kind|target|href|at|status|tone|endpoint|method|date|updated|media|file|sha256|version|from|unit|short|top|sub_key)$/;
const norm = (t) => String(t).replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
function lineOf(node, br) { let t = ''; node.childNodes.forEach((n) => { t += n.nodeType === 3 ? n.nodeValue.replace(/\n/g, br) : n.nodeName === 'BR' ? br : lineOf(n, br); }); return t; }
function pageLines() {
  const page = LIVE_PAGES.find((x) => x.path === S.page), byText = new Map();
  const add = (e) => { if (!byText.has(e.text)) byText.set(e.text, []); byText.get(e.text).push(e); };
  for (const id of page.docs) {
    const doc = S.docs.get(id); if (!doc) continue;
    const lim = doc.draft.limits || {};
    const limit = (path) => (lim[path] || lim[path.replace(/\.\d+$/, '')] || {}).limit || null;
    const walk = (v, path) => {
      if (/^(limits|seo|meta|frames|waitlist|analytics|auto_reply|kit)\b/.test(path)) return;
      if (typeof v === 'string') { if (v.trim().length > 1 && !MARKS.test(v) && !NOT_COPY.test(path)) add({ doc, path, text: norm(v), parts: false, limit: limit(path) }); }
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}.${i}`));
      else if (v && typeof v === 'object') {
        const parts = typeof v.lead === 'string' && typeof v.em === 'string';
        if (parts) add({ doc, path, text: norm(`${v.lead} ${v.em}`), parts: true, limit: limit(path) });
        for (const [k, x] of Object.entries(v)) if (!(parts && (k === 'lead' || k === 'em'))) walk(x, path ? `${path}.${k}` : k);
      }
    };
    walk(doc.draft, '');
  }
  return byText;
}
function editLayer(frame) {
  const d = frame.contentDocument, w = frame.contentWindow; if (!d || !d.body) return;
  d.head.append(Object.assign(d.createElement('style'), { textContent:
    '[data-wr].wr-on,.wr-hover{outline:1px dashed currentColor;outline-offset:3px;cursor:text}' +
    '[data-wr-path].wr-edit{outline:2px solid currentColor!important;outline-offset:3px;pointer-events:auto!important;cursor:text}' +
    '#wr-badge{position:fixed;left:12px;bottom:12px;z-index:2147483647;max-width:70vw;padding:7px 11px;border-radius:999px;background:#0b0b0b;color:#fff;font:500 12.5px/1.3 system-ui,sans-serif;letter-spacing:0;box-shadow:0 0 0 1.5px #fff;pointer-events:none}#wr-badge:empty{display:none}' }));
  const badge = d.createElement('div'); badge.id = 'wr-badge'; badge.setAttribute('aria-hidden', 'true'); d.body.append(badge);
  if (S.page === '') for (const f of LANDING_FIELDS) for (const sel of f.sel || []) d.querySelectorAll(sel).forEach((el) => { el.dataset.wr = f.id; el.title = f.label; });

  /* find each line on the page */
  const lines = pageLines();
  d.body.querySelectorAll('*').forEach((el) => {
    if (el.closest('script, style, noscript, #wr-badge, .fig-cite, [data-split], canvas, svg, input, textarea, select') || !el.childNodes.length) return;
    if ([...el.children].some((c) => c.nodeName !== 'BR' && c.nodeName !== 'EM')) return;
    const found = lines.get(norm(lineOf(el, ' '))); if (!found) return;
    const chrome = !!el.closest('header, nav, footer, .hud-over');
    const usable = found.filter((e) => !e.parts || el.querySelector('em'));
    const e = usable.find((x) => (x.doc.id === 'settings') === chrome) || usable[0]; if (!e) return;
    el.dataset.wrPath = `${e.doc.id}:${e.path}`; if (e.parts) el.dataset.wrParts = '1'; if (e.limit) el.dataset.wrLimit = e.limit;
    el.title = `${fieldName(e.doc, e.path)} · click to edit`;
  });

  /* The story's lines stand on planes that let the pointer through, and most of them are out of sight at any one
     place. So a press is matched against the lines that are visible under it, smallest first. */
  const seen = (el) => {
    const r = el.getBoundingClientRect(); if (r.width < 3 || r.height < 3) return false;
    for (let n = el; n && n !== d.body; n = n.parentElement) { const cs = w.getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.35) return false; }
    return true;
  };
  const under = (x, y) => {
    let best = null, area = Infinity;
    d.querySelectorAll('[data-wr-path], [data-wr]').forEach((el) => {
      const r = el.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top || y > r.bottom || !seen(el)) return;
      const a = r.width * r.height - (el.dataset.wrPath ? 1 : 0); if (a < area) { area = a; best = el; }
    });
    return best;
  };
  const hit = (e) => e.target.closest('[data-wr-path]') || (e.target.closest('a, button, input, summary, label, .after, header, footer') ? e.target.closest('[data-wr]') : under(e.clientX, e.clientY));
  let hovered = null;
  d.addEventListener('mousemove', (e) => { const el = hit(e); if (el === hovered) return; if (hovered) hovered.classList.remove('wr-hover'); hovered = el; if (el) el.classList.add('wr-hover'); }, { passive: true });

  const begin = (el, x, y) => {
    const [docId, path] = [el.dataset.wrPath.slice(0, el.dataset.wrPath.indexOf(':')), el.dataset.wrPath.slice(el.dataset.wrPath.indexOf(':') + 1)];
    const doc = S.docs.get(docId), was = get(doc.draft, path), before = el.innerHTML, parts = !!el.dataset.wrParts, limit = +el.dataset.wrLimit || 0;
    const breaks = /\|/.test(parts ? was.lead : was), br = breaks ? '|' : ' ';
    const read = () => {
      const tidy = (t) => t.replace(/[ \t ]+/g, ' ').replace(/ ?\| ?$/, '').trim();
      if (!parts) return tidy(lineOf(el, br));
      const em = el.querySelector('em'), rest = el.cloneNode(true); rest.querySelectorAll('em').forEach((x) => x.remove());
      return { ...was, lead: tidy(lineOf(rest, br)).replace(/\|$/, ''), em: em ? tidy(lineOf(em, ' ')) : '' };
    };
    const count = () => { const v = read(), n = [...(parts ? `${v.lead} ${v.em}` : v).replace(/\|/g, '')].length; badge.textContent = `${fieldName(doc, path)}${limit ? ` · ${n} / ${limit}${n > limit ? ' · over the limit' : ''}` : ''} · Enter saves · Esc cancels`; };
    let cancelled = false;
    el.contentEditable = 'plaintext-only'; if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
    el.classList.add('wr-edit'); el.classList.remove('wr-hover'); el.focus(); count();
    /* the caret goes where the press was */
    try { const r = d.caretRangeFromPoint ? d.caretRangeFromPoint(x, y) : null; if (r && el.contains(r.startContainer)) { const sel = w.getSelection(); sel.removeAllRanges(); sel.addRange(r); } } catch { /* the caret stays at the start */ }
    try { w.LI && w.LI.set && w.LI.set({ hold: true }); } catch { /* not the story */ }
    const key = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); cancelled = true; el.innerHTML = before; el.blur(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey && breaks) d.execCommand('insertLineBreak'); else if (!e.shiftKey) el.blur(); }
      else if (e.key === ' ' && el.closest('summary, button, a')) { e.preventDefault(); d.execCommand('insertText', false, ' '); }
    };
    const paste = (e) => { e.preventDefault(); d.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s+/g, ' ')); };
    const done = () => {
      el.removeEventListener('keydown', key); el.removeEventListener('keyup', stop); el.removeEventListener('input', count); el.removeEventListener('paste', paste);
      el.contentEditable = 'false'; el.removeAttribute('contenteditable'); el.classList.remove('wr-edit'); badge.textContent = '';
      const after = () => { if (previewWaiting) schedulePreview(); };
      if (cancelled) return after();
      const next = read();
      if (same(next, was)) { el.innerHTML = before; return after(); }
      set(doc.draft, path, next); touch(doc, { preview: false, own: true });
      /* the same line elsewhere on the page (the reading copy, a second plane) follows without a redraw */
      if (!parts) d.querySelectorAll('[data-wr-path]').forEach((o) => { if (o !== el && o.dataset.wrPath === el.dataset.wrPath && !o.children.length) o.textContent = String(next).replace(/\|/g, ' '); });
      const insp = $('#insp'); if (insp) { const y = insp.scrollTop; insp.replaceChildren(inspector()); insp.scrollTop = y; }
      after();
    };
    const stop = (e) => e.stopPropagation();
    el.addEventListener('keydown', key); el.addEventListener('keyup', stop); el.addEventListener('input', count); el.addEventListener('paste', paste);
    el.addEventListener('blur', done, { once: true });
  };
  d.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.target.closest('.wr-edit, input, textarea')) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); } });
  d.addEventListener('click', (e) => {
    if (e.target.closest('.wr-edit')) { e.stopPropagation(); return; }
    const el = hit(e); if (!el) return;
    if (el.dataset.wrPath) { e.preventDefault(); e.stopPropagation(); begin(el, e.clientX, e.clientY); return; }
    if (e.target.closest('a, button, input, summary')) return;
    e.preventDefault(); select(el.dataset.wr);
  }, true);
}
function select(id) { S.field = id; document.querySelectorAll('.field').forEach((el) => el.classList.toggle('sel', el.dataset.field === id)); const el = document.querySelector(`.field[data-field="${id}"]`); if (el) { el.scrollIntoView({ block: 'center' }); el.querySelector('input, textarea')?.focus({ preventScroll: true }); } }
function show(id, quiet) {
  const f = LANDING_FIELDS.find((x) => x.id === id), w = $('#page')?.contentWindow; if (!f || !w) return;
  try {
    if (f.floor) { w.document.querySelector(f.sel[0])?.scrollIntoView({ block: 'center' }); }
    else if (f.at && w.LI?.jump) { w.LI.jump(w.LI.at(f.at)); w.LI.set({ intro: 1, hold: true, settle: true }); }
    w.document.querySelectorAll('.wr-on').forEach((el) => el.classList.remove('wr-on'));
    w.document.querySelectorAll(`[data-wr="${id}"]`).forEach((el) => el.classList.add('wr-on'));
  } catch { /* the page is still loading */ }
  if (!quiet) select(id);
}
function inspector() {
  if (S.page !== '') {
    const p = LIVE_PAGES.find((x) => x.path === S.page), doc = S.docs.get(p.docs[0]);
    return h('div', { class: 'insp' }, h('div', { class: 'col-h lab' }, doc.title), form(doc.draft, '', doc, (k) => k === 'limits'));
  }
  const doc = S.docs.get('landing'), lim = doc.draft.limits || {};
  return h('div', { class: 'insp' }, h('div', { class: 'col-h lab' }, 'Landing fields'), LANDING_FIELDS.map((f) => {
    const meta = lim[f.id] || {}, tier = meta.tier || 'A', value = get(doc.draft, f.id);
    const isB = tier === 'B';
    return h('div', { class: `field${S.field === f.id ? ' sel' : ''}`, 'data-field': f.id },
      h('div', { class: 'field-h' }, h('span', { class: 'n' }, f.label), h('span', { class: 'badge', title: isB ? 'Layout-sensitive: look at three widths before publishing' : 'Free to edit within its limit' }, `${f.frame ? `Frame ${f.frame} · ` : ''}Tier ${tier}`)),
      fieldInput(doc, f, value, meta.limit),
      h('div', { class: 'row2' },
        f.at || f.floor ? h('button', { class: 'b sm', onclick: () => show(f.id) }, f.floor ? 'Show on the Floor' : 'Show in story') : null,
        isB ? h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: S.looked.has(f.id), onchange: (e) => { e.target.checked ? S.looked.add(f.id) : S.looked.delete(f.id); } }), 'Looked at all three') : null));
  }));
}
function counted(input, limit) {
  if (!limit) return input;
  const c = h('span', { class: 'count' });
  const upd = () => { const n = [...input.value.replace(/\|/g, '')].length; c.textContent = `${n} / ${limit}`; c.classList.toggle('over', n > limit); };
  input.addEventListener('input', upd); upd();
  return h('div', { style: 'display:grid;gap:3px' }, input, c);
}
function text(value, onchange, limit, label) {
  const long = String(value ?? '').length > 60;
  const el = long ? h('textarea', { rows: Math.min(8, Math.ceil(String(value).length / 44)) }) : h('input', { type: 'text' });
  el.value = value ?? '';
  el.addEventListener('input', () => onchange(el.value));
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { el.value = value ?? ''; onchange(el.value); el.blur(); } if (e.key === 'Enter' && !e.shiftKey && !long) el.blur(); });
  const body = counted(el, limit);
  return label ? h('label', { class: 'f' }, h('span', null, label), body) : body;
}
function fieldInput(doc, f, value, limit) {
  const put = (path, v) => { set(doc.draft, path, v); touch(doc); };
  if (f.kind === 'text') return text(value, (v) => put(f.id, v), limit);
  if (f.kind === 'words' || f.kind === 'list') return h('div', { style: 'display:grid;gap:6px' }, (value || []).map((v, i) => text(v, (nv) => { const a = [...get(doc.draft, f.id)]; a[i] = nv; put(f.id, a); }, limit)), f.kind === 'list' ? h('span', { class: 'state' }, 'A “|” marks where a line may break on a narrow screen.') : null);
  if (f.kind === 'parts') return h('div', { style: 'display:grid;gap:6px' }, Object.keys(value || {}).map((k) => text(value[k], (nv) => put(`${f.id}.${k}`, nv), k === 'sub' ? null : null, { kick: 'Opening word', a: 'First plane', lead: 'Lead', em: 'Emphasis', sub: 'Supporting line' }[k] || k)), h('span', { class: 'state' }, 'A “|” starts a new line in the story. Put one at the start of the emphasis to begin it on its own line.'));
  if (f.kind === 'image') return h('p', { class: 'state' }, value ? `Image ${value}` : 'No image yet. An image needs alt text and a reviewed mark from an owner or reviewer before it can publish.');
  return form(value, f.id, doc);
}

/* ---------- a form for any document ---------- */
function form(value, path, doc, skip = () => false) {
  const put = (p, v) => { set(doc.draft, p, v); touch(doc); };
  const at = (k) => (path ? `${path}.${k}` : String(k));
  if (Array.isArray(value) && (BLOCK_KEYS.includes(path.split('.').at(-1)) || (value.length && value.every((b) => b && BLOCK_TYPES.includes(b.type))))) return blockList(value, path, doc);
  if (Array.isArray(value)) return h('div', { style: 'display:grid;gap:8px' }, value.map((v, i) => (v && typeof v === 'object' ? h('fieldset', { class: v.archived ? 'is-archived' : null }, h('legend', null, `${i + 1}${v.title || v.question ? ' · ' + (v.title || v.question) : ''}${v.archived ? ' · Archived' : ''}`), itemTools(v, at(i), doc), form(v, at(i), doc, (k) => skip(k) || k === 'archived')) : text(v, (nv) => { const a = [...get(doc.draft, path)]; a[i] = nv; put(path, a); }))));
  if (value && typeof value === 'object') return h('div', { style: 'display:grid;gap:8px' }, Object.entries(value).filter(([k]) => !skip(k)).map(([k, v]) => {
    if (typeof v === 'boolean') return h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: v, onchange: (e) => put(at(k), e.target.checked) }), k);
    if (v && typeof v === 'object') return h('fieldset', null, h('legend', null, k), form(v, at(k), doc, skip));
    return text(v, (nv) => put(at(k), typeof v === 'number' ? Number(nv) : nv), null, k);
  }));
  return text(value, (nv) => put(path, nv));
}

/* ---------- taking things off the site, and putting them back ----------
   An essay, a question or a whitepaper version can leave the site without being lost. Each button says what it
   will do. Like every other edit it changes the draft: the site changes at the next publish. */
function itemTools(v, path, doc) {
  if (!v || typeof v.slug !== 'string') return null;
  const isEssay = 'status' in v, name = v.title || v.question || v.slug, where = isEssay ? `/essays/${v.slug}/` : `“${name}”`;
  const change = (patch, ask) => { if (ask && !confirm(ask)) return; set(doc.draft, path, { ...get(doc.draft, path), ...patch }); touch(doc); paint(); };
  const acts = [];
  if (v.archived) acts.push(['Restore', `Puts ${where} back at the next publish.`, () => change({ archived: false })]);
  else {
    if (isEssay && v.status === 'published') acts.push(['Unpublish', `Removes ${where} from the site at the next publish. It stays listed as Forthcoming, and the draft stays.`, () => change({ status: 'forthcoming' }, `Unpublish “${name}”? Its page ${where} leaves the site at the next publish. It stays listed as Forthcoming, and the draft stays.`)]);
    if (isEssay && v.status === 'forthcoming') acts.push(['List as published', `Adds ${where} to the site at the next publish.`, () => change({ status: 'published', date: v.date || new Date().toISOString().slice(0, 10) })]);
    acts.push(['Archive', `Takes ${where} off the site at the next publish. It stays here in the Workroom.`, () => change({ archived: true }, `Archive “${name}”? It leaves the site at the next publish and stays here in the Workroom.`)]);
  }
  return h('div', { class: 'acts' }, acts.map(([label, consequence, run]) => h('div', { class: 'act' }, h('button', { class: 'b sm', onclick: run }, label), h('span', { class: 'state' }, consequence))));
}

/* ---------- pasting from Google Docs ----------
   The pasted HTML is sanitized, then turned into this site's own blocks and marks and nothing else: paragraphs,
   headings, quotes, code, dividers; bold, italic, links and code. Fonts, colors, sizes and scripts are dropped. */
function pasteBlocks(html) {
  const clean = window.DOMPurify.sanitize(html, { ALLOWED_TAGS: ['p', 'br', 'b', 'strong', 'i', 'em', 'a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'hr', 'span', 'div'], ALLOWED_ATTR: ['href', 'style'], ALLOW_DATA_ATTR: false });
  const box = document.createElement('template'); box.innerHTML = clean;
  const BLOCK = /^(P|H[1-6]|LI|BLOCKQUOTE|PRE|HR|UL|OL|DIV)$/;
  const link = (href) => { try { const u = new URL(href, 'https://x.invalid'); if (u.hostname === 'www.google.com' && u.pathname === '/url' && u.searchParams.get('q')) return link(u.searchParams.get('q')); return /^(https:|mailto:)/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
  const wrap = (t, mark) => { const m = t.match(/^(\s*)([\s\S]*?)(\s*)$/); return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : t; };
  const inline = (node, on = {}) => {
    if (node.nodeType === 3) return node.nodeValue.replace(/[\u00a0\s]+/g, ' ');
    if (node.nodeType !== 1) return '';
    if (node.nodeName === 'BR') return ' ';
    const st = (node.getAttribute('style') || '').toLowerCase(), weight = (st.match(/font-weight:\s*([a-z0-9]+)/) || [])[1];
    const bold = !on.bold && ((/^(B|STRONG)$/.test(node.nodeName) && !/^(normal|400)$/.test(weight || '')) || /^(bold|[6-9]00)$/.test(weight || ''));
    const ital = !on.ital && (/^(I|EM)$/.test(node.nodeName) || /font-style:\s*italic/.test(st));
    let t = [...node.childNodes].map((n) => inline(n, { bold: on.bold || bold, ital: on.ital || ital })).join('');
    if (node.nodeName === 'CODE') t = wrap(t, '`');
    if (ital) t = wrap(t, '*');
    if (bold) t = wrap(t, '**');
    if (node.nodeName === 'A') { const h = link(node.getAttribute('href') || ''); if (h && t.trim()) t = `[${t.trim()}](${h})`; }
    return t;
  };
  const out = []; let loose = '';
  const flush = () => { const t = loose.replace(/\s+/g, ' ').trim(); if (t) out.push({ type: 'paragraph', text: t }); loose = ''; };
  const walk = (node, list) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 1 && (BLOCK.test(n.nodeName) || [...n.querySelectorAll('*')].some((c) => BLOCK.test(c.nodeName)))) {
        flush();
        const t = () => inline(n).replace(/\s+/g, ' ').trim();
        if (/^H[1-6]$/.test(n.nodeName)) { if (t()) out.push({ type: 'heading', level: n.nodeName < 'H3' ? 2 : 3, text: t().replace(/\*\*/g, '') }); }
        else if (n.nodeName === 'P') { if (t()) out.push({ type: 'paragraph', text: t() }); }
        else if (n.nodeName === 'LI' && !n.querySelector('ul, ol')) {   /* Google Docs wraps each item's words in a paragraph */ if (t()) out.push({ type: 'paragraph', text: `${list === 'OL' ? `${++walk.n}.` : '•'} ${t()}` }); }
        else if (n.nodeName === 'BLOCKQUOTE' && !n.querySelector('p')) { if (t()) out.push({ type: 'quote', text: t() }); }
        else if (n.nodeName === 'PRE') { if (n.textContent.trim()) out.push({ type: 'code', text: n.textContent.replace(/\s+$/, '') }); }
        else if (n.nodeName === 'HR') out.push({ type: 'divider' });
        else { if (/^(UL|OL)$/.test(n.nodeName)) walk.n = 0; walk(n, /^(UL|OL)$/.test(n.nodeName) ? n.nodeName : list); flush(); }
      } else loose += inline(n);
    }
  };
  walk(box.content, null); flush();
  return out;
}
window.WORKROOM_PASTE = pasteBlocks;

/* ---------- long bodies: a list of blocks ---------- */
const BLOCK_TYPES = ['paragraph', 'heading', 'quote', 'image', 'figure-ref', 'table', 'code', 'callout', 'download', 'divider'];
const BLOCK_KEYS = ['body', 'abstract', 'lead', 'answer'];
const BLOCK_NEW = { paragraph: { text: '' }, heading: { level: 2, text: '' }, quote: { text: '' }, image: { media: '', width: 'text' }, 'figure-ref': { key: '' }, table: { columns: ['', ''], rows: [{ label: '', cells: [''] }] }, code: { text: '' }, callout: { tone: 'note', text: '' }, download: { slug: '' }, divider: {} };
function blockList(value, path, doc) {
  const put = (next) => { set(doc.draft, path, next); touch(doc); paint(); };
  const pick = (label, options, current, onchange) => h('label', { class: 'f' }, h('span', null, label), h('select', { onchange: (e) => onchange(e.target.value) }, options.map((o) => h('option', { value: o.value ?? o, selected: (o.value ?? o) === current }, o.label ?? o))));
  const row = (b, i) => {
    const edit = (k, v) => { const next = clone(get(doc.draft, path)); next[i][k] = v; set(doc.draft, path, next); touch(doc); };
    const body = [];
    if ('text' in b || ['paragraph', 'heading', 'quote', 'code', 'callout'].includes(b.type)) body.push(text(b.text ?? '', (v) => edit('text', v)));
    if (b.type === 'heading') body.push(pick('Level', [{ value: '2', label: 'Section (h2)' }, { value: '3', label: 'Subsection (h3)' }], String(b.level || 2), (v) => edit('level', Number(v))));
    if (b.type === 'figure-ref') body.push(pick('Figure', [{ value: '', label: 'Choose a figure' }, ...S.figures.filter((f) => f.status === 'verified').map((f) => ({ value: f.key, label: `${f.display} · ${f.label}` }))], b.key || '', (v) => edit('key', v)));
    if (b.type === 'download') body.push(pick('Download', [{ value: '', label: 'Choose a download' }, ...S.downloads.map((d) => ({ value: d.slug, label: d.title }))], b.slug || '', (v) => edit('slug', v)));
    if (b.type === 'image') body.push(pick('Image', [{ value: '', label: 'Choose an image' }, ...S.media.map((m) => ({ value: m.id, label: `${m.alt || m.path}${m.reviewed ? '' : ' (not reviewed)'}` }))], b.media || '', (v) => edit('media', v)), text(b.caption ?? '', (v) => edit('caption', v), null, 'Caption'));
    if (b.type === 'callout') body.push(pick('Tone', ['note', 'warning'], b.tone || 'note', (v) => edit('tone', v)));
    if (b.type === 'table') body.push(h('p', { class: 'state' }, 'Edit a table’s rows in Raw JSON. A cell that holds a figure key shows that figure.'));
    const onPaste = (e) => {
      const html = e.clipboardData && e.clipboardData.getData('text/html'); if (!html || !window.DOMPurify || !e.target.matches('input[type="text"], textarea')) return;
      const got = pasteBlocks(html); if (!got.length) return;
      e.preventDefault();
      if (got.length === 1 && got[0].type === 'paragraph') { document.execCommand('insertText', false, got[0].text); return; }
      const a = clone(get(doc.draft, path)), empty = !(a[i].text || '').trim() && ['paragraph', 'heading', 'quote'].includes(a[i].type);
      a.splice(empty ? i : i + 1, empty ? 1 : 0, ...got); put(a);
    };
    return h('fieldset', { class: 'blk', onpaste: onPaste }, h('legend', null, `${i + 1} · ${b.type}`), body,
      h('div', { class: 'row2' },
        h('button', { class: 'b sm', disabled: i === 0, onclick: () => { const a = clone(value); [a[i - 1], a[i]] = [a[i], a[i - 1]]; put(a); } }, 'Move up'),
        h('button', { class: 'b sm', disabled: i === value.length - 1, onclick: () => { const a = clone(value); [a[i + 1], a[i]] = [a[i], a[i + 1]]; put(a); } }, 'Move down'),
        h('button', { class: 'b sm', title: 'Takes this block out of the draft.', onclick: () => { const a = clone(value); a.splice(i, 1); put(a); } }, 'Remove block')));
  };
  const add = h('select', { 'aria-label': 'Add a block', onchange: () => { if (!add.value) return; put([...clone(value), { type: add.value, ...clone(BLOCK_NEW[add.value]) }]); } }, h('option', { value: '' }, 'Add a block…'), BLOCK_TYPES.map((t) => h('option', { value: t }, t)));
  return h('div', { style: 'display:grid;gap:8px' }, value.map(row), add);
}

/* ---------- files: checksums and image variants, made in the browser ---------- */
const MAX_REPO_BYTES = 20 * 1024 * 1024;
async function sha256File(file) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function variants(file) {
  const bmp = await createImageBitmap(file), out = { width: bmp.width, height: bmp.height, files: {} };
  for (const w of [1000, 2000]) {
    const tw = Math.min(w, bmp.width), th = Math.round(bmp.height * tw / bmp.width);
    const c = document.createElement('canvas'); c.width = tw; c.height = th; c.getContext('2d').drawImage(bmp, 0, 0, tw, th);
    out.files[w] = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
  }
  return out;
}
window.WORKROOM_FILES = { sha256File, variants };
const mb = (n) => (n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`);

function downloadsPanel() {
  const d = { title: '', slug: '', kind: 'pdf', version: '', date: new Date().toISOString().slice(0, 10), release_url: '' };
  let file = null, sum = null;
  const info = h('p', { class: 'state', id: 'dl-info' }), note = h('p', { class: 'msg warn', hidden: true });
  const pickFile = h('input', { type: 'file', 'aria-label': 'File', onchange: async () => {
    file = pickFile.files[0]; if (!file) return;
    info.textContent = 'Computing the checksum on this device…';
    sum = await sha256File(file);
    info.textContent = `SHA-256 ${sum} · ${mb(file.size)}`; info.dataset.sha = sum;
    note.hidden = file.size <= MAX_REPO_BYTES;
    note.textContent = file.size > MAX_REPO_BYTES ? `This file is ${mb(file.size)}, over the 20 MB the repository takes. Attach it to a release on the verification repository and paste the asset’s address below. The checksum above was computed here; the file itself is not uploaded.` : '';
  } });
  const save = async () => {
    d.slug = d.slug || d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!d.title || !d.slug || !sum) return alert('Add a title and choose the file, so its checksum can be recorded.');
    const big = file.size > MAX_REPO_BYTES;
    if (big && !/^https:\/\/github\.com\/.+\/releases\/download\//.test(d.release_url)) return alert('A file over 20 MB needs the address of its GitHub release asset.');
    const row = { slug: d.slug, title: d.title, kind: d.kind, version: d.version || null, date: d.date || null, bytes: file.size, sha256: sum, release_url: big ? d.release_url : null, file: big ? null : `${d.slug}/${file.name}` };
    if (TEAM) {
      if (!big) { const up = await sb.storage.from('downloads').upload(row.file, file, { upsert: true }); if (up.error) return alert('The upload did not go through. ' + up.error.message); }
      const r = await sb.from('downloads').upsert(row); if (r.error) return alert(r.error.message);
      sb.rpc('launch_log', { action: 'add_download', detail: { slug: row.slug, sha256: sum } });
      await store.load();
    } else if (big) { S.downloads = [...S.downloads.filter((x) => x.slug !== row.slug), row]; local.write('downloads', { items: S.downloads }); }
    else return alert('A file that goes into the repository needs the team database for its upload. On this device, only release links can be added.');
    paint();
  };
  return [h('h1', null, 'Downloads'), h('p', { class: 'mut' }, 'Each download shows its size and SHA-256 on the site. Files up to 20 MB are published into the repository; bigger ones are a link to a GitHub release asset.'),
    S.downloads.length ? h('table', { class: 't' }, h('thead', null, h('tr', null, ['Title', 'Version', 'Size', 'SHA-256', 'Where'].map((c) => h('th', null, c)))), h('tbody', null, S.downloads.map((x) => h('tr', null, h('td', null, x.title), h('td', null, x.version || ''), h('td', null, x.bytes ? mb(x.bytes) : ''), h('td', null, h('code', { title: x.sha256 }, (x.sha256 || '').slice(0, 12) + '…')), h('td', null, x.release_url ? 'GitHub release' : 'Repository'))))) : h('p', { class: 'empty' }, 'No downloads yet.'),
    h('fieldset', null, h('legend', null, 'Add a download'), text('', (v) => { d.title = v; }, null, 'Title'), text('', (v) => { d.version = v; }, null, 'Version'), text(d.date, (v) => { d.date = v; }, null, 'Date (YYYY-MM-DD)'),
      h('label', { class: 'f' }, h('span', null, 'Kind'), h('select', { onchange: (e) => { d.kind = e.target.value; } }, ['pdf', 'zip', 'other'].map((k) => h('option', null, k)))),
      h('label', { class: 'f' }, h('span', null, 'File (hashed on this device)'), pickFile), info, note,
      text('', (v) => { d.release_url = v.trim(); }, null, 'GitHub release asset address (for files over 20 MB)'),
      h('div', { class: 'row2' }, h('button', { class: 'b solid', id: 'dl-save', onclick: save }, 'Add download')))];
}
function mediaPanel() {
  const canReview = S.me.role === 'owner' || S.me.reviewer;
  let made = null, file = null, alt = '';
  const info = h('p', { class: 'state', id: 'media-info' });
  const pickFile = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Image', onchange: async () => {
    file = pickFile.files[0]; if (!file) return;
    info.textContent = 'Making the 1000 and 2000 px versions…';
    made = await variants(file); made.sha = await sha256File(file);
    info.textContent = `${made.width} × ${made.height} · webp ${mb(made.files[1000].size)} at 1000 px, ${mb(made.files[2000].size)} at 2000 px`;
  } });
  const save = async () => {
    if (!made) return alert('Choose an image first.');
    if (!alt.trim()) return alert('Describe the image in the alt text. An image cannot publish without it.');
    if (!TEAM) return alert('Images are stored in the team database. Connect it to upload.');
    const dir = made.sha.slice(0, 16), paths = { 1000: `${dir}/1000.webp`, 2000: `${dir}/2000.webp`, original: `${dir}/${file.name}` };
    for (const [k, p] of Object.entries(paths)) { const up = await sb.storage.from('media-drafts').upload(p, k === 'original' ? file : made.files[k], { upsert: true, contentType: k === 'original' ? file.type : 'image/webp' }); if (up.error) return alert('The upload did not go through. ' + up.error.message); }
    const r = await sb.from('media').insert({ path: paths.original, alt: alt.trim(), variants: paths, width: made.width, height: made.height, sha256: made.sha }); if (r.error) return alert(r.error.message);
    await store.load(); paint();
  };
  const review = async (m) => { const r = await sb.from('media').update({ reviewed: true }).eq('id', m.id); if (r.error) alert(r.error.message); else { sb.rpc('launch_log', { action: 'review_image', detail: { id: m.id } }); await store.load(); paint(); } };
  const archive = async (m) => { if (!confirm('Archive this image? It leaves the picker and stays in the Workroom. Pages already published keep it until they are published again.')) return; await sb.from('media').update({ archived: true }).eq('id', m.id); await store.load(); paint(); };
  return [h('h1', null, 'Media'), h('p', { class: 'mut' }, 'An image publishes only with alt text and a reviewed mark from an owner or a named reviewer (the patent scrub).'),
    S.media.length ? h('table', { class: 't' }, h('thead', null, h('tr', null, ['Image', 'Alt text', 'Size', 'Review', ''].map((c) => h('th', null, c)))), h('tbody', null, S.media.map((m) => h('tr', null, h('td', null, h('code', null, m.path)), h('td', null, m.alt || h('strong', null, 'Missing')), h('td', null, `${m.width} × ${m.height}`), h('td', null, m.reviewed ? `Reviewed by ${m.reviewed_by}` : 'Not reviewed'),
      h('td', null, h('div', { class: 'row2' }, !m.reviewed && canReview ? h('button', { class: 'b sm', title: 'Says this image shows nothing that must stay private.', onclick: () => review(m) }, 'Mark reviewed') : null, h('button', { class: 'b sm', onclick: () => archive(m) }, 'Archive'))))))) : h('p', { class: 'empty' }, TEAM ? 'No images yet.' : 'Images are stored in the team database. Connect it to see them.'),
    h('fieldset', null, h('legend', null, 'Add an image'), h('label', { class: 'f' }, h('span', null, 'Image'), pickFile), info, text('', (v) => { alt = v; }, null, 'Alt text (required)'), h('div', { class: 'row2' }, h('button', { class: 'b solid', onclick: save }, 'Add image')))];
}

/* ---------- Content ---------- */
function contentView() {
  const nav = h('nav', { class: 'col', 'aria-label': 'Content' }, h('div', { class: 'col-h lab' }, 'Content'),
    h('ul', { class: 'list' }, SECTIONS.map((s) => h('li', null, h('button', { 'aria-current': String(s === S.section), onclick: () => { S.section = s; const first = [...S.docs.values()].find((d) => d.section === s); if (first) S.doc = first.id; paint(); } }, h('span', { class: 't' }, s))))));
  const docs = [...S.docs.values()].filter((d) => d.section === S.section);
  const q = h('input', { type: 'text', placeholder: 'Search', 'aria-label': 'Search this list', oninput: () => { list.querySelectorAll('li').forEach((li) => { li.hidden = !li.textContent.toLowerCase().includes(q.value.toLowerCase()); }); } });
  const list = h('ul', { class: 'list' }, docs.map((d) => { const st = stateOf(d); return h('li', null, h('button', { 'aria-current': String(d.id === S.doc), onclick: () => { S.doc = d.id; S.raw = false; paint(); } },
    h('span', { class: 't' }, d.title), h('span', { class: `state${st.changed ? ' changed' : ''}`, 'data-state-for': d.id }, st.text), d.savedBy ? h('span', { class: 'state' }, `Last edited by ${d.savedBy}`) : null)); }));
  const mid = h('section', { class: 'col' }, h('div', { class: 'col-h' }, h('div', { class: 'lab', style: 'margin-bottom:8px' }, S.section), docs.length ? q : null), docs.length ? list : null);
  return [nav, mid, h('section', { class: 'col' }, h('div', { class: 'editor' }, panel(docs)))];
}
function needsTeam(what) { return h('p', { class: 'empty' }, `${what} lives in the team database. Connect it to see this.`); }
function panel(docs) {
  if (S.section === 'Figures') return figuresPanel();
  if (S.section === 'Inbox') return TEAM ? asyncTable(sb.from('waitlist_entries').select('name,email,utm,created_at,replied_at').order('created_at', { ascending: false }), ['name', 'email', 'created_at', 'replied_at'], 'No one has joined the waitlist yet.', 'waitlist') : needsTeam('The waitlist inbox');
  if (S.section === 'Analytics') return TEAM ? analyticsPanel() : needsTeam('Analytics');
  if (S.section === 'Team') return TEAM ? teamPanel() : needsTeam('The team list');
  if (S.section === 'Activity') return TEAM ? asyncTable(sb.from('activity').select('at,actor,action,document_id').order('at', { ascending: false }).limit(200), ['at', 'actor', 'action', 'document_id'], 'Nothing has happened yet.') : needsTeam('The activity log');
  if (S.section === 'Downloads') return downloadsPanel();
  if (S.section === 'Media') return mediaPanel();
  const doc = docs.find((d) => d.id === S.doc) || docs[0];
  if (!doc) return h('p', { class: 'empty' }, S.section === 'Whitepaper' ? 'No whitepaper version has been added yet.' : 'Nothing here yet.');
  const st = stateOf(doc), page = LIVE_PAGES.find((p) => p.docs[0] === doc.id) || LIVE_PAGES.find((p) => p.docs.includes(doc.id));
  const raw = h('textarea', { class: 'raw', spellcheck: 'false' }); raw.value = JSON.stringify(doc.draft, null, 2);
  raw.addEventListener('change', () => { try { doc.draft = JSON.parse(raw.value); touch(doc); } catch (e) { alert('That is not valid JSON, so it was not saved: ' + e.message); } });
  return [h('h1', null, doc.title), h('p', { class: `state${st.changed ? ' changed' : ''}`, 'data-state-for': doc.id }, st.text),
    h('div', { class: 'tools' },
      page ? h('button', { class: 'b sm', onclick: () => { S.view = 'live'; S.page = page.path; paint(); } }, 'Preview in Live page') : null,
      h('button', { class: 'b sm', onclick: () => { S.raw = !S.raw; paint(); } }, S.raw ? 'Fields' : 'Raw JSON'),
      TEAM ? h('button', { class: 'b sm', onclick: () => history(doc) }, 'History') : null,
      doc.id.startsWith('whitepaper-') ? h('button', { class: 'b sm', title: doc.draft.archived ? 'Puts this version back on the site at the next publish.' : `Removes /research/whitepaper/${doc.draft.version}/ from the site at the next publish. The draft stays.`, onclick: () => { if (!doc.draft.archived && !confirm(`Archive version ${doc.draft.version}? Its page leaves the site at the next publish and the draft stays here.`)) return; doc.draft.archived = !doc.draft.archived; touch(doc); paint(); } }, doc.draft.archived ? 'Restore' : 'Archive') : null,
      st.changed && doc.live ? h('button', { class: 'b sm', title: 'Puts the draft back to what is live. Your edits to this document are dropped.', onclick: () => { if (confirm(`Discard the unpublished changes to “${doc.title}”? The draft goes back to what is live.`)) { doc.draft = clone(doc.live); touch(doc); paint(); } } }, 'Discard changes') : null),
    S.raw ? raw : form(doc.draft, '', doc, (k) => k === 'limits')];
}
function asyncTable(query, cols, empty, exportName) {
  const box = h('div', null, h('p', { class: 'empty' }, 'Loading…'));
  query.then(({ data, error }) => {
    if (error) return box.replaceChildren(h('p', { class: 'empty' }, 'This could not be read. ' + error.message));
    if (!data.length) return box.replaceChildren(h('p', { class: 'empty' }, empty));
    const cell = (v) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : /^\d{4}-\d\d-\d\dT/.test(String(v)) ? time(v) : String(v));
    box.replaceChildren(
      exportName && S.me.role === 'owner' ? h('div', { class: 'tools' }, h('button', { class: 'b sm', onclick: () => exportAll('csv') }, 'Export waitlist (CSV)'), h('button', { class: 'b sm', onclick: () => exportAll('json') }, 'Export waitlist and drafts (JSON)')) : null,
      h('table', { class: 't' }, h('thead', null, h('tr', null, cols.map((c) => h('th', null, c.replace(/_/g, ' '))))), h('tbody', null, data.map((r) => h('tr', null, cols.map((c) => h('td', null, cell(r[c]))))))));
  });
  return [h('h1', null, S.section), box];
}
async function exportAll(kind) {
  const { data, error } = await sb.rpc('launch_export');
  if (error) return alert('Only an owner can export. ' + error.message);
  const csv = (rows) => ['name,email,source,created_at,replied_at', ...rows.map((r) => [r.name, r.email, r.utm?.source || '', r.created_at, r.replied_at || ''].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
  const blob = kind === 'csv' ? new Blob([csv(data.waitlist_entries)], { type: 'text/csv' }) : new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `mindgut-${kind === 'csv' ? 'waitlist' : 'export'}-${new Date().toISOString().slice(0, 10)}.${kind}` }); a.click(); URL.revokeObjectURL(a.href);
}
/* where a figure is used across the drafts: {{key}} in running text, and key / figure / table-cell values */
function figureUses(key) {
  const uses = [];
  for (const d of S.docs.values()) { let n = 0; const walk = (v, prop) => { if (typeof v === 'string') { if (v.includes(`{{${key}}}`) || (v === key && ['key', 'figure', 'cells'].includes(prop))) n++; } else if (Array.isArray(v)) v.forEach((x) => walk(x, prop)); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k); }; walk(d.draft, ''); if (n) uses.push({ doc: d, n }); }
  return uses;
}
function swapFigure(from, to) {
  for (const { doc } of figureUses(from)) {
    const walk = (v, prop) => typeof v === 'string' ? (v === from && ['key', 'figure', 'cells'].includes(prop) ? to : v.split(`{{${from}}}`).join(`{{${to}}}`)) : Array.isArray(v) ? v.map((x) => walk(x, prop)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)])) : v;
    doc.draft = walk(doc.draft, ''); touch(doc);
  }
}
async function saveFigure(f, isNew) {
  if (TEAM) {
    const { key, updated_at, verified_by, verified_at, ...rest } = f;
    const r = isNew ? await sb.from('figures').insert({ key, ...rest }) : await sb.from('figures').update(rest).eq('key', key);
    if (r.error) return r.error.message;
    sb.rpc('launch_log', { action: isNew ? 'add_figure' : 'edit_figure', detail: { key } });
    S.figures = (await sb.from('figures').select('*').order('key')).data || S.figures;
  } else {
    S.figures = isNew ? [...S.figures, f].sort((a, b) => (a.key < b.key ? -1 : 1)) : S.figures.map((x) => (x.key === f.key ? f : x));
    local.write('figures', { figures: S.figures });
  }
  countCache.key = ''; return null;
}
function figureDialog(orig) {
  const isNew = !orig, f = clone(orig || { key: '', label: '', value: null, display: '', unit: '%', split: '', metric: '', reader_model: null, n_correct: null, n_total: null, source: '', locator: '', status: 'unverified', details_pending: [], notes: null });
  const err = h('p', { class: 'msg', role: 'alert', hidden: true });
  const num = (v) => (v === '' || v === null || Number.isNaN(Number(v)) ? null : Number(v));
  const row = (label, k, opts = {}) => text(opts.list ? (f[k] || []).join(', ') : f[k] ?? '', (v) => { f[k] = opts.list ? v.split(',').map((x) => x.trim()).filter(Boolean) : opts.num ? num(v) : v; }, null, label);
  const key = text(f.key, (v) => { f.key = v.trim(); }, null, 'Key (lower case, dots between parts, for example lme_s.qa)'); if (!isNew) key.querySelector('input').disabled = true;
  const save = async () => {
    if (!/^[a-z0-9_]+(\.[a-z0-9_]+)*$/.test(f.key)) return fail('The key needs lower-case letters, digits and underscores, with dots between parts.');
    if (isNew && S.figures.some((x) => x.key === f.key)) return fail(`A figure with the key “${f.key}” already exists.`);
    if (!f.label || !f.display || !f.source || !f.locator) return fail('A figure needs a label, how it shows, its source and where in the source it is.');
    const facts = ['value', 'display', 'source', 'locator'];
    if (!isNew && orig.status === 'verified' && S.me.role !== 'owner' && facts.some((k) => !same(orig[k], f[k]))) { f.status = 'unverified'; f.verified_at = null; }
    const e = await saveFigure(f, isNew); if (e) return fail(e);
    dlg.close(); dlg.remove(); paint();
  };
  const fail = (m) => { err.hidden = false; err.textContent = m; };
  const dlg = h('dialog', null, h('div', { class: 'dlg' },
    h('div', { class: 'dlg-h' }, h('h2', null, isNew ? 'Add a figure' : `Edit ${f.key}`), !isNew && orig.status === 'verified' ? h('p', { class: 'mut' }, S.me.role === 'owner' ? 'This figure is verified. Your changes keep it verified.' : 'This figure is verified. Changing its value, how it shows, or its source sends it back to unverified until an owner verifies it again.') : null),
    h('div', { class: 'dlg-b', style: 'display:grid;gap:10px;padding-top:14px' }, err, key, row('Label', 'label'), row('Shows as (exactly as it will read on the site)', 'display'), row('Value (a number, if it has one)', 'value', { num: true }), row('Unit', 'unit'), row('Split', 'split'), row('Metric', 'metric'), row('Reader model', 'reader_model'), row('Correct answers', 'n_correct', { num: true }), row('Out of', 'n_total', { num: true }), row('Source document', 'source'), row('Where in the source (page, table, section)', 'locator'), row('Methods detail still pending (separate with commas)', 'details_pending', { list: true }), row('Notes', 'notes')),
    h('div', { class: 'dlg-f' }, h('span', { style: 'flex:1' }), h('button', { class: 'b', onclick: () => { dlg.close(); dlg.remove(); } }, 'Cancel'), h('button', { class: 'b solid', id: 'fig-save', onclick: save }, isNew ? 'Add figure' : 'Save figure'))));
  document.body.append(dlg); dlg.showModal();
}
function retireDialog(f) {
  const uses = figureUses(f.key), options = S.figures.filter((x) => x.status === 'verified' && x.key !== f.key);
  let to = '';
  const go = h('button', { class: 'b solid', id: 'fig-retire', disabled: uses.length > 0, onclick: async () => {
    if (uses.length) swapFigure(f.key, to);
    const e = await saveFigure({ ...f, status: 'retired' }, false); if (e) return alert(e);
    dlg.close(); dlg.remove(); paint();
  } }, 'Retire figure');
  const dlg = h('dialog', null, h('div', { class: 'dlg' },
    h('div', { class: 'dlg-h' }, h('h2', null, `Retire ${f.key}`), h('p', { class: 'mut' }, `“${f.display}” stops being available to pages. The figure and its history stay in the registry.`)),
    h('div', { class: 'dlg-b', style: 'padding-top:14px' }, uses.length
      ? [h('p', { class: 'msg' }, h('b', null, 'This figure is in use. '), `Pick the figure that replaces it in: ${uses.map((u) => `${u.doc.title} (${u.n})`).join(', ')}.`),
         h('label', { class: 'f' }, h('span', null, 'Replace it with'), h('select', { id: 'fig-replacement', onchange: (e) => { to = e.target.value; go.disabled = !to; } }, h('option', { value: '' }, 'Choose a verified figure'), options.map((x) => h('option', { value: x.key }, `${x.display} · ${x.label} (${x.key})`))))]
      : h('p', null, 'No page uses this figure.')),
    h('div', { class: 'dlg-f' }, h('span', { style: 'flex:1' }), h('button', { class: 'b', onclick: () => { dlg.close(); dlg.remove(); } }, 'Cancel'), go)));
  document.body.append(dlg); dlg.showModal();
}
function figuresPanel() {
  const owner = S.me.role === 'owner';
  const verify = async (f) => { const e = await saveFigure({ ...f, status: 'verified', verified_at: f.verified_at || new Date().toISOString() }, false); if (e) alert(e); else { if (TEAM) sb.rpc('launch_log', { action: 'verify_figure', detail: { key: f.key } }); paint(); } };
  const status = (f) => f.status === 'verified' ? `Verified${f.verified_at ? ' ' + time(f.verified_at) : ''}` : f.status === 'retired' ? 'Retired' : 'Unverified';
  return [h('h1', null, 'Figures'), h('p', { class: 'mut' }, 'A number appears on the site only from a verified figure. Only an owner verifies. Changes here go live at the next publish, like any other edit.'),
    h('div', { class: 'tools' }, h('button', { class: 'b sm', id: 'fig-add', onclick: () => figureDialog(null) }, 'Add a figure')),
    h('table', { class: 't' }, h('thead', null, h('tr', null, ['Key', 'Shows as', 'Label', 'Source', 'Status', ''].map((c) => h('th', null, c)))),
      h('tbody', null, S.figures.map((f) => h('tr', { 'data-figure': f.key }, h('td', null, h('code', null, f.key)), h('td', null, f.display), h('td', null, f.label),
        h('td', null, `${f.source}, ${f.locator}`, f.details_pending?.length ? h('div', { class: 'state' }, `Pending: ${f.details_pending.join(', ')}`) : null),
        h('td', { class: 'fig-status' }, status(f), figureUses(f.key).length ? h('div', { class: 'state' }, `Used in ${figureUses(f.key).map((u) => u.doc.title).join(', ')}`) : null),
        h('td', null, h('div', { class: 'row2' },
          h('button', { class: 'b sm', onclick: () => figureDialog(f) }, 'Edit'),
          owner && f.status === 'unverified' ? h('button', { class: 'b sm', title: 'Says you have checked this figure against its source.', onclick: () => verify(f) }, 'Verify') : null,
          f.status !== 'retired' ? h('button', { class: 'b sm', title: 'Stops pages from using this figure. If it is in use you pick its replacement first.', onclick: () => retireDialog(f) }, 'Retire…') : h('button', { class: 'b sm', title: 'Makes the figure available again, unverified until an owner verifies it.', onclick: async () => { const e = await saveFigure({ ...f, status: 'unverified' }, false); if (e) alert(e); else paint(); } }, 'Bring back'))))))) ];
}
function analyticsPanel() {
  const box = h('div', null, h('p', { class: 'empty' }, 'Loading…'));
  sb.from('events').select('at,type,utm').gte('at', new Date(Date.now() - 30 * 864e5).toISOString()).then(({ data, error }) => {
    if (error || !data.length) return box.replaceChildren(h('p', { class: 'empty' }, error ? error.message : 'No events in the last 30 days.'));
    const by = {}; for (const e of data) { const k = `${e.at.slice(0, 10)} · ${e.utm?.source || 'direct'}`; by[k] ??= { load: 0, floor_or_nav: 0, waitlist: 0 }; by[k][e.type]++; }
    const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '');
    box.replaceChildren(h('table', { class: 't' }, h('thead', null, h('tr', null, ['Day · source', 'Page loads', 'Reached the Floor or used the nav', 'Joined the waitlist'].map((c) => h('th', null, c)))),
      h('tbody', null, Object.entries(by).sort().reverse().map(([k, v]) => h('tr', null, h('td', null, k), h('td', null, v.load), h('td', null, `${v.floor_or_nav} ${pct(v.floor_or_nav, v.load)}`), h('td', null, `${v.waitlist} ${pct(v.waitlist, v.floor_or_nav)}`))))));
  });
  return [h('h1', null, 'Analytics'), box];
}
function teamPanel() {
  const box = h('div', null, h('p', { class: 'empty' }, 'Loading…'));
  const act = async (body) => { const r = await sb.functions.invoke('team-admin', { body }); if (r.error) alert('That did not go through. ' + (r.error.message || '')); paint(); };
  sb.from('editors').select('*').order('email').then(({ data }) => {
    const owner = S.me.role === 'owner';
    box.replaceChildren(h('table', { class: 't' }, h('thead', null, h('tr', null, ['Person', 'Role', 'Last seen', 'Access', ''].map((c) => h('th', null, c)))),
      h('tbody', null, (data || []).map((e) => h('tr', null, h('td', null, e.name || '', h('div', { class: 'state' }, e.email)), h('td', null, e.role + (e.reviewer ? ' · reviewer' : '')), h('td', null, e.last_seen_at ? time(e.last_seen_at) : ''), h('td', null, e.active ? 'On' : 'Off'),
        h('td', null, owner && e.email !== S.me.email ? h('div', { class: 'row2' },
          h('button', { class: 'b sm', title: e.active ? 'They can no longer read or change anything in the Workroom.' : 'They can use the Workroom again.', onclick: () => act({ action: e.active ? 'deactivate_editor' : 'reactivate_editor', email: e.email }) }, e.active ? 'Turn access off' : 'Turn access on'),
          h('button', { class: 'b sm', onclick: () => act({ action: 'set_role', email: e.email, role: e.role === 'owner' ? 'editor' : 'owner' }) }, e.role === 'owner' ? 'Make editor' : 'Make owner'),
          h('button', { class: 'b sm', onclick: () => act({ action: 'set_reviewer', email: e.email, reviewer: !e.reviewer }) }, e.reviewer ? 'Remove as reviewer' : 'Make image reviewer')) : null))))));
  });
  return [h('h1', null, 'Team'), box];
}
async function history(doc) {
  const { data } = await sb.from('revisions').select('*').eq('document_id', doc.id).order('n', { ascending: false });
  const dlg = h('dialog', null, h('div', { class: 'dlg' }, h('div', { class: 'dlg-h' }, h('h2', null, `History of “${doc.title}”`), h('p', { class: 'mut' }, 'Every publish is kept as it was. Restoring one makes a new draft; the published site does not change until you publish.')),
    h('div', { class: 'dlg-b' }, (data || []).length ? data.map((r) => h('div', { class: 'chg' }, h('h3', null, `Revision ${r.n} · ${time(r.published_at)} · ${r.published_by}`), h('p', null, r.note), h('p', { class: 'state' }, h('code', null, r.sha256.slice(0, 12)), ` · ${diffOf(r.data, doc.draft)} field(s) differ from the current draft`),
      h('button', { class: 'b sm', title: 'Copies this revision into the draft. Nothing is published.', onclick: () => { doc.draft = clone(r.data); touch(doc); sb.rpc('launch_log', { action: 'restore', document_id: doc.id, detail: { revision: r.n } }); dlg.close(); dlg.remove(); paint(); } }, `Restore revision ${r.n} as a new draft`))) : h('p', { class: 'empty' }, 'This document has not been published from the Workroom yet.')),
    h('div', { class: 'dlg-f' }, h('span', { style: 'flex:1' }), h('button', { class: 'b', onclick: () => { dlg.close(); dlg.remove(); } }, 'Close'))));
  document.body.append(dlg); dlg.showModal();
}
const diffOf = (a, b) => { const x = flatten(a), y = flatten(b); return Object.keys({ ...x, ...y }).filter((k) => x[k] !== y[k]).length; };

/* ---------- jump to a document ---------- */
function palette() {
  const items = [...LIVE_PAGES.map((p) => ({ label: `Live page · ${p.title}`, go: () => { S.view = 'live'; S.page = p.path; } })), ...[...S.docs.values()].map((d) => ({ label: `Content · ${d.title}`, go: () => { S.view = 'content'; S.section = d.section; S.doc = d.id; } })), ...SECTIONS.filter((s) => ![...S.docs.values()].some((d) => d.section === s)).map((s) => ({ label: `Content · ${s}`, go: () => { S.view = 'content'; S.section = s; } }))];
  const list = h('ul', { class: 'list' });
  const draw = (q) => list.replaceChildren(...items.filter((i) => i.label.toLowerCase().includes(q.toLowerCase())).map((i) => h('li', null, h('button', { onclick: () => { i.go(); dlg.close(); dlg.remove(); paint(); } }, i.label))));
  const input = h('input', { type: 'text', placeholder: 'Jump to a page or a document', 'aria-label': 'Jump to', oninput: () => draw(input.value), onkeydown: (e) => { if (e.key === 'Enter') list.querySelector('button')?.click(); } });
  const dlg = h('dialog', { class: 'palette' }, input, list); draw('');
  dlg.addEventListener('close', () => dlg.remove()); document.body.append(dlg); dlg.showModal();
}

/* ---------- Publish ---------- */
/* a changed field by the name the team uses for it, where it has one */
function fieldName(doc, path) {
  if (doc.id !== 'landing') return path;
  const f = LANDING_FIELDS.filter((x) => path === x.id || path.startsWith(x.id + '.')).sort((a, b) => b.id.length - a.id.length)[0];
  return f ? `${f.label}${path.length > f.id.length ? ' · ' + path.slice(f.id.length + 1) : ''}` : path;
}
function publishDialog() {
  const docs = changed(); if (!docs.length) return;
  const aff = affectedPages(), probs = problems(), errors = probs.filter((p) => p.level === 'error'), warns = probs.filter((p) => p.level === 'warn');
  const n = Math.max(1, aff.count), label = `Publish ${n} ${n === 1 ? 'page' : 'pages'}`;
  const note = h('input', { type: 'text', placeholder: 'What changed (one line, required)', 'aria-label': 'What changed', maxlength: 300 });
  const ack = warns.map((w) => h('label', { class: 'chk msg warn' }, h('input', { type: 'checkbox', onchange: gate2 }), w.text));
  const go = h('button', { class: 'b publish', disabled: true, onclick: run }, label);
  function gate2() { go.disabled = !TEAM || errors.length > 0 || !note.value.trim() || ack.some((a) => !a.querySelector('input').checked); }
  note.addEventListener('input', gate2);
  const dlg = h('dialog', null, h('div', { class: 'dlg' },
    h('div', { class: 'dlg-h' }, h('h2', null, label), h('p', { class: 'mut' }, `This changes what visitors see on: ${aff.paths.map((p) => { const path = p.replace(/index\.html$/, ''); return (LIVE_PAGES.find((x) => x.path === path)?.title || path) + ' (/' + path + ')'; }).join(', ') || 'the pages built from these documents'}. It takes about 2 minutes to go live.`)),
    h('div', { class: 'dlg-b' },
      !TEAM ? h('p', { class: 'msg' }, h('b', null, 'Publish is off. '), 'The team database is not connected, so this device cannot publish. Your changes are listed below and stay saved here.') : null,
      errors.map((e) => h('p', { class: 'msg', role: 'alert' }, h('b', null, 'Blocked: '), e.text)), ack,
      docs.map((d) => h('div', { class: 'chg' }, h('h3', null, d.title), diff(d).map((c) => h('div', { class: 'diff' }, h('span', { class: 'p' }, fieldName(d, c.path)), h('span', { class: 'was' }, c.was || '(empty)'), h('span', { class: 'now' }, c.now || '(empty)')))))),
    h('div', { class: 'dlg-f' }, note, h('button', { class: 'b', onclick: () => { dlg.close(); dlg.remove(); } }, 'Not now'), go)));
  async function run() {
    go.disabled = true; go.textContent = 'Publishing…';
    await saveNow();
    const r = await sb.functions.invoke('publish', { body: { document_ids: docs.filter((d) => !d.registry).map((d) => d.id), registry: true, note: note.value.trim() } });
    let body = r.data;
    if (r.error) { try { body = await r.error.context.json(); } catch { body = { error: r.error.message }; } }
    if (!body?.job_id) {
      go.textContent = label; go.disabled = false;
      dlg.querySelector('.dlg-b').prepend(h('p', { class: 'msg', role: 'alert' }, h('b', null, 'Not published. '), body?.error || 'Something went wrong.', ' Your drafts are untouched.', (body?.errors || []).map((e) => h('div', null, e))));
      return;
    }
    dlg.close(); dlg.remove();
    S.job = { id: body.job_id, text: 'Publishing… live in about 2 minutes' }; paintTop(); poll();
  }
  document.body.append(dlg); dlg.showModal(); gate2();
}
async function poll() {
  const r = await sb.functions.invoke('publish-status', { body: { job_id: S.job.id } });
  const st = r.data?.status;
  if (st === 'live') { await store.load(); S.job = { text: `Live · published ${clock()}` }; paint(); setTimeout(() => { S.job = null; paintTop(); }, 60000); return; }
  if (st === 'failed') { S.job = { text: 'Not live: the build failed. Your drafts are untouched.' }; paintTop(); alert(r.data.error || 'The build failed.'); return; }
  S.job.text = st === 'building' ? 'Publishing… building the site' : 'Publishing… live in about 2 minutes'; paintTop();
  setTimeout(poll, 10000);
}

window.WORKROOM_PATH = ADMIN_PATH;
boot();
