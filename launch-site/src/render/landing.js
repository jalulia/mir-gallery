/* The landing story. The source page (src/landing/index.html) is the template: each editable line is found by the
   exact markup it shipped with and set again from content, so shipped content gives the source page back, changed
   only where LANDING_CHANGES says. Pure: (source HTML, content, ctx) → HTML string. */
import { esc, href, figure, citation, ARROW, BRAND, MARK_ONLY, BAR_LOCKUP } from './util.js';
import { ADVANCE } from './story-metrics.js';
import { blocks, faqItem } from './blocks.js';
import { footer, navLinks } from './site.js';

/* What differs from the source page, by design. The fidelity check prints this list beside its diff. */
export const LANDING_CHANGES = [
  'head: description, robots, favicon (the isotype), added stylesheet',
  'runtime files are read from src/landing/; js/main.js is the generated story/main.js',
  'top bar: the site nav beside the wordmark; the button reads the nav label and goes to the Floor form',
  'the wordmark: the top-left image is Antares’ horizontal lockup in white with its viewBox narrowed so the ® falls outside it (BAR_LOCKUP in util.js); until the ™ files arrive (MARK_ONLY) the last frame keeps the story’s own lettering',
  'the one-field form on the last frame is replaced by the Floor’s two-field form',
  'the mark: the story’s character, the small mark at its top left and the mark among the discs are drawn from Antares’ isotype (story/logo.js, generated from assets/brand/mindgut-isotype-positive.svg)',
  'after the film: the Floor (the interiors’ proof, floor.html: Montserrat, the PL-55 rest field behind its statement), the footer, and the Skip Intro pill',
  'head: the scroll track’s height is given in CSS from the first paint, so the Floor never stands at the top while the story loads',
  'the four counts and the chart link come from the Figures registry',
  'story/main.js: the address past the film is the Floor’s, and a Floor address opens on the last frame',
  'story/main.js: the frame loop rests while the Floor covers the film or the tab is hidden; the mark’s fields are worked out in a worker; the page is ready when the program has linked',
  'story/field.js (generated from js/field.js): the shader’s status is polled (KHR_parallel_shader_compile) instead of read at once; the buffer is at most 1.5 px to a CSS px; in Safari the program is first compiled and drawn in a worker (story/warm-worker.js)',
  'the hero’s still stands behind the type when the film takes over 0.7 s to be ready (a first visit in Safari), and the film then comes in without its opening grow',
  'the film’s scripts load through src/js/story-load.js: at once on the story’s own addresses, and on a Floor address only when the reader scrolls up or chooses Story',
  'styles.css (edited in the source, December 2026): Montserrat in place of Archivo (--serif). Display and headlines Medium 500, body Regular 400, emphasis SemiBold 600 (never italic), labels SemiBold caps tracked .12 em. Each headline held to a width is its original clamp times its measured Montserrat ratio, so its lines break as they did',
  'styles.css: no text-stroke anywhere; .t-copy .ew.stk and .t-copy .night.stk are gone (their outline fattened the letters and closed the “e”)',
  'styles.css: the opener’s lead belongs to the title: Regular, 17 to 34 px, set just above “Remember” and on its R’s stem, so the corner holds the mark alone and the question groups with its word; on a tall screen “Remember” and its lead are one block set in the middle of the room over the disc, and “When?” stands the same distance under it, on the page’s side margins; the mark in the top bar is 26 to 32 px tall (was 34 to 46) on every page',
  'js/chrome.js: the sky lines are lettered in Montserrat ExtraBold 800 (were Archivo Black Expanded); 800, not Medium, so the chrome keeps the mass its bevel needs',
  'js/main.js: “In code.” on the park’s board is a Montserrat SemiBold caps label (was JetBrains Mono)',
  'styles.css, js/main.js: the percentages are Montserrat: the count Bold with its % small and raised (as on Research and the Floor), the bars’ values Bold, the scale Medium. On a wide screen the count’s cap height spans the heading’s cap top to its source line’s last baseline (layStatsWide). The count’s source line, the bars’ names and the sheet’s digits stay in JetBrains Mono, by decision',
  'js/frag.js, js/main.js: the chart’s inks are one ramp of the brand’s greens (answers #14633A, recall #7FBF8E, the bar the figure names #A6CE1E), in place of dark green, teal and purple; the cove’s posts and the rail’s dot follow',
  'js/main.js, js/frag.js, js/field.js: the opener as Julia set it in her hero tool (V08): the title and the disc placed at 1440 × 900, 820 × 1180 and 390 × 844 and between them by the window’s shape (layHero); the warp: each line of the title a bubble that pushes the disc’s light out from behind it to 10:1 for white, so the title is white all over (no ink copy) and is not printed by the light’s front; scrolling into II its impression stays in the light and heals (heroWarp, heroFields); the night then fades to the bare stock as one soft front closing on the disc, in place of the plate thinning dot by dot, and the title leaves no print in it; the reduced-motion stills show the opener as set too. ?warp=0 shows the opener as it was',
];

/* The text every field shipped with. An anchor is a target's markup set with these. */
export const SHIPPED = {
  meta: { title: 'Mindgut. Remember when?' },
  hero: { lead: 'Have you ever heard an AI say', title: ['Remember', 'When?'] },
  rel: {
    hadnt: { lead: 'We', em: 'hadn’t.' },
    scared: { lead: 'And it', em: 'scared us.' },
    stakes: { lead: 'Memories', em: 'create stakes.', sub: 'Our past decisions, and their future implications, guide the present.' },
    sanity: { lead: 'Stakes', em: 'create sanity.', sub: 'Balancing the known, unknown, and unknown unknown keeps us grounded.' },
    reliable: { lead: 'For artificial intelligence to be truly reliable (and safe) it must be constrained by the same competing pressures', em: 'as every human.' },
    related: { kick: 'Because', lead: 'Everything', em: 'is related.' },
  },
  tunnel: { phrases: ['That’s why |a song', 'reminds us |of a smell', 'of a taste', 'of a place', 'of a story', 'of a person', 'of a dream.'] },
  land: { title: { lead: 'So we built that', em: 'for machines.' }, code: 'In code.' },
  eye: { lines: ['Because we don’t', 'choose our |memories.', 'Our body', 'does.'] },
  paper: { title: { lead: 'The result is a partner', em: 'for every day…' }, sub: 'That actually remembers every day' },
  picture: { line: { a: 'And sees', lead: 'the', em: 'big picture.' } },
  stats: {
    head: { lead: 'We have', em: 'receipts:' },
    caption: ['LongMemEval · all 500 questions', 'S and M splits · Mindgut + Mir'],
    figures: [
      { read: 'LongMemEval M at 1.5 million tokens, session recall', display: '83.0%' },
      { read: 'LongMemEval M at 1.5 million tokens, QA accuracy, all 500 questions', display: '89.6%' },
      { read: 'LongMemEval S at 115,000 tokens, session recall', display: '94.9%' },
      { read: 'LongMemEval S at 115,000 tokens, QA accuracy, all 500 questions', display: '98.1%' },
    ],
  },
  cove: { title: { lead: 'A mind without a gut', em: 'remembers nothing.' } },
  sky: { chrome: ['A gut without a mind', 'has nothing to remember.'] },
  night: { implants: { lead: 'Now accepting applications|for the first', em: 'cranial implants.' }, kidding: '(Kidding)' },
  fin: { intro: 'Introducing', small: 'You can join the waitlist by hitting the button that says “Join the Waitlist” at the top. No implantation required.', replay_aria: 'Replay from the start' },
};

