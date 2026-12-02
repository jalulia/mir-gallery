# Workroom UX review

The Workroom now puts the page’s content in a flat editor beside its preview. Lists use collapsible rows, actions live in menus, and the Live page inspector follows the selected field. Geist and Geist Mono 5.3.0 are self-hosted; npm confirmed both exact versions before installation.

Add page creates an essay or whitepaper version, as Julia clarified. Archive/restore uses the existing content flags. Downloads accepts an upload (up to 20 MB) or an HTTPS link, including a Google Drive sharing link. A whitepaper version can select a PDF download. No content JSON, schema, renderer, database table, edge function, deployment setting, or workflow was changed.

## Visual evidence

Before: main at `1fab4fcb7700c9dc5890f4ea30b8dc24b02024fc`. After: this branch. Both use `/workroom/?device`, isolated browser storage, and the repository’s Playwright. The four sheets pair Questions with one question expanded, Research, the Essays list, a selected layout-sensitive field, and the Publish dialog. The original interface cannot fit its editor on small screens; those before captures retain that clipping.

- [1440px before / after](contact-1440.png)
- [1100px before / after](contact-1100.png)
- [820px before / after](contact-820.png)
- [390px before / after](contact-390.png)

The full captures are in [before](before/) and [after](after/). HTML versions of each contact sheet sit beside the PNGs.

## Verification

- `node launch-site/build/workroom.test.mjs`: 50 passing checks, including label coverage for every shipped schema/content path, no raw visible labels, keyboard/drag ordering, archive/restore, automatic three-width gating and reset, inline editing, rich answers, persistence, file hashing, image variants, figure retirement, page creation, Drive links and whitepaper PDFs.
- No horizontal overflow at 1440, 1100, 820 or 390. Axe checks pass for the Workroom header, navigation and editor; Publish dialog coverage is in the mock publish test.
- `node launch-site/build/workroom-tasks.mjs`: all eight scripted mouse/keyboard tasks complete in under 60 seconds; owner-only Raw JSON and a small PDF upload are also checked with the local service stand-in.
- `node launch-site/build/workroom-publish.test.mjs`: download-only publish, archive, retained records, clearing the publish queue, and dialog accessibility with the stand-in.
- `node launch-site/build/rls.test.mjs`: 10 passing checks. No access rules changed.
- `node launch-site/build/check.mjs`: zero failures; the existing cream-color warning remains.
- A build into `/tmp/workroom-ux-build` produced files byte-for-byte identical to the repository’s public pages.

## Timed paths

These are scripted interaction timings, not a human usability study. Exact run times are in [timed-tasks.json](timed-tasks.json). Text entry is scripted. The mouse counts include required focus actions; keyboard runs use actual shortcuts, Tab, and typing.

| Task | Mouse actions | Keyboard path |
| --- | ---: | --- |
| Fix the landing opener | 1 | Jump to → Edit landing opener |
| Add a question and two-sentence answer | 3 | Jump to → Add question; Tab to Answer |
| Archive the open question | 1 | Tab to Shown on site; Space |
| Publish | 3 | ⇧⌘P; note, acknowledgment, confirm |

Publish timing begins with required width review already complete. Widths can be reviewed with ⌥1 / ⌥2 / ⌥3; ⌥0 selects Fit. A new edit, undo or redo clears checks for the affected field. A width counts only after its preview has rendered. Device mode continues to block publishing.

## Boundaries

- All publishing, upload and team-role testing used `workroom-mock.mjs`; it replaces the client and blocks HTTPS traffic. No live publish, deploy, hosted settings change, real PDF upload, or Google Drive sharing change occurred. A Drive URL must already be accessible to its intended visitors; actual Drive permissions were not verified.
- Fixed pages stay fixed. Add page supports essays and whitepaper versions, following Julia’s clarification.
- Existing role grants intentionally prohibit deleting figure, download and media records. Their disabled Delete action explains retention; Archive/restore keeps them recoverable. Questions and essays can be deleted from the draft, with confirmation and Undo.
- Figure/download/media row order is a local display preference. The publisher retains its existing database sorting. Document arrays, including questions and essays, reorder in the draft normally.
- The save/version check and publish function request/polling contract remain unchanged. Download changes now appear in the existing publish review using its existing `registry: true` path; this avoids hiding a download-only draft behind “Nothing to publish.”
- GitHub Pages was read-only verified as `main` at `/`. The launch build writes generated pages only on main; pull requests run checks. The original checkout was not edited.

## Reproduce

```sh
cd launch-site/build
npm ci
python3 -m http.server 4174 --bind 127.0.0.1 --directory ..
# In another terminal, from launch-site/build:
node workroom.test.mjs --base http://127.0.0.1:4174
node workroom-tasks.mjs --base http://127.0.0.1:4174
node workroom-publish.test.mjs
node workroom-shots.mjs --phase after
node workroom-contact-sheets.mjs
```

For a new baseline capture, use the `workroom-shots.mjs --phase before` runner against the unmodified base revision. Existing before images are retained here.
