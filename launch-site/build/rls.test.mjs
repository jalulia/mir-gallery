/* The migration's access rules, run against an in-process Postgres with Supabase's roles and auth.jwt() stood in.
   node rls.test.mjs
   Covers A-01 (who becomes an editor), A-03 (anon reads and writes nothing), A-04 (a deactivated editor cannot
   write), A-05 (revisions cannot be changed by anyone), figure verification, the image review mark, the
   published columns, save conflicts and the owner's export (A-28). It proves the SQL; the deployed project still
   needs the same checks once (see the Workroom's setup notes). */
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS = ['202612010001_launch_site.sql', '202612010002_launch_site_trigger_grants.sql', '202612010003_launch_site_publish_detail.sql'];
const migration = MIGRATIONS.map((f) => readFileSync(resolve(here, '../../supabase/migrations', f), 'utf8')).join('\n');
const db = new PGlite({ extensions: { citext } });

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create role supabase_auth_admin nologin;
  create schema auth; create schema extensions; create schema storage;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant usage on schema public, auth, extensions to anon, authenticated, service_role;
`);
await db.exec(migration);

const TABLES = ['editors', 'activity', 'documents', 'revisions', 'publish_jobs', 'figures', 'figure_history', 'media', 'downloads', 'waitlist_entries', 'waitlist_attempts', 'events'];
const results = [];
const ok = (id, msg) => results.push(['PASS', id, msg]);
const bad = (id, msg) => results.push(['FAIL', id, msg]);

/* run SQL as a signed-in person (or as anon, or as the service key) inside one transaction */
async function as(who, sql, params = []) {
  const role = who === 'anon' ? 'anon' : who === 'service' ? 'service_role' : 'authenticated';
  const claims = who === 'anon' ? { role: 'anon' } : who === 'service' ? { role: 'service_role' } : { role: 'authenticated', email: who };
  try {
    return await db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
      await tx.exec(`set local role ${role}`);
      const r = await tx.query(sql, params);
      return { rows: r.rows, count: r.affectedRows ?? r.rows.length };
    });
  } catch (e) { return { error: e.message }; }
}
const denied = (r) => !!r.error || r.count === 0;

/* people */
await db.exec(`select public.launch_seed_owner('owner@impossibleoutcomes.co', 'Owner');`);
await db.exec(`insert into auth.users (email, raw_user_meta_data) values ('Editor@ImpossibleOutcomes.co', '{"full_name": "Ed Itor"}'), ('off@impossibleoutcomes.co', '{}'), ('someone@gmail.com', '{}');`);
await db.exec(`update public.editors set active = false where email = 'off@impossibleoutcomes.co';`);
const OWNER = 'owner@impossibleoutcomes.co', EDITOR = 'editor@impossibleoutcomes.co', OFF = 'off@impossibleoutcomes.co', OUTSIDER = 'someone@gmail.com';

/* A-01 */
{
  const hookNo = (await db.query(`select public.launch_hook_before_user_created($1::jsonb) as r`, [JSON.stringify({ user: { email: OUTSIDER } })])).rows[0].r;
  const hookYes = (await db.query(`select public.launch_hook_before_user_created($1::jsonb) as r`, [JSON.stringify({ user: { email: 'New.Person@impossibleoutcomes.co' } })])).rows[0].r;
  const rows = (await db.query(`select email, role, active from public.editors order by email`)).rows;
  const ed = rows.find((r) => r.email === EDITOR);
  let fine = hookNo.error && hookNo.error.http_code === 403 && !hookYes.error && ed && ed.role === 'editor' && !rows.some((r) => r.email === OUTSIDER);
  for (const t of TABLES) {
    const sel = await as(OUTSIDER, `select * from public.${t}`);
    if (!(sel.error || sel.rows.length === 0)) { fine = false; bad('A-01', `a personal account can read ${t}`); }
  }
  const ins = await as(OUTSIDER, `insert into public.documents (id, type) values ('x', 'page')`);
  const upd = await as(OUTSIDER, `update public.editors set role = 'owner' where email = $1`, [OUTSIDER]);
  if (!denied(ins) || !denied(upd)) { fine = false; bad('A-01', 'a personal account can write'); }
  if (fine) ok('A-01', 'the sign-up hook rejects a personal account; with a session anyway it reads and writes nothing; a company account is provisioned as editor');
  else if (!results.some((r) => r[1] === 'A-01')) bad('A-01', JSON.stringify({ hookNo, hookYes, ed }));
}

/* A-03 */
{
  let fine = true;
  for (const t of TABLES) {
    const sel = await as('anon', `select * from public.${t}`);
    const ins = await as('anon', `insert into public.${t} default values`);
    if (!sel.error) { fine = false; bad('A-03', `anon can select from ${t}`); }
    if (!ins.error) { fine = false; bad('A-03', `anon can insert into ${t}`); }
  }
  if (fine) ok('A-03', `anon: select and insert fail on all ${TABLES.length} tables`);
}

/* documents: editors save drafts; conflicts are refused; only the service key changes what is live */
{
  const add = await as(EDITOR, `insert into public.documents (id, type, title, draft, published, status) values ('landing', 'landing', 'Landing', '{"a": 1}', '{"sneaky": true}', 'published') returning published, status, draft_updated_by`);
  const row = add.rows && add.rows[0];
  if (add.error || row.published !== null || row.status !== 'draft' || row.draft_updated_by !== EDITOR) bad('docs', `insert: ${add.error || JSON.stringify(row)}`);
  const save = await as(EDITOR, `update public.documents set draft = '{"a": 2}', draft_version = 2 where id = 'landing' and draft_version = 1`);
  const stale = await as(OWNER, `update public.documents set draft = '{"a": 3}', draft_version = 2 where id = 'landing'`);
  const live = await as(OWNER, `update public.documents set published = '{"a": 2}' where id = 'landing'`);
  const del = await as(OWNER, `delete from public.documents where id = 'landing'`);
  const svc = await as('service', `update public.documents set published = draft, published_revision = 1, status = 'published', published_at = now(), published_by = $1 where id = 'landing'`, [EDITOR]);
  if (save.error || save.count !== 1) bad('docs', `an editor's save failed: ${save.error}`);
  else if (!stale.error || !/conflict/.test(stale.error)) bad('docs', `a stale save was accepted: ${JSON.stringify(stale)}`);
  else if (!live.error) bad('docs', 'an owner changed the published column directly');
  else if (!denied(del)) bad('docs', 'a document was deleted');
  else if (svc.error || svc.count !== 1) bad('docs', `the service key could not publish: ${svc.error}`);
  else ok('docs', 'drafts save with a version check; a stale save is refused as a conflict; only the service key changes what is live; nothing deletes');
}

