# Mindgut

## Launch site and Workroom (CMS)

The launch site lives in [`launch-site/`](launch-site/) and is served at [jalulia.github.io/mir-gallery/launch-site](https://jalulia.github.io/mir-gallery/launch-site/); the Workroom is at [`launch-site/workroom/`](https://jalulia.github.io/mir-gallery/launch-site/workroom/).

- [Launch site: layout, build and checks](launch-site/README.md)
- [Handoff: how the site was built and what each part is](launch-site/HANDOFF.md)
- [Workroom quickstart (PDF)](launch-site/workroom/guide/Workroom-quickstart.pdf)
- [Connecting the Workroom to Supabase](launch-site/workroom/SETUP.md)
- [Copy edit log](launch-site/content/EDITS.md)
- [Workroom review proofs](launch-site/workroom/proof/README.md) · [Document imports](launch-site/workroom/proof/import/README.md) · [Vendored code](launch-site/workroom/vendor/IMPORTS.md)
- [Changed-file originals (quarantine)](launch-site/_quarantine/2026-12-01/MANIFEST.md)

Database migrations and functions are in [`supabase/`](supabase/); the build check and the daily keep-alive are in [`.github/workflows/`](.github/workflows/).

## Mindgut documentation guide

[Read the guide](https://jalulia.github.io/mir-gallery/#contents) · [Mindgut Moodboards (WIP)](https://jalulia.github.io/mir-gallery/moodboards/)

The main index serves **Revision 11**: a single-file guide with one global Guide menu, local chapter outlines, animated geometric chapter visuals and faithfully coded interface examples using generic content.

The sidebar gallery contains eleven component families with selectable states and light/dark themes. Eight interactive explanations and three synthetic-record viewers remain available. No UI screenshots or personal sessions are published in the guide.

The interface was checked against installed **2.2.64**; five files match the recorded 2.2.59 frontend. Backend statements remain scoped to source snapshot `cbf4e42`. [Technical review](technical-review.md) · [Navigation and component review](ux-review.md) · [Revision 11 checks](qa/revision-11.json) · [Publication record](publication.json).

The earlier gallery, the helix experiments, the Helix Organ and the reference library were removed from the current tree on December 2, 2026; they remain in Git history.

## Shared library access and edits

All five of the guide's HTML pages use the shared viewing code, including direct links. The entry screen uses the original Mindgut identity. Review submission and existing encrypted drafts keep the separate review password. Each documentation page has a short review form: name, what it is, pasted text or a file, and Submit for review.

The review inbox uses the Mindgut project in its separate Free organization. Submissions retain their page and revision; uploaded files are private. Original submissions are immutable and review changes are recorded in history.

The reading gate preserves public Git history and does not protect non-HTML assets. [Access boundaries, editing instructions and reviewer workflow](collaboration/README.md).
