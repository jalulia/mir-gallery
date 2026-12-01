// GitHub REST, with the fine-grained token kept as a function secret (GITHUB_TOKEN: Contents read and write on the
// one repository). Endpoints and the version header were checked against docs.github.com on 2026-12-01.
export const REPO = Deno.env.get('LAUNCH_REPO') || 'jalulia/mir-gallery';
export const BRANCH = Deno.env.get('LAUNCH_BRANCH') || 'main';
export const SITE_DIR = 'launch-site';
export const SITE_URL = (Deno.env.get('LAUNCH_SITE_URL') || 'https://jalulia.github.io/mir-gallery/launch-site').replace(/\/$/, '');

export class GitHubError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function gh(path: string, init: RequestInit = {}) {
  const token = Deno.env.get('GITHUB_TOKEN');
  if (!token) throw new GitHubError(503, 'Publishing is not set up yet: the GitHub token is missing.');
  const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, { ...init, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': '2026-03-10', 'Content-Type': 'application/json', 'User-Agent': 'mindgut-workroom' } });
  if (r.status === 401) throw new GitHubError(401, 'GitHub rejected the token: it may have expired.');
  if (r.status === 403 || r.status === 404) throw new GitHubError(r.status, 'GitHub refused the request: the token may not cover this repository.');
  if (!r.ok) throw new GitHubError(r.status, `GitHub answered ${r.status}.`);
  return r.status === 204 ? null : await r.json();
}

export type TreeFile = { path: string; content?: string; base64?: string };

/* One commit holding every file, on top of the branch as it stands. */
export async function commitFiles(files: TreeFile[], message: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const ref = await gh(`git/ref/heads/${BRANCH}`);
    const head = ref.object.sha as string;
    const base = (await gh(`git/commits/${head}`)).tree.sha as string;
    const tree = [];
    for (const f of files) {
      if (f.base64 !== undefined) {
        const blob = await gh('git/blobs', { method: 'POST', body: JSON.stringify({ content: f.base64, encoding: 'base64' }) });
        tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
      } else tree.push({ path: f.path, mode: '100644', type: 'blob', content: f.content });
    }
    const t = await gh('git/trees', { method: 'POST', body: JSON.stringify({ base_tree: base, tree }) });
    const c = await gh('git/commits', { method: 'POST', body: JSON.stringify({ message, tree: t.sha, parents: [head] }) });
    try {
      await gh(`git/refs/heads/${BRANCH}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha, force: false }) });
      return c.sha as string;
    } catch (e) {
      if (attempt === 1 || !(e instanceof GitHubError) || e.status !== 422) throw e;   /* the branch moved: build on the new head once */
    }
  }
  throw new GitHubError(409, 'The branch kept moving. Try Publish again.');
}
