// verify_jwt=true. Publish: check the drafts, make one commit of content JSON, media and small downloads, then
// record immutable revisions. If anything fails before the commit, nothing changes and the drafts are untouched.
import { reply, originAllowed, db, editor, log, sha256hex, env } from '../_shared/launch.ts';
import { commitFiles, GitHubError, SITE_DIR } from '../_shared/github.ts';

const KEY = /^[a-z0-9_]+(\.[a-z0-9_]+)*$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fileBytes = (data: unknown) => JSON.stringify(data, null, 2) + '\n';

/* What a draft points at: figures ({{key}}, "key"/"figure" properties, table cells) and media (uuid values). */
function refs(value: unknown, known: Set<string>, out = { figures: new Set<string>(), media: new Set<string>(), strings: [] as string[] }, prop = '') {
  if (typeof value === 'string') {
    out.strings.push(value);
    for (const m of value.matchAll(/\{\{([a-z0-9_.]+)\}\}/g)) out.figures.add(m[1]);
    if ((prop === 'key' || prop === 'figure') && KEY.test(value)) out.figures.add(value);
    if (prop === 'cells' && KEY.test(value) && (value.includes('.') || known.has(value))) out.figures.add(value);
    if (UUID.test(value)) out.media.add(value);
  } else if (Array.isArray(value)) for (const v of value) refs(v, known, out, prop);
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) refs(v, known, out, k);
  return out;
}