/* The landing's editable fields, as the Workroom lists them: the path into content/landing.json, a label, the place
   in the story where the line is on screen, and the elements that show it (for outlining it on the live page). */
export const LANDING_FIELDS = [
  { id: 'meta.title', label: 'Page title', kind: 'text' },
  { id: 'meta.description', label: 'Page description', kind: 'text' },
  { id: 'hero.lead', label: 'Opener · lead', kind: 'text', at: 'hero:0', sel: ['.hero-lead span', '#hero .lead'] },
  { id: 'hero.title', label: 'Opener · two title words', kind: 'words', at: 'hero:0', sel: ['.hero-title', '#hero .ttl'] },
  { id: 'rel.hadnt', label: 'We hadn’t.', kind: 'parts', at: 'rel:+0.95', sel: ['.pl.blk[data-at="rel:+0.95"] h2', '#rel h2'] },
  { id: 'rel.scared', label: 'And it scared us.', kind: 'parts', at: 'rel:+2.3', sel: ['.pl.blk[data-at="rel:+2.3"] h2', '#rel h2 + p'] },
  { id: 'rel.stakes', label: 'Memories create stakes. (with its supporting line)', kind: 'parts', at: 'rel:+3.8', sel: ['.pl.blk[data-at="rel:+3.8"]', '.pl.cap.a', '#rel .say'] },
  { id: 'rel.sanity', label: 'Stakes create sanity. (with its supporting line)', kind: 'parts', at: 'rel:+5.45', sel: ['.pl.cap.b'] },
  { id: 'rel.reliable', label: 'For artificial intelligence to be truly reliable…', kind: 'parts', at: 'rel:+6.85', sel: ['.pl.blk.bottom .say'] },
  { id: 'rel.related', label: 'Because everything is related.', kind: 'parts', at: 'rel:+7.825', sel: ['.pl.giant'] },
  { id: 'tunnel.phrases', label: 'The corridor’s seven phrases', kind: 'list', at: 'tunnel:0.085', sel: ['.pl.tw.morph', '#tunnel .say'] },
  { id: 'land.title', label: 'So we built that for machines.', kind: 'parts', at: 'land:0.30', sel: ['.land-title h2', '#land h2'] },
  { id: 'land.code', label: 'In code.', kind: 'text', at: 'land:0.30', sel: ['.land-title .code', '#land .code'] },
  { id: 'eye.lines', label: 'The eye’s four bars', kind: 'list', at: 'eye:0.30', sel: ['.pl.ew', '#eye .say'] },
  { id: 'paper.title', label: 'The result is a partner for every day…', kind: 'parts', at: 'paper:+1.05', sel: ['.card h2', '#paper h2'] },
  { id: 'paper.sub', label: 'That actually remembers every day', kind: 'text', at: 'paper:+1.05', sel: ['.card p', '#paper h2 + p'] },
  { id: 'picture.line', label: 'And sees the big picture.', kind: 'parts', at: 'paper:0.80', sel: ['.side.sl', '.side.sr', '#picture .say'] },
  { id: 'stats.head', label: 'We have receipts:', kind: 'parts', at: 'stats:0.45', frame: '12', sel: ['.st-head h2', '#stats h2'] },
  { id: 'stats.caption', label: 'Receipts caption (two lines)', kind: 'list', at: 'stats:0.45', frame: '12', sel: ['.st-head .mono', '#stats .src'] },
  { id: 'stats.figures', label: 'The four counts (registry keys and labels)', kind: 'figures', at: 'stats:0.62', frame: '12', sel: ['#stats .res'] },
  { id: 'cove.title', label: 'A mind without a gut…', kind: 'parts', at: 'cove:0.40', frame: '13–15', sel: ['.cove-title h2', '#cove h2'] },
  { id: 'sky.chrome', label: 'The two sky lines (lettered in chrome)', kind: 'list', at: 'sky:0.3074', frame: '13–15', sel: ['.pl.tw.sky', '#sky .say'] },
  { id: 'night.implants', label: 'Now accepting applications…', kind: 'parts', at: 'space:+0.78', sel: ['.pl.night:not(.kid)', '#night .say'] },
  { id: 'night.kidding', label: '(Kidding)', kind: 'text', at: 'space:+2.24', sel: ['.pl.night.kid', '#night .say + p'] },
  { id: 'fin.intro', label: 'Last frame · Introducing', kind: 'text', at: 'space:1', frame: '18', sel: ['.fin-intro', '#end .intro'] },
  { id: 'fin.small', label: 'Last frame · small line', kind: 'text', at: 'space:1', frame: '18', sel: ['.fin-small'] },
  { id: 'cta.label', label: 'Waitlist button label (Floor)', kind: 'text', floor: true, sel: ['.wl-go .btn-l'] },
  { id: 'join.name_label', label: 'Form · name label', kind: 'text', floor: true, sel: ['label[for="wl-name"]'] },
  { id: 'join.label', label: 'Form · email label', kind: 'text', floor: true, sel: ['label[for="wl-email"]'] },
  { id: 'join.placeholder', label: 'Form · email placeholder', kind: 'text', floor: true, sel: ['#wl-email'] },
  { id: 'join.msg', label: 'Form · the seven messages', kind: 'map', floor: true, sel: ['#wl-note'] },
  { id: 'join.privacy', label: 'Form · line under the form', kind: 'text', floor: true, sel: ['.wl-priv'] },
  { id: 'skip', label: 'Skip Intro (on or off, and its label)', kind: 'map', sel: ['.skip-intro'] },
  { id: 'floor.label', label: 'Floor · label over the statement', kind: 'text', floor: true, frame: '18', sel: ['.floor .keep .label'] },
  { id: 'floor.statement', label: 'Floor · headline', kind: 'text', floor: true, frame: '18', sel: ['.floor .statement'] },
  { id: 'floor.body', label: 'Floor · the paragraph under the headline', kind: 'text', floor: true, frame: '18', sel: ['.floor .fbody'] },
  { id: 'floor.glimpse', label: 'Floor · workspace still', kind: 'image', floor: true, frame: '18', sel: ['.floor .glimpse'] },
  { id: 'floor.receipt', label: 'Floor · the receipt', kind: 'map', floor: true, frame: '18', sel: ['.floor .figs', '.floor .more'] },
  { id: 'floor.drawer', label: 'Floor · How It Works & FAQ rows', kind: 'map', floor: true, frame: '18', sel: ['.how .rows'] },
];

