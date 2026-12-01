/* The deployed project, from the outside: what an anonymous visitor can and cannot do.
   LAUNCH_SUPABASE_URL=https://<ref>.supabase.co LAUNCH_PUBLISHABLE_KEY=<publishable key> node live.test.mjs
   Uses only the publishable key. It writes a few rows marked "acceptance-test" to the waitlist and events tables;
   remove them afterwards (the delete statements are printed at the end).
   Covers A-03, the deployed halves of A-18 and A-19, and A-27. */
const URL_ = (process.env.LAUNCH_SUPABASE_URL || '').replace(/\/$/, ''), KEY = process.env.LAUNCH_PUBLISHABLE_KEY || '';
if (!URL_ || !KEY) { console.log('live: NOT RUN (set LAUNCH_SUPABASE_URL and LAUNCH_PUBLISHABLE_KEY)'); process.exit(0); }
const ORIGIN = process.env.LAUNCH_ORIGIN || 'https://jalulia.github.io';
const TABLES = ['editors', 'activity', 'documents', 'revisions', 'publish_jobs', 'figures', 'figure_history', 'media', 'downloads', 'waitlist_entries', 'waitlist_attempts', 'events'];
const results = [];
const check = (id, ok, msg) => results.push([ok ? 'PASS' : 'FAIL', id, msg]);
const rest = (path, init = {}) => fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', ...(init.headers || {}) } });
const fn = (name, init = {}) => fetch(`${URL_}/functions/v1/${name}`, init);
const cookies = [];
/* Supabase's gateway (Cloudflare) sets its own __cf_bm cookie on every response. The site calls these functions
   without credentials, so a browser does not keep it (test.mjs --only cookies --analytics <url> proves that).
   Anything else would be a cookie of ours, and fails. */
const note = (r) => { const c = r.headers.get('set-cookie'); if (c && !/^__cf_bm=/.test(c)) cookies.push(c.split('=')[0]); return r; };

/* A-03: with the publishable key alone, every table refuses a read and a write */
{
  const open = [];
  for (const t of TABLES) {
    const sel = await rest(`${t}?select=*&limit=1`), ins = await rest(t, { method: 'POST', body: '{}' });
    const rows = sel.ok ? await sel.json() : null;
    if (sel.ok && Array.isArray(rows) && rows.length) open.push(`${t}: read returned rows`);
    if (sel.ok && !(Array.isArray(rows) && rows.length === 0)) open.push(`${t}: read answered ${sel.status}`);
    if (sel.status !== 401 && sel.status !== 403 && !(sel.ok && rows.length === 0)) open.push(`${t}: read answered ${sel.status}`);
    if (ins.ok) open.push(`${t}: insert was accepted`);
  }
  check('A-03', open.length === 0, open.length ? open.join('; ') : `anonymous select and insert are refused on all ${TABLES.length} tables`);
  const rpc = await rest('rpc/launch_export', { method: 'POST', body: '{}' });
  const seed = await rest('rpc/launch_seed_owner', { method: 'POST', body: JSON.stringify({ owner_email: 'x@impossibleoutcomes.co' }) });
  check('A-03', !rpc.ok && !seed.ok, `anonymous calls to the export and owner-seed functions are refused (${rpc.status}, ${seed.status})`);
}

/* A-27 */
{ const h = await fn('health'); const body = h.ok ? await h.json() : {}; check('A-27', h.status === 200 && body.ok === true, `health answers ${h.status}`); }

/* the signed-in functions refuse a caller with no session */
{
  const codes = [];
  for (const f of ['publish', 'publish-status', 'team-admin']) codes.push((await fn(f, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json' }, body: '{}' })).status);
  check('auth', codes.every((c) => c === 401), `publish, publish-status and team-admin answer ${codes.join(', ')} without a session`);
}

/* A-18: the waitlist, deployed */
const stamp = Date.now(), email = `acceptance-test+${stamp}@example.com`;
{
  const post = (body, origin = ORIGIN) => fn('waitlist', { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(note);
  const outsider = await post({ name: 'Acceptance test', email }, 'https://example.org');
  const first = await post({ name: 'Acceptance test', email, utm: { source: 'acceptance-test' } });
  const again = await post({ name: 'Acceptance test', email: email.toUpperCase() });
  const bot = await post({ name: 'Acceptance test', email: `acceptance-bot+${stamp}@example.com`, company: 'Acme' });
  const bad = await post({ name: 'Acceptance test', email: 'not-an-email' });
  check('A-18', outsider.status === 403 && first.status === 200 && again.status === 200 && bot.status === 200 && bad.status === 400, `waitlist: other origin ${outsider.status}; first ${first.status}; same address again ${again.status}; honeypot ${bot.status}; bad address ${bad.status}`);
}

/* A-19: the three events, deployed */
{
  const post = (type) => fn('event', { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'text/plain' }, body: JSON.stringify({ type, path: 'acceptance-test', utm: { source: 'acceptance-test', medium: 'test', campaign: String(stamp) } }) }).then(note);
  const codes = [(await post('load')).status, (await post('floor_or_nav')).status, (await post('waitlist')).status, (await post('purchase')).status];
  check('A-19', codes.join() === '204,204,204,400', `events answer ${codes.join(', ')} (three kinds accepted, an unknown kind refused)`);
  check('A-19', cookies.length === 0, cookies.length ? `a function set a cookie: ${cookies.join(', ')}` : 'the functions set no cookie of their own (the gateway’s __cf_bm is not kept by a browser: requests go without credentials)');
}

for (const [l, id, m] of results) console.log(`${l} ${id.padEnd(6)} ${m}`);
console.log(`\nRows written (check, then remove):\n  waitlist_entries where email = '${email}'  (expect exactly 1; none for acceptance-bot+${stamp}@example.com)\n  events where utm->>'campaign' = '${stamp}'  (expect exactly 3)\n  waitlist_attempts from this address`);
const fails = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\nlive: ${fails} FAIL, ${results.length - fails} PASS`);
process.exit(fails ? 1 : 0);
