/* The public functions, run for real under Deno against a stand-in for the database's REST interface.
   node functions.test.mjs          (needs deno on the PATH)
   Covers the function half of A-18 (a duplicate email stores once; a filled honeypot is dropped; the rate limit)
   and A-19 (events record with their UTM source; nothing sets a cookie; no raw address is stored).
   The auto-reply is not covered: it waits on the email provider. */
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const FN = resolve(dirname(fileURLToPath(import.meta.url)), '../../supabase/functions');
const DENO = ['deno', '/opt/homebrew/bin/deno', '/usr/local/bin/deno'].find((d) => spawnSync(d, ['--version']).status === 0);
if (!DENO) { console.log('functions: NOT RUN (deno is not installed)'); process.exit(0); }

/* ---------- the stand-in: just the requests these functions make ---------- */
const T = { waitlist_entries: [], waitlist_attempts: [], events: [], documents: [] };
const seen = [];
const stub = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), table = url.pathname.replace('/rest/v1/', '');
  let body = ''; for await (const c of req) body += c;
  seen.push({ method: req.method, table, key: req.headers.apikey });
  const send = (code, data) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(data === undefined ? '' : JSON.stringify(data)); };
  if (req.headers.apikey !== 'service-key-for-test') return send(401, { message: 'no key' });
  if (!(table in T)) return send(404, { message: 'no table' });
  if (req.method === 'GET') {
    let rows = T[table];
    for (const [k, v] of url.searchParams) { if (v.startsWith('eq.')) rows = rows.filter((r) => String(r[k]) === v.slice(3)); if (v.startsWith('gte.')) rows = rows.filter((r) => String(r[k]) >= v.slice(4)); }
    return send(200, rows);
  }
  if (req.method === 'POST') {
    const row = { id: `${table}-${T[table].length + 1}`, at: new Date().toISOString(), ...JSON.parse(body) };
    if (table === 'waitlist_entries' && url.searchParams.get('on_conflict') === 'email' && T[table].some((r) => r.email.toLowerCase() === row.email.toLowerCase())) return send(201, []);
    T[table].push(row);
    return send(201, /return=representation/.test(req.headers.prefer || '') ? [row] : undefined);
  }
  if (req.method === 'PATCH') return send(204);
  send(405, {});
});
await new Promise((r) => stub.listen(0, '127.0.0.1', r));
const STUB = `http://127.0.0.1:${stub.address().port}`;

/* ---------- each function in its own Deno process ---------- */
const procs = [];
async function serve(name, port) {
  const p = spawn(DENO, ['run', '--allow-net', '--allow-env', `${FN}/${name}/index.ts`], { env: { ...process.env, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${port}`, SUPABASE_URL: STUB, SUPABASE_SERVICE_ROLE_KEY: 'service-key-for-test', LAUNCH_HASH_SALT: 'test-salt', NO_COLOR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  procs.push(p);
  let err = ''; p.stderr.on('data', (d) => { err += d; });
  for (let i = 0; i < 100; i++) { try { await fetch(`http://127.0.0.1:${port}/`, { method: 'OPTIONS' }); return `http://127.0.0.1:${port}/`; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  throw new Error(`${name} did not start: ${err.slice(0, 400)}`);
}
const results = [];
const check = (id, ok, msg) => results.push([ok ? 'PASS' : 'FAIL', id, msg]);
const ORIGIN = 'https://jalulia.github.io';
const post = (url, body, headers = {}) => fetch(url, { method: 'POST', headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.77', 'User-Agent': 'test-agent', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const cookies = [];
const note = (r) => { if (r.headers.get('set-cookie')) cookies.push(r.url); return r; };

try {
  const W = await serve('waitlist', 8791), E = await serve('event', 8792), H = await serve('health', 8793);

  /* waitlist */
  const outsider = note(await post(W, { name: 'A', email: 'a@example.com' }, { Origin: 'https://example.org' }));
  const first = note(await post(W, { name: 'Ada', email: 'Ada@Example.com', utm: { source: 'x', medium: 'social', campaign: 'launch' } }));
  const again = note(await post(W, { name: 'Ada again', email: 'ada@example.com' }));
  const bot = note(await post(W, { name: 'Bot', email: 'bot@example.com', company: 'Acme' }));
  const bad = note(await post(W, { name: 'No email', email: 'not-an-email' }));
  const noName = note(await post(W, { name: ' ', email: 'ok@example.com' }));
  const entries = T.waitlist_entries;
  check('A-18', outsider.status === 403, `a post from another origin is refused (${outsider.status})`);
  check('A-18', first.status === 200 && again.status === 200 && entries.length === 1 && entries[0].email === 'ada@example.com' && entries[0].utm.source === 'x', `the same address twice, in different case, stores once (${entries.length} row) and answers 200 both times; UTM source kept`);
  check('A-18', bot.status === 200 && !entries.some((e) => e.email === 'bot@example.com'), 'a filled honeypot gets a normal answer and is stored nowhere');
  check('A-18', bad.status === 400 && noName.status === 400 && entries.length === 1, 'a bad address or an empty name is refused with 400');
  const codes = []; for (let i = 0; i < 5; i++) codes.push(note(await post(W, { name: `P${i}`, email: `p${i}@example.com` })).status);
  check('A-18', codes.includes(429) && codes[0] === 200 && T.waitlist_attempts.length === 5, `the sixth try in an hour from one address is refused (${codes.join(', ')}); attempts are kept as hashes`);
  check('A-18', T.waitlist_attempts.every((a) => /^[a-f0-9]{64}$/.test(a.ip_hash)) && !JSON.stringify(T).includes('203.0.113'), 'no raw address is stored anywhere');

  /* events */
  const e1 = note(await post(E, JSON.stringify({ type: 'load', path: '', utm: { source: 'newsletter', medium: 'email', campaign: 'dec' } }), { 'Content-Type': 'text/plain' }));
  const e2 = note(await post(E, { type: 'floor_or_nav', path: '' }));
  const e3 = note(await post(E, { type: 'waitlist', path: '' }));
  const e4 = note(await post(E, { type: 'purchase', path: '' }));
  check('A-19', [e1, e2, e3].every((r) => r.status === 204) && e4.status === 400 && T.events.length === 3, `the three events record (${T.events.map((e) => e.type).join(', ')}); an unknown type is refused`);
  check('A-19', T.events[0].utm.source === 'newsletter' && T.events[0].utm.medium === 'email' && T.events[0].utm.campaign === 'dec', 'UTM source, medium and campaign are stored with the page load');
  check('A-19', T.events.every((e) => /^[a-f0-9]{64}$/.test(e.session_hash)) && new Set(T.events.map((e) => e.session_hash)).size === 1, 'a visit is told apart by one hash of day, user agent and network part; no address is stored');
  check('A-19', cookies.length === 0, 'no response sets a cookie');

  /* health */
  const h = await fetch(H);
  check('A-27', h.status === 200 && (await h.json()).ok === true && seen.some((s) => s.table === 'documents' && s.method === 'GET'), 'the health endpoint answers 200 after one real read');
} catch (e) {
  check('run', false, e.message);
} finally {
  for (const p of procs) p.kill();
  stub.close();
}
for (const [l, id, m] of results) console.log(`${l} ${id.padEnd(6)} ${m}`);
const fails = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\nfunctions: ${fails} FAIL, ${results.length - fails} PASS`);
process.exit(fails ? 1 : 0);
