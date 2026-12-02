# Document import libraries

Self-hosted, pinned browser builds. Imports make no CDN requests.

- `marked-18.4.0.js`: `marked@18.4.0`, `lib/marked.esm.js`; MIT license in `marked-LICENSE`.
- `pdfjs/pdf.min.mjs`, `pdfjs/pdf.worker.min.mjs`: `pdfjs-dist@6.5.438`, `build/`; Apache 2.0 license in `pdfjs/LICENSE`. Loaded only when importing a PDF. PDF rendering is not used.

Exact npm versions and integrity hashes are recorded in `../../build/package-lock.json`. To refresh a vendored build, install that exact version in `launch-site/build`, copy the named files from `node_modules`, and rerun `workroom-import.test.mjs` in a browser.