const flat = (s) => esc(s.replace(/ ?\| ?/g, ' ').replace(/\s+/g, ' '));
const tb = (s) => esc(s).replace('|', '<br class="tb">');
const br = (s) => esc(s).replace(/ ?\| ?/g, '<br>');

/* ---------- lines that must fit ----------
   The story sets its large lines to a measure: a column's heading holds about 5.65 em, a large bar in the eye
   about 5.11 (in Montserrat, at the sizes styles.css re-fit from Archivo's 4.75 and 4.6). A line longer than its measure would break wherever the browser chose, stranding a word. So an editor
   can mark the breaks with "|", and a line that is then longer than its measure is set a little smaller, in steps
   of 5%, so that it holds. Widths are estimated from the letters; shipped lines are never touched. */
function emWidth(text, weight) {
  const table = ADVANCE[weight] || ADVANCE.lead;
  let w = 0; for (const ch of text) w += table[ch] ?? table.n;
  return w;
}
function fitStep(lines, measure) {
  const longest = Math.max(...lines.map(([t, weight]) => emWidth(t, weight)));
  return longest <= measure ? 100 : Math.max(40, Math.floor((measure * 0.98 / longest) * 20) * 5);
}
/* a two-part heading on the stage: as shipped unless it carries breaks */
function stageParts(p, measure, joiner = ' ') {
  const has = /\|/.test(p.lead + p.em);
  if (!has) return `${esc(p.lead)}${joiner}<em>${esc(p.em)}</em>`;
  const lines = [...p.lead.split('|').map((t) => [t.trim(), 'lead']), ...p.em.split('|').map((t) => [t.trim(), 'em'])].filter(([t]) => t);
  return `<span class="fit" data-k="${fitStep(lines, measure)}">${br(p.lead)}${/^\s*\|/.test(p.em) || joiner !== ' ' ? '' : ' '}<em>${br(p.em).replace(/^<br>/, '')}</em></span>`.replace('</span>', '</span>').replace(/(<span class="fit"[^>]*>[\s\S]*?)<em>/, (m, head) => (/^\s*\|/.test(p.em) ? `${head}<br><em>` : `${head}<em>`));
}
/* one bar of the eye: as shipped unless it is longer than the bar's measure */
function eyeLine(text, shipped, big) {
  if (text === shipped) return tb(text);
  const k = fitStep([[text.replace(/ ?\| ?/g, ' '), 'bar']], big ? 5.11 : 9.39);   /* the Archivo measures (4.6, 8.45) over the bar's Montserrat size factor, .90 */
  return k === 100 ? tb(text) : `<span class="fit" data-k="${k}">${tb(text)}</span>`;
}
const present = (p) => !!(p && (String(p.lead || '').trim() || String(p.em || '').trim()));
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/* Every target of every field: [times it appears in the source, markup as a function of the content]. */
const TARGETS = [
  [1, (c) => `<title>${esc(c.meta.title)}</title>`],
  [1, (c) => `<span class="lead">${esc(c.hero.lead)}</span> <span class="ttl">${esc(c.hero.title[0])} ${esc(lower(c.hero.title[1]))}</span>`],
  [1, (c) => `data-out=".06"><span>${esc(c.hero.lead)}</span></p>`],
  [1, (c) => `<span class="word w1" data-split="${esc(c.hero.title[0])}"></span>`],
  [1, (c) => `<span class="word w2" data-split="${esc(c.hero.title[1])}"></span>`],
  [1, (c) => `<h2>${flat(c.rel.hadnt.lead)} ${flat(c.rel.hadnt.em)}</h2>`],
  [1, (c) => `<h2 class="display">${stageParts(c.rel.hadnt, 5.65)}</h2>`],
  [1, (c) => `<p>${flat(c.rel.scared.lead)} ${flat(c.rel.scared.em)}</p>`],
  [1, (c) => `<h2 class="display">${stageParts(c.rel.scared, 5.65)}</h2>`],
  [1, (c) => `<p class="say">${flat(c.rel.stakes.lead)} ${flat(c.rel.stakes.em)}</p>`],
  [1, (c) => `<h2 class="display">${stageParts(c.rel.stakes, 5.65)}</h2>`],
  [1, (c) => `<p class="say display">${esc(c.rel.stakes.lead)} <em>${esc(c.rel.stakes.em)}</em></p>`],
  [2, (c) => `<p>${esc(c.rel.stakes.sub)}</p>`],
  [1, (c) => `<p class="sub">${esc(c.rel.stakes.sub)}</p>`],
  [1, (c) => (present(c.rel.sanity) ? `<p class="say">${flat(c.rel.sanity.lead)} ${flat(c.rel.sanity.em)}</p>` : '')],
  [1, (c) => (present(c.rel.sanity) ? `<p class="say display">${esc(c.rel.sanity.lead)} <em>${esc(c.rel.sanity.em)}</em></p>` : '')],
  [1, (c) => (String(c.rel.sanity.sub || '').trim() ? `<p>${esc(c.rel.sanity.sub)}</p>` : '')],
  [1, (c) => (String(c.rel.sanity.sub || '').trim() ? `<p class="sub">${esc(c.rel.sanity.sub)}</p>` : '')],
  [1, (c) => `<p class="say">${esc(c.rel.reliable.lead)} ${esc(c.rel.reliable.em)}</p>`],
  [1, (c) => `<p class="say display">${esc(c.rel.reliable.lead)} <em>${esc(c.rel.reliable.em)}</em></p>`],
  [1, (c) => `<p class="say">${esc(c.rel.related.kick)} ${esc(lower(c.rel.related.lead))} ${esc(c.rel.related.em)}</p>`],
  [1, (c) => `<span class="kick">${esc(c.rel.related.kick)}</span> <span class="gl">${esc(c.rel.related.lead)}<br><em>${esc(c.rel.related.em)}</em></span>`],
  [1, (c) => `<p class="say">${c.tunnel.phrases.map(flat).join('<br>')}</p>`],
  ...[0, 1, 2, 3, 4, 5, 6].map((i) => [1, (c) => `data-k="2.5" data-out=".32">${tb(c.tunnel.phrases[i])}</p>`]),
  [1, (c) => `<h2>${esc(c.land.title.lead)} ${esc(c.land.title.em)}</h2>`],
  [1, (c) => `<h2 class="display">${esc(c.land.title.lead)}<br><em>${esc(c.land.title.em)}</em></h2>`],
  [2, (c) => `<p class="code">${esc(c.land.code)}</p>`],
  [1, (c) => `<p class="say">${flat(c.eye.lines[0])} ${flat(c.eye.lines[1])}</p>`],
  [1, (c) => `<p class="say">${flat(c.eye.lines[2])} ${flat(c.eye.lines[3])}</p>`],
  ...[0, 1, 2, 3].map((i) => [1, (c) => `data-in=".06" data-out=".06">${eyeLine(c.eye.lines[i], SHIPPED.eye.lines[i], i > 1)}</p>`]),
  [1, (c) => `<h2>${esc(c.paper.title.lead)} ${esc(c.paper.title.em)}</h2>`],
  [1, (c) => `<h2 class="display">${esc(c.paper.title.lead)} <em>${esc(c.paper.title.em)}</em></h2>`],
  [2, (c) => `<p>${esc(c.paper.sub)}</p>`],
  [1, (c) => `<p class="say">${esc(c.picture.line.a)} ${esc(c.picture.line.lead)} ${esc(c.picture.line.em)}</p>`],
  [1, (c) => `data-in=".12" data-out=".08">${esc(c.picture.line.a)}</h2>`],
  [1, (c) => `data-in=".12" data-out=".08">${esc(c.picture.line.lead)} <em>${esc(c.picture.line.em)}</em></h2>`],
  [1, (c) => `<h2>${esc(c.stats.head.lead)} ${esc(c.stats.head.em)}</h2>`],
  [1, (c) => `<h2 class="display">${esc(c.stats.head.lead)} <em>${esc(c.stats.head.em)}</em></h2>`],
  [1, (c) => `<p class="src">${esc(c.stats.caption[0])}<br>${esc(c.stats.caption[1])}</p>`],
  [1, (c) => `<p class="mono">${esc(c.stats.caption[0])}<br>${esc(c.stats.caption[1])}</p>`],
  ...[0, 1, 2, 3].map((i) => [1, (c) => `<li>${esc(c.stats.figures[i].read)}: ${esc(c.stats.figures[i].display)}</li>`]),
  [1, (c) => `<h2>${esc(c.cove.title.lead)} ${esc(c.cove.title.em)}</h2>`],
  [1, (c) => `<h2 class="display">${esc(c.cove.title.lead)}<br><em>${esc(c.cove.title.em)}</em></h2>`],
  [1, (c) => `<p class="say">${esc(c.sky.chrome[0])} ${esc(c.sky.chrome[1])}</p>`],
  [1, (c) => `data-sun="0,0" data-break="2">${esc(c.sky.chrome[0])}</p>`],
  [1, (c) => `data-sun="0.34,0.27" data-break="2">${esc(c.sky.chrome[1])}</p>`],
  [1, (c) => `<p class="say">${flat(c.night.implants.lead)} ${esc(c.night.implants.em)}</p>`],
  [1, (c) => `data-in=".1" data-out=".1">${br(c.night.implants.lead)} <em>${esc(c.night.implants.em)}</em></p>`],
  [1, (c) => `<p>${esc(c.night.kidding)}</p>`],
  [1, (c) => `<em>${esc(c.night.kidding)}</em></p>`],
  [1, (c) => `<p class="intro">${esc(c.fin.intro)}</p>`],
  [1, (c) => `<span class="fin-intro">${esc(c.fin.intro)}</span>`],
  [1, (c) => `<p>${esc(c.fin.small)}</p>`],
  [1, (c) => `<p class="fin-small">${esc(c.fin.small)}<a class="replay"`],
  [1, (c) => `data-loop aria-label="${esc(c.fin.replay_aria)}"`],
];

