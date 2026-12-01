/* The story's mark, taken from Antares' isotype file. The story draws its character, the small mark at its top left
   and the mark among the discs from one set of outlines: the silhouette, the black of the head, each eye and the
   mouth. Here those outlines are read out of the isotype SVG as they are (no point is moved) and written in the
   form the story's scripts expect. Pure: (SVG text) → the text of a script that sets window.MG_LOGO. */

const pointsOf = (sub) => [...sub.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]);
const boxOf = (pts) => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
const areaOf = (pts) => Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);

/* The white keyline around the head: Antares draws it as a 44-unit stroke on the silhouette, half of it outside.
   The story fills shapes and cannot stroke, so the outline is moved outward by that half along its own normals. */
function outset(pts, by) {
  const n = pts.length, sign = pts.reduce((a, p, i) => { const q = pts[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const n1 = [p[1] - a[1], a[0] - p[0]], n2 = [b[1] - p[1], p[0] - b[0]];
    const l1 = Math.hypot(...n1) || 1, l2 = Math.hypot(...n2) || 1;
    let nx = n1[0] / l1 + n2[0] / l2, ny = n1[1] / l1 + n2[1] / l2;
    const l = Math.hypot(nx, ny) || 1, cos = Math.max(0.5, l / 2);   /* a miter, held so a sharp corner cannot spike */
    nx /= l; ny /= l;
    return [p[0] + sign * nx * by / cos, p[1] + sign * ny * by / cos];
  });
}

export function storyMark(svg) {
  const d = (id) => { const m = svg.match(new RegExp(`<path id="${id}"[^>]*\\sd="([^"]+)"`)); if (!m) throw new Error(`Isotype: the path "${id}" was not found.`); return m[1]; };
  const stroke = +(svg.match(/stroke-width="([\d.]+)"/) || [0, 44])[1];
  const sil = pointsOf(d('sil'));
  const subs = d('ic').match(/M[^M]*/g).map(pointsOf).filter((p) => p.length > 2);
  if (subs.length < 5) throw new Error('Isotype: its parts could not be told apart.');
  const head = boxOf(sil), W = head[2] - head[0], H = head[3] - head[1], midX = (head[0] + head[2]) / 2;
  /* by place and size: the eyes are the two large shapes in the middle band of the face, one each side; the mouth
     is the small shape under them; everything else is the black of the head and the white cut out of it */
  const mid = (p) => { const b = boxOf(p); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
  const inFace = subs.filter((p) => { const [, y] = mid(p), a = areaOf(p); return y > head[1] + 0.42 * H && a < 0.1 * W * H; });
  const eyes = inFace.filter((p) => areaOf(p) > 0.02 * W * H).sort((a, b) => mid(a)[0] - mid(b)[0]);
  const mouth = inFace.filter((p) => areaOf(p) <= 0.02 * W * H && mid(p)[1] > head[1] + 0.6 * H);
  if (eyes.length !== 2 || mouth.length !== 1 || !(mid(eyes[0])[0] < midX && mid(eyes[1])[0] > midX)) throw new Error('Isotype: two eyes and a mouth were expected.');
  const ink = subs.filter((p) => !eyes.includes(p) && !mouth.includes(p));

  const pad = stroke / 2, outline = outset(sil, pad);
  const w = Math.round(W + stroke), h = Math.round(H + stroke);
  /* into the story's own units: tenths of a pixel, measured up from the foot of the mark's box */
  const path = (pts) => 'M' + pts.map(([x, y]) => `${Math.round((x - head[0] + pad) * 10)} ${Math.round((h - (y - head[1] + pad)) * 10)}`).join(' L') + ' Z';
  const mark = { w, h, sil: path(outline), ink: ink.map(path).join(' '), eyeL: path(eyes[0]), eyeR: path(eyes[1]), mouth: path(mouth[0]) };
  return `window.MG_LOGO=${JSON.stringify(mark)};\n`;
}
