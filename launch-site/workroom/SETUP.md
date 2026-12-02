# Connecting the Workroom

Until these steps are done the Workroom opens "on this device": drafts stay in the browser and Publish is off. Nothing here needs a paid plan. Each step names who can do it.

Command names were checked against the Supabase CLI reference on 2026-12-01 ([link](https://supabase.com/docs/reference/cli/supabase-link), [migration repair](https://supabase.com/docs/reference/cli/supabase-migration-repair)); read the current page before running one.

## Status on 2026-12-01

Done on the `Mindgut` project (`qrrqlvxpglqwzydhdyth`, Mindgut Free organization): the project was resumed from a pause, both launch migrations are applied, the six functions are deployed, `LAUNCH_HASH_SALT` is set, and `config.js` carries the project address and publishable key. `node launch-site/build/live.test.mjs` passes against it.

Still to do: seed the owner (end of step 1), Google sign-in (step 2), the `GITHUB_TOKEN` and email secrets (step 3), and opening the waitlist (step 4).

Supabase's gateway sets a Cloudflare cookie (`__cf_bm`) on every response. The site calls the functions without credentials, so a browser does not keep it; `node test.mjs --only cookies --analytics <event function address>` proves that.

## 1 · Database (owner, with the Supabase CLI under your own login)

The backend goes in the **Mindgut Free** organization: a new free project `mindgut-launch` if a free slot is open, otherwise the existing `Mindgut` project. The migration adds new tables only and does not touch the review inbox (`gallery_proposals`, `gallery_review_history`, the `gallery-review` bucket, the `gallery-feedback` function).

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <project ref>
```

If you use the existing `Mindgut` project: its first migration was applied by hand in the SQL editor, so mark it as applied before pushing, or the CLI will try to run it again.

```bash
npx supabase migration repair 202610230001 --status applied
```

```bash
npx supabase db push
```

Then seed yourself as owner, once, in the SQL editor:

```sql
select public.launch_seed_owner('<your address at impossibleoutcomes.co>', '<your name>');
```

`node launch-site/build/rls.test.mjs` runs the same migration in an in-process Postgres and checks the access rules. `node launch-site/build/functions.test.mjs` runs the waitlist, event and health functions under Deno against a stand-in database. Run the advisor in the dashboard after the push.

## 2 · Google sign-in (Workspace or Cloud admin)

1. In a Google Cloud project owned by the impossibleoutcomes.co Workspace, create an OAuth client (Web application) with the consent screen set to **Internal**. Authorized redirect URI: `https://<project ref>.supabase.co/auth/v1/callback`.
2. In Supabase: Authentication → Providers → Google: paste the client ID and secret.
3. Authentication → URL Configuration: add `https://jalulia.github.io/mir-gallery/launch-site/workroom/` (and the production address later) to the redirect list.
4. Authentication → Hooks → Before User Created: choose the Postgres function `public.launch_hook_before_user_created`. If the hook is not offered on the plan, skip it: a trigger and row-level security already keep anyone outside the domain from reading or writing anything, and they see only the sign-in error.

### Google Docs imports (same Google Cloud project as sign-in)

Enable the **Google Docs API** (`docs.googleapis.com`) in the Cloud project that owns the Workroom's Google OAuth client. Add `https://www.googleapis.com/auth/documents.readonly` to that client's consent screen / Data Access configuration. Keep the existing Internal audience and redirect URL. This is read access; no Drive write scope, API key, service account or new Supabase secret is needed.

Editors connect only when they choose to import a Google Docs link. The Workroom saves pending draft changes, requests this additional scope through the existing Google sign-in, and returns to the import preview. If Google's token has expired, it asks them to connect again. Tokens are used in the browser, sent only to Google's Docs API, and are never included in content, import-resume metadata, or activity logs. The import uses the text without unaccepted suggestions and does not modify the original document or its sharing settings.

Check once with a company account: import a private Doc the editor can access, then try one they cannot access. The first should preview; the second should explain the access problem. If Workspace restricts app scopes, the Workspace admin may need to allow this scope. Upload file and Paste text work without enabling the Google Docs API.

References checked 2026-12-01: [Google Docs get](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents/get), [Google Docs scopes](https://developers.google.com/workspace/docs/api/auth), [Supabase provider tokens](https://supabase.com/docs/guides/auth/social-sign-in#provider-tokens). Supabase does not refresh Google provider tokens automatically.

## 3 · Functions and secrets (owner)

```bash
npx supabase functions deploy waitlist event health --no-verify-jwt
```

```bash
npx supabase functions deploy publish publish-status team-admin
```

Secrets (set in the dashboard, or with `npx supabase secrets set NAME=value`; never commit them):

| Name | What | Who |
|---|---|---|
| `GITHUB_TOKEN` | Fine-grained token, **Contents: read and write** on `jalulia/mir-gallery` only. `publish-status` also reads workflow runs, which needs **Actions: read** on the same repository. | owner |
| `LAUNCH_HASH_SALT` | Any long random string. Salts the hashes that stand in for addresses. | owner |
| `WAITLIST_EMAIL_API_URL`, `WAITLIST_EMAIL_API_KEY` | The transactional email provider's send endpoint and key. Until both are set no auto-reply is sent and the inbox shows who has not heard back. | Chris picks the provider and sets SPF/DKIM on mindgut.io |
| `LAUNCH_ALLOWED_ORIGINS` | Extra origins allowed to call the functions, comma-separated. `https://jalulia.github.io` and `https://mindgut.io` are already allowed. | optional |
| `LAUNCH_SITE_URL` | Where the site is served, if not the Pages staging address. | at launch |

## 4 · Point the site at the project

- `launch-site/workroom/config.js`: the project URL and its **publishable** key. Never the secret or service key.
- In the Workroom → Settings: the waitlist and analytics endpoints are filled in. The waitlist stays closed ("Sign-up opens soon.") until `waitlist.open` is turned on and published.
- The daily keep-alive reads the health function's address from the workflow; the repository variable `LAUNCH_HEALTH_URL` overrides it.

## 5 · Check it once on the real project

- A personal Google account is refused. A company account lands in the Workroom as an editor.
- Turn an editor's access off in Team; their next save fails.
- Publish a one-word change; the strip reads "Publishing…" and then "Live" only when the public page has it.
- Join the waitlist twice with one address: one row in Inbox.
- Open the site with `?utm_source=test`: three events appear in Analytics, and the browser holds no cookie.