/* A-04 */
{
  const r = await as(OFF, `update public.documents set draft = '{"a": 9}', draft_version = 3 where id = 'landing'`);
  const s = await as(OFF, `select * from public.documents`);
  if (denied(r) && (s.error || s.rows.length === 0)) ok('A-04', 'a deactivated editor’s update on documents changes nothing, and they read nothing');
  else bad('A-04', JSON.stringify({ r, s }));
}

/* A-05, A-10 groundwork */
{
  await as('service', `insert into public.revisions (document_id, n, data, sha256, note, published_by) values ('landing', 1, '{"a": 2}', 'abc', 'First publish', $1)`, [EDITOR]);
  let fine = true;
  for (const who of [EDITOR, OWNER, 'service']) {
    const u = await as(who, `update public.revisions set note = 'changed' where document_id = 'landing'`);
    const d = await as(who, `delete from public.revisions where document_id = 'landing'`);
    if (!denied(u) || !denied(d)) { fine = false; bad('A-05', `${who} changed or removed a revision`); }
  }
  const direct = await db.query(`update public.revisions set note = 'changed' where document_id = 'landing'`).then(() => null, (e) => e.message);
  if (!direct) { fine = false; bad('A-05', 'a direct database session changed a revision'); }
  const ins = await as(EDITOR, `insert into public.revisions (document_id, n, data, sha256, note, published_by) values ('landing', 2, '{}', 'x', 'n', 'me')`);
  if (!ins.error) { fine = false; bad('A-05', 'an editor inserted a revision directly'); }
  const still = (await db.query(`select note, sha256 from public.revisions where document_id = 'landing' and n = 1`)).rows[0];
  if (fine && still.note === 'First publish' && still.sha256 === 'abc') ok('A-05', 'revisions: update and delete fail for editor, owner, the service key and a direct session; editors cannot insert');
}

