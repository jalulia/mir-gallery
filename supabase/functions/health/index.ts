// verify_jwt=false: one real read, for the daily keep-alive and for the Workroom's connection check.
import { db } from '../_shared/launch.ts';

Deno.serve(async (request: Request) => {
  if (request.method !== 'GET') return new Response(null, { status: 405 });
  try {
    const r = await db('documents?select=id&limit=1');
    return new Response(JSON.stringify({ ok: r.ok }), { status: r.ok ? 200 : 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  } catch {
    return new Response(JSON.stringify({ ok: false }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  }
});
