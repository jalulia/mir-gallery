# Quarantine · 2026-12-01

Nothing was deleted or renamed. One existing file was changed in place, and its original is kept here.

| Original path | Kept as | SHA-256 of the original | What changed | Why |
|---|---|---|---|---|
| `tools/protect.mjs` | `protect.mjs.orig` | `a7ee578622d6d2bb7d3843616b37495956d7771e0b922ced11502a8d9e363740` | The directory walk skips `launch-site` as well as `.git` (one condition added). | The gallery's reading gate encrypts every `.html` it walks. The launch site has to stay plaintext and public. |

To restore: copy `protect.mjs.orig` over `tools/protect.mjs`.

## Retired with the interiors pass (December 1, 2026)

| Original path | Kept as | Why |
|---|---|---|
| `launch-site/src/js/thermal.js` | `thermal.js` | The footer's heat-map field and its legend were removed; the footer is now the green back cover. Nothing loads this file. |

The embossed bands (`assets/brand/emboss/`) are no longer shown on any page. The files stay where they are.

To restore: move `thermal.js` back to `src/js/` and load it before `src/js/site.js`.

| `launch-site/assets/brand/green-stock.jpg` | `green-stock.jpg` | The footer's stock is now painted at the screen's own pixels (`src/js/paper.js`); stretched across a wide screen the photograph went soft. Nothing loads this file. To restore: move it back and set it as `.back`'s background in `src/styles/footer.css`. |
