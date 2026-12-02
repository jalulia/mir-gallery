# Copy sources and edits

Copy on the site comes from three places, word for word unless a row below says otherwise:

- **Story**: the landing story as shipped (RB-V02 preview 7). No line of the story was changed.
- **MASTER**: *Mindgut.io | MASTER Microsite IA + Copy* (read 2026-12-01).
- **v12**: the "Mindgut landing page v12" overview, for the drawer's four index rows.

## Edits to MASTER wording

| Where | MASTER | Site | Why |
|---|---|---|---|
| What you get · Geometric Memory | "Standard charts replay a full scroll" | "Standard chats replay a full scroll" | typo |
| What you get · Separating the Mind from the Model | "decouples them : **Mir**, your continuous  working partner" | "decouples them: **Mir**, your continuous working partner" | spacing |
| What you get · Hot-Swappable Engines | "and Grok,is completely interchangeable.   Swap" | "and Grok, is completely interchangeable. Swap" | spacing |
| What you get · A Private Digital Interior | "It never trains our platform or anyone else's" | "It never trains our platform or anyone else’s." | closing period, typographic apostrophe |
| What you get · titles | "#1 · PERSIST - Separating the Mind from the Model" (and #2 to #7) | "Separating the Mind from the Model" (and so on) | number and verb label left out; the drawer numbers its own rows |
| Field books · lead | "we built Minddgut to hold" | "we built Mindgut to hold" | typo |
| Field books · R&D | "remember it’s name" | "remember its name" | typo |
| Field books · Operations | "Even on top-tier pro plan" | "Even on a top-tier pro plan" | missing article |
| Field books · Studios | "taste and judgement" | "taste and judgment" | US spelling |
| Question slips · access | "Fill out the intake card on the right—or write to us" | "Fill out the intake card—or write to us", with "intake card" linking to the waitlist form on the Floor | the answer now lives on the Questions page, away from the form |
| Field Notes · deks | "(Why isolated minds stall—and what happens when they share a medium)" and the other two | the same words without the parentheses | set as a line of its own |
| Throughout | straight quotes, double spaces | typographic quotes, single spaces | typesetting |

## Used from MASTER, unedited

- Floor statement: the Block 1 subhead ("An enduring second mind …").
- Page description: the Block 1 headline ("The same partner every day, who remembers yesterday.").
- Line under the waitlist form, and the Privacy page's one paragraph: "We read every note personally and never share your email or use it for marketing spam."
- Footer legal line, and the Terms page's one paragraph: Legal, Option B.
- Field Notes: the three note titles.

## From v12 (not in MASTER)

- Drawer row titles and summaries: "What you get", "Three field books", "The lab receipt", "Question slips", and their one-line summaries.
- "Question slips" summary: v12 has "Seven questions we hear most, answered."; the site has "Questions we hear most, answered." because only one question is in MASTER.
- "Read the whitepaper" (the chart's link on the receipts scene).

## From the benchmark whitepaper of November 30, 2026

- Research lead: the paper's first-page sentence beginning "Evaluated on LongMemEval", with its three values drawn from the Figures registry. "(temperature=0)" reads "temperature 0" because the registry's display string is used.
- The lab receipt table: the paper's table, row and column labels as printed, every value from the registry.

## Left out

- MASTER's Bench section (97.86%, the comparison table, "only architecture published on _M", 213.49 seconds, 97.45%, ~25,000-token context): none of these are in the Figures registry.
- MASTER's benchmark footer sentence about 100,826 live API calls: not in the registry.
- v12's lab-receipt sheet and its results table: superseded figures.
- v12's six other question slips: not in MASTER. One of them quotes figures that are not in the registry.
- Playbook lines proposed for the opener, the pivot and the Floor statement: they are seeded when confirmed.

## Copy edits of December 1, 2026 (*Mindgut — Landing Page Copy — RB-V02 preview 7*)

Applied as marked in the doc (struck lines out, new lines in):

| Where | Was | Now | Note |
|---|---|---|---|
| 02 | And it scared us. | And once we noticed, we couldn’t unnotice. | Set on four lines in the story (And once / we noticed, / we couldn’t / unnotice.) and one step smaller, so no word is stranded. |
| 02 | Stakes create sanity. | Stakes demand sanity. | The doc has no closing period; the period is kept to match “Memories create stakes.” beside it. |
| 02 | Balancing the known, unknown, and unknown unknown keeps us grounded. | Discerning the known, unknown, and unknown unknown keeps us grounded. | |
| 05 | Our body does. | Our experience does. | The doc has no closing period; the story's bar “does.” keeps its period. “Our experience” is set smaller than “Our body” was so it holds the bar. |
| 09 | A mind without a gut remembers nothing. | A mind without a gut has no intuition. | |
| 09 | A gut without a mind has nothing to remember. | A gut without a mind has nothing to go on. | Lettered in chrome; checked at three widths. |

Added to the Floor's questions, word for word:

- **What is Mindgut?** (its first sentence as revised in the doc later on December 1: “Mindgut is an AI partner that remembers everything and knows what matters most at every moment.”)
- **How does it work with your favorite model?**
- **Why does #1 on LongMemEval matter?** — in the Workroom but **archived, so not on the site**: “Ranking #1” is a comparison the confirmed paper does not make and the Figures registry cannot back. Its two numbers are wired to the registry (98.1% and 96–99%) for when the ranking has a source.

Not acted on: Sam's comment on 08 (“could we show the industry norms somewhere”). Competitor figures need a source before they can go in the registry.

## Interface labels written for the build

Skip to content · Menu · Copy · Copy full · Copied · Cite this · Contents · All versions · Updated · Link to this question · SHA-256 · Name · Add your name. · Company (a hidden field that catches bots) · "This is version N. It was superseded by version M." · "A thermal field: the Helix." (the footer field's text alternative) · "Mir · Face, embossed on green paper." and "Mir · Circuits, embossed on green paper." (image text alternatives) · "Confirmed <date>." and "Methods detail to follow." (figure citations) · page titles and descriptions for Research, Field Notes, Terms and Privacy.

## The interiors pass (December 1, 2026)

Layout follows the proof `launch-site-interiors_V02`. Copy is unchanged except as listed.

| Where | What | Why |
|---|---|---|
| Research, Field Notes, Questions, Terms, Privacy: page titles; "The lab receipt" | A full stop closes each display title ("Research.", "The lab receipt."). It is set by the stylesheet; the words in the content files are unchanged. | The proof's titles carry one. |
| Research, the plate's statement | "Mir on the LongMemEval benchmark: / the results, the protocol, and what it takes to check them." The page's own description, split at the colon; the second clause is set a step quieter. | The proof. New field `plate` in `research.json`. |
| Field Notes, the plate's statement | "The long essays and the technical papers / from the Mindgut lab." The page's own description, split before "from". | The proof. New field `plate` in `essays.json`. |
| Questions, the plate's statement | "Questions we hear most, / answered." The page's own description, split at the comma. | The Questions page is not in the proof; it takes the same opening. |
| Research, section labels | "Benchmark" and "Receipt" (new), beside the existing "Data Trust". | The proof's numbered section labels. |
| Research, the receipt | "Both splits" marks a row whose two columns agree; the card reads "Download / Whitepaper / Forthcoming". | The proof. |
| Research, the citation | One endnote for the page in place of a note on every figure. It lists every place in the paper the page's figures come from: "p.2 table; p.1 text; p.2 text". The proof's note stopped at "p.1 text"; one figure on the page is cited to p.2 text in the registry. | Figures registry. |
| Research, under each headline figure | "End-to-End QA Accuracy", the receipt row's own label. The proof set it "End-to-end QA accuracy". | Kept the content's capitals; say if you want the proof's. |
| Footer | "© 2026 The Impøssible Outcomes Company" over "MINDGUT™ · An IMPØSSIBLE Company"; links Terms, Privacy, Data Trust, hello@mindgut.io. The long legal paragraph is on Terms only, where it already was. | The brief, item 1. |
| Footer, the car's text alternative | "The Mindgut mascot at the wheel of a lime rocket car with EVERYDAY along its side" | The proof. |
| Retired labels | "A thermal field: the Helix.", "Mindgut · the Helix" (the heat-map's caption), "Mir · Face, embossed on green paper." and "Mir · Circuits, embossed on green paper." | The heat-map band and the embossed bands are gone. |


## The Floor and the interiors, proof V03 (December 1, 2026)

The Floor follows the proof `launch-site-interiors_V03/floor.html`. Copy is unchanged except as listed.

| Where | What | Why |
|---|---|---|
| Floor, over the statement | "What It Is" (new field `floor.label`), the nav's own words. | The proof. |
| Floor, the statement | Split into `lead` "An enduring second mind" and `em`, the rest, set in Regular at 60% tone. The words are unchanged. `floor.statement` is now a lead/emphasis pair, edited in the Workroom like the story's headlines. | The brief, item 10. |
| Floor, the two figures | Labeled as on Research: the split's name over its token count ("LongMemEval_S / ~115K tokens"), taken from the receipt's columns. Under each, "End-to-end QA accuracy", the registry's label. One endnote line. | The proof. |
| Floor, How It Works & FAQ | The drawer's four rows as an index. The "What you get" and "Three field books" sheets (`sheets.json`) no longer open on the Floor; their content is unchanged in `sheets.json` but is no longer shown on any page. "Question slips" now goes to the questions below it rather than opening a list. | The proof shows no sheets. Say if the sheets should come back. |
| Floor, the questions | The non-archived product questions as slips; "Link to this question" is not shown on the Floor. | The proof. |

## The story in Montserrat (December 2026)

No words change. What changes in how they are set:

| Where | What | Why |
|---|---|---|
| The whole story | Montserrat replaces Archivo. Headlines Medium, body Regular, emphasis SemiBold, labels SemiBold caps. | The brief, items 16 and 17. |
| Park board, "In code." | Set as a caps label ("IN CODE.") in Montserrat SemiBold, not JetBrains Mono. | Decided December 1. |
| Receipts frame, the percentages | The count (98.1%) is Montserrat Bold with a small raised %, aligned with the heading block; the bars' values are Bold, the scale Medium. The bars are one green ramp (deep green, sage, lime) in place of dark green, teal and purple. The source line under "We have receipts:", the bars' names and the sheet's digits stay JetBrains Mono. | Decided December 1. |
| Sky lines (chrome) | Montserrat ExtraBold (800), not Medium. | Decided December 1: chrome needs the weight. |
| Labels between the discs, "Introducing" on the last frame | Caps, tracked. | Labels are SemiBold caps (item 17). |
| The opener's lead, "Have you ever heard an AI say" | Bold, centered over the disc: 37px on one line at 1440 × 900, 29.1px on one line at 820 × 1180, 21.1px on two lines ("Have you ever" / "heard an AI say") at 390 × 844, and in proportion between. "Remember" and "When?" and the disc stand where Julia set them in her hero tool, and the title is white throughout, with the disc's light pushed out from behind it. The mark in the top bar is 26 to 32px tall on every page (was 34 to 46). | Gaby's review note (the top-left corner felt crowded and heavy), then Julia's hero tool (V08). |

## Copy from "Mindgut — Landing Page Copy — RB-V02 preview 7" (December 1, 2026)

From the Google Doc of that name, word for word except as listed.

| Where | What | Why |
|---|---|---|
| We hadn't., second line | "un-notice" (was "unnotice"). | The doc. |
| "Stakes demand sanity." and "Our experience does." | Kept their full stops; the doc drops them. | Every other line in the story closes with one; read as a slip. Say if not. |
| Floor | Headline "The memory half of intelligence." and the paragraph under it, replacing "An enduring second mind…". `floor.statement` is one headline again; `floor.body` is new. | The doc's WHAT IT IS. |
| Floor, the link under the figures | "Whitepaper & Verification Kit" (was "The lab receipt"). It still goes to Research; the kit itself is not public yet. | The doc's CTA. |
| Floor, the benchmark block | **Not applied.** The doc's 97.9% and 91.6% (QA), 100.0% (470/470) and 97.5% (458/470) (recall), "vs. ~64–72% standard baseline" and its citation (whitepaper v2.3.25, April 2026) are not in the Figures registry, and they disagree with the doc's own receipts section (98.1%, 89.6%, 94.9%, 83.0%), which matches the registry. A number renders only from a verified key. | Needs a decision on which paper is current, and a source for the baseline. |
| Questions | "What is Mindgut?" and "How does it work with your favorite model?" take the doc's new answers. "Why does #1 on LongMemEval matter?" takes its new answer with its two numbers wired to the registry (98.1%, 96–99%) and stays archived: "#1" still has no source. | The doc. |
| Questions, the pool | The doc's ten pool questions are in the Workroom, **archived**, so nothing shows on the site until someone publishes them. Straight apostrophes set as ’. The question length limit is 140 characters (was 90); three of them run past 90. | The doc marks them "to be finalized". Several carry numbers (54 to 75%, $0.00, 1.5M) that need registry keys before they can publish. |
| Research, Data Trust | Headline "Your memory belongs to you.", the lead, and each point's explanation. Point titles in the site's sentence case ("Strict isolation, one-click export and delete"). | The doc. |
| Privacy | The doc's full policy. The deletion address is hello@mindgut.io in text and link; the doc linked hello@mindgut.ai under hello@mindgut.io text. | The doc; the address is the site's contact address. |
| Terms | Title "Private Beta Terms of Service" and the doc's five sections, replacing the one-paragraph text (which named Mir™; the doc does not). | The doc. |
| Not changed | The bar's button stays "Join Waitlist" (the doc's header says "Join the waitlist"); its label is the nav's, as set in the first build. | |
