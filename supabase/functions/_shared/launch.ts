// Shared by the launch-site functions. Supabase supplies SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY server-side;
// the service key never leaves these functions.
const DEFAULT_ORIGINS = ['https://jalulia.github.io', 'https://mindgut.io', 'https://www.mindgut.io'];
export const ORIGINS = [...DEFAULT_ORIGINS, ...(Deno.env.get('LAUNCH_ALLOWED_ORIGINS') || '').split(',').map((s) => s.trim()).filter(Boolean)];

export function cors(request: Request, methods = 'POST,OPTIONS') {
  const origin = request.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization,content-type,apikey,x-client-info',
    'Access-Control-Allow-Methods': methods,
    'Vary': 'Origin',
    'Cache-Control': 'no-store',
  };
}
export const originAllowed = (request: Request) => ORIGINS.includes(request.headers.get('origin') || '');

export function reply(request: Request, status: number, data?: unknown) {
  if (data === undefined) return new Response(null, { status, headers: cors(request) });
  return new Response(JSON.stringify(data), { status, headers: { ...cors(request), 'Content-Type': 'application/json' } });
}

export function env() {
  const base = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!base || !key) throw new Error('not configured');
  return { base, key, auth: { apikey: key, Authorization: 'Bearer ' + key } };
}

/* PostgREST with the service key */
export async function db(path: string, init: RequestInit & { prefer?: string } = {}) {
  const { base, auth } = env();
  const headers: Record<string, string> = { ...auth, 'Content-Type': 'application/json', ...(init.prefer ? { Prefer: init.prefer } : {}) };
  const r = await fetch(`${base}/rest/v1/${path}`, { ...init, headers });
  const text = await r.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: r.ok, status: r.status, data };
}

export async function sha256hex(input: string | Uint8Array) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function clientIp(request: Request) {
  return (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
}

/* Who is calling: the signed-in person's email from their own token, then their editors row. */
export async function editor(request: Request) {
  const { base, key } = env();
  const token = request.headers.get('authorization') || '';
  if (!token.startsWith('Bearer ')) return null;
  const u = await fetch(`${base}/auth/v1/user`, { headers: { apikey: key, Authorization: token } });
  if (!u.ok) return null;
  const email = String((await u.json()).email || '').toLowerCase();
  if (!email) return null;
  const r = await db(`editors?email=eq.${encodeURIComponent(email)}&select=email,name,role,active,reviewer`);
  const row = Array.isArray(r.data) ? r.data[0] : null;
  if (!row || !row.active) return null;
  return row as { email: string; name: string | null; role: 'owner' | 'editor'; active: boolean; reviewer: boolean };
}

export async function log(actor: string, action: string, document_id: string | null, detail: unknown = {}) {
  await db('activity', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify({ actor, action, document_id, detail }) });
}
