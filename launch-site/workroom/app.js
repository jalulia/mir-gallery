/* The Workroom. Two views of the same documents: Live page (the real page, drawn from the draft) and Content
   (every field). Saving is automatic and changes nothing visitors see. Publish is the only control that does. */
import { assemble, pages } from '../src/render/assemble.js';
import { LANDING_FIELDS } from '../src/render/landing.js';
import { SCHEMAS, validate } from '../src/render/schemas.js';
import { labelFor, labelText } from './labels.js';
import { importDialog } from './import-dialog.js';
import { DOCS_SCOPE } from './document-import.js';

const CFG = window.WORKROOM || {};
/* ?device opens the Workroom on this device only, with no sign-in: for trying it out. It cannot publish. */
const TEAM = !!(CFG.supabaseUrl && CFG.supabaseKey) && !new URLSearchParams(location.search).has('device');
const SITE = new URL('../', location.href).href;
const ADMIN_PATH = 'workroom';
const AUTOSAVE_MS = 1500;
const WIDTHS = [1440, 820, 390];
const $ = (s, r = document) => r.querySelector(s);

/* ---------- small DOM helper ---------- */
let dialogNumber=0;
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v; else if (k === 'checked') el.checked = v; else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  if(tag==='dialog'){const heading=el.querySelector('h2');if(heading){heading.id ||= `workroom-dialog-${++dialogNumber}`;el.setAttribute('aria-labelledby',heading.id);}else el.setAttribute('aria-label','Jump to');}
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
  { id: 'faq', title: 'Questions', section: 'Questions' },
  { id: 'settings', title: 'Settings', section: 'Settings' },
];
const SECTIONS = ['Pages', 'Essays', 'Whitepaper', 'Questions', 'Figures', 'Downloads', 'Media', 'Inbox', 'Analytics', 'Settings', 'Team', 'Activity'];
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
  figures: [], liveFigures: [], media: [], liveMedia: [], downloads: [], liveDownloads: [],
  preview: innerWidth >= 1280, previewUser: false, navOpen: false, allFields: false, fieldDoc: null, expanded: new Set(), checks: new Map(),
  sources: null, save: { state: 'saved', at: null }, job: null, raw: false,
};

/* ---------- the store: the team database, or this device ---------- */
const sb = TEAM ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey) : null;
let googleToken = null;
sb?.auth.onAuthStateChange((event, session) => { if (event === 'SIGNED_OUT') googleToken = null; else if (session?.provider_token) googleToken = session.provider_token; });
const local = {
  key: (id) => `mg-workroom:${id}`,
  read(id) { try { return JSON.parse(localStorage.getItem(local.key(id))); } catch { return null; } },
  write(id, v) { localStorage.setItem(local.key(id), JSON.stringify(v)); },
};
const IMPORT_PENDING = 'mg-workroom:pending-import';
function pendingImport() {
  try { const value = JSON.parse(sessionStorage.getItem(IMPORT_PENDING)); return value && Date.now() - value.at < 30 * 60 * 1000 ? value : null; } catch { return null; }
}
async function fetchJson(path) { const r = await fetch(SITE + path, { cache: 'no-store' }); return r.ok ? r.json() : null; }

