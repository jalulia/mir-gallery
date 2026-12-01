// verify_jwt=true. Where a publish stands: committed, building (the Action, then Pages), live, or failed.
// "Live" is said only once the public site itself serves the published content.
import { reply, originAllowed, db, editor } from '../_shared/launch.ts';
import { gh, GitHubError, SITE_URL } from '../_shared/github.ts';

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return reply(request, 204);
  if (!originAllowed(request)) return reply(request, 403, { error: 'Origin not allowed' });
  if (request.method !== 'POST') return reply(request, 405, { error: 'Method not allowed' });
  try {
    if (!(await editor(request))) return reply(request, 401, { error: 'Sign in again.' });
    const { job_id } = await request.json();
    if (typeof job_id !== 'string' || !/^[0-9a-f-]{36}$/.test(job_id)) return reply(request, 400, { error: 'Unknown job' });
    const j = await db(`publish_jobs?id=eq.${job_id}&select=*`);
    const job = Array.isArray(j.data) ? j.data[0] as any : null;
    if (!job) return reply(request, 404, { error: 'Unknown job' });
    if (job.status === 'live' || job.status === 'failed') return reply(request, 200, { status: job.status, error: job.error, url: SITE_URL + '/' });

    let status = 'building', error: string | null = null, run_id: number | null = job.run_id;
    const runs = await gh(`actions/runs?head_sha=${job.commit_sha}&per_page=5`);
    const run = (runs.workflow_runs || []).find((r: any) => String(r.path || '').endsWith('launch-site-build.yml')) || (runs.workflow_runs || [])[0];
    if (run) {
      run_id = run.id;
      if (run.status === 'completed' && run.conclusion !== 'success') { status = 'failed'; error = `The site build failed (${run.conclusion}). Nothing new went live. ${run.html_url}`; }
      else if (run.status === 'completed') {
        /* the build passed: live once the public site serves what was committed */
        /* every file this publish committed, by name and SHA-256, against what the public site says it was built from */
        const want = Object.entries((job.detail?.hashes || {}) as Record<string, string>);
        const live = await fetch(`${SITE_URL}/build.json?t=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' } }).then((r) => (r.ok ? r.json() : null), () => null);
        const all = live && want.length > 0 && want.every(([name, sha]) => live.documents?.[name] === sha);
        if (all) status = 'live';
      }
    }
    if (status !== job.status || run_id !== job.run_id) await db(`publish_jobs?id=eq.${job_id}`, { method: 'PATCH', prefer: 'return=minimal', body: JSON.stringify({ status, error, run_id, updated_at: new Date().toISOString() }) });
    return reply(request, 200, { status, error, url: SITE_URL + '/' });
  } catch (e) {
    if (e instanceof GitHubError) return reply(request, 502, { error: e.message });
    return reply(request, 500, { error: 'Status could not be read.' });
  }
});