function count(hay, needle) { let n = 0, i = 0; while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; } return n; }

/* Set every field. Anchors are found in the untouched source first, so one field's new text can never be mistaken
   for another's anchor; then they are replaced from the last to the first. */
function setFields(source, content) {
  const cuts = [];
  for (const [times, t] of TARGETS) {
    const anchor = t(SHIPPED), next = t(content);
    const n = count(source, anchor);
    if (n !== times) throw new Error(`Landing source: expected ${times} of ${JSON.stringify(anchor.slice(0, 70))}, found ${n}.`);
    let i = 0;
    while ((i = source.indexOf(anchor, i)) !== -1) { cuts.push([i, anchor.length, next]); i += anchor.length; }
  }
  cuts.sort((a, b) => b[0] - a[0]);
  for (let k = 1; k < cuts.length; k++) if (cuts[k][0] + cuts[k][1] > cuts[k - 1][0]) throw new Error('Landing source: two field anchors overlap.');
  let out = source;
  for (const [at, len, next] of cuts) out = out.slice(0, at) + next + out.slice(at + len);
  return out;
}

function once(html, anchor, next, what) {
  const n = count(html, anchor);
  if (n !== 1) throw new Error(`Landing source: ${what} expected once, found ${n}.`);
  return html.replace(anchor, () => next);
}

/* ---------- the Floor ----------
   The proof's floor.html (launch-site-interiors_V03): the statement over the PL-55 rest field, the two figures with
   one endnote, the waitlist in the right-hand columns, then How It Works & FAQ as an index and the question slips.
   It is set in the interiors' system (story-floor.css), not the film's. */

/* The two figures, labeled as Research labels them: the split's name over its token count. */
function floorFigs(c, ctx) {
  const r = c.landing.floor.receipt, R = c.research.receipt, best = R.rows.find((x) => x.best);
  const notes = [];
  const figs = r.figures.map((x) => {
    const f = figure(ctx, x.key), m = /^(.*?)(%?)$/.exec(f.display);
    const k = best ? best.cells.indexOf(x.key) : -1;
    const name = k >= 0 ? R.columns[k + 1] : x.unit, tokens = k >= 0 ? (R.column_notes?.[k + 1] || '').split(' / ')[0] : '';
    let n = notes.findIndex((s) => s.source === f.source);
    if (n < 0) n = notes.push({ source: f.source, text: citation(f) }) - 1;
    const what = f.label.replace(/^LongMemEval_[SM] /, '').replace(/^./, (ch) => ch.toUpperCase());
    return `<div class="fig"><div class="label"><span>${esc(name)}</span>${tokens ? `<span>${esc(tokens)}</span>` : ''}</div><div class="num" data-figure="${esc(x.key)}">${esc(m[1])}${m[2] ? '<span class="pct">%</span>' : ''}</div><div class="what">${esc(what)}<sup class="fn"><a href="#ffn${n + 1}" aria-label="Note ${n + 1}">${n + 1}</a></sup></div></div>`;
  }).join('');
  const fnote = notes.map((s, i) => `<span class="n" id="ffn${i + 1}">${i + 1}</span><span>${esc(s.text)}</span>`).join('');
  return `<div class="figs">${figs}</div>
      <p class="fnote" role="note">${fnote}</p>
      <div class="more-row"><a class="more" href="${esc(href(r.link.href, ctx))}">${esc(r.link.text)} ${ARROW}</a></div>`;
}

