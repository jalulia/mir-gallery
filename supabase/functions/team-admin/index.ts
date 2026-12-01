// verify_jwt=true, owner only: turn a person's access off or on, change their role, name them an image reviewer.
import { reply, originAllowed, db, editor, log } from '../_shared/launch.ts';

const ACTIONS = ['deactivate_editor', 'reactivate_editor', 'set_role', 'set_reviewer'];

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return reply(request, 204);
  if (!originAllowed(request)) return reply(request, 403, { error: 'Origin not allowed' });
  if (request.method !== 'POST') return reply(request, 405, { error: 'Method not allowed' });
  try {
    const me = await editor(request);
    if (!me) return reply(request, 401, { error: 'Sign in with your impossibleoutcomes.co Google account.' });
    if (me.role !== 'owner') return reply(request, 403, { error: 'Only an owner can change the team.' });
    const body = await request.json();
    const email = String(body.email || '').toLowerCase();
    if (!ACTIONS.includes(body.action) || !email.endsWith('@impossibleoutcomes.co')) return reply(request, 400, { error: 'Unknown action or address' });
    let patch: Record<string, unknown>;
    if (body.action === 'deactivate_editor') {
      if (email === me.email) return reply(request, 400, { error: 'You cannot turn off your own access.' });
      patch = { active: false };
    } else if (body.action === 'reactivate_editor') patch = { active: true };
    else if (body.action === 'set_role') {
      if (!['owner', 'editor'].includes(body.role)) return reply(request, 400, { error: 'Unknown role' });
      if (email === me.email && body.role !== 'owner') return reply(request, 400, { error: 'Another owner has to change your role.' });
      patch = { role: body.role };
    } else patch = { reviewer: !!body.reviewer };
    const r = await db(`editors?email=eq.${encodeURIComponent(email)}`, { method: 'PATCH', prefer: 'return=representation', body: JSON.stringify(patch) });
    if (!r.ok || !Array.isArray(r.data) || !r.data.length) return reply(request, 404, { error: 'No such person' });
    await log(me.email, body.action, null, { email, ...patch });
    return reply(request, 200, { ok: true, editor: r.data[0] });
  } catch {
    return reply(request, 400, { error: 'Invalid request' });
  }
});
