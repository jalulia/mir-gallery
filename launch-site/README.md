# Mindgut launch site

The public site is static. Content lives in `content/*.json`; `build/build.mjs` turns it into HTML; GitHub builds and commits the pages on every push to `main` that touches content, source or the build.

```
index.html, story/main.js          the landing story and its Floor (generated)
research/ essays/ terms/ privacy/  site pages (generated)
content/                           published content; EDITS.md lists every copy edit
src/landing/                       the story's source files, byte for byte (build/landing-source.sha256.json)
src/render/                        the renderers: data in, HTML string out
src/styles/ src/js/                site styles and page behavior
assets/brand/ assets/fonts/        marks, embossed pieces, Montserrat
workroom/                          the CMS (hand-authored, not built, not linked from any public page); SETUP.md
build/                             build, checks, tests, screenshots
_quarantine/                       originals of any existing file that was changed, with a manifest
```

## Build and check

```bash
cd launch-site/build && npm ci
node build.mjs            # writes the generated pages
node check.mjs            # schema, figures, links, plaintext, weight; --launch adds the launch blockers
python3 -m http.server 4174 --directory ..   # then, in another shell:
node test.mjs --base http://localhost:4174   # axe, nav and Skip Intro from every frame, no-JavaScript, no cookies
node shots.mjs --base http://localhost:4174  # screenshots at 1440 / 820 / 390; --only fidelity compares with the source story
node rls.test.mjs                            # the migration's access rules, in an in-process Postgres
node workroom.test.mjs --base http://localhost:4174   # the Workroom on a device with no database
node functions.test.mjs                      # the waitlist, event and health functions, run under Deno against a stand-in database
LAUNCH_SUPABASE_URL=… LAUNCH_PUBLISHABLE_KEY=… node live.test.mjs   # the deployed project from the outside, with the publishable key only
```

## Rules the build holds

- A number renders only if it is a `verified` key in `content/figures.json`. A missing or retired key stops the build and names the key.
- The story's source files are never edited. `src/render/landing.js` lists what the built page changes (`LANDING_CHANGES`), and `shots.mjs --only fidelity` shows the rest is identical.
- Every link opens in the same tab. Every page reads without JavaScript.
- An image needs alt text and a reviewed mark before it can publish.
- The wordmark and lockups in `assets/brand/staging-r/` are for staging. `node check.mjs --launch` fails while a page uses them.
- Until Antares' ™ wordmark and lockups arrive, `MARK_ONLY` in `src/render/util.js` puts the isotype in the headers, footers, Workroom and the story's top left, and keeps the story's own lettering on its last frame, so no page carries ®. When the ™ files arrive, point `BRAND` at them and set `MARK_ONLY` to false.
- Pages carry `noindex` until `indexing` is turned on in `content/settings.json`.