/* figures */
{
  const add = await as(EDITOR, `insert into public.figures (key, label, value, display, source, locator) values ('test.fig', 'Test', 1.5, '1.5%', 'Paper', 'p.1')`);
  const selfVerify = await as(EDITOR, `update public.figures set status = 'verified' where key = 'test.fig'`);
  const sneak = await as(EDITOR, `insert into public.figures (key, label, display, source, locator, status) values ('test.sneak', 'T', '9%', 'P', 'p', 'verified')`);
  const verify = await as(OWNER, `update public.figures set status = 'verified' where key = 'test.fig' returning verified_by`);
  const edit = await as(EDITOR, `update public.figures set display = '2.5%' where key = 'test.fig' returning status`);
  const hist = (await db.query(`select count(*)::int as n from public.figure_history where key = 'test.fig'`)).rows[0].n;
  if (add.error) bad('figures', `an editor could not add a figure: ${add.error}`);
  else if (!selfVerify.error || !sneak.error) bad('figures', 'an editor verified a figure');
  else if (verify.error || verify.rows[0].verified_by !== OWNER) bad('figures', `the owner could not verify: ${verify.error}`);
  else if (edit.error || edit.rows[0].status !== 'unverified') bad('figures', `an editor changed a verified figure and it stayed verified: ${JSON.stringify(edit)}`);
  else if (hist < 3) bad('figures', `history has ${hist} rows`);
  else ok('figures', 'only an owner verifies; an editor’s change to a verified figure sends it back to unverified; every change is in the history');
}

/* media review mark */
{
  await db.exec(`update public.editors set reviewer = true where email = 'off@impossibleoutcomes.co'; `);
  const add = await as(EDITOR, `insert into public.media (path, alt) values ('media-drafts/a.webp', 'A workspace') returning id`);
  const id = add.rows && add.rows[0].id;
  const self = await as(EDITOR, `update public.media set reviewed = true where id = $1`, [id]);
  const rev = await as(OWNER, `update public.media set reviewed = true where id = $1 returning reviewed_by`, [id]);
  const swap = await as(EDITOR, `update public.media set path = 'media-drafts/b.webp' where id = $1 returning reviewed`, [id]);
  if (add.error) bad('media', add.error);
  else if (!self.error) bad('media', 'an editor marked their own image reviewed');
  else if (rev.error || rev.rows[0].reviewed_by !== OWNER) bad('media', `the owner could not mark reviewed: ${rev.error}`);
  else if (swap.error || swap.rows[0].reviewed !== false) bad('media', 'replacing the file kept the reviewed mark');
  else ok('A-21', 'only an owner or reviewer marks an image reviewed; replacing the file clears the mark');
}

/* waitlist and events are written by functions only; the owner alone exports */
{
  await as('service', `insert into public.waitlist_entries (name, email) values ('A', 'a@example.com')`);
  const dup = await as('service', `insert into public.waitlist_entries (name, email) values ('A again', 'A@Example.com') on conflict (email) do nothing`);
  const n = (await db.query(`select count(*)::int as n from public.waitlist_entries`)).rows[0].n;
  const ins = await as(EDITOR, `insert into public.waitlist_entries (name, email) values ('B', 'b@example.com')`);
  const read = await as(EDITOR, `select email from public.waitlist_entries`);
  const expE = await as(EDITOR, `select public.launch_export() as x`);
  const expO = await as(OWNER, `select public.launch_export() as x`);
  if (n !== 1 || dup.error) bad('A-18', `duplicate email stored ${n} times`);
  else ok('A-18', 'waitlist: the same email in another case stores once (database part)');
  if (!ins.error) bad('A-28', 'an editor wrote to the waitlist');
  else if (read.error || read.rows.length !== 1) bad('A-28', 'an editor cannot read the inbox');
  else if (!expE.error) bad('A-28', 'an editor ran the export');
  else if (expO.error || expO.rows[0].x.waitlist_entries.length !== 1 || !expO.rows[0].x.drafts.length) bad('A-28', `owner export: ${expO.error}`);
  else ok('A-28', 'the owner exports waitlist entries and drafts in one call; editors cannot (database part)');
}

/* team changes go through the function, never the table */
{
  const r = await as(OWNER, `update public.editors set role = 'owner' where email = $1`, [EDITOR]);
  if (r.error) ok('team', 'no one changes the editors table from the browser, the owner included'); else bad('team', 'the owner changed editors directly');
}

for (const [l, id, m] of results) console.log(`${l} ${id.padEnd(8)} ${m}`);
const fails = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\nrls: ${fails} FAIL, ${results.length - fails} PASS`);
process.exit(fails ? 1 : 0);
