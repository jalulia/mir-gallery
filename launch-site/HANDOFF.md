# Handoff: Mindgut launch site

State of the build on December 1, 2026 (evening, US Eastern). Build state only. No secrets are in this file or in this repo.

## Where things stand

**Live on `main`** (through pull request #8, merge `dc16d90`). Staged, with `noindex`, at
`https://jalulia.github.io/mir-gallery/launch-site/`.

- **Landing story** (`/`): the WebGL scroll film, its top bar (Story, What It Is, Research, Field Notes, Sign In, Join Waitlist), the Skip Intro pill, and the Floor under the last frame (statement, two figures, waitlist form, How It Works and questions).
- **Interiors**, rebuilt to the proof `launch-site-interiors_V02`: Research (`/research/`), Field Notes (`/essays/`), Questions (`/faq/`), Terms (`/terms/`), Privacy (`/privacy/`). Black plate with the Listening field on the first three; title pages for the legal two.
- **Footer** on every page and the Floor: a low band of green stock painted in the browser (`src/js/paper.js`), the rocket car, the labels.
- **Workroom** (`/workroom/`): the editor. Live page and Content views, typing in place, Undo and Redo, block editor, clean paste, figure editing, Unpublish / Archive / Restore, Publish dialog with before and after.
- **Supabase project** (database, six launch-site functions) and two GitHub Actions (build and check on every push; a daily health call).

**Open pull requests**: one, the pull request that adds this file. Nothing else is in flight. No uncommitted work, no stashes.

A local branch `copy-edits-first-pass` may still exist on the build machine. Its one extra commit (the Questions page) is on `main` as `e31c358`. It can be deleted.

## Built but not connected

| Thing | State | What connects it |
|---|---|---|
| **Google sign-in** for the Workroom | Code and database are ready. No Google OAuth client exists yet, so nobody can sign in. The Workroom runs in on-device mode meanwhile (`/workroom/?device`), which saves to the browser only. | The Google Workspace admin creates an **Internal** OAuth client with redirect URI `https://qrrqlvxpglqwzydhdyth.supabase.co/auth/v1/callback`. Its ID and secret go into Supabase → Authentication → Providers → Google. Add the Workroom's URL under Authentication → URL Configuration. Steps are in `workroom/SETUP.md`. |
| **Publish** (Workroom → GitHub → live) | The `publish` and `publish-status` functions are deployed and the `GITHUB_TOKEN` secret is set. **Never run end to end**, because it needs a signed-in editor. | Google sign-in, then one real publish, one Restore, and a check of the Team view. |
| **Email sender** (the waitlist's auto-reply) | The reply's text is in `content/settings.json` (`auto_reply`). No email provider is connected and nothing is sent. | Choose a provider, add its key as a function secret, send from the `waitlist` function. |
| **Waitlist** | The `waitlist` function is deployed and tested (other origins refused, duplicates and bots handled). The form is **closed**: `settings.waitlist.open` is `false`, so it reads "Sign-up opens soon." | Set `waitlist.open` to `true` in Settings and publish. |
| **Analytics** (three cookie-free events) | Deployed and on. Quiet on localhost, in the Workroom preview and inside frames. | Nothing. |
| **Whitepaper** | The reader page and the download card are built. No whitepaper is published; the card reads "Forthcoming". | A published whitepaper document. |
| **Verification kit link** | Off (`settings.kit.public` is `false`). | Set it to `true` once the kit's repository is public. |
| **Search indexing** | Off (`settings.indexing` is `false`; every page carries `noindex`). | Set at launch. `node check.mjs --launch` lists everything else launch needs. |
| **Share card, raster favicons** | Not made. | Launch task. |

## Supabase, checked against this repo

Project `Mindgut`, ref `qrrqlvxpglqwzydhdyth`.

- **Migrations**: all four files in `supabase/migrations/` are applied, and nothing is applied that is not in the repo (`202610230001`, `202612010001`, `202612010002`, `202612010003`).
- **Functions deployed, all active**: `waitlist`, `event`, `health`, `team-admin` (deployed 21:33 UTC Dec 1); `publish`, `publish-status` (22:21 UTC Dec 1); `gallery-feedback` (October 23; the gallery's, not touched by this work). The last change to `supabase/functions/` in the repo is from the same minutes as the last deploy. This is a match by time, not a byte-for-byte comparison. `health` answers 200.
- **Secrets set (names only)**: `GITHUB_TOKEN`, `LAUNCH_HASH_SALT`, and Supabase's own `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_DB_URL`, `SUPABASE_JWKS`, `SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS`.
- **Not set**: `LAUNCH_ALLOWED_ORIGINS` (the functions fall back to their built-in list of origins); any email provider key.
- When deploying, always name the functions. Never use `--prune`: it would remove `gallery-feedback`.

## Known issues

### 1. The story's WebGL freeze, on load and at `/#floor`

**What it was.** Safari compiles the film's shader on the page's own thread and builds its Metal pipeline at the first draw. On a first visit that held the whole page for about 5.4 seconds. On `/#floor` the film was also built and redrawn at full size behind the Floor. Chrome does this work off the main thread, so Chrome tests did not show it.

**What was done (pull request #7).**
- On a Floor address the film is not built until the reader scrolls up or chooses Story (`src/js/story-load.js`).
- The frame loop rests while the Floor covers the film or the tab is hidden.
- The buffer is capped at 1.5 pixels per CSS pixel.
- The mark's textures are built in a worker (`story/logo-worker.js`).
- In Safari the shader is first compiled and drawn in a worker (`story/warm-worker.js`), and the hero's still shows until the film is ready.

**Measured** on one Mac, 10 seconds after load: Chrome 158, longest main-thread task 77 to 128 ms on `/` and `/#floor` (was about 500), zero draws under the Floor; Safari 26.1, longest stall 119 ms on a return visit and 138 ms on a simulated first visit (was 451 and 5,456).

**Still open.**
- Not verified on the live URL in the browser where the freeze was first seen. If it still freezes there, open `…/launch-site/build/perf.html` in that browser (add `?cold` for a first visit) and read the numbers on the page. That is the place to start.
- Not tested on a real iPhone, iPad or Android phone, or in Firefox.
- On a first visit in Safari the film takes about 5.5 seconds to appear. The page stays usable and the hero's still shows, but the opening grow-in is skipped.
- Safari was measured in a 1201 px wide window, not 1440.
- Interior pages: the first layout in a cold browser ran 150 to 250 ms in tests, with no single cause found. Not investigated further.

### 2. The night-sky text stroke

Reported; **not investigated or reproduced in this build session**, so there is no diagnosis here. Where to look: the outlined type is the story's own (`.t-copy .stk`, with `.t-copy .night.stk { -webkit-text-stroke-width: .07em }`, `src/landing/styles.css` lines 238 to 240, and the reset at line 603). `src/landing/` is byte-locked (see below); a fix goes in `src/styles/story-floor.css` as an override, or as a listed replacement in `src/render/landing.js`.

### 3. The registered mark and the mark-only switch

- The wordmark and lockup files in `assets/brand/staging-r/` carry a ® inside the artwork. No public page may show it. `node check.mjs --launch` fails if a page points at that folder.
- `MARK_ONLY = true` (`src/render/util.js`): the Workroom and the story's last frame avoid those files. The last frame uses the story's own lettering.
- `BAR_LOCKUP = true`: the top bar on every page shows the mark and lettering together, from `assets/brand/mindgut-lockup-*.nomark.svg`. Those are the staging lockups with the viewBox narrowed so the ® falls outside it. The ® path data is still inside the files.
- **When the ™ files arrive**: replace the staging files, point the `BRAND` paths at them, set `MARK_ONLY` to `false`, and retire the `.nomark` files.

### 4. Smaller things

- The rocket car in the footer is a still. An animated version is expected.
- The footer paper's fibre strength is one constant in `src/js/paper.js`; it has not been reviewed on a phone.
- Terms and Privacy hold placeholder-length copy.
- Three questions exist; one more is archived in the Workroom because its claim has no source in the Figures registry.
- Not built from the brief: editor presence, Markdown and KaTeX whitepaper import, typing in place on lines that carry links, bold or figures, image focal point, resumable uploads, `compare/`, Lighthouse run, usability test.

## How to run everything

Needs Node 22, Google Chrome (the tests drive the installed Chrome; set `CHROME_BIN` if it is elsewhere), and Deno for the function checks.

Serve the site (from the repo root; leave it running):

```bash
python3 -m http.server 4174 --directory launch-site
```

Everything else runs from `launch-site/build/`:

```bash
npm ci
```

Build the pages from `content/*.json`:

```bash
node build.mjs
```

Build checks (schema, reproducible output, landing source hashes, figures, links, weight, colors, no italics):

```bash
node check.mjs
```

The same, with launch blockers as failures:

```bash
node check.mjs --launch
```

Browser tests of the public site (accessibility, navigation, Skip Intro pill, load order, no JavaScript, no cookies). `--only axe|nav|pill|load|nojs|cookies` runs one:

```bash
node test.mjs --base http://localhost:4174
```

Workroom tests (20 checks, on-device mode):

```bash
node workroom.test.mjs --base http://localhost:4174
```

Database rules, run against an in-memory Postgres:

```bash
node rls.test.mjs
```

Functions, type check (from `supabase/functions/`) and tests (from `launch-site/build/`):

```bash
deno check waitlist/index.ts event/index.ts health/index.ts team-admin/index.ts publish/index.ts publish-status/index.ts
```

```bash
node functions.test.mjs
```

The deployed project from outside, with the publishable key only (it writes a few rows marked `acceptance-test` and prints how to remove them):

```bash
LAUNCH_SUPABASE_URL=https://qrrqlvxpglqwzydhdyth.supabase.co LAUNCH_PUBLISHABLE_KEY=<publishable key from workroom/config.js> node live.test.mjs
```

Story performance in Chrome (long tasks, draws under the Floor, buffer size):

```bash
node perf.mjs --base http://localhost:4174
```

Story performance in any other browser: open `http://localhost:4174/build/perf.html` there and keep the window in front. `?cold` simulates a first visit.

Interiors against the proof, side by side at 1440 / 820 / 390, plus the sideways-scroll check at 390 (the proof folder is not in the repo):

```bash
node compare.mjs --base http://localhost:4174 --proof <folder of the proof's html> --out .shots/compare
```

Screenshots of the story and site:

```bash
node shots.mjs --base http://localhost:4174
```

Links (from `launch-site/`):

```bash
npx --prefix build linkinator . --config build/linkinator.config.json
```

CI (`.github/workflows/launch-site-build.yml`) runs build, check, the database test, the function checks and links on every push, and commits the generated pages on `main`. It does **not** run the browser tests; run those locally before merging.

## Read these first, in this order

1. `launch-site/README.md`: what the site is and the rules the build holds.
2. `launch-site/HANDOFF.md`: this file.
3. `launch-site/content/EDITS.md`: every copy change and why.
4. `launch-site/src/render/assemble.js`: how content becomes pages; the list of everything generated.
5. `launch-site/src/render/landing.js`: how the story page is made. `src/landing/` holds the story exactly as delivered (hashes in `build/landing-source.sha256.json`; the check fails if a byte changes). Every difference is a named replacement in this file, listed in `LANDING_CHANGES`. The files in `story/` are generated from it.
6. `launch-site/src/render/site.js` and `src/render/util.js`: the interior pages, the top bar, the footer, figures and marks.
7. `launch-site/src/styles/proof.css`, `site.css`, `footer.css`, `story-floor.css`: in that order.
8. `launch-site/src/js/story-load.js` and `story-floor.js`: when the film is built, and the way to the Floor.
9. `launch-site/workroom/SETUP.md`, then `workroom/app.js`.
10. `supabase/migrations/2026120100*.sql`, then `supabase/functions/_shared/launch.ts`.
11. `launch-site/_quarantine/2026-12-01/MANIFEST.md`: what was retired and how to restore it.

Rules that are easy to break: numbers render only from verified keys in `content/figures.json`; nothing existing is deleted or overwritten outside `launch-site/` (retired files go to `_quarantine` with a manifest line); US English; links open in the same tab; no italics; cream only as one small card per view; the generated pages (`index.html`, `*/index.html`, `story/*`, `build.json`) are never edited by hand.

## Next steps, in priority order

1. Confirm on the live site, in the browser that froze, that `/` and `/#floor` no longer freeze; if they do, start from `build/perf.html`.
2. Test the story on a real iPhone and an Android phone.
3. Look at the night-sky text stroke and fix it as an override.
4. Get the Google OAuth client created; then sign in, publish once for real, Restore once, and check the Team view.
5. Swap in the ™ wordmark and lockup files and flip `MARK_ONLY`.
6. Swap in the animated rocket car when it arrives.
7. Connect an email provider for the waitlist's reply.
8. Open the waitlist (`waitlist.open`) when launch is called.
9. Publish the whitepaper and make the verification kit public, then turn on `kit.public`.
10. Write the real Terms and Privacy copy.
11. Make the share card and raster favicons; run `node check.mjs --launch` until it is clean.
12. Run Lighthouse and a real-device QA pass; then turn on indexing and move to the launch domain.
