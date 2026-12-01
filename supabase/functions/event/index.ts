// verify_jwt=false: three first-party events, no cookies. The raw address is never stored: a visit is told apart by a
// hash of the day, the browser's user agent and the address cut to its network part.
import { reply, originAllowed, db, sha256hex, clientIp } from '../_shared/launch.ts';

const TYPES = ['load', 'floor_or_nav', 'waitlist'];

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return reply(request, 204);
  if (!originAllowed(request)) return reply(request, 403, { error: 'Origin not allowed' });
  if (request.method !== 'POST') return reply(request, 405, { error: 'Method not allowed' });
  try {
    const raw = await request.text();
    if (raw.length > 2000) return reply(request, 413, { error: 'Too large' });
    const body = JSON.parse(raw);
    if (!TYPES.includes(body.type)) return reply(request, 400, { error: 'Unknown event' });
    const path = typeof body.path === 'string' ? body.path.slice(0, 200) : '';
    const utm: Record<string, string> = {};
    for (const k of ['source', 'medium', 'campaign']) if (typeof body.utm?.[k] === 'string') utm[k] = body.utm[k].slice(0, 80);
    const ip = clientIp(request);
    const coarse = ip.includes(':') ? ip.split(':').slice(0, 3).join(':') : ip.split('.').slice(0, 3).join('.');
    const day = new Date().toISOString().slice(0, 10);
    const session_hash = await sha256hex(`${day}|${request.headers.get('user-agent') || ''}|${coarse}|${Deno.env.get('LAUNCH_HASH_SALT') || 'mindgut-launch'}`);
    const saved = await db('events', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify({ type: body.type, path, utm, session_hash }) });
    return saved.ok ? reply(request, 204) : reply(request, 502, { error: 'Not stored' });
  } catch {
    return reply(request, 400, { error: 'Invalid request' });
  }
});
