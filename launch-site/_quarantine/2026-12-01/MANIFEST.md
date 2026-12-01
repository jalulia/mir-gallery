# Quarantine · 2026-12-01

Nothing was deleted or renamed. One existing file was changed in place, and its original is kept here.

| Original path | Kept as | SHA-256 of the original | What changed | Why |
|---|---|---|---|---|
| `tools/protect.mjs` | `protect.mjs.orig` | `a7ee578622d6d2bb7d3843616b37495956d7771e0b922ced11502a8d9e363740` | The directory walk skips `launch-site` as well as `.git` (one condition added). | The gallery's reading gate encrypts every `.html` it walks. The launch site has to stay plaintext and public. |

To restore: copy `protect.mjs.orig` over `tools/protect.mjs`.
