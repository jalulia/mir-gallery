# Document import verification

One **Import document** flow accepts a Google Docs link, copied Docs content, PDF, Markdown or plain text. It creates an essay/whitepaper draft or appends/replaces an existing body. Reading and previewing never write to a draft. A final action commits one undoable change.

## Checked

- `node launch-site/build/workroom-import.test.mjs`: **45 passing checks**. Includes actual PDF.js extraction, scanned/corrupt PDFs, file limits, sanitized pasted HTML, Markdown structures, Docs tabs/footnotes/tables, OAuth scope and resume, expired/insufficient/denied access, disabled API, empty tabs, cancellation, autosave, append/replace and Undo. Import dialogs pass Axe at desktop and phone widths; no horizontal overflow at 1440, 1100, 820 or 390.
- `node launch-site/build/workroom.test.mjs`: **50 passing checks** for existing Workroom behavior.
- `node launch-site/build/workroom-publish.test.mjs`: **3 passing checks** for download publishing and review.
- `node launch-site/build/check.mjs`: zero failures; existing cream-color warning remains.
- A build into `/tmp/workroom-import-build` leaves all 12 public files byte-for-byte unchanged.
- [Desktop import preview](preview-1440.png) and [phone import preview](preview-390.png).
- The [eight-page quickstart](../../guide/Workroom-quickstart.pdf) has seven screenshots, clickable navigation and a Workroom link. All PDF pages were rendered and visually reviewed; headings, footers, links, tagged structure and page count were checked.

## Boundaries

Google Docs and Supabase calls use the browser-local service stand-in. No real Doc was read, no live draft changed, and no upload or publish occurred. Real Google link import still requires enabling Google Docs API and the read-only scope in the existing OAuth project, then checking with a company account; see [setup](../../SETUP.md). This repository change does not configure that hosted project.

The Google token stays in the client and is sent only to the fixed Google Docs API endpoint. Resume metadata contains the URL and destination, not tokens or document text. Import does not change Google sharing or the original Doc. Unaccepted suggestions/comments are excluded. The selected tab is imported; later edits do not sync.

PDFs use selectable text, not OCR; images are not imported. Conversion notes call out omitted images, simplified tables/lists and special elements. The PDF source is not automatically registered as a download. Files are limited to 20 MB, PDFs to 200 pages, and imported text to about one million characters. Marked 18.4.0 and PDF.js 6.5.438 are pinned and self-hosted; no CDN is used. No renderer, content schema, migration, edge function or publishing contract changed.

## Reproduce the guide

Serve `launch-site` on port 4174, then run `node launch-site/build/workroom-guide-shots.mjs` followed by `node launch-site/build/workroom-guide.mjs`. The guide source is [guide.html](../../guide/guide.html). The latter also writes a local copy in `output/pdf/` and fails if an image is missing or content overlaps a footer.