/* The waitlist. site.js reads #floor-form, .wl-go, #wl-note and the data-* messages. */
function waitlistForm(c, ctx) {
  const j = c.landing.join, w = ctx.settings.waitlist;
  const open = !!(w.open && w.endpoint);
  const msg = Object.entries(j.msg).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ');
  return `<form class="wl" id="floor-form" novalidate ${msg}>
        <div class="field"><label class="label" for="wl-name">${esc(j.name_label)}</label><input id="wl-name" name="name" type="text" autocomplete="name" required></div>
        <div class="field"><label class="label" for="wl-email">${esc(j.label)}</label><input id="wl-email" name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" required placeholder="${esc(j.placeholder)}" aria-describedby="wl-note"></div>
        <div class="wl-hp" aria-hidden="true"><label for="wl-company">Company</label><input id="wl-company" name="company" type="text" tabindex="-1" autocomplete="off"></div>
        <button class="btn wl-go" type="submit"${open ? '' : ' disabled'}><span class="btn-l">${esc(c.landing.cta.label)}</span><span class="knob" aria-hidden="true">${ARROW}</span></button>
        <p class="wl-note" id="wl-note" role="status" aria-live="polite">${open ? '' : esc(j.msg.closed)}</p>
        <p class="wl-priv">${esc(j.privacy)}</p>
      </form>`;
}

/* How It Works & FAQ: the drawer's four rows as an index (metric with unit, title, summary), then the slips. */
function how(c, ctx) {
  const d = c.landing.floor.drawer;
  const qs = (c.faq.groups.find((g) => g.id === 'product') || { items: [] }).items;
  const rows = d.rows.map((row) => {
    const m = row.metric || {};
    const value = m.figure ? figure(ctx, m.figure).display : m.count ? String(qs.length) : m.text;
    const unit = m.count && qs.length === 1 ? m.unit.replace(/s$/, '') : m.unit;
    const head = `<span class="m"${m.figure ? ` data-figure="${esc(m.figure)}"` : ''}>${esc(value)}<small>${esc(unit)}</small></span><span class="t">${esc(row.title)}</span>`;
    const to = row.href || (row.id === 'questions' && qs.length ? '#slips' : '');
    return `<li id="${esc(row.id)}">${to ? `<a href="${esc(to.startsWith('#') ? to : href(to, ctx))}">${head}</a>` : head}<p class="s">${esc(row.summary)}</p></li>`;
  }).join('\n      ');
  const slips = qs.map((q) => `<details id="q-${esc(q.slug)}"><summary>${esc(q.question)}</summary><div class="a">${blocks(q.answer, ctx)}</div></details>`).join('');
  return `<section class="how" id="how-it-works" aria-labelledby="how-t">
  <div class="grid">
    <div class="trust-head"><span class="label" id="how-t">${esc(d.label)}</span></div>
    <ul class="rows">
      ${rows}
    </ul>
    ${qs.length ? `<div class="slips" id="slips">${slips}</div>` : ''}
  </div>
</section>`;
}

export function floor(c, ctx) {
  const F = c.landing.floor;
  const g = F.glimpse && ctx.media?.[F.glimpse];
  if (g && (!g.alt || !g.reviewed)) throw new Error('The Floor’s workspace still needs alt text and a reviewed mark before it can publish.');
  const still = g ? `<figure class="glimpse"><img src="${esc(g.variants[2000])}" srcset="${esc(g.variants[1000])} 1000w, ${esc(g.variants[2000])} 2000w" sizes="(max-width: 900px) 92vw, 60vw" alt="${esc(g.alt)}" width="${g.width}" height="${g.height}" loading="lazy"></figure>` : '';
  const st = typeof F.statement === 'string' ? { lead: F.statement, em: '' } : F.statement;   /* a headline, or a lead with a quieter rest */
  return `<section class="floor" id="floor" aria-labelledby="floor-h">
  <div class="floor-head">
    <canvas data-state="rest" aria-hidden="true"></canvas>
    <div class="keep" data-keep-clear>
      <span class="label">${esc(F.label || 'What It Is')}</span>
      <h2 class="statement" id="floor-h">${esc(st.lead)}${st.em ? ` <em>${esc(st.em)}</em>` : ''}</h2>
      ${F.body ? `<p class="fbody">${esc(F.body)}</p>` : ''}
    </div>
  </div>
  <div class="floor-mid">
    <div class="grid">
      ${floorFigs(c, ctx)}
      ${waitlistForm(c, ctx)}
      ${still}
    </div>
  </div>
${how(c, ctx)}
</section>`;
}

/* ---------- the page ---------- */

function hudRight(c, ctx) {
  const cta = ctx.settings.nav.find((n) => n.cta);
  return `<nav class="hud-nav" aria-label="Site">${navLinks(ctx)}</nav>
    <div class="hud-right">
      <details class="hud-menu"><summary><span>Menu</span></summary><nav aria-label="Site menu">${navLinks(ctx)}</nav></details>
      <a class="hud-cta btn sm" href="${esc(href(cta.target, ctx))}" data-ev="nav"><span class="btn-l">${esc(cta.label)}</span><span class="knob" aria-hidden="true"><svg class="arr" viewBox="0 0 16 12" focusable="false"><path d="M1 6h13M9.5 1.5 14 6l-4.5 4.5"/></svg></span></a>
    </div>`;
}