const store = {
  async load() {
    const manifest=await fetchJson('build.json');
    const extra=[...Object.keys(manifest?.documents||{}),...(!TEAM?local.read('ui-whitepapers')||[]:[])].filter(id=>/^whitepaper-[a-z0-9.-]+$/.test(id));
    const ids = [...new Set([...DOCS.map(d=>d.id),...extra])];
    const live = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, !DOCS.some(d=>d.id===id)&&!manifest?.documents?.[id]?null:await fetchJson(`content/${id}.json`)])));
    const rows = TEAM ? ((await sb.from('documents').select('*')).data || []) : [];
    for (const row of rows) if (!ids.includes(row.id)) { ids.push(row.id); live[row.id] = manifest?.documents?.[row.id] ? await fetchJson(`content/${row.id}.json`) : null; }
    for (const id of ids) {
      const meta = DOCS.find((d) => d.id === id) || { id, title: id, section: id.startsWith('whitepaper-') ? 'Whitepaper' : 'Pages' };
      let row = rows.find((r) => r.id === id);
      if (TEAM && !row && live[id]) {
        const ins = await sb.from('documents').insert({ id, type: id.split('-')[0], title: meta.title, draft: live[id] }).select().single();
        row = ins.data;
      }
      const kept = TEAM ? null : local.read(id);
      S.docs.set(id, { ...meta, title: row?.title || kept?.draft?.title || meta.title, draft: clone(row?.draft ?? kept?.draft ?? live[id] ?? {}), version: row?.draft_version ?? kept?.version ?? 1,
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
      S.media = (await sb.from('media').select('*')).data || [];
      S.downloads = (await sb.from('downloads').select('*')).data || [];
    } else { S.figures = local.read('figures')?.figures || liveFigs; S.downloads = local.read('downloads')?.items || []; }
    S.liveMedia=manifest?.documents?.media?(await fetchJson('content/media.json'))?.items||[]:[];
    S.liveDownloads=manifest?.documents?.downloads?(await fetchJson('content/downloads.json'))?.items||[]:[];
    syncPages();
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
  docs.media = { items: S.media.filter(m=>!m.archived) }; docs.downloads = { items: (which==='live'?S.liveDownloads:S.downloads).filter(d=>!d.archived) };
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
const downloadShape=list=>Object.fromEntries(list.filter(d=>!d.archived).map(d=>[d.slug,Object.fromEntries(['title','kind','version','date','file','release_url','bytes','sha256','archived'].map(k=>[k,k==='file'&&d.file&&!d.file.startsWith('downloads/')?`downloads/${d.slug}/${d.file.split('/').pop()}`:d[k]??(k==='archived'?false:null)]))]));
const changed = () => { const docs = [...S.docs.values()].filter((d) => d.live ? !same(d.draft, d.live) : Object.keys(d.draft).length > 0); const r=registry(); if(!same(r.draft,r.live))docs.push(r); const dl={id:'downloads',title:'Downloads',registry:true,draft:downloadShape(S.downloads),live:downloadShape(S.liveDownloads)}; if(!same(dl.draft,dl.live))docs.push(dl); return docs; };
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
  const paths = [...new Set([...draft.keys(), ...live.keys()])].filter((p) => p.endsWith('.html') && draft.get(p) !== live.get(p));
  return { count: paths.length, paths, error: null };
}
function problems() {
  const out = [];
  for (const d of changed()) {
    if (d.registry) continue;
    const schema = SCHEMAS[d.id] || (d.id.startsWith('legal-') ? SCHEMAS.legal : d.id.startsWith('whitepaper-') ? SCHEMAS.whitepaper : null);
    if (schema) for (const e of validate(d.draft, schema)) out.push({ level: 'error', text: `${d.title}: ${e.replace(/^\$\.?/, '')}` });
    if (d.id === 'landing') for (const f of tierB(d)) if (!widthsChecked(f.id)) out.push({ level: 'error', text: `${labelText(f.id)}: check 3 widths (1440, 820 and 390) since the last change before publishing.` });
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
  invalidateChecks(doc); paint();
}
const undo = () => travel(undone, redone, 'before'), redo = () => travel(redone, undone, 'after');

/* opts.preview === false: the page already shows the change (it was typed there), so it is not drawn again */
function touch(doc, opts = {}) {
  invalidateChecks(doc); step(doc, opts.own);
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
    h('div', { class: 'dlg-b' }, keys.map((k) => h('div', { class: 'diff' }, h('span', { class: 'p' }, fieldName(doc,k)),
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
  if (/[?#&]error=/.test(location.href)) {
    const error = /domain|impossibleoutcomes/i.test(decodeURIComponent(location.href)) ? 'domain' : 'google', pending = pendingImport();
    history.replaceState(null, '', location.pathname);
    if (!pending) return gate(error);
    sessionStorage.setItem(IMPORT_PENDING, JSON.stringify({ ...pending, error: true }));
  }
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
  const pending = pendingImport(); sessionStorage.removeItem(IMPORT_PENDING);
  if (pending && pending.email === me.email) openImport(pending.type, pending.target, pending);
}

/* Import only commits after its preview. Google authorization returns to this same dialog. */
function openImport(type = 'essay', target = null, resume = null) {
  if (target) {
    const doc = S.docs.get(target.docId), item = target.slug ? doc?.draft.items?.find(x => x.slug === target.slug) : doc?.draft;
    if (!item) return alert('That page is no longer available. Open the page you want to import into.');
    target = { ...target, title: item.title || 'Untitled page', bodyLength: item.body?.length || 0 };
  }
  let minor = 0; while (S.docs.has(`whitepaper-1.${minor}`)) minor++;
  importDialog({ h, type, target, version: resume?.version || `1.${minor}`, resume,
    getToken: async () => { if (!TEAM) return null; googleToken = (await sb.auth.getSession()).data.session?.provider_token || googleToken; return googleToken; },
    connect: async pending => {
      if (!TEAM) throw new Error('Sign in to the team Workroom to connect Google Docs. Upload file and Paste text work on this device.');
      await saveNow();
      if (dirty.size) throw new Error('Your changes have not saved yet. Resolve the save message, then connect Google Docs.');
      sessionStorage.setItem(IMPORT_PENDING, JSON.stringify({ ...pending, email: S.me.email, at: Date.now() }));
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: {
        scopes: DOCS_SCOPE, redirectTo: location.origin + location.pathname,
        queryParams: { hd: CFG.domain || 'impossibleoutcomes.co', login_hint: S.me.email, include_granted_scopes: 'true' },
      } });
      if (error) { sessionStorage.removeItem(IMPORT_PENDING); throw new Error('Google Docs could not connect. Try again, or use Upload file or Paste text.'); }
    },
    apply: async ({ type, title, version, blocks, target, mode }) => {
      if (target) {
        const doc = S.docs.get(target.docId), index = target.slug ? doc?.draft.items?.findIndex(x => x.slug === target.slug) : -1;
        const item = target.slug ? doc?.draft.items?.[index] : doc?.draft;
        if (!item) throw new Error('That page is no longer available. Cancel and choose another page.');
        item.body = mode === 'append' ? [...(item.body || []), ...clone(blocks)] : clone(blocks);
        S.doc = doc.id; S.section = doc.section;
        if (index >= 0) S.expanded.add(`${doc.id}:items.${index}`);
        touch(doc, { own: true });
      } else await createPageDraft(type, title, version, blocks);
      S.view = 'content'; S.raw = false; syncPages(); paint();
    },
  });
}

/* ---------- interface helpers (no persisted content) ---------- */
const icon = (name, glyph, run, attrs = {}) => h('button', { class: 'b icon', title: name, 'aria-label': name, onclick: run, ...attrs }, glyph);
function menu(name, actions) {
  const box = h('details', { class: 'menu' }, h('summary', { title: name, 'aria-label': name }, '⋯'));
  const list = h('div', { class: 'menu-list' }, actions.filter(Boolean).map(([label, run, disabled]) => h('button', { disabled, onclick: () => { box.open = false; run(); } }, label)));
  box.append(list);
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { box.open = false; box.querySelector('summary').focus(); } });
  box.addEventListener('focusout', () => setTimeout(() => { if (!box.contains(document.activeElement)) box.open = false; }, 0));
  return box;
}
function invalidateChecks(doc) {
  if (doc.id !== 'landing') return;
  for (const [id, review] of S.checks) if (review.signature !== JSON.stringify(get(doc.draft, id))) S.checks.delete(id);
  updateBadges();
}
function widthsChecked(id) { return WIDTHS.every(w => S.checks.get(id)?.widths.has(w)); }
function updateBadges() {
  document.querySelectorAll('[data-check]').forEach(el => {
    const widths = S.checks.get(el.dataset.check)?.widths || new Set();
    el.textContent = widthsChecked(el.dataset.check) ? 'Checked' : 'Check 3 widths';
    el.title = `Viewed: ${WIDTHS.filter(w => widths.has(w)).join(', ') || 'none'}. Required: 1440, 820, 390.`;
  });
}
function recordWidth(id, width, signature) {
  const doc = S.docs.get('landing');
  if (!doc || $('#page')?.dataset.ready!=='true' || S.view !== 'live' || S.page !== '' || S.field !== id || !WIDTHS.includes(width) || signature !== JSON.stringify(get(doc.draft, id))) return;
  if (!tierB(doc).some(f => f.id === id)) return;
  const review = S.checks.get(id) || { signature, widths: new Set() }; review.widths.add(width); S.checks.set(id, review);
  updateBadges(); paintTop();
}
function autosize(root = document) {
  root.querySelectorAll('textarea:not(.raw)').forEach(el => { el.style.height = 'auto'; el.style.height = Math.max(54, el.scrollHeight + 2) + 'px'; });
}
function syncPages() {
  for(let i=LIVE_PAGES.length-1;i>=0;i--)if(LIVE_PAGES[i].dynamic)LIVE_PAGES.splice(i,1);
  for(const d of S.docs.values())if(d.id.startsWith('whitepaper-')&&!d.draft.archived)LIVE_PAGES.push({path:`research/whitepaper/${d.draft.version}/`,title:d.draft.title,docs:[d.id,'settings'],dynamic:true});
  for(const item of S.docs.get('essays')?.draft.items||[])if(item.status==='published'&&!item.archived)LIVE_PAGES.push({path:`essays/${item.slug}/`,title:item.title,docs:['essays','settings'],dynamic:true});
}
async function createPageDraft(type, title, version, body = []) {
  if (type === 'essay') {
    const doc = S.docs.get('essays'), index = doc.draft.items.length;
    let slug = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'essay';
    const base = slug; let suffix = 2; while (doc.draft.items.some(x => x.slug === slug)) slug = `${base}-${suffix++}`;
    doc.draft.items.push({ slug, kicker: '', title: title.trim(), dek: '', status: 'forthcoming', date: null, authors: [], hero: null, body: clone(body) });
    S.doc = 'essays'; S.section = 'Essays'; S.expanded.add(`essays:items.${index}`); touch(doc, { own: true });
  } else {
    if (!/^[a-z0-9][a-z0-9.-]*$/.test(version) || S.docs.has('whitepaper-' + version)) throw new Error('Use a unique version, such as 1.0 or 2.0.');
    const id = 'whitepaper-' + version, draft = { version, date: new Date().toISOString().slice(0, 10), status: [...S.docs.values()].some(d => d.id.startsWith('whitepaper-') && d.draft.status === 'current' && !d.draft.archived) ? 'superseded' : 'current', title: title.trim(), authors: [], abstract: [], body: [], pdf: null };
    const snap = JSON.stringify(draft); draft.body = clone(body);
    if (TEAM) { const r = await sb.from('documents').insert({ id, type: 'whitepaper', title: title.trim(), draft }).select().single(); if (r.error) throw new Error(r.error.message); }
    else local.write('ui-whitepapers', [...(local.read('ui-whitepapers') || []), id]);
    const doc = { id, title: title.trim(), section: 'Whitepaper', draft, version: 1, live: null, status: 'draft', snap };
    S.docs.set(id, doc); S.doc = id; S.section = 'Whitepaper'; touch(doc, { own: true });
  }
}
function addPageDialog(defaultType='essay') {
  let type=defaultType,title='',version='1.0';
  const error=h('p',{class:'msg',role:'alert',hidden:true});
  const versionField=text(version,v=>version=v,null,'Version');versionField.hidden=type!=='whitepaper';
  const create=async()=>{
    if(!title.trim()){error.hidden=false;error.textContent='Give the page a title.';return;}
    try { await createPageDraft(type,title,version); } catch(e) { error.hidden=false;error.textContent=e.message;return; }
    S.view='content';S.raw=false;dlg.close();dlg.remove();syncPages();paint();
  };
  const dlg=h('dialog',null,h('div',{class:'dlg'},h('div',{class:'dlg-h'},h('h2',null,'Add page'),h('p',{class:'mut'},'Start an essay or a whitepaper version. It stays a draft until you publish.')),
    h('div',{class:'dlg-b field-stack'},error,h('label',{class:'f'},h('span',null,'Page type'),h('select',{'aria-label':'Page type',onchange:e=>{type=e.target.value;versionField.hidden=type!=='whitepaper';autosize();}},h('option',{value:'essay',selected:type==='essay'},'Essay'),h('option',{value:'whitepaper',selected:type==='whitepaper'},'Whitepaper version'))),text('',v=>title=v,null,'Page title'),versionField),
    h('div',{class:'dlg-f'},h('button',{class:'b',onclick:()=>{dlg.close();dlg.remove();}},'Cancel'),h('button',{class:'b',onclick:()=>{dlg.close();dlg.remove();openImport(type);}},'Import document'),h('button',{class:'b',onclick:create},'Create draft'))));
  document.body.append(dlg);dlg.showModal();autosize(dlg);
}
function pageFor(doc) { return LIVE_PAGES.find(p => p.docs[0] === doc.id) || LIVE_PAGES.find(p => p.docs.includes(doc.id)); }
function setPage(path) { S.page = path; S.field = null; S.fieldDoc = null; S.allFields = false; paint(); }
function setSection(section) { S.section = section; S.navOpen = false; S.raw = false; const first = [...S.docs.values()].find(d => d.section === section); if (first) S.doc = first.id; paint(); }
/* ---------- shell ---------- */
function shell() {
  const app = $('#app'); app.replaceChildren();
  app.append(h('div', { class: 'shell' },
    h('header', { class: 'top', id: 'top' }),
    h('div', { class: 'banner', id: 'banner' }, TEAM ? '' : 'Not connected to the team database. Changes stay on this device and cannot be published.'),
    h('main', { class: 'work', id: 'work' })));
  addEventListener('keydown', (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if(e.altKey && !mod && /^Digit[0-3]$/.test(e.code) && S.view==='live') {e.preventDefault();S.width=[0,...WIDTHS][Number(e.code.at(-1))];paint();return;}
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
  if (!top.firstChild) top.append(
    h('div', { class: 'brand-tools' }, h('div', { class: 'id' }, h('img', { src: '../assets/brand/mindgut-isotype-positive.svg', alt: '' }), 'Workroom')),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'View' },
      h('button', { id: 'v-live', onclick: () => { S.view = 'live'; S.fieldDoc = null; paint(); } }, 'Live page'),
      h('button', { id: 'v-content', onclick: () => { S.view = 'content'; paint(); } }, 'Content')),
    h('div', { class: 'header-actions' },
      h('button', { class: 'b text jump', onclick: palette, title: 'Jump to a document (⌘K)' }, 'Jump to… ', h('kbd', null, '⌘K')),
      icon('Undo (⌘Z)', '↶', undo, { id: 'undo' }), icon('Redo (⇧⌘Z)', '↷', redo, { id: 'redo' }),
      h('span', { class: 'save', id: 'save', role: 'status' }), h('span', { class: 'save', id: 'job' }),
      h('button', { class: 'b publish', id: 'publish', onclick: publishDialog }),
      h('details', { class: 'menu account' }, h('summary', { title: S.me.name || S.me.email }, S.me.name || S.me.email, ' ⌄'),
        h('div', { class: 'menu-list' }, h('p', { class: 'mut' }, TEAM ? S.me.email : 'Drafts are saved in this browser. Publishing is off.'),
          h('a', { class: 'guide-link', href: './guide/Workroom-quickstart.pdf', target: '_blank', rel: 'noopener' }, 'Quickstart guide (PDF)'),
          TEAM ? h('button', { onclick: async () => { await saveNow(); await sb.auth.signOut(); gate(); } }, 'Sign out') : h('button', { onclick: () => { saveNow(); $('.account').open = false; } }, 'Save now')))));
  const n = publishCount();
  $('#v-live').setAttribute('aria-pressed', String(S.view === 'live')); $('#v-content').setAttribute('aria-pressed', String(S.view === 'content'));
  $('#save').textContent = S.save.state === 'saving' ? 'Saving…' : S.save.state === 'offline' ? 'Offline · saved here' : S.save.at ? `Saved ${clock(S.save.at)}` : 'Saved';
  $('#job').textContent = S.job ? S.job.text : '';
  const u = $('#undo'), r = $('#redo');
  u.disabled = !undone.length; u.title = undone.length ? `Undo: ${undone.at(-1).label} (⌘Z)` : 'Nothing to undo (⌘Z)';
  r.disabled = !redone.length; r.title = redone.length ? `Redo: ${redone.at(-1).label} (⇧⌘Z)` : 'Nothing to redo (⇧⌘Z)';
  const pub = $('#publish'); pub.disabled = n === 0; pub.textContent = n === 0 ? 'Nothing to publish' : `Publish ${n} ${n === 1 ? 'page' : 'pages'}`;
  const unchecked = tierB(S.docs.get('landing')).filter(f => !widthsChecked(f.id));
  pub.title = unchecked.length ? `Publishing blocked: check 3 widths for ${unchecked.map(f => labelText(f.id)).join(', ')}. Open to review.` : TEAM ? 'Review changes before publishing (⇧⌘P)' : 'Review changes. Publish is off on this device.';
}
let countCache = { key: '', n: 0 };
function publishCount() {
  const key = JSON.stringify(changed().map((d) => [d.id, d.draft]));
  if (key !== countCache.key) countCache = { key, n: changed().length ? Math.max(1, affectedPages().count) : 0 };
  return countCache.n;
}
function paint() {
  syncPages();
  if(!LIVE_PAGES.some(p=>p.path===S.page))S.page='research/';
  const w = $('#work'), context = `${S.view}:${S.section}:${S.doc}:${S.page}`, was = w.className, at = [...w.children].map((c) => c.scrollTop);
  let place = false; try { if (S.view === 'live' && $('#page')?.dataset.at === S.page) place = { y: $('#page').contentWindow.scrollY }; } catch { /* a new page: start at its top */ }
  paintTop(); w.className = `work ${S.view}`; w.replaceChildren(...(S.view === 'live' ? liveView() : contentView()));
  if (was === w.className && w.dataset.context === context) [...w.children].forEach((c, i) => { c.scrollTop = at[i] || 0; });   /* each column stays where it was scrolled */
  w.dataset.context = context;
  clearTimeout(previewTimer); previewTimer=0;
  if ($('#page')) loadFrame(place);
  requestAnimationFrame(() => autosize());
}
function paintLists() { document.querySelectorAll('[data-state-for]').forEach((el) => { const st = stateOf(S.docs.get(el.dataset.stateFor)); el.textContent = st.changed ? 'Unpublished changes' : st.text; el.classList.toggle('changed', st.changed); });
  document.querySelectorAll('[data-page-state]').forEach((el) => { const st = pageState(LIVE_PAGES.find((p) => (p.path || '/') === el.dataset.pageState)); el.textContent = st.changed ? 'Unpublished changes' : st.text; el.classList.toggle('changed', st.changed); });
  document.querySelectorAll('[data-item][data-doc]').forEach(row=>{const d=S.docs.get(row.dataset.doc),item=d&&get(d.draft,row.dataset.item);if(item){const toggle=row.querySelector('.item-toggle');if(toggle)toggle.textContent=item.question||item.title||item.label||'Untitled item';}});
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
  const picker = h('select', { id: 'page-picker', 'aria-label': 'Page', onchange: e => setPage(e.target.value) }, LIVE_PAGES.map(p => h('option', { value: p.path, selected: p.path === S.page }, p.title)));
  const stage = h('section', { class: 'col stagecol' },
    h('div', { class: 'preview-toolbar' }, picker, h('div', { class: 'widths', role: 'group', 'aria-label': 'Preview width' }, WIDTHS.map(w => h('button', { class: `b text${S.width === w ? ' active' : ''}`, title:`Preview at ${w}px (⌥${WIDTHS.indexOf(w)+1})`, 'aria-pressed': String(S.width === w), onclick: () => { S.width = w; paint(); } }, String(w))),
      h('button', { class: `b text${S.width === 0 ? ' active' : ''}`, title:'Fit preview (⌥0)', 'aria-pressed': String(S.width === 0), onclick: () => { S.width = 0; paint(); } }, 'Fit'))),
    strip(), h('div', { class: 'frame', id: 'frame' }, h('iframe', { id: 'page', title: 'The page, drawn from the draft' })));
  return [stage, h('aside', { class: 'col inspector', id: 'insp', 'aria-label': 'Fields' }, inspector())];
}
let previewTimer = 0, frameRevision = 0;
let previewWaiting = false;
const typingOnPage = () => { try { return !!$('#page')?.contentDocument?.querySelector('.wr-edit'); } catch { return false; } };
/* The page is drawn again a moment after a change made in the inspector or in Content. It is never drawn again
   under a line that is being typed on the page: that redraw waits until the line is left. */
function schedulePreview() {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => { previewTimer=0; if (!$('#page')) return; if (typingOnPage()) { previewWaiting = true; return; } previewWaiting = false; loadFrame(true); }, 700);
}
function loadFrame(keepPlace) {
  const frame = $('#page'), box = $('#frame'); if (!frame) return;
  if (typingOnPage()) { previewWaiting = true; return; }
  frame.dataset.ready='false';
  frame.style.height = '100px';
  const previewWidth = S.view === 'content' ? 820 : S.width;
  const reviewId = S.field, reviewSignature = JSON.stringify(get(S.docs.get('landing').draft, reviewId || ''));
  const room = box.getBoundingClientRect(), w = previewWidth || Math.max(320, room.width - 28), scale = Math.min(1, (room.width - 28) / w);
  frame.style.width = w + 'px'; frame.style.height = Math.max(400, (room.height - 28) / scale) + 'px'; frame.style.zoom = scale;
  let html;
  try { html = render('draft').get(S.page ? S.page + 'index.html' : 'index.html'); } catch (e) { frame.srcdoc = `<body style="font:15px system-ui;padding:32px"><b>This draft cannot be drawn yet.</b><p>${e.message.replace(/</g, '&lt;')}</p></body>`; return; }
  const place = keepPlace && typeof keepPlace === 'object' ? keepPlace : keepPlace && frame.contentWindow ? { y: frame.contentWindow.scrollY } : null;
  /* The draft is written into the page from inside the page's own window, so it keeps the page's address and its
     relative links and files resolve as they do on the site. */
  const base=(SITE+S.page).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  html=html.replace('<head>',`<head><base href="${base}">`);
  const write = () => {
    const w = frame.contentWindow;
    frame.onload = () => {
      frame.onload=null;editLayer(frame);
      w.document.fonts.ready.then(()=>{
        let attempts=0;
        const settled=()=>{
          if(!frame.isConnected||frame.contentWindow!==w)return;
          const d=w.document;
          if(d.querySelector('#stage')&&!d.body.classList.contains('ready')&&!d.documentElement.classList.contains('static')){if(++attempts<400)w.setTimeout(settled,100);return;}
          frame.dataset.ready='true';if(place)w.scrollTo(0,place.y);if(S.field)show(S.field,true);
          w.requestAnimationFrame(()=>w.requestAnimationFrame(()=>recordWidth(reviewId,previewWidth,reviewSignature)));
        };settled();
      });
    };
    w.__draft = html;
    w.setTimeout(new w.Function('var h = window.__draft; document.open(); document.write(h); document.close();'), 0);
  };
  /* A fresh blank navigation ends the previous story's animation/resize tasks before replacing its DOM.
     ?edit preserves the site's preview behavior; the base above resolves the future page's assets. */
  frame.dataset.at=S.page;frame.onload=()=>{frame.onload=null;write();};frame.src=new URL('preview.html',location.href).href+'?edit&frame='+(++frameRevision);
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
      if (typeof v === 'string') { if (v.trim().length > 1 && !NOT_COPY.test(path)) { const rich=MARKS.test(v),plain=v.replace(/\{\{([^}]+)\}\}/g,(_,key)=>S.figures.find(f=>f.key===key)?.display||key).replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\*\*|`/g,''); add({doc,path,text:norm(plain),parts:false,rich,limit:limit(path)}); } }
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
    if ([...el.children].some(c=>!['BR','EM','STRONG','B','A','SPAN','CODE'].includes(c.nodeName))) return;
    const copy=el.cloneNode(true);copy.querySelectorAll('.fig-cite').forEach(n=>n.remove());
    const found = lines.get(norm(lineOf(copy, ' '))); if (!found) return;
    const chrome = !!el.closest('header, nav, footer, .hud-over');
    const usable = found.filter((e) => !e.parts || el.querySelector('em'));
    const e = usable.find((x) => (x.doc.id === 'settings') === chrome) || usable[0]; if (!e) return;
    el.dataset.wrPath = `${e.doc.id}:${e.path}`; if(e.rich)el.dataset.wrRich='true'; if (e.parts) el.dataset.wrParts = '1'; if (e.limit) el.dataset.wrLimit = e.limit;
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
  d.addEventListener('dblclick', e => { const el = hit(e); if (el?.dataset.wrPath && !el.dataset.wrRich) { e.preventDefault(); begin(el, e.clientX, e.clientY); } }, true);
  d.addEventListener('click', (e) => {
    if (e.target.closest('.wr-edit')) { e.stopPropagation(); return; }
    const el = hit(e); if (!el) return;
    if (el.dataset.wrPath) { e.preventDefault(); e.stopPropagation(); const [docId, ...parts] = el.dataset.wrPath.split(':'); select(parts.join(':'), docId); return; }
    if (e.target.closest('a, button, input, summary')) return;
    e.preventDefault(); select(el.dataset.wr);
  }, true);
}
function select(id, docId = S.page === '' ? 'landing' : LIVE_PAGES.find(p => p.path === S.page).docs[0]) {
  const f = docId === 'landing' ? LANDING_FIELDS.find(x => id === x.id || id.startsWith(x.id + '.')) : null;
  S.field = f?.id || id; S.fieldDoc = docId; S.allFields = false;
  if (S.view === 'content') { const doc = S.docs.get(docId); S.doc = docId; S.section = doc.section; S.view = 'live'; paint(); }
  else $('#insp')?.replaceChildren(inspector());
  requestAnimationFrame(() => { if(typingOnPage())return; autosize(); const el = document.querySelector(`.field[data-field="${S.field}"]`); el?.scrollIntoView({ block: 'nearest' }); el?.querySelector('input, textarea, select')?.focus({ preventScroll: true }); });

}
function show(id, quiet) {
  const f = S.page === '' && LANDING_FIELDS.find(x => x.id === id), w = $('#page')?.contentWindow; if (!w) return;
  try {
    if (f?.floor) w.document.querySelector(f.sel[0])?.scrollIntoView({ block: 'center' });
    else if (f?.at && w.LI?.jump) { w.LI.jump(w.LI.at(f.at)); w.LI.set({ intro: 1, hold: true, settle: true }); }
    else {
      const target = [...w.document.querySelectorAll('[data-wr-path]')].find(el => el.dataset.wrPath === `${S.fieldDoc || S.doc}:${id}`);
      (target || w.document.querySelector(({ plate: '.plate', lead: '.doc-body', receipt: '.receipt', groups: 'main', body: '.doc-body' })[id.split('.')[0]]))?.scrollIntoView({ block: 'center' });
    }
    w.document.querySelectorAll('.wr-on').forEach(el => el.classList.remove('wr-on'));
    w.document.querySelectorAll('[data-wr], [data-wr-path]').forEach(el => { if (el.dataset.wr === id || el.dataset.wrPath === `${S.fieldDoc || S.doc}:${id}`) el.classList.add('wr-on'); });
  } catch { /* the page is still loading */ }
  if (S.view === 'live' && w.document.readyState === 'complete' && !previewTimer) { const signature=JSON.stringify(get(S.docs.get('landing').draft,id)), width=S.width; w.requestAnimationFrame(()=>w.requestAnimationFrame(()=>recordWidth(id,width,signature))); }
  if (!quiet && S.view === 'live') select(id, S.fieldDoc || (S.page === '' ? 'landing' : S.doc));
}
function inspector() {
  const p = LIVE_PAGES.find(x => x.path === S.page), doc = S.docs.get(S.fieldDoc || p.docs[0]);
  let fields = doc.id === 'landing' ? LANDING_FIELDS : Object.keys(flatten(doc.draft)).filter(path => !/(^|\.)(id|limits|frames|slug|archived|type)(\.|$)/.test(path)).map(id => ({ id, label: labelText(id), kind: 'text' }));
  if (!fields.some(f => f.id === S.field)) S.field = doc.id === 'landing' ? 'hero.lead' : fields[0]?.id;
  S.fieldDoc = doc.id;
  const section = S.field?.split('.')[0], shown = S.allFields ? fields : fields.filter(f => f.id.split('.')[0] === section);
  return h('div', { class: 'insp' },
    h('div', { class: 'inspector-heading' }, h('span', { class: 'lab' }, doc.title), h('button', { class: 'b text', onclick: () => { S.allFields = !S.allFields; $('#insp').replaceChildren(inspector()); autosize(); } }, S.allFields ? 'Selected section' : 'All fields')),
    h('label', { class: 'f field-picker' }, h('span', null, 'Edit a field'), h('select', { id: 'field-picker', onchange: e => { select(e.target.value, doc.id); show(S.field, true); } }, fields.map(f => h('option', { value: f.id, selected: f.id === S.field }, doc.id==='landing'&&f.id.includes('.')?`${labelText(f.id.split('.')[0])} · ${labelText(f.id)}`:fieldName(doc,f.id))))),
    h('h2', { class: 'section-heading' }, S.allFields ? 'All fields' : labelText(section)),
    shown.map(f => fieldRow(doc, f)));
}
function fieldRow(doc, f) {
  const meta = doc.draft.limits?.[f.id] || {}, isB = meta.tier === 'B' || doc.draft.limits?.[f.id + '.sub']?.tier === 'B';
  const row = h('div', { class: `field${S.field === f.id ? ' sel' : ''}`, 'data-field': f.id },
    h('div', { class: 'field-h' }, h('span', { class: 'n' }, labelText(f.id)), isB ? h('span', { class: 'badge', 'data-check': f.id }, widthsChecked(f.id) ? 'Checked' : 'Check 3 widths') : null,
      icon('Show on page', '⌖', () => { S.fieldDoc = doc.id; show(f.id); }, { class: 'b icon locate' })),
    fieldInput(doc, f, get(doc.draft, f.id), meta.limit));
  row.addEventListener('focusin', () => { S.field = f.id; S.fieldDoc = doc.id; document.querySelectorAll('.field').forEach(el=>el.classList.toggle('sel',el===row)); show(f.id, true); });
  return row;
}
function counted(input, limit) {
  if (!limit) return input;
  const c = h('span', { class: 'count' });
  const upd = () => { const n = [...input.value.replace(/\|/g, '')].length; c.textContent = `${n} / ${limit}`; c.hidden = n < limit * .8; c.classList.toggle('over', n > limit); };
  input.addEventListener('input', upd); upd();
  return h('div', { class: 'counted' }, input, c);
}
function text(value, onchange, limit, label = 'Text') {
  const el = h('textarea', { rows: 1, 'aria-label': label }); el.value = value ?? '';
  el.addEventListener('input', () => { onchange(el.value); autosize(el.parentElement); });
  el.addEventListener('keydown', e => { if (e.key === 'Escape') { el.value = value ?? ''; onchange(el.value); el.blur(); } });
  return h('label', { class: 'f' }, h('span', { class: 'field-label' }, label), counted(el, limit));
}
function fieldInput(doc, f, value, limit) {
  const put = (path, v) => { set(doc.draft, path, v); touch(doc); };
  if (f.kind === 'text') return text(value, v => put(f.id, v), limit, labelText(f.id));
  if (f.kind === 'words' || f.kind === 'list') return h('div', { class: 'field-stack' }, (value || []).map((v, i) => text(v, nv => { const a = [...get(doc.draft, f.id)]; a[i] = nv; put(f.id, a); }, limit, `${labelText(f.id)} ${i + 1}`)));
  if (f.kind === 'parts') return h('div', { class: 'field-stack' }, Object.keys(value || {}).map(k => text(value[k], nv => put(`${f.id}.${k}`, nv), null, labelText(`${f.id}.${k}`))), h('span', { class: 'hint' }, 'Use | where a new line should begin in the story.'));
  if (f.kind === 'image') return h('p', { class: 'hint' }, value ? `Image ${value}` : 'No image yet. Add a reviewed image in Media.');
  return form(value, f.id, doc);
}
function schemaAt(doc, path) {
  let schema = SCHEMAS[doc.id] || (doc.id.startsWith('legal-') ? SCHEMAS.legal : SCHEMAS.whitepaper);
  for (const key of path.split('.')) schema = /^\d+$/.test(key) ? schema?.items : schema?.properties?.[key];
  return schema || {};
}
/* ---------- a form for any document ---------- */
function form(value, path, doc, skip = () => false) {
  const put = (p, v) => { set(doc.draft, p, v); touch(doc); };
  const at = k => path ? `${path}.${k}` : String(k);
  if (Array.isArray(value) && (BLOCK_KEYS.includes(path.split('.').at(-1)) || (value.length && value.every(b => b && BLOCK_TYPES.includes(b.type))))) return blockList(value, path, doc);
  if (Array.isArray(value)) {
    if (path === 'groups') return h('div', { class: 'groups' }, value.map((v, i) => h('section', { class: 'form-section' }, h('h2', { class: 'section-heading' }, v.title || 'Questions'), form(v, at(i), doc))));
    const list = h('div', { class: 'repeating' }, value.map((v, i) => v && typeof v === 'object' ? itemRow(v, at(i), doc) : text(v, nv => { const a = [...get(doc.draft, path)]; a[i] = nv; put(path, a); }, null, `${labelText(path)} ${i + 1}`)));
    if (/^groups\.\d+\.items$/.test(path) || (doc.id === 'essays' && path === 'items')) {
      const question = doc.id === 'faq';
      list.append(h('button', { class: 'b add-item', onclick: () => {
        const a = clone(get(doc.draft, path)), slug = `new-${question ? 'question' : 'essay'}-${Date.now()}`;
        a.push(question ? { slug, question: '', answer: [{ type: 'paragraph', text: '' }] } : { slug, kicker: '', title: '', dek: '', status: 'forthcoming', body: [] });
        set(doc.draft, path, a); S.expanded.add(`${doc.id}:${path}.${a.length - 1}`); touch(doc, { own: true }); paint();
        requestAnimationFrame(() => document.querySelector(`[data-item="${path}.${a.length - 1}"] textarea`)?.focus());
      } }, question ? '+ Add question' : '+ Add essay'));
    }
    if(path.split('.').at(-1)==='authors')list.append(h('button',{class:'b add-author',onclick:()=>{const a=[...get(doc.draft,path),''];set(doc.draft,path,a);touch(doc,{own:true});paint();}},'+ Add author'));
    return list;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).filter(k => !skip(k) && !['id', 'limits', 'frames', 'slug', 'archived'].includes(k));
    const order = path === 'page' ? ['title','plate','seo'] : path === '' ? (doc.id === 'essays' ? ['items', 'title', 'plate', 'seo'] : ['title', 'page', 'plate', 'lead', 'groups', 'body', 'receipt', 'whitepaper', 'downloads', 'sections', 'labels', 'seo', 'meta']) : [];
    keys.sort((a,b) => { const rank=k=>['seo','meta'].includes(k)?1000:order.indexOf(k)<0?50:order.indexOf(k); return rank(a)-rank(b); });
    const result = h('div', { class: path ? 'form-group' : 'document-form' }, keys.map(k => {
      const v = value[k], key = at(k), meta = labelFor(key) || { label: 'Additional content' }, schema = schemaAt(doc, key);
      let field;
      if (doc.id.startsWith('whitepaper-') && k==='pdf') field=h('label',{class:'f'},h('span',{class:'field-label'},'PDF download'),h('select',{'aria-label':'PDF download',onchange:e=>put(key,e.target.value||null)},h('option',{value:'',selected:!v},'No PDF attached'),S.downloads.filter(d=>!d.archived&&d.kind==='pdf').map(d=>h('option',{value:d.slug,selected:v===d.slug},d.title))));
      else if (typeof v === 'boolean') field = h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: v, onchange: e => put(key, e.target.checked) }), meta.label);
      else if (v && typeof v === 'object') {
        const heading = k === 'page' || k === 'groups' || (k === 'items' && path.startsWith('groups.')) ? null : h('h2', { class: 'section-heading', 'data-label-path': key }, meta.label);
        return h('section', { class: 'form-section', 'data-section': key }, heading, form(v, key, doc, skip));
      } else if (schema.enum) field = h('label', { class: 'f' }, h('span', { class: 'field-label' }, meta.label), h('select', { 'aria-label': meta.label, onchange: e => put(key, e.target.value) }, schema.enum.map(x => h('option', { value: x, selected: v === x }, ({ published: 'Live', forthcoming: 'Draft', current: 'Current', superseded: 'Previous' })[x] || labelText(x)))));
      else field = text(v, nv => put(key, typeof v === 'number' ? Number(nv) : nv), schema.maxLength || doc.draft.limits?.[key]?.limit, meta.label);
      const wrap = h('div', { class: 'form-field', 'data-path': key, 'data-label-path': key },
        h('div', { class: 'field-h content-label' }, h('span', { class: 'n' }, meta.label), icon('Show on page', '⌖', () => focusPreview(doc, key), { class: 'b icon locate' })), field,
        meta.hint ? h('p', { class: 'hint' }, meta.hint) : null);
      wrap.addEventListener('focusin', () => { S.field = key; S.fieldDoc = doc.id; show(key, true); });
      return wrap;
    }));
    if (typeof value.slug === 'string') result.append(h('details', { class: 'advanced' }, h('summary', null, 'Advanced'), h('div', { class: 'address' }, text(value.slug, nv => put(at('slug'), nv), null, 'Web address'), h('p', { class: 'hint' }, labelFor('slug').hint))));
    return result;
  }
  return text(value, nv => put(path, nv), null, labelText(path));
}
function focusPreview(doc, path) {
  S.field = path; S.fieldDoc = doc.id;
  if (S.view === 'content' && !S.preview) { S.preview = true; S.previewUser = true; paint(); } else show(path, true);
}
function itemStatus(v, path, doc) {
  if (v.archived) return 'Archived';
  if (v.status === 'forthcoming' || !get(doc.live || {}, path)) return 'Draft';
  return 'Live';
}
function archiveSwitch(v, path, doc) {
  const put = () => { const current = path ? get(doc.draft, path) : doc.draft; current.archived = !current.archived; touch(doc, { own: true }); paint(); };
  return h('div', { class: 'archive-control' }, h('label', { class: 'switch-label' }, h('input', { type: 'checkbox', role: 'switch', 'aria-label': 'Shown on site', checked: !v.archived, onchange: put }), h('span', null, v.archived ? 'Archived' : 'Shown on site')),
    h('p', { class: 'hint' }, 'Archived items leave the site at the next publish and stay here.'));
}
function itemRow(v, path, doc) {
  const parent = path.split('.').slice(0,-1).join('.'), i = +path.split('.').at(-1), token = `${doc.id}:${path}`;
  const name = v.question || v.title || v.label || 'Untitled item';
  const update = a => { set(doc.draft, parent, a); touch(doc, { own: true }); paint(); };
  const move = to => {
    const a = clone(get(doc.draft, parent)); if (to < 0 || to >= a.length || to === i) return;
    const wasOpen = S.expanded.has(token); S.expanded.delete(token); if (wasOpen) S.expanded.add(`${doc.id}:${parent}.${to}`);
    a.splice(to,0,a.splice(i,1)[0]); update(a);
    requestAnimationFrame(() => document.querySelector(`[data-item="${parent}.${to}"] .drag-handle`)?.focus());
  };
  const handle = icon('Drag to reorder (⌘↑ / ⌘↓)', '⠿', () => {}, { class: 'b icon drag-handle', draggable: 'true',
    ondragstart: e => { e.dataTransfer.setData('text/plain', `${doc.id}:${path}`); e.dataTransfer.effectAllowed = 'move'; } });
  const content = h('div', { class: 'item-body', hidden: !S.expanded.has(token) },
    doc.id === 'essays' ? h('button', { class: 'b import-body', onclick: () => openImport('essay', { docId: doc.id, slug: v.slug }) }, 'Import document') : null,
    form(v, path, doc), typeof v.slug === 'string' ? archiveSwitch(v, path, doc) : null);
  const toggle = h('button', { class: 'item-toggle', 'aria-expanded': String(S.expanded.has(token)), onclick: () => {
    const open = !S.expanded.has(token); open ? S.expanded.add(token) : S.expanded.delete(token); content.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); autosize(content);
  } }, name);
  const row = h('article', { class: 'repeat-item', 'data-item': path, 'data-doc':doc.id,
    onkeydown: e => { if ((e.metaKey || e.ctrlKey) && ['ArrowUp','ArrowDown'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); move(i + (e.key === 'ArrowUp' ? -1 : 1)); } },
    ondragover: e => { e.preventDefault(); }, ondrop: e => {
      e.preventDefault(); const from = e.dataTransfer.getData('text/plain'); const prefix = `${doc.id}:${parent}.`;
      if (!from.startsWith(prefix) || !/^\d+$/.test(from.slice(prefix.length))) return;
      const a = clone(get(doc.draft, parent)), fromIndex = +from.slice(prefix.length); if (fromIndex >= a.length) return;
      a.splice(i,0,a.splice(fromIndex,1)[0]); update(a);
    } }, h('div', { class: 'item-head' }, handle, toggle, h('span', { class: 'status-tag' }, itemStatus(v,path,doc)), menu(`Actions for ${name}`, [
      ['Move up', () => move(i-1), i === 0], ['Move down', () => move(i+1), i === get(doc.draft,parent).length-1],
      ['Duplicate', () => { const a = clone(get(doc.draft,parent)), copy = clone(a[i]); if (copy.slug) copy.slug += `-copy-${Date.now()}`; if (copy.id) copy.id += '-copy'; a.splice(i+1,0,copy); update(a); }],
      typeof v.slug === 'string' ? [v.archived ? 'Restore' : 'Archive', () => { const a = clone(get(doc.draft,parent)); a[i].archived = !a[i].archived; update(a); }] : null,
      ['Delete', () => { if (confirm(`Delete “${name}” from this draft? You can undo this until you close the Workroom.`)) { const a = clone(get(doc.draft,parent)); a.splice(i,1); update(a); } }],
    ])), content);
  return row;
}

/* ---------- pasting from Google Docs ----------
   The pasted HTML is sanitized, then turned into this site's own blocks and marks and nothing else: paragraphs,
   headings, quotes, code, dividers; bold, links and code. Fonts, colors, sizes and scripts are dropped. */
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
    /* Italic styling is deliberately dropped in Workroom. */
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
function richAnswer(value, onchange, label) {
  const el = h('div', { class: 'rich-input', contenteditable: 'true', role: 'textbox', 'aria-label': label, 'aria-multiline': 'true' });
  const safeLink = href => /^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(href);
  const markup = text => {
    const container = h('div'); let at = 0;
    const pattern = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
    for (const m of String(text).matchAll(pattern)) {
      container.append(document.createTextNode(text.slice(at,m.index)));
      container.append(m[1] ? h('strong',null,m[1]) : safeLink(m[3]) ? h('a',{href:m[3]},m[2]) : document.createTextNode(m[0]));
      at=m.index+m[0].length;
    }
    container.append(document.createTextNode(String(text).slice(at))); return container.innerHTML;
  };
  el.innerHTML=markup(value);
  const read = node => [...node.childNodes].map(n => {
    if(n.nodeType===3)return n.nodeValue;
    const t=read(n); if(n.nodeName==='BR')return '\n';
    if(['B','STRONG'].includes(n.nodeName))return t ? `**${t}**` : '';
    if(n.nodeName==='A'&&safeLink(n.getAttribute('href')||''))return `[${t}](${n.getAttribute('href')})`;
    return (['DIV','P'].includes(n.nodeName)?'\n':'')+t;
  }).join('');
  const save = () => onchange(read(el).replace(/^\n/,'').trimEnd());
  el.addEventListener('input',save);
  let range;
  const remember = () => { const selection=getSelection(); if(selection.rangeCount && el.contains(selection.anchorNode))range=selection.getRangeAt(0).cloneRange(); };
  el.addEventListener('keyup',remember); el.addEventListener('mouseup',remember);
  const format = kind => {
    el.focus();if(range){const selection=getSelection();selection.removeAllRanges();selection.addRange(range);}
    if(kind==='bold')document.execCommand('bold');
    else { const href=prompt('Link address (https://, mailto:, / or #)','https://');if(!href)return;if(!safeLink(href))return alert('Use a web, email, or site address.');document.execCommand('createLink',false,href); }
    save();remember();
  };
  const tools=h('div',{class:'rich-tools',role:'toolbar','aria-label':'Answer formatting'},icon('Bold (⌘B)','B',()=>format('bold')),icon('Add link (⌘K)','↗',()=>format('link')));
  tools.addEventListener('mousedown',e=>e.preventDefault());
  el.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&['b','k','i','u'].includes(e.key.toLowerCase())){e.preventDefault();e.stopPropagation();if(['b','k'].includes(e.key.toLowerCase()))format(e.key.toLowerCase()==='b'?'bold':'link');}});
  el.addEventListener('paste',e=>{e.preventDefault();e.stopPropagation();const html=e.clipboardData.getData('text/html'),plain=e.clipboardData.getData('text/plain');const text=html?pasteBlocks(html).map(b=>b.text||'').join('\n\n'):plain;document.execCommand('insertHTML',false,markup(text));save();});
  return h('div',{class:'answer-editor'},tools,el);
}
function blockList(value, path, doc) {
  const put = next => { set(doc.draft,path,next); touch(doc,{own:true}); paint(); };
  const pick = (label, options, current, onchange) => h('label', { class: 'f' }, h('span', null, label), h('select', { 'aria-label': label, onchange: e => onchange(e.target.value) }, options.map(o => h('option',{value:o.value ?? o,selected:(o.value ?? o)===current},o.label ?? o))));
  const insert = index => {
    const select = h('select', { 'aria-label': `Add a block at position ${index+1}`, onchange: () => {
      const a = clone(get(doc.draft,path)), type = select.value; if (!type) return;
      a.splice(index,0,type === 'list' ? {type:'paragraph',text:'• List item'} : {type,...clone(BLOCK_NEW[type])}); put(a);
    } }, h('option',{value:''},'+'), [...BLOCK_TYPES.slice(0,2),'list',...BLOCK_TYPES.slice(2)].map(t=>h('option',{value:t},t==='figure-ref'?'Figure':t[0].toUpperCase()+t.slice(1))));
    return h('div',{class:'block-inserter'},select);
  };
  const row = (b,i) => {
    const edit = (k,v) => { const a = clone(get(doc.draft,path)); a[i][k]=v; set(doc.draft,path,a); touch(doc); };
    const move = delta => { const a = clone(get(doc.draft,path)), to=i+delta; if(to<0||to>=a.length)return; [a[i],a[to]]=[a[to],a[i]]; put(a); };
    const body=[];
    if ('text' in b || ['paragraph','heading','quote','code','callout'].includes(b.type)) body.push(path.endsWith('answer') ? richAnswer(b.text ?? '',v=>edit('text',v),'Answer') : text(b.text ?? '',v=>edit('text',v),null,({paragraph:'Paragraph',heading:'Heading',quote:'Quote',code:'Code',callout:'Callout'})[b.type] || 'Text'));
    if(b.type==='heading')body.push(pick('Heading level',[{value:'2',label:'Section'},{value:'3',label:'Subsection'}],String(b.level||2),v=>edit('level',Number(v))));
    if(b.type==='figure-ref')body.push(pick('Figure',[{value:'',label:'Choose a figure'},...S.figures.filter(f=>f.status==='verified').map(f=>({value:f.key,label:`${f.display} · ${f.label}`}))],b.key||'',v=>edit('key',v)));
    if(b.type==='download')body.push(pick('Download',[{value:'',label:'Choose a download'},...S.downloads.map(d=>({value:d.slug,label:d.title}))],b.slug||'',v=>edit('slug',v)));
    if(b.type==='image')body.push(pick('Image',[{value:'',label:'Choose an image'},...S.media.map(m=>({value:m.id,label:m.alt||m.path}))],b.media||'',v=>edit('media',v)),text(b.caption??'',v=>edit('caption',v),null,'Caption'));
    if(b.type==='callout')body.push(pick('Callout style',[{value:'note',label:'Note'},{value:'warning',label:'Warning'}],b.tone||'note',v=>edit('tone',v)));
    if(b.type==='table')body.push(form({columns:b.columns||[],rows:b.rows||[]},`${path}.${i}`,doc));
    const onPaste = e => {
      const html=e.clipboardData?.getData('text/html'); if(!html||!window.DOMPurify||!e.target.matches('textarea,input'))return;
      const got=pasteBlocks(html); if(!got.length)return; e.preventDefault();
      if(got.length===1&&got[0].type==='paragraph'){ document.execCommand('insertText',false,got[0].text);return; }
      const a=clone(get(doc.draft,path)),empty=!(a[i].text||'').trim()&&['paragraph','heading','quote'].includes(a[i].type);a.splice(empty?i:i+1,empty?1:0,...got);put(a);
    };
    return h('div',{class:'blk', 'data-block': `${path}.${i}`,onpaste:onPaste},h('div',{class:'block-tools'},icon('Move block up','↑',()=>move(-1),{disabled:i===0}),icon('Move block down','↓',()=>move(1),{disabled:i===value.length-1}),icon('Delete block','×',()=>{if(confirm('Delete this block?')){const a=clone(get(doc.draft,path));a.splice(i,1);put(a);}})),body);
  };
  return h('div',{class:'blocks'},value.flatMap((b,i)=>[insert(i),row(b,i)]),insert(value.length));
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

/* Registry ordering is a browser display preference: the publish service retains its existing sort order.
   The existing role grants allow insert/update, not delete; archived records remain recoverable. */
function resourceRows(kind, items, keyOf, titleOf, stateOf, bodyOf, actionsOf) {
  const order = local.read(`ui-order:${kind}`) || [];
  const sorted = [...items].sort((a,b)=>{const ai=order.indexOf(keyOf(a)),bi=order.indexOf(keyOf(b));return (ai<0?1e6:ai)-(bi<0?1e6:bi);});
  return h('div',{class:'resource-list'},sorted.map((item,i)=>{
    const key=keyOf(item), name=titleOf(item), token=`${kind}:${key}`;
    const move=to=>{if(to<0||to>=sorted.length)return;const keys=sorted.map(keyOf);keys.splice(to,0,keys.splice(i,1)[0]);local.write(`ui-order:${kind}`,keys);paint();requestAnimationFrame(()=>document.querySelector(`[data-resource="${CSS.escape(token)}"] .drag-handle`)?.focus());};
    const body=h('div',{class:'item-body',hidden:!S.expanded.has(token)},bodyOf(item));
    const toggle=h('button',{class:'item-toggle','aria-expanded':String(S.expanded.has(token)),onclick:()=>{const open=!S.expanded.has(token);open?S.expanded.add(token):S.expanded.delete(token);body.hidden=!open;toggle.setAttribute('aria-expanded',String(open));autosize(body);}},name);
    return h('article',{class:'repeat-item','data-resource':token,'data-figure':kind==='figures'?key:null,
      onkeydown:e=>{if((e.metaKey||e.ctrlKey)&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();move(i+(e.key==='ArrowUp'?-1:1));}},
      ondragover:e=>e.preventDefault(),ondrop:e=>{e.preventDefault();const from=e.dataTransfer.getData('text/plain');if(!from.startsWith(kind+':'))return;const keys=sorted.map(keyOf),fromIndex=keys.indexOf(from.slice(kind.length+1));if(fromIndex<0)return;keys.splice(i,0,keys.splice(fromIndex,1)[0]);local.write(`ui-order:${kind}`,keys);paint();}},
      h('div',{class:'item-head'},icon('Reorder this list (⌘↑ / ⌘↓)','⠿',()=>{},{class:'b icon drag-handle',draggable:'true',ondragstart:e=>e.dataTransfer.setData('text/plain',token)}),toggle,h('span',{class:'status-tag fig-status'},stateOf(item)),menu(`Actions for ${name}`,[['Move up',()=>move(i-1),i===0],['Move down',()=>move(i+1),i===sorted.length-1],...actionsOf(item),['Delete (history is retained)',()=>{},true]])),body);
  }));
}
function resourceSwitch(archived, change) {
  return h('div',{class:'archive-control'},h('label',{class:'switch-label'},h('input',{type:'checkbox',role:'switch','aria-label':'Shown on site',checked:!archived,onchange:change}),h('span',null,archived?'Archived':'Shown on site')),h('p',{class:'hint'},'Archived items leave the site at the next publish and stay here.'));
}
async function saveDownload(row) {
  if(TEAM){const r=await sb.from('downloads').upsert(row);if(r.error)return alert(r.error.message);await store.load();}
  else {S.downloads=[...S.downloads.filter(x=>x.slug!==row.slug),row];local.write('downloads',{items:S.downloads});}
  paint();
}
function downloadRows() {
  return resourceRows('downloads',S.downloads,d=>d.slug,d=>d.title,d=>d.archived?'Archived':S.liveDownloads.some(x=>x.slug===d.slug)?'Live':'Draft',d=>{
    const draft=clone(d);
    return [text(d.title,v=>draft.title=v,null,'Title'),text(d.version||'',v=>draft.version=v,null,'Version'),h('p',{class:'hint'},`${d.bytes?mb(d.bytes):''} · ${d.release_url?'External link':'Uploaded file'}`),h('details',{class:'advanced'},h('summary',null,'Advanced'),h('p',{class:'address'},d.slug),h('p',{class:'address'},d.sha256)),h('button',{class:'b',onclick:()=>saveDownload(draft)},'Save download'),resourceSwitch(d.archived,()=>saveDownload({...d,archived:!d.archived}))];
  },d=>[['Duplicate',()=>saveDownload({...d,slug:`${d.slug}-copy-${Date.now()}`,title:d.title+' (copy)'})],[d.archived?'Restore':'Archive',()=>saveDownload({...d,archived:!d.archived})]]);
}
function downloadsPanel() {
  const d={title:'',slug:'',kind:'pdf',version:'',date:new Date().toISOString().slice(0,10),release_url:''};
  let file=null,sum=null,mode='upload';
  const info=h('p',{class:'state',id:'dl-info'}),note=h('p',{class:'msg warn',hidden:true});
  const linkField=text('',v=>d.release_url=v.trim(),null,'Download link');
  linkField.hidden=true;
  const pickFile=h('input',{type:'file','aria-label':'File',onchange:async()=>{
    file=pickFile.files[0];if(!file)return;info.textContent='Computing the checksum on this device…';sum=await sha256File(file);
    info.textContent=`SHA-256 ${sum} · ${mb(file.size)}`;info.dataset.sha=sum;
    note.hidden=file.size<=MAX_REPO_BYTES;linkField.hidden=file.size<=MAX_REPO_BYTES&&mode==='upload';
    note.textContent=`This file is ${mb(file.size)}, over the 20 MB upload limit. It is not uploaded. Add a Google Drive or GitHub release link instead; the checksum is kept here.`;
  }});
  const fileField=h('label',{class:'f'},h('span',null,'File'),pickFile);
  const err=h('p',{class:'msg',role:'alert',hidden:true});
  const fail=message=>{err.hidden=false;err.textContent=message;};
  const save=async()=>{
    err.hidden=true;
    const slug=d.title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    if(!d.title.trim()||!slug)return fail('Add a title for this download.');
    if(S.downloads.some(x=>x.slug===slug))return fail('A download with this title already exists. Edit it above or use a different title.');
    const linked=mode==='link'||file?.size>MAX_REPO_BYTES;
    if(!linked&&(!file||!sum))return fail('Choose a file and wait for its checksum.');
    let url;
    if(linked){try{url=new URL(d.release_url);}catch{return fail('Paste the Google Drive or download link.');}if(url.protocol!=='https:')return fail('Use an https:// download link.');}
    const row={slug,title:d.title.trim(),kind:d.kind,version:d.version||null,date:d.date||null,bytes:file?.size||null,sha256:sum||null,release_url:linked?url.href:null,file:linked?null:`${slug}/${file.name}`};
    if(TEAM){
      if(!linked){const up=await sb.storage.from('downloads').upload(row.file,file,{upsert:true});if(up.error)return fail('The upload did not go through. '+up.error.message);}
      const r=await sb.from('downloads').upsert(row);if(r.error)return fail(r.error.message);
      sb.rpc('launch_log',{action:'add_download',detail:{slug:row.slug,sha256:sum}});await store.load();
    }else if(linked){S.downloads=[...S.downloads,row];local.write('downloads',{items:S.downloads});}
    else return fail('File uploads need the team connection. You can try a Drive or download link on this device.');
    countCache.key='';paint();
  };
  return [h('h1',null,'Downloads'),h('p',{class:'hint'},'Add a PDF, a file, or a link. Downloads appear on Research at the next publish. Choose a PDF on a whitepaper page to attach it there too.'),
    S.downloads.length?downloadRows():h('p',{class:'empty'},'No downloads yet.'),
    h('fieldset',null,h('legend',null,'Add download'),err,text('',v=>d.title=v,null,'Download title'),
      h('label',{class:'f'},h('span',null,'Source'),h('select',{'aria-label':'Download source',onchange:e=>{mode=e.target.value;fileField.hidden=mode==='link';linkField.hidden=mode==='upload'&&!(file?.size>MAX_REPO_BYTES);autosize();}},h('option',{value:'upload'},'Upload a file'),h('option',{value:'link'},'Google Drive or download link'))),
      fileField,info,note,linkField,h('p',{class:'hint'},'For Google Drive, paste a sharing link that visitors can open without signing in. Sharing settings stay in Drive.'),
      h('div',{class:'download-meta'},text('',v=>d.version=v,null,'Version'),text(d.date,v=>d.date=v,null,'Publication date')),
      h('label',{class:'f'},h('span',null,'File format'),h('select',{'aria-label':'File format',onchange:e=>d.kind=e.target.value},h('option',{value:'pdf'},'PDF'),h('option',{value:'zip'},'ZIP'),h('option',{value:'other'},'Other'))),
      h('div',{class:'row2'},h('button',{class:'b',id:'dl-save',onclick:save},'Add download')))];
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
  const archive = async m => { const r=await sb.from('media').update({archived:!m.archived}).eq('id',m.id);if(r.error)return alert(r.error.message);await store.load();paint(); };
  const duplicate = async m => { const {id,created_at,reviewed_at,reviewed_by,uploaded_by,...copy}=m;const r=await sb.from('media').insert({...copy,alt:(copy.alt||'Image')+' (copy)',reviewed:false});if(r.error)return alert(r.error.message);await store.load();paint(); };
  return [h('h1', null, 'Media'), h('p', { class: 'mut' }, 'An image publishes only with alt text and a reviewed mark from an owner or a named reviewer (the patent scrub).'),
    S.media.length ? resourceRows('media',S.media,m=>m.id,m=>m.alt||m.path,m=>m.archived?'Archived':S.liveMedia.some(x=>x.id===m.id)?'Live':'Draft',m=>[
      h('p',null,m.alt||'Missing image description'),h('p',{class:'hint'},`${m.width} × ${m.height} · ${m.reviewed?'Reviewed':'Not reviewed'}`),
      !m.reviewed&&canReview?h('button',{class:'b',onclick:()=>review(m)},'Mark reviewed'):null,resourceSwitch(m.archived,()=>archive(m))
    ],m=>[['Duplicate',()=>duplicate(m)],[m.archived?'Restore':'Archive',()=>archive(m)]]) : h('p',{class:'empty'},TEAM?'No images yet.':'Images are stored in the team database. Connect it to see them.'),
    h('fieldset', null, h('legend', null, 'Add an image'), h('label', { class: 'f' }, h('span', null, 'Image'), pickFile), info, text('', (v) => { alt = v; }, null, 'Alt text (required)'), h('div', { class: 'row2' }, h('button', { class: 'b solid', onclick: save }, 'Add image')))];
}

/* ---------- Content ---------- */
function contentView() {
  const nav = h('nav', { class: `col sidebar${S.navOpen ? ' open' : ''}`, 'aria-label': 'Content' }, h('div', { class: 'col-h lab' }, 'Workspace'),
    h('ul', { class: 'list' }, SECTIONS.map((s,i) => h('li', { class: i===7 ? 'nav-divider' : null }, h('button', { 'aria-current': String(s===S.section), onclick: () => setSection(s) }, s)))));
  const docs = [...S.docs.values()].filter(d=>d.section===S.section);
  const doc = docs.find(d=>d.id===S.doc)||docs[0];
  const page = doc && pageFor(doc); if(page) S.page=page.path;
  const toolbar = h('div',{class:'content-toolbar'},h('button',{class:'b nav-toggle',onclick:()=>{S.navOpen=!S.navOpen;nav.classList.toggle('open',S.navOpen);},'aria-expanded':String(S.navOpen)},`${S.section} ⌄`),
    docs.length>1 ? h('select',{id:'document-picker','aria-label':'Document',onchange:e=>{S.doc=e.target.value;S.raw=false;S.field=null;paint();}},docs.map(d=>h('option',{value:d.id,selected:d.id===S.doc},d.title))) : h('span',{class:'lab'},S.section),
    ['Pages','Essays','Whitepaper'].includes(S.section)?h('button',{class:'b add-page',onclick:()=>addPageDialog(S.section==='Whitepaper'?'whitepaper':'essay')},'+ Add page'):null,
    ['Essays','Whitepaper'].includes(S.section)?h('button',{class:'b import-document',onclick:()=>openImport(S.section==='Whitepaper'?'whitepaper':'essay')},'Import document'):null,
    page ? h('button',{class:'b text preview-toggle','aria-expanded':String(S.preview),onclick:()=>{S.preview=!S.preview;S.previewUser=true;paint();}},S.preview?'Hide preview':'Show preview') : null);
  const editor = h('section', { class:'col editor-col' },toolbar,h('div',{class:'editor'},panel(docs)));
  const preview = page && S.preview ? h('aside',{class:'content-preview','aria-label':'Live preview'},h('div',{class:'preview-heading'},h('span',{class:'lab'},'Live preview'),h('span',{class:'status-tag'},'Draft'),icon('Close preview','×',()=>{S.preview=false;S.previewUser=true;paint();})),h('div',{class:'frame',id:'frame'},h('iframe',{id:'page',title:'The page, drawn from the draft'}))) : null;
  $('#work').classList.toggle('has-preview',!!preview);
  return [nav,editor,preview].filter(Boolean);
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
  if (!doc) return h('p', { class: 'empty' }, S.section === 'Whitepaper' ? 'No whitepaper versions yet. Use Add page to create one.' : 'Nothing here yet.');
  const st = stateOf(doc), page = pageFor(doc);
  const raw = h('textarea', { class:'raw',spellcheck:'false','aria-label':'Raw JSON' }); raw.value=JSON.stringify(doc.draft,null,2);
  raw.addEventListener('change',()=>{try{doc.draft=JSON.parse(raw.value);touch(doc);}catch(e){alert('That is not valid JSON, so it was not saved: '+e.message);}});
  const actions = [
    page ? ['Open in Live page',()=>{S.view='live';S.page=page.path;S.fieldDoc=null;paint();}] : null,
    S.me.role==='owner' ? [S.raw?'Show fields':'Raw JSON',()=>{S.raw=!S.raw;paint();}] : null,
    TEAM ? ['History',()=>history(doc)] : null,
    doc.id.startsWith('whitepaper-')?[doc.draft.archived?'Restore page':'Archive page',()=>{doc.draft.archived=!doc.draft.archived;touch(doc,{own:true});paint();}]:null,
    doc.live ? ['Discard changes',()=>{if(confirm(`Discard the unpublished changes to “${doc.title}”?`)){doc.draft=clone(doc.live);touch(doc,{own:true});paint();}}] : null,
  ];
  return [h('div',{class:'document-heading'},h('div',null,h('h1',null,doc.title),h('span',{class:'status-tag','data-state-for':doc.id},st.changed?'Unpublished changes':st.text)),h('div',{class:'row2'},doc.id==='faq'?h('button',{class:'b',id:'add-question',onclick:()=>document.querySelector('.add-item')?.click()},'+ Add question'):null,menu('Document options',actions))),
    doc.id.startsWith('whitepaper-') ? h('div', { class: 'import-whitepaper' }, h('button', { class: 'b', onclick: () => openImport('whitepaper', { docId: doc.id }) }, 'Import into this page'), archiveSwitch(doc.draft,'',doc)) : null,
    S.raw && S.me.role==='owner' ? raw : form(doc.draft,'',doc,k=>k==='limits')];
}
function asyncTable(query, cols, empty, exportName) {
  const box = h('div', null, h('p', { class: 'empty' }, 'Loading…'));
  query.then(({ data, error }) => {
    if (error) return box.replaceChildren(h('p', { class: 'empty' }, 'This could not be read. ' + error.message));
    if (!data.length) return box.replaceChildren(h('p', { class: 'empty' }, empty));
    const cell = (v) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : /^\d{4}-\d\d-\d\dT/.test(String(v)) ? time(v) : String(v));
    box.replaceChildren(
      exportName && S.me.role === 'owner' ? h('div', { class: 'tools' }, h('button', { class: 'b sm', onclick: () => exportAll('csv') }, 'Export waitlist (CSV)'), h('button', { class: 'b sm', onclick: () => exportAll('json') }, 'Export waitlist and drafts (JSON)')) : null,
      h('table', { class: 't' }, h('thead', null, h('tr', null, cols.map((c) => h('th', null, labelText(c))))), h('tbody', null, data.map((r) => h('tr', null, cols.map((c) => h('td', null, cell(r[c]))))))));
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
  const key = text(f.key, (v) => { f.key = v.trim(); }, null, 'Key (lower case, dots between parts, for example lme_s.qa)'); if (!isNew) key.querySelector('textarea').disabled = true;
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
  const owner=S.me.role==='owner';
  const verify=async f=>{const e=await saveFigure({...f,status:'verified',verified_at:f.verified_at||new Date().toISOString()},false);if(e)alert(e);else {if(TEAM)sb.rpc('launch_log',{action:'verify_figure',detail:{key:f.key}});paint();}};
  const restore=async f=>{const e=await saveFigure({...f,status:'unverified'},false);if(e)alert(e);else paint();};
  const duplicate=async f=>{const {verified_at,verified_by,...copy}=f;const e=await saveFigure({...copy,key:f.key+'_copy_'+Date.now(),label:f.label+' (copy)',status:'unverified'},true);if(e)alert(e);else paint();};
  return [h('h1',null,'Figures'),h('p',{class:'hint'},'Only verified figures appear on the site. Reordering changes this list’s display order.'),
    h('div',{class:'tools'},h('button',{class:'b',id:'fig-add',onclick:()=>figureDialog(null)},'+ Add figure')),
    resourceRows('figures',S.figures,f=>f.key,f=>f.label,f=>f.status==='retired'?'Archived':S.liveFigures.some(x=>x.key===f.key)?'Live':'Draft',f=>{
      const draft=clone(f);
      return [text(f.display,v=>draft.display=v,null,'Shows as'),text(f.label,v=>draft.label=v,null,'Label'),text(f.source,v=>draft.source=v,null,'Source document'),text(f.locator,v=>draft.locator=v,null,'Location in source'),
        h('p',{class:'hint'},f.status==='verified'?'Verified against its source.':f.status==='retired'?'Retired from use.':'Waiting for verification.'),
        h('div',{class:'row2'},h('button',{class:'b',onclick:async()=>{const e=await saveFigure(draft,false);if(e)alert(e);else paint();}},'Save figure'),h('button',{class:'b text',onclick:()=>figureDialog(f)},'All details'),owner&&f.status==='unverified'?h('button',{class:'b',onclick:()=>verify(f)},'Verify'):null),
        h('details',{class:'advanced'},h('summary',null,'Advanced'),h('p',{class:'address'},f.key)),resourceSwitch(f.status==='retired',()=>f.status==='retired'?restore(f):retireDialog(f))];
    },f=>[['Duplicate',()=>duplicate(f)],f.status==='retired'?['Restore',()=>restore(f)]:['Archive',()=>retireDialog(f)]])];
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
  const items = [{label:'Edit landing opener',go:()=>{S.view='live';S.page='';S.field='hero.lead';S.fieldDoc='landing';},after:()=>select('hero.lead','landing')},{label:'Add question',go:()=>{S.view='content';S.doc='faq';S.section='Questions';},after:()=>$('#add-question')?.click()},...LIVE_PAGES.map((p) => ({ label: `Live page · ${p.title}`, go: () => { S.view = 'live'; S.page = p.path; } })), ...[...S.docs.values()].map((d) => ({ label: `Content · ${d.title}`, go: () => { S.view = 'content'; S.section = d.section; S.doc = d.id; } })), ...SECTIONS.filter((s) => ![...S.docs.values()].some((d) => d.section === s)).map((s) => ({ label: `Content · ${s}`, go: () => { S.view = 'content'; S.section = s; } }))];
  const list = h('ul', { class: 'list' });
  const draw = (q) => list.replaceChildren(...items.filter((i) => i.label.toLowerCase().includes(q.toLowerCase())).map((i) => h('li', null, h('button', { onclick: () => { i.go(); dlg.close(); dlg.remove(); paint(); if(i.after)requestAnimationFrame(i.after); } }, i.label))));
  const input = h('input', { type: 'text', placeholder: 'Jump to a page or a document', 'aria-label': 'Jump to', oninput: () => draw(input.value), onkeydown: (e) => { if (e.key === 'Enter') list.querySelector('button')?.click(); } });
  const dlg = h('dialog', { class: 'palette' }, input, list); draw('');
  dlg.addEventListener('close', () => dlg.remove()); document.body.append(dlg); dlg.showModal();
}

/* ---------- Publish ---------- */
/* a changed field by the name the team uses for it, where it has one */
function fieldName(doc, path) {
  if(doc.registry) { const key=path.split('.').slice(0,-1).join('.'); return `${key} · ${labelText(path)}`; }
  const parts=path.split('.'), names=[];
  for(let i=0;i<parts.length;i++) { if(/^\d+$/.test(parts[i])) { const item=get(doc.draft,parts.slice(0,i+1).join('.')); if(item?.title || item?.question)names.push(item.title || item.question); } }
  return [...names,labelText(path)].join(' · ');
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
  go.title = errors.length ? errors.map(e=>e.text).join(' ') : !TEAM ? 'Publish is off on this device.' : 'Add a note and acknowledge the review notes to publish.';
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
  document.body.append(dlg); dlg.showModal(); gate2(); note.focus();
}
async function poll() {
  const r = await sb.functions.invoke('publish-status', { body: { job_id: S.job.id } });
  const st = r.data?.status;
  if (st === 'live') { await store.load(); S.job = { text: `Live · published ${clock()}` }; paint(); setTimeout(() => { S.job = null; paintTop(); }, 60000); return; }
  if (st === 'failed') { S.job = { text: 'Not live: the build failed. Your drafts are untouched.' }; paintTop(); alert(r.data.error || 'The build failed.'); return; }
  S.job.text = st === 'building' ? 'Publishing… building the site' : 'Publishing… live in about 2 minutes'; paintTop();
  setTimeout(poll, 10000);
}

let resizeTimer;
addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{const wide=innerWidth>=1280;if(!S.previewUser&&wide!==S.preview){S.preview=wide;paint();}else{autosize();if($('#page'))loadFrame(true);}},180);});
window.WORKROOM_PATH = ADMIN_PATH;
boot();