async function storageBase64(bucket: string, path: string) {
  const { base, auth } = env();
  const r = await fetch(`${base}/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`, { headers: auth });
  if (!r.ok) throw new Error(`The file ${path} could not be read from storage.`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return reply(request, 204);
  if (!originAllowed(request)) return reply(request, 403, { error: 'Origin not allowed' });
  if (request.method !== 'POST') return reply(request, 405, { error: 'Method not allowed' });
  try {
    const me = await editor(request);
    if (!me) return reply(request, 401, { error: 'Your access is turned off. Ask Julia.' });
    const body = await request.json();
    const ids: string[] = Array.isArray(body.document_ids) ? [...new Set(body.document_ids.filter((x: unknown) => typeof x === 'string' && /^[a-z0-9.-]+$/.test(x as string)))] as string[] : [];
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';
    if (!ids.length && body.registry !== true) return reply(request, 400, { error: 'Nothing to publish.' });
    if (!note) return reply(request, 400, { error: 'Add a one-line note saying what changed.' });

    const [docsR, figsR, mediaR, dlR] = await Promise.all([
      ids.length ? db(`documents?id=in.(${ids.map((i) => `"${i}"`).join(',')})&select=*`) : Promise.resolve({ ok: true, status: 200, data: [] }), db('figures?select=*&order=key'), db('media?select=*&archived=eq.false'), db('downloads?select=*&archived=eq.false&order=slug'),
    ]);
    const docs = (docsR.data || []) as any[], figures = (figsR.data || []) as any[], media = (mediaR.data || []) as any[], downloads = (dlR.data || []) as any[];
    const errors: string[] = [];
    for (const id of ids) if (!docs.find((d) => d.id === id)) errors.push(`${id}: no such document.`);
    const figByKey = new Map(figures.map((f) => [f.key, f])), mediaById = new Map(media.map((m) => [m.id, m]));
    const usedMedia = new Set<string>();
    for (const d of docs) {
      if (d.status === 'archived') { errors.push(`${d.id}: archived. Restore it before publishing.`); continue; }
      const r = refs(d.draft, new Set(figByKey.keys()));
      for (const k of r.figures) {
        const f = figByKey.get(k);
        if (!f) errors.push(`${d.id}: the figure "${k}" is not in the registry.`);
        else if (f.status === 'retired') errors.push(`${d.id}: the figure "${k}" is retired. Pick its replacement.`);
        else if (f.status !== 'verified') errors.push(`${d.id}: the figure "${k}" is not verified yet. An owner verifies figures.`);
      }
      for (const m of r.media) {
        const row = mediaById.get(m);
        if (!row) { errors.push(`${d.id}: an image it uses is missing or archived.`); continue; }
        if (!row.alt || !String(row.alt).trim()) errors.push(`${d.id}: the image "${row.path}" has no alt text.`);
        if (!row.reviewed) errors.push(`${d.id}: the image "${row.path}" has not been marked reviewed by an owner or reviewer.`);
        usedMedia.add(m);
      }
      if (r.strings.some((s) => s.includes('staging-r/'))) errors.push(`${d.id}: it uses a staging mark that carries ®. Use the ™ files.`);
    }
    if (errors.length) return reply(request, 422, { error: 'Publish is blocked.', errors });

    /* the files of this commit */
    const files: { path: string; content?: string; base64?: string }[] = [];
    const shas: Record<string, string> = {};
    for (const d of docs) { const text = fileBytes(d.draft); shas[d.id] = await sha256hex(text); files.push({ path: `${SITE_DIR}/content/${d.id}.json`, content: text }); }
    const publicFigure = ({ updated_at: _u, verified_by: _v, ...f }: any) => ({ ...f, verified_by: null });
    const put = async (name: string, data: unknown) => { const text = fileBytes(data); shas[name] = await sha256hex(text); files.push({ path: `${SITE_DIR}/content/${name}.json`, content: text }); };
    await put('figures', { figures: figures.map(publicFigure) });
    const repoVariant = (m: any, v: string) => `media/${String(m.sha256 || m.id).slice(0, 16)}-${v}.webp`;
    const publicMedia = media.filter((m) => m.reviewed && m.alt).map((m) => ({ id: m.id, alt: m.alt, caption: m.caption, credit: m.credit, focal: m.focal, width: m.width, height: m.height, reviewed: true,
      variants: Object.fromEntries(Object.keys(m.variants || {}).filter((v) => v !== 'original').map((v) => [v, repoVariant(m, v)])) }));
    await put('media', { items: publicMedia });
    for (const id of usedMedia) { const m = mediaById.get(id)!; for (const [v, p] of Object.entries(m.variants || {})) if (v !== 'original') files.push({ path: `${SITE_DIR}/${repoVariant(m, v)}`, base64: await storageBase64('media-drafts', String(p)) }); }
    const publicDownloads = [];
    for (const d of downloads) {
      const { uploaded_by: _b, created_at: _c, archived: _a, ...rest } = d;
      if (d.file && !String(d.file).startsWith('downloads/')) {
        const name = String(d.file).split('/').pop()!;
        files.push({ path: `${SITE_DIR}/downloads/${d.slug}/${name}`, base64: await storageBase64('downloads', String(d.file)) });
        publicDownloads.push({ ...rest, file: `downloads/${d.slug}/${name}` });
      } else publicDownloads.push(rest);
    }
    await put('downloads', { items: publicDownloads });

    const commit = await commitFiles(files, `Publish: ${note}\n\n${[...docs.map((d) => d.id), 'figures registry'].join(', ')}\nPublished from the Workroom by ${me.name || me.email}.`);

    const now = new Date().toISOString();
    for (const d of docs) {
      const n = (d.published_revision || 0) + 1;
      await db('revisions', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify({ document_id: d.id, n, data: d.draft, sha256: shas[d.id], note, published_by: me.email, published_at: now, commit_sha: commit }) });
      await db(`documents?id=eq.${encodeURIComponent(d.id)}`, { method: 'PATCH', prefer: 'return=minimal', body: JSON.stringify({ published: d.draft, published_revision: n, published_at: now, published_by: me.email, status: 'published' }) });
    }
    const job = await db('publish_jobs', { method: 'POST', prefer: 'return=representation', body: JSON.stringify({ document_ids: docs.map((d) => d.id), note, status: 'committed', commit_sha: commit, actor: me.email, detail: { hashes: shas } }) });
    await log(me.email, 'publish', null, { documents: docs.map((d) => d.id), note, commit });
    return reply(request, 200, { job_id: Array.isArray(job.data) ? (job.data[0] as any).id : null, commit_sha: commit });
  } catch (e) {
    if (e instanceof GitHubError) return reply(request, 502, { error: e.message });
    return reply(request, 500, { error: e instanceof Error ? e.message : 'Publish failed. Your drafts are untouched.' });
  }
});