export function landingPage(source, c, ctx) {
  ctx = { ...ctx, isLanding: true, root: '', path: '' };
  const s = ctx.settings;
  const figs = c.landing.stats.figures.map((x) => ({ ...x, display: figure(ctx, x.key).display }));
  let html = setFields(source, { ...c.landing, stats: { ...c.landing.stats, figures: figs } });

  /* head */
  html = once(html, '<link rel="icon" href="assets/icon.svg" type="image/svg+xml">',
    `<meta name="description" content="${esc(c.landing.meta.description)}">${s.indexing ? '' : '\n<meta name="robots" content="noindex">'}
<meta property="og:title" content="${esc(c.landing.meta.title)}">
<meta property="og:description" content="${esc(c.landing.meta.description)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${BRAND.isotype}" type="image/svg+xml">`, 'the icon link');
  /* The scroll track gets its height from the story's script. Until that script has run the track is 1 px tall, and
     the Floor and footer, which follow it, would stand at the top of the page. So the track's height is also given
     here, in CSS, from the first paint: the film's length in screens plus one. The script then sets the exact figure. */
  if (!(ctx.storyScreens > 0)) throw new Error('Landing: the story’s length in screens is missing.');
  html = once(html, '<link rel="stylesheet" href="styles.css">', `<link rel="stylesheet" href="src/landing/styles.css">\n<link rel="stylesheet" href="src/styles/story-floor.css">\n<style>.js #track { height: calc(${(ctx.storyScreens + 1).toFixed(2)} * 100vh); height: calc(${(ctx.storyScreens + 1).toFixed(2)} * 100svh); }</style>`, 'the stylesheet link');

  /* the top bar */
  html = once(html, `<div class="hud-right">
      <a class="hud-cta btn sm" href="#join"><span class="btn-l">Join the waitlist</span><span class="knob" aria-hidden="true"><svg class="arr" viewBox="0 0 16 12" focusable="false"><path d="M1 6h13M9.5 1.5 14 6l-4.5 4.5"/></svg></span></a>
    </div>`, hudRight(c, ctx), 'the top bar’s right side');

  /* the wordmark */
  const wm = (w) => MARK_ONLY
    ? `src="${BRAND.isotypeOnBlack}" alt="Mindgut" width="${Math.round(w / BRAND.wordmarkRatio * BRAND.isotypeRatio)}" height="${Math.round(w / BRAND.wordmarkRatio)}"`
    : `src="${BRAND.wordmarkWhite}" alt="Mindgut" width="${w}" height="${Math.round(w / BRAND.wordmarkRatio)}"`;
  const iso = MARK_ONLY ? ' is-iso' : '';
  /* the story's own lettering for the last frame; it carries no ® (the top-left lettering does, so that place takes the isotype) */
  const own = 'src="src/landing/assets/mindgut-wordmark.webp" alt="Mindgut" width="1766" height="218"';
  /* top left on arrival: the lockup, white, without the ® (BAR_LOCKUP in util.js); the isotype alone where the bar is narrow */
  const lock = `<picture><source media="(max-width: 519px)" srcset="${BRAND.isotypeOnBlack}" width="${Math.round(46 * BRAND.isotypeRatio)}" height="46"><img src="${BRAND.lockupNomarkOnBlack}" alt="Mindgut" width="${Math.round(46 * BRAND.lockupNomarkRatio)}" height="46"></picture>`;
  html = once(html, '<span class="hud-type"><img src="assets/mindgut-type-white.webp" alt="Mindgut" width="1002" height="221">', BAR_LOCKUP ? `<span class="hud-type is-lockup">${lock}` : `<span class="hud-type${iso}"><img ${wm(1002)}>`, 'the top-left wordmark');
  html = once(html, '<img class="word" src="assets/mindgut-wordmark.webp" alt="Mindgut" width="1766" height="218" loading="lazy">', MARK_ONLY ? `<img class="word is-source" ${own} loading="lazy">` : `<img class="word" ${wm(1766)} loading="lazy">`, 'the reading copy’s wordmark');
  html = once(html, '<img class="fin-word" src="assets/mindgut-wordmark.webp" alt="Mindgut" width="1766" height="218">', MARK_ONLY ? `<img class="fin-word is-source" ${own}>` : `<img class="fin-word" ${wm(1766)}>`, 'the last frame’s wordmark');

  /* the one-field form leaves; the Floor carries the waitlist */
  const a = html.indexOf('        <!-- the waitlist. With the field running'), b = html.indexOf('        </form>\n', a);
  if (a < 0 || b < 0) throw new Error('Landing source: the last frame’s form was not found.');
  html = html.slice(0, a) + html.slice(b + '        </form>\n'.length);

  /* runtime files stay where they were copied to */
  html = html.replace(/(src|srcset)="assets\/everyday-rocketcar/g, '$1="src/landing/assets/everyday-rocketcar').replace(/, assets\/everyday-rocketcar/g, ', src/landing/assets/everyday-rocketcar');
  html = html.replace(/<script src="(assets\/logo\.js|js\/(?:ramps|sdf|sprites|frag|field|chrome|btn)\.js)"><\/script>/g, '<script src="src/landing/$1"></script>');
  html = once(html, '<script src="js/main.js"></script>', '<script src="story/main.js"></script>', 'the main script');
  if (ctx.storyMark) html = once(html, '<script src="src/landing/assets/logo.js"></script>', '<script src="story/logo.js"></script>', 'the mark’s script');
  if (ctx.storyField) html = once(html, '<script src="src/landing/js/field.js"></script>', '<script src="story/field.js"></script>', 'the field’s script');
  /* the film's scripts are handed to a loader: on a Floor address they wait until the reader goes up to the film */
  {
    const tags = [...html.matchAll(/<script src="((?:story|src\/landing)\/[^"]+)"><\/script>\n/g)].filter((m) => !m[1].endsWith('/btn.js'));
    if (tags.length !== 8) throw new Error(`Landing source: expected the film’s 8 scripts, found ${tags.length}.`);
    const first = tags[0].index, last = tags[tags.length - 1];
    if (html.slice(first, last.index + last[0].length) !== tags.map((m) => m[0]).join('')) throw new Error('Landing source: the film’s scripts are not in one run.');
    html = html.slice(0, first) + `<script src="src/js/story-load.js" data-files="${tags.map((m) => m[1]).join(' ')}" data-worker="story/logo-worker.js"${ctx.storyField ? ' data-warm="story/warm-worker.js"' : ''}></script>\n` + html.slice(last.index + last[0].length);
  }
  if (/(?:src|href)="(?:assets|js)\//.test(html.replace(/="assets\/brand\//g, '="brand/'))) throw new Error('Landing source: a runtime path was left unprefixed.');

  /* after the film */
  const skip = c.landing.skip.enabled ? `\n<a class="skip-intro" href="#floor" data-ev="nav"><span>${esc(c.landing.skip.label)}</span><span aria-hidden="true">↓</span></a>` : '';
  const cfg = { waitlist: s.waitlist, analytics: s.analytics.endpoint, path: '' };
  html = once(html, '<div id="track" aria-hidden="true"></div>', `<div id="track" aria-hidden="true"></div>

<div class="after">
${floor(c, ctx)}
${footer(ctx)}
</div>${skip}`, 'the scroll track');
  html = once(html, '<script src="src/landing/js/btn.js"></script>', `<script src="src/landing/js/btn.js"></script>
<script>window.MG_SITE = ${JSON.stringify(cfg).replace(/</g, '\\u003c')};</script>
<script src="src/js/paper.js" defer></script>
<script src="src/js/presence.js" defer></script>
<script src="src/js/site.js" defer></script>
<script src="src/js/story-floor.js" defer></script>`, 'the button script');
  return html;
}

/* How many screens the film runs, read from the story's own script (the sum of its scenes' lengths). */
export function storyScreens(main) {
  const stage = main.match(/const STAGE = \{\s*len: ([\d.]+)/), scenes = main.match(/const SCENES = \[([\s\S]*?)\];/);
  if (!stage || !scenes) throw new Error('Story script: the scenes were not found.');
  const lens = [...scenes[1].matchAll(/len: (STAGE\.len|[\d.]+)/g)].map((m) => (m[1] === 'STAGE.len' ? +stage[1] : +m[1]));
  if (lens.length < 2 || lens.some((n) => !(n > 0))) throw new Error('Story script: the scenes’ lengths could not be read.');
  return lens.reduce((a, b) => a + b, 0);
}

/* js/field.js as the page runs it (story/field.js). Three changes, each for the reader's main thread:
   the program's status is read when the browser says it has finished (KHR_parallel_shader_compile, polled a frame
   at a time) instead of straight after compiling, which held the page for as long as the compile took; the buffer
   is never more than 1.5 pixels to a CSS pixel; and load() waits for the program, then says when the field is ready. */
export function storyField(source) {
  let out = source;
  out = once(out, `      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.error('shader compile failed:\\n' + gl.getShaderInfoLog(s));
        return null;
      }
      return s;`, `      gl.compileShader(s);   /* its status is read with the program's, once the link has finished (finish, below) */
      return s;`, 'the shader compile check');
  /* the compile itself starts when the warm-up has finished (LI.warm, src/js/story-load.js): see start(), below */
  out = once(out, `    const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, LI.FRAG);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs);
    gl.bindAttribLocation(prog, 0, 'a');
`, `    let vs = null, fs = null;
    const prog = gl.createProgram();
    gl.bindAttribLocation(prog, 0, 'a');
`, 'the compile');
  out = once(out, `    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('program link failed:\\n' + gl.getProgramInfoLog(prog));
      return null;
    }
    gl.useProgram(prog);
`, `    /* Asking for COMPILE_STATUS or LINK_STATUS makes the browser finish the work there and then, on the main thread.
       Where it can compile off the thread it says when it is done; until then nothing here waits on it. Without the
       extension the status is read as before, one task after this one. */
    const par = gl.getExtension('KHR_parallel_shader_compile');
    let linked = false;
    const queued = [];
    function finish() {
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error('program link failed:\\n' + gl.getProgramInfoLog(prog) + '\\n' + (gl.getShaderInfoLog(vs) || '') + '\\n' + (gl.getShaderInfoLog(fs) || ''));
        api.failed = true;
        if (api.onfail) api.onfail(new Error('program link failed')); else if (api.onlost) api.onlost();
        return;
      }
      gl.useProgram(prog);
      const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const info = gl.getActiveUniform(prog, i);
        U[info.name.replace(/\\[0\\]$/, '')] = gl.getUniformLocation(prog, info.name);
      }
      linked = true;
      for (const f of queued.splice(0)) f();
    }
    function poll() {
      if (gl.isContextLost()) return;
      if (!par || gl.getProgramParameter(prog, par.COMPLETION_STATUS_KHR)) finish(); else requestAnimationFrame(poll);
    }
    /* Safari compiles on the calling thread whatever is asked of it, and builds the Metal pipeline at the first draw:
       on a first visit that held the page for over five seconds. There the same program is first compiled and drawn
       once in a worker (LI.warm); the system keeps the result, and this compile and the first draw then cost what a
       return visit costs. Elsewhere LI.warm is already settled and this runs at once. */
    function start() {
      if (gl.isContextLost()) return;
      vs = compile(gl.VERTEX_SHADER, VERT); fs = compile(gl.FRAGMENT_SHADER, LI.FRAG);
      gl.attachShader(prog, vs); gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      setTimeout(poll, 0);
    }
`, 'the program link check');
  out = once(out, `    const U = {};
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(prog, i);
      U[info.name.replace(/\\[0\\]$/, '')] = gl.getUniformLocation(prog, info.name);
    }
`, `    const U = {};   /* filled by finish() */
`, 'the uniform table');
  /* the buffer: at most 1.5 px to a CSS px. Where whole device pixels would be more (a 2x screen at k = 1), the
     buffer is 1.5 times the window and the browser scales it up */
  out = once(out, `      const cw = Math.max(2, Math.ceil(dw / B.k)), ch = Math.max(2, Math.ceil(dh / B.k));`,
    `      const lim = D / B.k > 1.5 + 1e-6;
      const cw = lim ? Math.max(2, Math.round(B.cssW * 1.5)) : Math.max(2, Math.ceil(dw / B.k)), ch = lim ? Math.max(2, Math.round(B.cssH * 1.5)) : Math.max(2, Math.ceil(dh / B.k));`, 'the buffer size');
  out = once(out, `      canvas.style.width = B.k > 1 ? (cw * B.k) / D + 'px' : '';
      canvas.style.height = B.k > 1 ? (ch * B.k) / D + 'px' : '';
      canvas.style.imageRendering = B.k > 1 ? 'pixelated' : '';
      api.ratio = D / B.k;`, `      canvas.style.width = B.k > 1 && !lim ? (cw * B.k) / D + 'px' : '';
      canvas.style.height = B.k > 1 && !lim ? (ch * B.k) / D + 'px' : '';
      canvas.style.imageRendering = B.k > 1 && !lim ? 'pixelated' : '';
      api.ratio = lim ? cw / B.cssW : D / B.k;`, 'the buffer ratio');
  out = once(out, `      load(logo, ramps, fix, sprites) {
`, `      load(logo, ramps, fix, sprites) {
        if (!linked) { queued.push(() => api.load(logo, ramps, fix, sprites)); return; }
`, 'the texture load');
  out = once(out, `        api.ready = true;
      },`, `        api.ready = true;
        if (api.onready) api.onready();
      },`, 'the ready flag');
  out = once(out, `    return api;
  };
})();`, `    Promise.resolve(LI.warm).then(start, start);
    return api;
  };
})();`, 'the wrapper’s end');
  return out;
}

/* The warm-up (story/warm-worker.js): the film's program, compiled, linked and drawn once on a small canvas in a
   worker, so the system's shader cache holds it before the page compiles it. Its vertex shader is read from
   js/field.js; its fragment shader is js/frag.js itself. */
export function storyWarm(fieldSource) {
  const vert = fieldSource.match(/const VERT = `([\s\S]*?)`;/);
  if (!vert) throw new Error('Story script: the vertex shader was not found.');
  return `/* Generated. Compiles and draws the film's program once, off the page's thread (see story/field.js, start). */
self.window = self;
importScripts('../src/landing/js/frag.js');
self.onmessage = function (e) {
  var t0 = Date.now();
  try {
    /* build/perf.html's first-visit test passes a number: the same invisible constant it adds on the page, so that
       neither compile can be answered from a cache */
    var frag = e.data ? self.LI.FRAG.replace(/O = vec4\\(col, 1\\.0\\);\\s*\\}\\s*$/, 'O = vec4(col + vec3(' + e.data + '), 1.0);\\n}\\n') : self.LI.FRAG;
    var gl = new OffscreenCanvas(64, 64).getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2 in a worker');
    var sh = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    var prog = gl.createProgram();
    gl.bindAttribLocation(prog, 0, 'a');
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, ${JSON.stringify(vert[1])}));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link failed');
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, 64, 64);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));   /* waits until the draw has really been made */
    self.postMessage({ ok: true, ms: Date.now() - t0 });
  } catch (e) { self.postMessage({ ok: false, error: String(e), ms: Date.now() - t0 }); }
};
`;
}

/* The mark's three distance fields take about half a second to work out. A worker does it where one can
   (story/logo-worker.js); src/js/story-load.js falls back to the page's own thread where it cannot. */
export function storyWorker(markPath) {
  return `/* Generated. Works out the mark's fields (src/landing/js/sdf.js, LI.buildLogo) off the page's thread. */
self.window = self;
self.document = { createElement: function () { return new OffscreenCanvas(1, 1); } };
importScripts(${JSON.stringify(markPath)}, '../src/landing/js/sdf.js');
self.onmessage = function () {
  try {
    var L = self.LI.buildLogo(), bufs = [];
    [L.tex, L.ftex, L.ntex].forEach(function (a) { if (a && a.buffer && bufs.indexOf(a.buffer) < 0) bufs.push(a.buffer); });
    self.postMessage(L, bufs);
  } catch (e) { self.postMessage({ error: String(e) }); }
};
`;
}

/* js/main.js, with the four counts set from the registry and the film told where the Floor begins. */
export function storyScript(source, c, ctx) {
  const figs = c.landing.stats.figures;
  const q = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const vals = figs.map((x) => { const f = figure(ctx, x.key); if (typeof f.value !== 'number') throw new Error(`Figure "${x.key}" has no numeric value for the chart.`); return f.value.toFixed(1); });
  const stats = `const STATS = {
    slots: [1, 3, 5, 7],
    vals: [${vals.join(', ')}],
    top: [${figs.map((x) => q(x.top)).join(', ')}],
    sub: [${figs.map((x) => q(x.sub)).join(', ')}],
    short: [${figs.map((x) => q(x.short)).join(', ')}],
    /* what each count measures: answers (question-answering accuracy) or recall (retrieval); recall prints in its own ink */
    kind: [${figs.map((x) => q(x.kind)).join(', ')}],
    link: { href: ${q(href(c.landing.stats.link.href, { ...ctx, root: '' }))}, text: ${q(c.landing.stats.link.text)} },
  };`;
  const a = source.indexOf('  const STATS = {'), b = source.indexOf('  };\n', a);
  if (a < 0 || b < 0) throw new Error('Story script: STATS was not found.');
  let out = source.slice(0, a) + '  ' + stats + '\n' + source.slice(b + '  };\n'.length);
  out = once(out, `    if (id === 'hero') id = '';\n`, `    if (id === 'hero') id = '';\n    /* past the film the address is the Floor's */\n    if (scrollY > (TOTAL + 0.5) * SH) { if (!/^#(floor|floor-form|how-it-works|q-)/.test(location.hash)) setHash('floor', true); return; }\n`, 'the address writer');
  out = once(out, `pg = h === 'join' ? { at: TOTAL } : pageOf[h];`, `pg = /^(floor|how-it-works|q-)/.test(h) ? { at: TOTAL } : pageOf[h];   /* the Floor's addresses open on the last frame */`, 'the arrival address');
  /* built late, under a reader already at the Floor (src/js/story-load.js): take the place they are at, and no opening */
  out = once(out, `    if (pg) { scrollTo(0, pg.at * SH); s = sR = prevS = lastT = pg.at; }`, `    if (LI.late) { s = sR = prevS = lastT = clamp(scrollY / SH, 0, TOTAL); intro = printT = 1; }
    else if (pg) { scrollTo(0, pg.at * SH); s = sR = prevS = lastT = pg.at; }`, 'the arrival place');
  /* the loop rests while the Floor covers the film or the tab is hidden */
  out = once(out, `  function frame(now) {
    if (mode === 'static') return;
    requestAnimationFrame(frame);`, `  /* The film is drawn full-screen behind everything. Once the Floor has covered it, or the tab is hidden, a frame
     drawn is a frame nobody sees: the loop stops there and starts again on the way back. */
  const afterEl = document.querySelector('.after');
  let resting = false;
  const covered = () => document.hidden || (!!afterEl && afterEl.getBoundingClientRect().top <= 0);
  function wake() { if (mode === 'static' || !resting || covered()) return; resting = false; last = performance.now(); requestAnimationFrame(frame); }
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', wake);
  document.addEventListener('visibilitychange', wake);
  function frame(now) {
    if (mode === 'static') return;
    if (covered()) { resting = true; return; }
    requestAnimationFrame(frame);`, 'the frame loop');
  out = once(out, `  function render(P) {
    if (!field || !field.ready) return;`, `  function render(P) {
    if (!field || !field.ready) return;
    if (afterEl && afterEl.getBoundingClientRect().top <= 0) return;   /* covered by the Floor */`, 'the draw');
  /* the mark's fields off the thread, and ready when the program has linked */
  out = once(out, `    setTimeout(() => {
      try {
        const t0 = performance.now();
        const logo = LI.buildLogo();
        const cs = logo.eyeR / 0.6;
        field.load(logo, LI.buildRamps(), [logo.eyeC[0] / (1 - cs), logo.eyeC[1] / (1 - cs), cs], LI.buildSprites());
        LI.logo = { eyeC: logo.eyeC, eyeR: logo.eyeR, cs, ms: Math.round(performance.now() - t0) };
        setDigits();
      } catch (err) {
        console.error('field build failed', err);
        enterStatic();
      }
      ready = true;
      drawn = -1;
      document.body.classList.add('ready');
    }, 60);`, `    setTimeout(() => {
      const t0 = performance.now();
      let told = false;
      /* where the hero's still has been standing in for a slow start (LI.held, story-load.js), the film comes in as
         it stands there, without the opening it would otherwise grow from (the picture and the headline's print) */
      const done = () => { if (told) return; told = true; if (LI.held) intro = printT = 1; ready = true; drawn = -1; document.body.classList.add('ready'); };
      const fail = (err) => { console.error('field build failed', err); if (mode !== 'static') enterStatic(); done(); };
      field.onfail = fail;
      if (field.failed) { fail(new Error('program link failed')); return; }
      const use = (logo) => {
        const cs = logo.eyeR / 0.6;
        let up = false;
        /* the field is ready once its program has linked (story/field.js): the digits, the headline masks and the
           boards' faces are set then, as they are when the faces load */
        field.onready = () => { if (up) return; up = true; setDigits(); for (const q of plateOf) q.mask = null; plateUp = null; BOARD.cv = null; BOARD.up = false; done(); };
        field.load(logo, LI.buildRamps(), [logo.eyeC[0] / (1 - cs), logo.eyeC[1] / (1 - cs), cs], LI.buildSprites());
        LI.logo = { eyeC: logo.eyeC, eyeR: logo.eyeR, cs, ms: Math.round(performance.now() - t0) };
        if (field.ready) field.onready();
      };
      /* the mark's fields: in a worker where there is one (src/js/story-load.js), on this thread where there is not */
      (LI.logoOffThread ? LI.logoOffThread() : Promise.reject(new Error('no worker'))).catch(() => LI.buildLogo()).then(use).catch(fail);
    }, 60);`, 'the field build');
  return out;
}
