/* Shared helpers for the renderers. Pure functions: data in, HTML string out, no DOM access. */

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/* Resolve a link target against the page's path to the site root. Internal targets are site-relative
   ("research/", "#floor"); "login" is the beta app; anything with a scheme passes through. */
export function href(target, ctx) {
  if (!target) return '#';
  if (target === 'login') return ctx.settings.login_href;
  if (/^(https?:|mailto:)/.test(target)) return target;
  if (target.startsWith('#')) return ctx.isLanding ? target : (ctx.root || './') + target;
  return (ctx.root || '') + target || './';
}

export function figure(ctx, key) {
  const f = ctx.figures[key];
  if (!f) throw new Error(`Figure "${key}" is not in the registry.`);
  if (f.status !== 'verified') throw new Error(`Figure "${key}" is ${f.status}; only verified figures can render.`);
  ctx.used?.add(key);
  return f;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function longDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}
export const monthYear = (iso) => { const [y, m] = iso.slice(0, 7).split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };

export function bytes(n) {
  if (n == null) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

/* The citation shown with a figure: where it came from, who confirmed it, and what is still to follow. */
export function citation(f) {
  const parts = [`${f.source}, ${f.locator}.`];
  if (f.verified_at) parts.push(`Confirmed ${longDate(f.verified_at)}${f.verified_by ? ` by ${f.verified_by}` : ''}.`);
  if (f.details_pending && f.details_pending.length) parts.push('Methods detail to follow.');
  return parts.join(' ');
}

/* A figure in running text or in a metric: its display string, with the citation on hover and focus. */
/* A page that keeps endnotes (ctx.notes, a list) cites each source once: note() files the figure under its source
   and answers that source's number. */
export function note(ctx, key) {
  const f = figure(ctx, key);
  let i = ctx.notes.findIndex((n) => n.source === f.source);
  if (i < 0) i = ctx.notes.push({ source: f.source, loc: [], at: '', pending: false }) - 1;
  const n = ctx.notes[i];
  for (const l of String(f.locator || '').split(/;\s*/)) if (l && !n.loc.includes(l)) n.loc.push(l);
  if ((f.verified_at || '') > n.at) n.at = f.verified_at;
  if (f.details_pending && f.details_pending.length) n.pending = true;
  return i + 1;
}
export const noteText = (n) => `${n.source}, ${n.loc.join('; ')}.${n.at ? ` Confirmed ${longDate(n.at)}.` : ''}${n.pending ? ' Methods detail to follow.' : ''}`;

export function figureRef(ctx, key) {
  const f = figure(ctx, key);
  if (ctx.notes) { note(ctx, key); return `<span class="tnum" data-figure="${esc(key)}">${esc(f.display)}</span>`; }
  return `<span class="fig" tabindex="0" data-figure="${esc(key)}">${esc(f.display)}<span class="fig-cite" role="note">${esc(citation(f))}</span></span>`;
}

/* Inline marks: **bold**, *italic*, `code`, [text](target) and {{figure.key}}. Everything else is escaped. */
export function inline(text, ctx) {
  let s = esc(text);
  s = s.replace(/\{\{([a-z0-9_.]+)\}\}/g, (_, k) => figureRef(ctx, k));
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, h) => `<a href="${href(h.replace(/&amp;/g, '&'), ctx)}">${t}</a>`);
  return s;
}

export const ARROW = '<svg class="arr" viewBox="0 0 16 12" aria-hidden="true" focusable="false"><path d="M1 6h13M9.5 1.5 14 6l-4.5 4.5"/></svg>';

/* The marks. The wordmark and lockups in staging-r/ carry a registered mark inside the artwork and are for staging
   only; the launch check fails while any public page points at that folder. */
/* Until Antares' ™ wordmark and lockups arrive, no page carries ® (Julia, 2026-12-01): headers, footers and the
   Workroom show the isotype alone, and the story's last frame keeps its own lettering. When the ™ files replace the
   ones in staging-r/, point the paths below at them and set this to false. */
export const MARK_ONLY = true;
/* The top bar is the exception (Julia, 2026-12-01): it carries the mark and the lettering together, from Antares'
   horizontal lockup with the viewBox narrowed so the ® falls outside it (the .nomark files). */
export const BAR_LOCKUP = true;

export const BRAND = {
  lockup: 'assets/brand/staging-r/mindgut-lockup-horizontal-positive.svg',
  lockupOnBlack: 'assets/brand/staging-r/mindgut-lockup-horizontal-on-black.svg',
  wordmarkWhite: 'assets/brand/staging-r/mindgut-wordmark-white.svg',
  lockupNomark: 'assets/brand/mindgut-lockup-positive.nomark.svg',
  lockupNomarkOnBlack: 'assets/brand/mindgut-lockup-on-black.nomark.svg',
  lockupNomarkRatio: 10128 / 1962,
  isotype: 'assets/brand/mindgut-isotype-positive.svg',
  isotypeOnBlack: 'assets/brand/mindgut-isotype-on-black.svg',
  lockupRatio: 10423 / 1962,
  wordmarkRatio: 8122 / 1679,
  isotypeRatio: 1094 / 1060,
};
