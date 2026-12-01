// verify_jwt=false: the public waitlist form posts here. Name + email, deduplicated by email.
// A filled honeypot is answered like a success and stored nowhere. At most 5 tries an hour from one address.
import { reply, originAllowed, db, sha256hex, clientIp } from '../_shared/launch.ts';

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/* The auto-reply. It goes out through the transactional email provider once one is chosen and its domain records
   are in place: set WAITLIST_EMAIL_API_URL and WAITLIST_EMAIL_API_KEY. Until then nothing is sent and replied_at
   stays empty, so the inbox shows who has not heard back. */
async function sendReply(to: string, name: string): Promise<boolean> {
  const url = Deno.env.get('WAITLIST_EMAIL_API_URL'), key = Deno.env.get('WAITLIST_EMAIL_API_KEY');
  if (!url || !key) return false;
  const s = await db('documents?id=eq.settings&select=published');
  const settings = Array.isArray(s.data) && s.data[0] ? (s.data[0] as { published: Record<string, any> | null }).published : null;
  const ar = settings?.auto_reply;
  if (!ar?.subject || !ar?.body) return false;
  const origin = settings?.canonical_origin || 'https://mindgut.io';
  const text = String(ar.body).replaceAll('{research_url}', `${origin}/research/`).replaceAll('{essays_url}', `${origin}/essays/`).replaceAll('{name}', name);
  const r = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: ar.from || 'hello@mindgut.io', to, subject: ar.subject, text, reply_to: ar.from || 'hello@mindgut.io' }) });
  return r.ok;
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return reply(request, 204);
  if (!originAllowed(request)) return reply(request, 403, { error: 'Origin not allowed' });
  if (request.method !== 'POST') return reply(request, 405, { error: 'Method not allowed' });
  try {
    if (Number(request.headers.get('content-length') || 0) > 8000) return reply(request, 413, { error: 'Too large' });
    const body = await request.json();
    if (typeof body.company === 'string' && body.company.trim()) return reply(request, 200, { ok: true });
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!name || !EMAIL.test(email) || email.length > 254) return reply(request, 400, { error: 'Enter a name and an email address' });

    const day = new Date().toISOString().slice(0, 10);
    const ipHash = await sha256hex(`${clientIp(request)}|${day}|${Deno.env.get('LAUNCH_HASH_SALT') || 'mindgut-launch'}`);
    const since = new Date(Date.now() - 3600_000).toISOString();
    const tries = await db(`waitlist_attempts?ip_hash=eq.${ipHash}&at=gte.${since}&select=id`);
    if (Array.isArray(tries.data) && tries.data.length >= 5) return reply(request, 429, { error: 'Try again in a while' });
    await db('waitlist_attempts', { method: 'POST', prefer: 'return=minimal', body: JSON.stringify({ ip_hash: ipHash }) });

    const utm: Record<string, string> = {};
    for (const k of ['source', 'medium', 'campaign']) if (typeof body.utm?.[k] === 'string') utm[k] = body.utm[k].slice(0, 80);
    const saved = await db('waitlist_entries?on_conflict=email', { method: 'POST', prefer: 'resolution=ignore-duplicates,return=representation', body: JSON.stringify({ name, email, utm }) });
    if (!saved.ok) return reply(request, 502, { error: 'Not stored' });
    const row = Array.isArray(saved.data) ? saved.data[0] as { id: string } | undefined : undefined;
    if (row) {
      let sent = false;
      try { sent = await sendReply(email, name); } catch { sent = false; }
      if (sent) await db(`waitlist_entries?id=eq.${row.id}`, { method: 'PATCH', prefer: 'return=minimal', body: JSON.stringify({ replied_at: new Date().toISOString() }) });
    }
    return reply(request, 200, { ok: true });
  } catch {
    return reply(request, 400, { error: 'Invalid request' });
  }
});
