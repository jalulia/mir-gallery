/* One fragment pass draws every world on the page.
   The rule throughout: a distance (to an edge, to a light, into a stroke)
   goes through a color ramp, and one grain field is read into the ramp. */
(function () {
  const LI = (window.LI = window.LI || {});

  /* the sky's clouds, each from its own seed: billows piled toward one or two crowns (a heap, a bank or a twin), a low
     body that ties them, and a base of uneven scallops in front, fitted to the cloud's square (x -1..1, y -.56..56).
     Each lobe is an ellipse whose outline is itself a ring of scallops (its own count, phase and depth), so every
     billow is made of smaller billows. Laid down once, here; the shader reads them as constants (CLA: x, y, rx, ry;
     CLR: the scallops' depth, phase and count). No two clouds share a seed, none is mirrored. */
  function cloudLobes(seed, NL) {
    let a = (seed * 2654435761) >>> 0;
    const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const R = (lo, hi) => lo + (hi - lo) * rnd();
    const kind = Math.floor(rnd() * 3);
    const crowns = kind === 2 ? [R(-0.55, -0.15), R(0.15, 0.55)] : [R(-0.4, 0.4)];
    const tall = kind === 1 ? R(0.10, 0.20) : R(0.28, 0.46);
    const half = kind === 1 ? R(0.85, 0.95) : R(0.62, 0.80);
    const nb = kind === 1 ? 5 : 3 + Math.floor(rnd() * 2);
    const nt = NL - nb - 1, yb = -0.30;
    const crownAt = (x) => Math.max(...crowns.map((c, i) => (i ? 0.8 : 1) * Math.exp(-Math.pow((x - c) / (kind === 1 ? 0.9 : 0.45), 2))));
    const L = [];
    for (let k = 0; k < nt; k++) {
      const x = k < crowns.length ? crowns[k] + R(-0.06, 0.06) : R(-half + 0.15, half - 0.15);
      const f = crownAt(x);
      const r = (kind === 1 ? R(0.16, 0.22) : R(0.17, 0.24)) + (kind === 1 ? 0.05 : 0.16) * f;
      L.push([x, yb + 0.10 + tall * f - r * 0.45 + R(-0.035, 0.035), r * R(1.0, 1.3), r * R(0.85, 1.0), R(0.07, 0.12), R(0, 6.283), 7 + Math.floor(rnd() * 6)]);
    }
    L.sort((p, q) => crownAt(q[0]) - crownAt(p[0]));           /* billows away from a crown stand in front of it */
    L.push([R(-0.1, 0.1), yb + 0.09, half * R(0.85, 0.95), R(0.13, 0.17), 0, 0, 2]);
    for (let k = 0; k < nb; k++) {
      const t = (k + 0.5 + R(-0.18, 0.18)) / nb, x = (-1 + 2 * t) * (half - 0.08), r = R(0.13, 0.21);
      L.push([x, yb + r * R(0.45, 0.7), r * R(1.15, 1.5), r * R(0.75, 0.92), R(0.04, 0.08), R(0, 6.283), 5 + Math.floor(rnd() * 4)]);
    }
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const l of L) { x0 = Math.min(x0, l[0] - l[2] * 1.12); x1 = Math.max(x1, l[0] + l[2] * 1.12); y0 = Math.min(y0, l[1] - l[3] * 1.12); y1 = Math.max(y1, l[1] + l[3] * 1.12); }
    const sc = Math.min(1.9 / (x1 - x0), 1.04 / (y1 - y0), 1.15), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return L.map((l) => [(l[0] - cx) * sc, (l[1] - cy) * sc, l[2] * sc, l[3] * sc, l[4], l[5], l[6]]);
  }
  const NCL = 17, NLB = 10, f4 = (v) => v.toFixed(4);
  const LOBES = [];
  for (let i = 0; i < NCL; i++) LOBES.push(...cloudLobes(i * 7 + 3, NLB));
  const CLA_SRC = LOBES.map((l) => `vec4(${f4(l[0])}, ${f4(l[1])}, ${f4(l[2])}, ${f4(l[3])})`).join(', ');
  const CLR_SRC = LOBES.map((l) => `vec4(${f4(l[4])}, ${f4(l[5])}, ${f4(l[6] * 0.5)}, 0.0)`).join(', ');

  /* the beads of dew: the first ones hover along the road, a little over it and to either side; past the road's far
     end they keep on round the line into the sun, as they were round the coil. The road's middle line here is the
     shader's roadAt (variant 0), worked out once. */
  const ssJ = (e0, e1, x) => { const u = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1); return u * u * (3 - 2 * u); };
  const roadJ = (z) => {
    const t = z - 5.0, ph = 2.4 * t - 0.055 * t * t - 0.6, E = ssJ(13.5, 10.6, z);
    const ta = Math.min(Math.max((5.6 - z) / 2.4, 0), 1);
    return [E * (0.22 + 0.05 * t) * Math.sin(ph), -0.36 + 0.29 * ssJ(4.5, 13.2, z) + 0.06 * Math.sin(1.3 * z + 0.3) * E - 0.30 * ta * ta * (3 - 2 * ta)];
  };
  const hJ = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const BDP_SRC = Array.from({ length: 64 }, (_, i) => {
    const z = 5.0 + i * 0.21, an = i * 2.39996, rr = 0.20 + (i % 7) * 0.058;
    const ax = [0.10 + Math.cos(an) * rr, -0.105 + Math.sin(an) * 0.65 * rr];
    const c = roadJ(z), on = [c[0] + (hJ(i, 1) * 2 - 1) * 0.15, c[1] + 0.035 + 0.11 * hJ(i, 2)];
    const k = ssJ(12.2, 13.8, z);
    return `vec2(${f4(on[0] + (ax[0] - on[0]) * k)}, ${f4(on[1] + (ax[1] - on[1]) * k)})`;
  }).join(', ');

  LI.FRAG = `#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 O;

uniform vec2 uR;
uniform float uT;
uniform vec2 uM;
uniform float uDpr;
uniform float uUnit;
uniform vec2 uH;
uniform int uScene;
uniform float uP;
uniform int uScene2;
uniform float uP2;
uniform float uMix;
uniform float uIntro;
uniform float uFront;    /* how far the first disc's light has reached, in u from its center; 99 once it has filled the night */
uniform sampler2D uLogo;
uniform sampler2D uFar;
uniform sampler2D uRamp;
uniform vec3 uOrb[7];
uniform float uPortal;
uniform float uCam;
uniform float uZoom;
uniform vec3 uFix;
uniform vec2 uEyeC;
uniform float uEyeY;
uniform sampler2D uSpr;
uniform float uVortex;
uniform float uBars[9];
uniform float uPct[9];   /* what each bar counts, as a share of the axis; 0 for a slot the page leaves empty */
uniform float uFore;     /* 1 where the ninth bar is a forecast drawn in outline, 0 where it is a bar like the rest */
uniform float uShake;
uniform float uHot;
uniform float uStar;
uniform float uVel;      /* the scene's progress a second, signed: how fast the reader is going through it */
const float uDbg = 0.0;  /* the coil's two capture switches in sSky stay off */
uniform float uE;        /* the end's progress: 0 at the second sky's last line, 1 on the last frame; below 0 before it */
uniform float uFG;       /* how much of each of the end's flares shows: 1 at reading speed, 0 when the scroll is fast */
uniform float uTE;       /* the end's clock: it runs down to a stop on the last frame */
uniform vec2 uEyeC2;     /* the right eye's deepest point, as uEyeC is the left's */
uniform float uRM;       /* 1 under reduced motion: the end's steps are stills, with no speed drawn into them */
uniform sampler2D uBlue;  /* 64 x 64 blue-noise thresholds */
uniform sampler2D uPlateM; /* the headline that is up, drawn as a soft mask of its own letters */
uniform vec4 uPlateR;     /* where that mask lies on the screen, device px (x0, y0, x1, y1), y up */
uniform float uPlateA;    /* its strength: the headline's opacity, 0 when none is up */
uniform vec4 uLineR;      /* the sky's chrome line that is up: its box on the screen, device px (x0, y0, x1, y1), y up */
uniform float uLineA;     /* its opacity, 0 when none is up */
uniform sampler2D uNear;  /* the mark's four fields again, eight times finer, over one eighth of the span around uFix */
uniform sampler2D uDig;   /* the digits 1 to 9 set in JetBrains Mono, one to a square, in a row */
uniform float uKind[9];   /* 1 where a bar counts retrieval (context recall) rather than answers */
uniform float uLand[9];   /* seconds since each bar landed; large when it has stood a while */
uniform float uChartH;    /* VIII's chart: the height of its 100 % guide over its foot, in u (main.js, layStats) */
uniform sampler2D uBoard; /* IV's two board faces, one over the other, printed by main.js */
uniform vec4 uBoardK;     /* (first face's height over its width, the second's, where the second starts down the atlas; 1 once printed, 2 where the two structures swap faces) */
uniform vec4 uBd[2];      /* each board at the headline's beat: (middle of its face, foot of its face, face width, distance); main.js layBoards */
uniform vec4 uBdS;        /* (1 where the first stands on two braced legs, the same for the second; each pole's place under its face, in face widths) */

const float HD = 0.586;
const float HF = 2.0;
const float ROWS = 24.0;
const float ZN = 11.0;
const vec3 INK = vec3(0.043, 0.039, 0.071);
const float PI = 3.14159265;
float PXU;   /* one CSS px in the page's units u */
float PXM;   /* pixel.module: one CSS px drawn as a whole number of buffer px */
float PXS;   /* one CSS px of a screen's pitch, in u: on a screen smaller than the reference (U = 775 CSS px) the screen
                steps down by octaves (pitch.screen's 2.5, 5, 10), so a shape keeps enough dots to read; never up */
const float GK = 1.07;   /* focal length times eye height, for the ground of the clearing */
const float H0 = 0.03;   /* its horizon */
const float PCT[9] = float[9](0.12, 0.28, 0.42, 0.52, 0.67, 0.75, 0.81, 0.88, 1.0);
const vec3 INKG = vec3(0.10, 0.17, 0.14);
const vec3 INKD = vec3(0.045, 0.075, 0.070);
const vec3 VIOLET = vec3(0.42, 0.24, 0.96);
const vec3 COAST = vec3(0.306, 0.533, 0.761);
const vec3 SEA1 = vec3(0.247, 0.494, 0.761);
/* the one sky blue, overhead and at the horizon: the cove's and the sky scene's, and the park's too (Julia, 30 Nov
   22:13: "have the sky blue match the first one") */
const vec3 SKY_T = vec3(0.27, 0.51, 0.88), SKY_H = vec3(0.37, 0.61, 0.93);
/* the light clouds that were peach, now a very light lavender, stippled in a soft violet (Julia, 30 Nov 22:13) */
const vec3 LAV_B = vec3(0.906, 0.878, 0.965), LAV_D = vec3(0.647, 0.584, 0.859);
const vec3 EMER = vec3(0.047, 0.522, 0.322);
const vec3 BUTTER = vec3(0.933, 0.941, 0.490);
const vec3 PAPER = vec3(0.980, 0.980, 0.969);   /* the page's white, #FAFAF7: II's sheet */

/* the clock that bodies move by: the page's, or the end's, which comes to a stop on the last frame */
float gT = 0.0;

mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a*vn(p); p = p*2.03 + 17.0; a *= 0.5; } return s; }
vec3 ramp(float t, float row){ return texture(uRamp, vec2(clamp(t, 0.0, 1.0)*(255.0/256.0) + 0.5/256.0, (row + 0.5)/ROWS)).rgb; }
/* coverage of the inside of a signed distance d, where px is one buffer pixel in d's units. One edge for every shape
   on the page: a linear ramp edge.mask (1.2 device px) wide, centered on the outline */
const float EDGE = 1.2;
float cov(float d, float px){ return clamp(0.5 - d/(EDGE*px), 0.0, 1.0); }

/* ---------- the mark, as fields ---------- */
vec2 uvD(vec2 q){ return vec2(q.x, -q.y)/(2.0*HD) + 0.5; }
vec2 uvF(vec2 q){ return vec2(q.x, -q.y)/(2.0*HF) + 0.5; }
vec4 logoT(vec2 q){ return texture(uLogo, uvD(q)); }
/* depth into ink, positive inside: helmet, eyes or mouth */
float inkD(vec4 t){ return -min(t.g, min(t.b, t.a)); }
/* the mark closes its eyes for a tenth of a second, now and then */
float gBlink = 1.0;      /* the end holds the eyes open once its clock stops */
float blinkT(){ float b = mod(gT + 1.5, 5.7); return gBlink*smoothstep(0.0, 0.07, b)*(1.0 - smoothstep(0.10, 0.22, b)); }
/* distance to the outline, valid at any range */
float sdSil(vec2 q){
  float a = max(abs(q.x), abs(q.y));
  float d = texture(uLogo, uvD(q)).r;
  float dF = texture(uFar, uvF(q)).r;
  d = mix(d, dF, smoothstep(HD*0.78, HD*0.97, a));
  d = mix(d, length(q) - 0.5, smoothstep(HF*0.78, HF*0.97, a));
  return d;
}
vec4 mark(vec2 q, float w, vec3 paper, vec3 ink, float blink){
  vec4 t = logoT(q);
  float eyes = t.b;
  if (blink > 0.001){
    /* the eyes squashed toward their middle line by k: across, the field keeps its scale; up and down it shrinks by k.
       The distance is the field over its gradient in the squashed frame (two more reads, only while the eyes close),
       so the closing eye keeps a 1.2 device px edge at its sides as on its lids */
    float k = mix(1.0, 0.06, blink), e = 0.002;
    vec2 qs = vec2(q.x, uEyeY + (q.y - uEyeY)/k);
    float d = logoT(qs).b;
    vec2 g = vec2(logoT(qs + vec2(e, 0.0)).b - d, logoT(qs + vec2(0.0, e)).b - d)/e;
    eyes = d/max(length(vec2(g.x, g.y/k)), 1e-3);
  }
  float c = max(max(cov(t.g, w), cov(eyes, w)), cov(t.a, w));
  return vec4(mix(paper, ink, c), cov(t.r, w));
}

/* ---------- a cut disc: rim color to core, pooled, crossed by arcs ---------- */
vec4 orb(vec2 p, vec2 c, float r, float row, float seed, float gr, float w0){
  vec2 q = (p - c)/r;
  float d = length(q);
  float a = cov(d - 1.0, w0/r);
  if (a <= 0.0) return vec4(0.0);
  float inv = 1.0;
  for (int i = 0; i < 3; i++){
    float fi = float(i);
    float an = seed*7.3 + fi*2.1 + gT*(0.07 + 0.02*fi);
    vec2 pc = (0.40 + 0.12*sin(seed*3.1 + fi*1.9))*vec2(cos(an), sin(an*0.83 + fi));
    float t = clamp(1.0 - length(q - pc)/(0.60 + 0.13*fi) + gr*0.06, 0.0, 1.0);
    inv *= pow(1.0 - t, 1.5);
  }
  float tb = clamp(1.0 - length(q - 0.22*vec2(cos(seed*1.3), sin(seed*1.3)))/0.95 + gr*0.06, 0.0, 1.0);
  inv *= pow(1.0 - tb, 1.5);
  float m = 1.0 - inv;
  m *= smoothstep(0.0, 0.40, 1.0 - d + gr*0.03);
  for (int i = 0; i < 2; i++){
    float fi = float(i);
    float an = seed*2.3 + fi*2.6 + gT*0.045;
    float ar = 0.95 + 0.3*fi;
    vec2 ac = (ar + 0.12 + 0.2*sin(seed + fi))*vec2(cos(an), sin(an));
    float ad = length(q - ac) - ar;
    float cut = ad > 0.0 ? smoothstep(0.0, 0.11, ad + gr*0.012) : smoothstep(0.0, 0.34, -ad + gr*0.02);
    m *= cut;
  }
  return vec4(ramp(m, row), a);
}

/* ---------- a digit set in type ----------
   The digits 1 to 9 are set in JetBrains Mono once (main.js) into a row of squares; f is the place in the
   cell, 0 to 1. The figure stands 0.56 of the cell tall, centered. */
float digit(int n, vec2 f){
  vec2 u = (f - 0.5)/0.80 + 0.5;
  if (n < 1 || n > 9 || u.x < 0.0 || u.x >= 1.0 || u.y < 0.0 || u.y >= 1.0) return 0.0;
  return texture(uDig, vec2((float(n - 1) + u.x)/9.0, 1.0 - u.y)).a;
}

/* ---------- a sheet of lime stock ---------- */
/* the page's paper white (#FAFAF7) and its lime (#B6E654). The stock is one flat ink: a screen piece has no
   paper tooth of its own (ST-11 sets none); the paper world's grain is its own last pass (scene()). */
const vec3 PAPERW = vec3(0.980, 0.980, 0.969);
const vec3 LIMEST = vec3(0.714, 0.902, 0.330);
vec3 paperBase(vec2 p, float gr){ return LIMEST; }

/* the share of a device pixel centered t px past a cell's edge that a rule lw px wide, laid on the far side of
   that edge, covers; t2 is the same pixel measured from the next edge */
float ruleCov(float t, float t2, float lw){
  return max(clamp(min(t + 0.5, lw) - max(t - 0.5, 0.0), 0.0, 1.0), clamp(min(t2 + 0.5, lw) - max(t2 - 0.5, 0.0), 0.0, 1.0));
}
/* VI's near rest: where the sheet opens, its focus (the mark's point at the screen's center) and scale S (mark units
   to the screen's u), with a cell a whole number of device pixels and its edges on pixel edges */
vec3 paperRest(float w0){
  float N = 46.0;
  vec2 focus = uEyeC + vec2(0.07, 0.10);
  float S2 = max(1.0, floor(5.2/N/w0 + 0.5))*N*w0;
  vec2 o = floor(0.5*uR - focus*S2/w0 + 0.5);
  return vec3((0.5*uR - o)*w0/S2, S2);
}
/* the sheet's cells (ST-11) over the mark: q is this point in the mark's units, S the mark's scale on the screen, c0
   the mark's point at the screen's center, zt how far the sheet has drawn back. Laid over col; with inside, only
   the cells of the mark itself and their rules */
vec3 sheetCells(vec3 col, vec2 q, float S, vec2 c0, float zt, float w0, bool inside){
  float N = 46.0;
  vec2 cq = q*N;
  vec2 f = fract(cq);
  vec2 cc = (floor(cq) + 0.5)/N;
  float cellPx = S/N/w0, cellCss = cellPx/uDpr;   /* a cell in buffer px and in CSS px */
  float inT = step(max(abs(cc.x), abs(cc.y)), HD*0.98);
  vec4 tx = logoT(cc);
  float sil = mix(-1.0, -tx.r, inT);
  float di = inkD(tx);
  if (sil > 0.0){
    vec3 cellc;
    if (di > 0.0){
      /* the pointer is the light: each inked cell takes the number of the light that reaches it, and the number
         names its ink (the key on the card); one ink to a cell */
      vec2 lp = c0 + uM/S + 0.12*vec2(cos(uT*0.25), sin(uT*0.31));
      float lightT = exp(-length(cc - lp)*mix(5.0, 2.6, zt));
      float fld = clamp(lightT*(0.35 + 0.65*smoothstep(0.0, 0.05, di)) + 0.06*sin(cc.x*9.0 + cc.y*7.0 + uT*0.4), 0.0, 1.0);
      float lvl = floor(1.0 + fld*8.999);
      cellc = ramp((lvl - 1.0)/8.0, 18.0);
      vec3 dc = dot(cellc, vec3(0.2126, 0.7152, 0.0722)) > 0.40 ? INK : PAPERW;
      cellc = mix(cellc, dc, digit(int(lvl), f)*smoothstep(7.0, 9.0, cellCss));
    } else {
      cellc = -tx.r < 0.03 ? vec3(0.965, 0.94, 0.13) : PAPERW;
    }
    col = cellc;
  } else if (inside) return col;
  /* ST-11's grid: one rule, #0A0A0B at 75 %, a CSS px wide on the near sheet and a device px on the far one,
     laid on whole pixels at the rests. Where a cell is smaller than ST-11's own (25.6 rule widths) the rule
     lightens in step, so the sheet carries the same ink in its rules at every size */
  float lw = clamp(floor(cellPx/24.0), 1.0, uDpr);
  float gx = ruleCov(f.x*cellPx, (f.x - 1.0)*cellPx, lw), gy = ruleCov(f.y*cellPx, (f.y - 1.0)*cellPx, lw);
  float gline = max(gx, gy)*smoothstep(2.5, 4.5, cellCss)*0.75*min(1.0, cellPx/(25.6*lw));
  return mix(col, vec3(0.039, 0.039, 0.043), gline);
}
/* ---------- IV. the mark inside its own eye, without end ---------- */
/* each level's face: the mark's own white first (the head in the park we fly into), then pink, yellow, mint */
vec3 levelPaper(float L){
  float m = mod(L, 4.0);
  return m < 0.5 ? PAPERW : (m < 1.5 ? vec3(1.0, 0.44, 0.71) : (m < 2.5 ? vec3(1.0, 0.82, 0.18) : vec3(0.60, 0.93, 0.80)));
}
/* the mark's fields at q. Near the fixed point, where a level is drawn many times its size, each edge is read
   from the finer field (eight times the texels over one eighth of the span), so the outline stays on its curve;
   away from the edges, where the depth into the ink sets the gradient, the whole field is read */
vec4 logoAt(vec2 q){
  vec2 r = (q - uFix.xy)/(HD*0.125);
  float a = max(abs(r.x), abs(r.y));
  vec4 t = logoT(q);
  if (a < 0.97){
    vec4 tn = texture(uNear, vec2(r.x, -r.y)*0.5 + 0.5);
    vec4 k = (1.0 - smoothstep(0.80, 0.97, a))*(1.0 - smoothstep(vec4(0.005), vec4(0.012), abs(t)));
    t = mix(t, tn, k);
  }
  return t;
}
vec3 sEye(vec2 p, float t, float gr, float w0){
  float base = 0.58;
  float cs = uFix.z;
  float R = 1.0/cs;
  vec2 FX = uFix.xy;
  vec2 sfix = FX*base*(1.0 - smoothstep(0.0, 1.1, t));
  /* the third mark inside the eye is already VI's sheet, printed in ST-11's cells. The last push goes into it until
     it stands at VI's near rest (tE), the camera's aim drifting from the fixed point to the point VI opens on */
  vec3 vr = paperRest(w0);
  float tE = 3.0 + log(vr.z/base)/log(R);
  vec2 aim = mix(FX, vr.xy, smoothstep(3.1, tE, t));
  vec2 pan = (FX - aim)*base*pow(R, t - 3.0);
  vec2 q0 = FX + (p - sfix - pan)/(base*pow(R, t));
  float wL = w0/(base*pow(R, t));

  float d0 = sdSil(q0);
  vec3 col = ramp(0.5 + p.y*0.3/uH.y + gr*0.03, 8.0);
  float ph = log(max(d0, 0.0) + 0.045)*4.2 - uT*0.09;
  float fw = 4.2/(max(d0, 0.0) + 0.045)*wL;
  float line = (1.0 - smoothstep(0.0, fw*1.4, abs(fract(ph) - 0.5)))*(1.0 - smoothstep(0.2, 0.5, fw));
  col += vec3(1.0, 0.45, 0.70)*line*exp(-max(d0, 0.0)*1.1)*0.4*smoothstep(0.0, 0.02, d0);

  float L0 = floor(t) - 2.0;
  float cv = 1.0, eye = 0.0;
  for (int k = 0; k < 6; k++){
    float L = L0 + float(k);
    if (L < 0.0) continue;
    vec2 q = FX + (q0 - FX)*pow(R, L);
    float w = wL*pow(R, L);
    if (L > 2.5){
      /* the sheet, seen through the eye of the mark before it: lime stock, the mark in numbered cells, the grid */
      /* only in the eye it nests in (its own disc, radius 0.6, is that eye) */
      eye *= step(length(q), 0.6);
      if (eye > 0.0) col = mix(col, sheetCells(LIMEST, q, base*pow(R, t - L), aim, 0.0, w0, false), eye);
      break;
    }
    float vis = 1.0 - smoothstep(0.015, 0.05, w);
    if (vis <= 0.0) break;
    /* one edge for every level: 1.2 device px from the field's own distance */
    w = min(w, 0.03);
    vec4 tx = logoAt(q);
    float sil = cov(tx.r, w)*vis*cv;
    if (sil <= 0.0005) break;
    float di = inkD(tx);
    float ink = cov(-di, w);
    vec3 lc = mix(levelPaper(L), ramp(di/0.085 + gr*0.05, 14.0 + mod(L, 4.0)), ink);
    col = mix(col, lc, sil);
    cv = sil;
    eye = cov(tx.b, w)*sil;
  }
  return col;
}

/* ---------- IV. the clearing: a painted park seen from a low hill ----------
   Ground and water are laid as grain: each grain takes one color from a short
   ramp, chosen by a light field, a brush streak and chance. The sky is one
   jittered dot lattice that prints a burst and shades scalloped banks. */
vec3 pick4(float L, vec3 a, vec3 b, vec3 c, vec3 d){
  float i = floor(clamp(L, 0.0, 0.999)*4.0);
  return i < 0.5 ? a : (i < 1.5 ? b : (i < 2.5 ? c : d));
}
float bank(vec2 q, float base, float sp, float seed, float rs, float xc, float amp, float wd){
  float i0 = floor(q.x/sp);
  float d = q.y - (base + amp*exp(-pow((q.x - xc)/wd, 2.0)));
  for (int k = -2; k <= 2; k++){
    float i = i0 + float(k);
    float h = h21(vec2(i, seed));
    float cx = (i + 0.5 + (h - 0.5)*0.5)*sp;
    vec2 c = vec2(cx, base + amp*exp(-pow((cx - xc)/wd, 2.0)) + (h21(vec2(i, seed + 5.0)) - 0.4)*sp*0.45);
    d = min(d, length(q - c) - sp*rs*(0.62 + 0.5*h21(vec2(i, seed + 9.0))));
  }
  return d;
}
/* ---------- print atoms: one lattice for every dot on the page ----------
   PRINT(A, Q, PC, S, N, KIND, SEED, TONE) sets A to 1 where a printed dot covers this pixel, else 0.
   The lattice is fixed to what is printed on. Q is this pixel in the lattice's own units (for a lattice laid in buffer
   pixels, gl_FragCoord.xy + off), PC the pitch in those units and S those units per buffer pixel (x and y, signed).
   Each cell holds one candidate dot, jittered within reach of its cell; it prints as one block of N whole buffer
   pixels whose corner sits on the pixel grid, so it is whole: never cut by a cell, never resampled. Its tone is read
   once, at its own center: TONE is an expression in DQ, the offset in buffer pixels from this pixel to the dot's
   center, and the caller reads its field at its own point + DQ x its units per pixel.
     KIND 0 spray: chance by hash, jitter .95 of the pitch, square (ST-33).
     KIND 1 stipple: chance from the blue-noise map, jitter .30, from 3 px a dot loses its corners.
     KIND 2 screen: chance by hash, jitter .5, round: a disc of whole pixels.
     KIND 3 stipple at the sheet's jitter (TS-16's stipple-fill, jitter.stipple .42): as KIND 1, its rows broken up.
     KIND 4 the cove posts' stipple: as KIND 1, but a dot stays a whole square up to 3 px and loses its corners from 4. */
float bn(vec2 id){ return texelFetch(uBlue, ivec2(mod(id, 64.0)), 0).r; }
vec2 pJit(vec2 id, int kind, float seed){
  if (kind == 2) return (vec2(h21(id + 3.1 + seed), h21(id + 7.7 + seed)) - 0.5)*0.5;
  return (vec2(h21(id + seed + 3.1), h21(id + seed + 8.3)) - 0.5)*(kind == 0 ? 0.95 : (kind == 3 ? 0.42 : 0.30));   /* 1 and 4: .30 */
}
float pChance(vec2 id, int kind, float seed){
  if (kind == 1 || kind == 3 || kind == 4) return bn(id + vec2(seed*17.0, seed*29.0));
  return kind == 0 ? h21(id + seed*1.37 + 0.7) : h21(id + 11.3 + seed);
}
/* the offset from this pixel to the center of the dot of cell id, in buffer px; 1e9 where that dot misses this pixel */
vec2 pHit(vec2 id, vec2 q, vec2 pc, vec2 s, vec2 n, int kind, float seed){
  vec2 c = gl_FragCoord.xy + ((id + 0.5 + pJit(id, kind, seed))*pc - q)/s;
  vec2 o0 = floor(c - 0.5*n + 0.5);
  vec2 o = floor(gl_FragCoord.xy) - o0;
  if (o.x < 0.0 || o.y < 0.0 || o.x >= n.x || o.y >= n.y) return vec2(1e9);
  if ((kind == 1 || kind == 3) && n.x > 2.5 && n.x < pc.x/abs(s.x) - 0.5 && (o.x < 0.5 || o.x > n.x - 1.5) && (o.y < 0.5 || o.y > n.y - 1.5)) return vec2(1e9);
  if (kind == 4 && n.x > 3.5 && (o.x < 0.5 || o.x > n.x - 1.5) && (o.y < 0.5 || o.y > n.y - 1.5)) return vec2(1e9);
  if (kind == 2){ vec2 r = (o + 0.5 - 0.5*n)/(0.5*n + 0.05); if (dot(r, r) > 1.0) return vec2(1e9); }
  return o0 + 0.5*n - gl_FragCoord.xy;
}
#define PRINT(A, Q, PC, S, N, KIND, SEED, TONE) { \
  A = 0.0; \
  vec2 pq_ = (Q), pp_ = vec2(PC), ps_ = vec2(S), pn_ = vec2(N); \
  int pkd_ = (KIND); float psd_ = (SEED); \
  vec2 pb_ = floor(pq_/pp_); \
  for (int pk_ = 0; pk_ < 9; pk_++){ \
    vec2 pid_ = pb_ + vec2(float(pk_ % 3) - 1.0, float(pk_ / 3) - 1.0); \
    vec2 DQ = pHit(pid_, pq_, pp_, ps_, pn_, pkd_, psd_); \
    if (DQ.x > 1e8) continue; \
    if (pChance(pid_, pkd_, psd_) < (TONE)){ A = 1.0; break; } \
  } }
/* the screen dot: 0.6 of the pitch across, in whole buffer pixels */
vec2 dotN(vec2 pitch, vec2 s){ return max(vec2(1.0), floor(0.6*pitch/abs(s) + 0.5)); }
/* Shorthands for a tone that holds over a dot's reach. A tone that varies goes through PRINT, read at DQ. */
float dots(vec2 q, float pitch, float tone, float seed, float w){
  if (tone <= 0.0) return 0.0;
  float a; PRINT(a, q, pitch, w, dotN(vec2(pitch), vec2(w)), 2, seed, tone); return a;
}
float sprayPx(vec2 off, vec2 pc, vec2 n, float d, float seed){
  if (d <= 0.0) return 0.0;
  float a; PRINT(a, gl_FragCoord.xy + off, pc, 1.0, n, 0, seed, d); return a;
}
float stipPx(vec2 off, float pc, float n, float tone, float seed){
  if (tone <= 0.0) return 0.0;
  float a; PRINT(a, gl_FragCoord.xy + off, pc, 1.0, n, 1, seed, tone); return a;
}
/* the sheet's spray dot, square and stretched (foam, 1.6:1), in device px, and the pitch that goes with each */
vec2 sprN(){ float n = max(1.0, floor(1.15*uDpr + 0.5)); return vec2(n); }
vec2 sprNF(){ return vec2(max(1.0, floor(1.15*1.6*uDpr + 0.5)), max(1.0, floor(1.15*uDpr + 0.5))); }
vec2 sprP(vec2 n){ return max(vec2(1.2), 0.82*n); }

/* a cell of PL-154's screen opening: its first dot (where the bar printed it) grows by whole pixels and moves to the
   middle of its cell as g runs 0 to 1, so at 1 the cells close. o is the pixel on the lattice, id the cell */
bool plOpen(vec2 o, vec2 id, float g, float cell){
  float n0 = max(1.0, floor(5.0*uDpr/3.0 + 0.5)), n = floor(mix(n0, ceil(cell) + 1.0, g*g) + 0.5);
  vec2 jt = vec2(h21(id*vec2(7.0, 1.0)), h21(id*vec2(1.0, 5.0) + 7.0)) - 0.5;
  vec2 c = (id + 0.5 + jt*(1.0 - g))*cell;
  vec2 rr = o - floor(c - 0.5*n + 0.5);
  return rr.x >= 0.0 && rr.y >= 0.0 && rr.x < n && rr.y < n;
}

/* ---------- grain and bloom: the rest of the sheet ---------- */
const float CS_F = 0.085;   /* the falloff: ST-33's 61 px at the page's unit */
const float GRAIN_SHEET = 0.02;   /* grain.sheet: mono, multiplied, on paper */
const float GRAIN_INK = 0.04;     /* grain.ink: in ink (ST-33's at Julia's preset) */
/* a world's grain, its last pass: one cell to a buffer pixel, seeded once, never animated; mono and multiplied,
   x (1 + amp n) with n even in -1..1 (the library's A.grain) */
vec3 grainPass(vec3 col, float amp){ return col*(1.0 + amp*(2.0*h21(floor(gl_FragCoord.xy) + 71.3) - 1.0)); }
/* bloom of an emissive mask: gain x a gaussian of bloom.radius (5 CSS px) on the distance out of the mask, in buffer px */
float bloom(float dpx){ float r = 5.0*uDpr; return 0.0415*exp(-0.5*dpx*dpx/(r*r)); }
/* the park's sky lattice, fixed to the sky. Its dots keep one size on the screen as we close on the head (a whole
   block of device pixels, 2.75 CSS px, its corners off), and where the lattice opens a dot comes in at the middle of
   each square of four, each at its own moment, as the river's dots do. A dot never leaves its own square, so it is
   never cut, and its ink is chosen once, at its center. q is the fragment's own place, w a device px there.
   Returns (on, center, hash). */
bool pxDot(vec2 q, vec2 c, float w, float n){
  vec2 o = floor(gl_FragCoord.xy) - floor(gl_FragCoord.xy + (c - q)/w - 0.5*n + 0.5);
  if (o.x < 0.0 || o.y < 0.0 || o.x >= n || o.y >= n) return false;
  return !(n > 3.5 && (o.x < 0.5 || o.x > n - 1.5) && (o.y < 0.5 || o.y > n - 1.5));
}
vec4 skyDot(vec2 q, float pitch, float Z, float w, float seed){
  float n = max(2.0, floor(2.75*uDpr + 0.5));
  vec2 id = floor(q/pitch);
  vec2 c = (id + 0.5 + (vec2(h21(id + 3.1 + seed), h21(id + 7.7 + seed)) - 0.5)*0.30)*pitch;
  if (pxDot(q, c, w, n)) return vec4(1.0, c, h21(id + 11.3 + seed));
  vec2 jd = floor(q/pitch + 0.5);
  if (log2(Z) > 0.55 + 0.30*h21(jd + 21.7 + seed)){
    vec2 c2 = (jd + (vec2(h21(jd + 5.3 + seed), h21(jd + 9.1 + seed)) - 0.5)*0.12)*pitch;
    if (pxDot(q, c2, w, n)) return vec4(1.0, c2, h21(jd + 15.9 + seed));
  }
  return vec4(0.0);
}
/* a point of the park on the grid of its grain: the nearest corner of a cell, from this fragment's own cell
   center ref, cells cq wide */
vec2 cellCorner(vec2 x, vec2 ref, float cq){ return ref + (floor((x - ref)/cq) + 0.5)*cq; }
vec4 sprite(float idx, vec2 uv){
  ivec2 t = ivec2(int(mod(idx, 8.0))*12 + int(clamp(uv.x, 0.0, 0.999)*12.0),
                  int(floor(idx/8.0))*12 + int(clamp(1.0 - uv.y, 0.0, 0.999)*12.0));
  return texelFetch(uSpr, t, 0);
}
float rivX(float z){ return 0.42*sin(z*0.85 + 0.6) + 0.16*sin(z*2.1 + 2.0); }
float rvHalf(float dw){ return 0.40 + 0.05*sin(dw*0.45*3.1) + 0.04*(vn(vec2(dw*2.2, 3.0)) - 0.5); }

/* the river printed on its own bed (D-LP-010). The lattice is fixed to the river: a across it,
   dw along it. It thins by octaves (every other dot drops at each seam), so the screen pitch stays
   between 4.5 and 9 device px at every depth; each dot is a whole number of device pixels and takes
   its ink once. Constants in world units of the clearing. */
const float RV_PMIN = 4.5;
const float RV_SEAM = 0.3;
const float RV_A0 = 0.0125;
const float RV_W0 = 0.022;
int rvTz(int k){
  k = abs(k);
  if (k == 0) return 16;
  int n = 0;
  for (int i = 0; i < 16; i++){ if (((k >> i) & 1) != 0) break; n++; }
  return n;
}
/* where the clearing lies on the screen: in IV it fills it (identity); seen down the corridor (sTunnel) a point x
   of it stands at (x - cp)/dE before the leap's lens, which pushes a point out by 1 + k r^2. (cp, dE, k) */
vec3 gLandAt = vec3(0.0, 0.0, 1.0);
float gLandK = 0.0;
/* a point of the clearing's frame to device pixels, through the corridor when it is seen down it */
vec2 landPx(vec2 x){
  vec2 pw = (x - gLandAt.xy)/gLandAt.z, p0 = pw;
  for (int i = 0; i < 3; i++) p0 = pw/(1.0 + gLandK*dot(p0, p0));
  return p0*uUnit + 0.5*uR;
}
/* a point of the ground (offset from the river, distance) to device pixels; L = (walk, zoom, approach) */
vec2 rvPx(float a, float dw, vec3 L){
  float v = dw - L.x/0.45;
  vec2 q = vec2((a + rivX(dw*0.45))*GK/v, H0 - GK/v);
  vec2 Hc = vec2(0.0, H0 + 0.115);
  return landPx((q - Hc)*L.y + Hc*(1.0 - L.z));
}
vec4 rvDots(float af, float dwf, vec3 L){
  float kA = GK*L.y*uUnit/gLandAt.z;
  float vf = dwf - L.x/0.45;
  int ma = int(floor(log2(RV_PMIN*vf/(RV_A0*kA)))) - 1;
  int mw = int(floor(log2(RV_PMIN*vf*vf/(RV_W0*kA)))) - 1;
  float sa = RV_A0*exp2(float(ma)), sw = RV_W0*exp2(float(mw));
  int ka0 = int(floor(af/sa + 0.5)), kw0 = int(floor(dwf/sw + 0.5));
  float best = 1e9; vec3 bc = vec3(0.0); float hit = 0.0;
  for (int j = -2; j <= 2; j++){
    for (int i = -1; i <= 1; i++){
      int ka = ka0 + i, kw = kw0 + j;
      float a = float(ka)*sa, dw = float(kw)*sw;
      vec2 id = vec2(a*997.0, dw*131.0);
      float h1 = h21(id + 1.3), h2 = h21(id + 5.1), h3 = h21(id + 9.7), h4 = h21(id + 13.1);
      float vc = dw - L.x/0.45;
      if (vc < 1.5) continue;
      float oa = log2(RV_PMIN*vc/(RV_A0*kA)), ow = log2(RV_PMIN*vc*vc/(RV_W0*kA));
      if (float(ma + rvTz(ka)) < oa - RV_SEAM*h1 || float(mw + rvTz(kw)) < ow - RV_SEAM*h2) continue;
      a += (h3 - 0.5)*0.14*RV_A0*exp2(ceil(oa - 0.15));
      dw += (h4 - 0.5)*0.34*RV_W0*exp2(ceil(ow - 0.15));
      float u = a/rvHalf(dw);
      if (abs(u) > 0.97) continue;
      vec2 d = gl_FragCoord.xy - (floor(rvPx(a, dw, L)) + 0.5);
      float n = vc < 3.0 + h1 ? 3.0 : (vc < 6.5 + 3.0*h2 ? 2.0 : 1.0);
      bool edge = abs(u) > 0.84;
      if (edge && vc < 12.0) n = min(3.0, n + 1.0);
      bool inside = n > 2.5 ? (abs(d.x) < 1.5 && abs(d.y) < 1.5)
                  : (n > 1.5 ? (d.x > -0.5 && d.x < 1.5 && d.y > -0.5 && d.y < 1.5) : (abs(d.x) < 0.5 && abs(d.y) < 0.5));
      if (!inside || vc >= best) continue;
      best = vc; hit = 1.0;
      /* ink: lanes run along the river, the bank rows are brightest, and the far water takes the light */
      float ln = floor((u*0.5 + 0.5)*11.0);
      bool lit = mod(ln, 3.0) > 1.5 || (mod(ln, 5.0) < 0.5 && h2 > 0.6);
      float t = h21(id + 17.9), far = smoothstep(4.0, 24.0, vc), gl = smoothstep(13.0, 26.0, vc);
      float pl = (edge ? 0.10 : (lit ? 0.15 : 0.0)) + 0.10*gl;
      float pw = (edge ? 0.50 : (lit ? 0.46 : 0.035)) + 0.20*far + 0.18*gl;
      float p3 = lit ? 0.28 : 0.22;
      bc = t < pl ? vec3(0.80, 0.94, 0.38) : (t < pl + pw ? vec3(1.0) : (t < pl + pw + p3 ? vec3(0.55, 0.70, 1.0) : vec3(0.20, 0.36, 0.93)));
    }
  }
  return vec4(bc, hit);
}

/* IV's headline stands in the park on two boards (D-LP-020). main.js sets where each stands on the screen at the
   headline's beat (land 0.30, the walk at BD_GZ); here each is stood in the ground there, so it comes nearer with the
   walk as the trees do. Everything is printed on the park's grain: q is a cell's center, cq a cell, a line is never
   under one cell, an edge is a cell's edge. Returns (offset from the river, face width, foot of the face over the
   ground, distance), in the clearing's units at one unit of distance. */
const float BD_GZ = 0.412494;   /* 1.25 x smoothstep(0, 0.78, 0.30) */
vec4 bdPlace(int i){
  vec4 b = uBd[i];
  float s0 = GK*0.45/(b.w - BD_GZ);
  return vec4(b.x/s0 - rivX(b.w), b.z/s0, (b.y - H0 + s0)/s0, b.w);
}
float bdSeg(vec2 q, vec2 a, vec2 b){ vec2 ab = b - a; return length(q - a - ab*clamp(dot(q - a, ab)/dot(ab, ab), 0.0, 1.0)); }
float gFace = 0.0;   /* 1 where a board's face is the last thing printed: its lamps keep it lit at dusk */
float gBdZ = 99.0;   /* the distance of the board printed here last, so those further off walk behind it */
vec3 billboard(vec3 col, vec2 q, float cq, float gz, int i, inout float plate){
  if (uBoardK.w < 0.5) return col;
  vec4 bp = bdPlace(i);
  float v = (bp.w - gz)/0.45;
  if (v < 1.2 || v > 27.0) return col;
  float s = GK/v;
  /* which face this structure carries: on a phone the high board carries the first line (main.js, layBoards) */
  int fc = uBoardK.w > 1.5 ? 1 - i : i;
  vec2 base = vec2((rivX(bp.w) + bp.x)*s, H0 - s);
  float fw = bp.y*s, fh = fw*(fc == 0 ? uBoardK.x : uBoardK.y);
  float y0 = base.y + bp.z*s, y1 = y0 + fh;
  float x0 = base.x - 0.5*fw, x1 = base.x + 0.5*fw;
  if (q.x < x0 - 0.1*fw || q.x > x1 + 0.1*fw || q.y < base.y - 0.02*s || q.y > y1 + 0.3*fh) return col;
  vec3 STEEL = vec3(0.10, 0.11, 0.12);
  /* half widths; none under half a cell, so no member is ever under one cell */
  float h = 0.5*cq, lw = max(0.024*s, h);
  bool st = false;
  if ((i == 0 ? uBdS.x : uBdS.y) > 0.5){
    /* two legs, braced */
    for (int k = 0; k < 2; k++){
      float lx = base.x + (k == 0 ? -0.30 : 0.30)*fw;
      st = st || (abs(q.x - lx) < lw && q.y > base.y && q.y < y0);
    }
    vec2 pa0 = vec2(base.x - 0.30*fw, base.y + 0.2*bp.z*s), pb0 = vec2(base.x + 0.30*fw, y0 - 0.05*s);
    st = st || bdSeg(q, pa0, pb0) < max(0.35*lw, h) || bdSeg(q, vec2(pa0.x, pb0.y), vec2(pb0.x, pa0.y)) < max(0.35*lw, h);
  } else {
    /* a single pole, a little stouter */
    st = abs(q.x - (base.x + (i == 0 ? uBdS.z : uBdS.w)*fw)) < max(1.5*lw, h) && q.y > base.y && q.y < y0;
  }
  /* the catwalk and its rail under the face */
  bool span = q.x > x0 - 0.03*fw && q.x < x1 + 0.03*fw;
  st = st || (span && abs(q.y - (y0 - 0.03*s)) < max(0.018*s, h));
  for (int k = 0; k < 7; k++){
    float rx = mix(x0 - 0.02*fw, x1 + 0.02*fw, float(k)/6.0);
    st = st || (abs(q.x - rx) < max(0.2*lw, h) && q.y > y0 - 0.03*s && q.y < y0 + 0.06*s);
  }
  st = st || (span && abs(q.y - (y0 + 0.06*s)) < max(0.010*s, h));
  /* two lamps over the top */
  for (int k = 0; k < 2; k++){
    float ax = mix(x0, x1, k == 0 ? 0.25 : 0.75);
    vec2 pa = vec2(ax, y1 - 0.02*s), pb = vec2(ax, y1 + 0.12*s);
    st = st || bdSeg(q, pa, pb) < max(0.008*s, h) || length((q - pb + vec2(0.0, 0.015*s))/vec2(0.045*s, 0.016*s)) < 1.0;
  }
  if (st){ col = STEEL; plate = 1.0; gFace = 0.0; gBdZ = bp.w; }
  /* the face, from its band of the atlas, read over one cell */
  if (q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1){
    vec2 uv = (q - vec2(x0, y0))/vec2(fw, fh);
    float vt = fc == 0 ? (1.0 - uv.y)*uBoardK.z : uBoardK.z + (1.0 - uv.y)*(1.0 - uBoardK.z);
    vec3 f = textureLod(uBoard, vec2(uv.x, vt), log2(max(1.0, cq/fw*2048.0))).rgb;
    /* lit from the head's side, a shade under the top of the frame, two seams between its three panels, a key line */
    f *= 0.93 + 0.07*smoothstep(-0.2, 1.1, base.x < 0.0 ? uv.x : 1.0 - uv.x);
    f *= 1.0 - 0.07*(1.0 - smoothstep(0.0, 0.06, 1.0 - uv.y));
    for (int k = 1; k < 3; k++){
      float sx = float(k)/3.0 + 0.004*(h21(vec2(float(k) + float(fc)*5.0, 7.0)) - 0.5);
      if (abs(uv.x - sx)*fw < h) f *= 0.90;
    }
    float ed = min(min(q.x - x0, x1 - q.x), min(q.y - y0, y1 - q.y));
    if (ed < max(1.51*cq, 0.005*s)) f = STEEL;
    col = f; plate = 1.0; gFace = 1.0; gBdZ = bp.w;
  }
  return col;
}

/* (offset from the river, distance, canopy) and (offset, distance, sprite, height) */
const int NT = 12;
const vec3 TREES[NT] = vec3[NT](
  vec3(-3.6, 9.5, 0.34), vec3(3.2, 8.6, 0.30), vec3(-2.6, 7.6, 0.28), vec3(2.9, 7.0, 0.36),
  vec3(-1.7, 6.1, 0.38), vec3(1.0, 5.5, 0.28), vec3(-1.25, 4.6, 0.30), vec3(1.5, 3.9, 0.34),
  vec3(-1.45, 3.2, 0.36), vec3(1.15, 2.7, 0.30), vec3(-1.1, 2.1, 0.28), vec3(1.6, 1.8, 0.40));
const int NF = 22;
const vec4 FIGS[NF] = vec4[NF](
  vec4(3.4, 9.0, 11.0, 0.90), vec4(-3.9, 8.2, 17.0, 0.70), vec4(0.05, 7.4, 7.0, 0.16), vec4(-1.2, 6.9, 14.0, 0.75),
  vec4(0.95, 6.4, 13.0, 0.80), vec4(0.78, 6.3, 16.0, 0.30), vec4(-0.08, 5.9, 8.0, 0.44), vec4(-0.95, 5.3, 12.0, 0.50),
  vec4(-0.72, 5.2, 0.0, 0.30), vec4(-0.62, 4.9, 0.0, 0.30), vec4(-0.76, 4.6, 2.0, 0.30), vec4(1.0, 4.4, 15.0, 0.36),
  vec4(0.15, 4.2, 7.0, 0.16), vec4(0.22, 4.0, 7.0, 0.14), vec4(0.72, 3.6, 10.0, 0.30), vec4(-0.95, 3.4, 9.0, 0.34),
  vec4(-0.60, 3.0, 6.0, 0.24), vec4(-0.72, 2.9, 2.0, 0.32), vec4(0.66, 2.7, 0.0, 0.34), vec4(0.82, 2.5, 16.0, 0.34),
  vec4(-0.58, 2.2, 12.0, 0.50), vec4(0.62, 2.0, 0.0, 0.36));

/* the park's burst of 26 rays at sv from the head, and the dark bank's dots, densest at its edge (b its distance) */
float parkRays(vec2 sv){ return pow(abs(cos(atan(sv.y, sv.x)*13.0)), 10.0)*(1.0 - smoothstep(0.24, 0.66, length(sv)))*smoothstep(-0.10, 0.02, sv.y); }
float bankIn(float b, float k){ return b < 0.0 ? 0.75*exp(b/k) : 0.0; }
vec3 sLand(vec2 p, float pr, float gr, float w0){
  /* the walk in, then the approach to the head */
  float e = smoothstep(0.58, 0.84, pr);
  float Hh = 0.30;
  vec2 Hc = vec2(0.0, H0 + 0.115);
  float Z = exp(e*log(0.58/Hh));
  /* the clearing is painted on the grain: every mask of it is read at the center of its grain cell (a CSS px), so
     outline and fill share one grid. A cell is the pixel module, a whole number of buffer px. The head and what
     follows it keep the page's own pixels. */
  vec2 p0 = p;
  p += ((floor(gl_FragCoord.xy/PXM) + 0.5)*PXM - gl_FragCoord.xy)*w0;
  vec2 q = Hc + (p - mix(Hc, vec2(0.0), e))/Z;
  vec2 qp = Hc + (p0 - mix(Hc, vec2(0.0), e))/Z;   /* the fragment's own place, for what prints in device px */
  float w = w0/Z;
  float cq = PXM*w;                        /* one grain cell, in the clearing's units */
  float gz = 1.25*smoothstep(0.0, 0.78, pr);
  vec2 gc = floor(gl_FragCoord.xy/PXM);   /* one grain to a pixel of the page (PL-58) */
  float ch = h21(gc + 0.5), ch2 = h21(gc*1.7 + 9.1);

  /* sky: flat blue, a burst of 26 rays, a lime sun that sets behind the head as we close on it */
  /* the park's sky and the cove's are one clear blue, so the lush green meets a sky as saturated as itself */
  vec3 col = mix(SKY_H, SKY_T, smoothstep(H0, H0 + 0.55, q.y)) + (ch - 0.5)*0.03;
  /* which plate this pixel is printed on, for the way out to V: 0 the head, 1 the ground (hills, grass, trees, the
     wood and those who walk there), 2 the water, 3 the sky (its banks and what flies in it) */
  float plate = 3.0;
  float pitch = 0.0078;
  vec3 LIME = vec3(0.80, 0.94, 0.38);
  vec2 Hs = Hc - vec2(0.0, 0.24*e*e);
  vec4 sd = skyDot(qp, pitch, Z, w, 0.0);
  if (sd.x > 0.5){
    /* one ink to a dot: lime near the sun, white along the rays */
    vec2 sv = sd.yz - Hs;
    float sr = length(sv);
    float tw = 0.62*pow(abs(cos(atan(sv.y, sv.x)*13.0)), 10.0)*(1.0 - smoothstep(0.24, 0.66, sr))*smoothstep(-0.10, 0.02, sv.y);
    float tl = 0.85*(1.0 - smoothstep(0.20, 0.36, sr));
    if (sd.w < tl) col = LIME; else if (sd.w < tl + tw*(1.0 - tl)) col = vec3(0.97, 0.98, 0.96);
  }
  if (length(q - Hs) < 0.205) col = LIME;

  /* banks: lavender to the left, white along the horizon, dark to the right. They drift, and their dots drift with
     them; a dot prints only where it lies whole inside its bank, with the tone read at its center. */
  vec2 qc = q + vec2(gz*0.012 + uT*0.0015, 0.0), qcp = qp + (qc - q);
  float rq = 0.71*max(2.0, floor(2.75*uDpr + 0.5))*w;
  float b0 = bank(qc, H0 + 0.02, 0.15, 3.0, 0.66, -1.05, 0.20, 0.36);
  if (b0 < 0.0){
    col = LAV_B;
    vec4 bd0 = skyDot(qcp, pitch, Z, w, 8.0);
    if (bd0.x > 0.5){
      float bc = bank(bd0.yz, H0 + 0.02, 0.15, 3.0, 0.66, -1.05, 0.20, 0.36);
      if (bc < -rq && bd0.w < 0.5*smoothstep(0.0, 0.10, -bc)*fbm(bd0.yz*7.0)) col = LAV_D;
    }
  }
  float b2 = bank(qc + vec2(0.07, 0.0), H0 + 0.01, 0.17, 2.0, 0.68, 1.05, 0.26, 0.40);
  if (b2 < 0.0){
    col = vec3(0.07, 0.10, 0.16);
    vec4 bd2 = skyDot(qcp, pitch, Z, w, 6.0);
    if (bd2.x > 0.5){
      float bc = bank(bd2.yz + vec2(0.07, 0.0), H0 + 0.01, 0.17, 2.0, 0.68, 1.05, 0.26, 0.40);
      if (bc < -rq && bd2.w < 0.75*exp(bc/0.035)) col = vec3(0.55, 0.70, 0.85);
    }
  }
  float b1 = bank(qc + vec2(0.31, 0.0), H0 + 0.035, 0.135, 1.0, 0.64, 0.0, 0.0, 1.0);
  if (b1 < 0.0){
    col = PAPERW;
    vec4 bd1 = skyDot(qcp, pitch, Z, w, 9.0);
    if (bd1.x > 0.5){
      float bc = bank(bd1.yz + vec2(0.31, 0.0), H0 + 0.035, 0.135, 1.0, 0.64, 0.0, 0.0, 1.0);
      if (bc < -rq && bd1.w < 0.42*smoothstep(0.0, 0.085, -bc)*(0.35 + 0.65*fbm(bd1.yz*8.0))) col = vec3(0.68, 0.69, 0.70);
    }
  }

  /* a balloon and two birds. Two things happen on the walk, set off by it and moving on the park's own clock: a
     flock lifts from the wood on the right and crosses the sky, its wings beating on the sprites' clock (0.34 to
     0.60), and as the head is approached the balloon is let go and rises out of the frame (0.48 to 0.76) */
  /* sprites keep whole texels: a texel is a whole number of grain cells and its corner sits on a cell corner */
  float bz = 12.0*max(1.0, floor(0.085/12.0/cq + 0.5))*cq;
  float rise = 0.85*pow(smoothstep(0.48, 0.76, pr), 1.4);
  vec2 bu = (q - cellCorner(vec2(0.50 + 0.02*sin(uT*0.2) + 0.10*rise, H0 + 0.31 + 0.01*sin(uT*0.31) + rise) - 0.5*bz, q, cq))/bz;
  if (bu.x > 0.0 && bu.x < 1.0 && bu.y > 0.0 && bu.y < 1.0){ vec4 sp = sprite(18.0, bu); if (sp.a > 0.5) col = sp.rgb; }
  float bz2 = 12.0*max(1.0, floor(0.042/12.0/cq + 0.5))*cq;
  for (int i = 0; i < 2; i++){
    float fi = float(i);
    vec2 bp = vec2(-0.82 + fract(uT*0.012 + fi*0.37)*1.6, H0 + 0.34 - fi*0.07 + 0.012*sin(uT*0.9 + fi*2.0));
    vec2 uv = (q - cellCorner(bp - 0.5*bz2, q, cq))/bz2;
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0){ vec4 sp = sprite(4.0 + step(0.5, fract(uT*3.0 + fi*0.5)), uv); if (sp.a > 0.5) col = sp.rgb; }
  }
  float fk = (pr - 0.34)/0.26;
  if (fk > 0.0 && fk < 1.25 && q.y > H0){
    for (int i = 0; i < 7; i++){
      float fi = float(i), t = clamp(fk - fi*0.035, 0.0, 1.0);
      if (t <= 0.0 || t >= 1.0) continue;
      /* in a loose wedge: the leader first, the rest off each side of it and behind */
      float side = (mod(fi, 2.0) < 0.5 ? 1.0 : -1.0)*ceil(fi*0.5);
      vec2 bp = vec2(mix(uH.x*0.86, -uH.x - 0.30, t) + abs(side)*0.035, H0 + 0.07 + 0.40*smoothstep(0.0, 0.55, t) + side*0.018 + 0.006*sin(uT*1.7 + fi));
      vec2 uv = (q - cellCorner(bp - 0.5*bz2, q, cq))/bz2;
      if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0){ vec4 sp = sprite(4.0 + step(0.5, fract(uT*3.4 + fi*0.31)), uv); if (sp.a > 0.5) col = sp.rgb; }
    }
  }

  /* far hills */
  float hill = H0 + 0.016 + 0.020*sin(q.x*2.6 + 1.0) + 0.011*sin(q.x*6.1);
  if (q.y < hill){ plate = 1.0; col = pick4(0.30 + (ch - 0.5)*0.8 + (hill - q.y)*6.0, vec3(0.05, 0.20, 0.17), vec3(0.07, 0.27, 0.20), vec3(0.10, 0.34, 0.22), vec3(0.16, 0.42, 0.26)); }

  /* the ground, in perspective. It rolls gently: slopes that face the head take its light,
     slopes that face us fall into shade. Trees lay long shadows toward us. */
  if (q.y < H0 - 0.004){
    float v = GK/(H0 - q.y);
    float gx = q.x/(H0 - q.y);
    float dw = v + gz/0.45;
    float z = dw*0.45;
    vec2 W = vec2(gx, dw);
    float rx = gx - rivX(z);
    float hw = rvHalf(dw);
    float bd = abs(rx) - hw;
    float sl = 0.55*cos(dw*0.62 + gx*0.35 + 0.8) + 0.30*cos(dw*1.37 - gx*0.8 + 2.1);
    float L = 0.44 + 0.55*(fbm(W*0.9) - 0.5) + 0.22*(vn(vec2(gx*1.1, dw*6.0)) - 0.5) + (ch - 0.5)*0.55
            + 0.10*(1.0 - smoothstep(2.0, 9.0, v)) + 0.17*sl*(1.0 - smoothstep(7.0, 22.0, v));
    for (int i = 0; i < NT; i++){
      vec3 t = TREES[i];
      float tdw = t.y/0.45;
      float tx = rivX(t.y) + t.x;
      float sz = t.z*(0.75 + 0.6*h21(vec2(float(i), 7.1)));
      float u = tdw - dw;
      float Ls = 4.6*sz;
      if (u < -0.15*sz || u > Ls) continue;
      float l = gx - tx - u*0.10*sign(tx);
      float wd = sz*(0.95 - 0.40*clamp(u/Ls, 0.0, 1.0)) + 0.30*sz*(vn(vec2(u*4.0/sz, float(i)*3.7)) - 0.5);
      if (abs(l) < wd && h21(gc + float(i)) > smoothstep(0.62, 1.0, u/Ls)) L -= 0.34;
    }
    /* the boards' long shadows, laid toward us like the trees' */
    for (int ib = 0; ib < 2; ib++){
      if (uBoardK.w < 0.5) break;
      vec4 bp = bdPlace(ib);
      float tdw = bp.w/0.45, tx = rivX(bp.w) + bp.x, u = tdw - dw, Ls = 3.0;
      if (u > 0.25 && u < Ls){
        float l = gx - tx - u*0.10*sign(tx);
        float wd = 0.5*bp.y*(0.95 - 0.35*u/Ls) + 0.10*(vn(vec2(u*5.0, 3.3 + float(ib))) - 0.5);
        if (abs(l) < wd && h21(gc + 41.0 + float(ib)) > smoothstep(0.65, 1.0, u/Ls)) L -= 0.28;
      }
    }
    /* the bank: the grass meets the water in a ragged lip, never a line */
    float lip = 0.030 + 0.035*vn(vec2(dw*7.0, gx*2.0 + sign(rx)*5.0));
    if (bd >= 0.0 && bd < lip) L -= 0.20*(1.0 - bd/lip);
    vec3 g = pick4(L, vec3(0.05, 0.24, 0.14), vec3(0.10, 0.38, 0.18), vec3(0.20, 0.52, 0.20), vec3(0.46, 0.70, 0.26));
    g = mix(g, vec3(0.16, 0.38, 0.33), 0.6*smoothstep(8.0, 26.0, v));
    float fh = h21(floor(W*7.0) + 1.7);
    if (fh > 0.955 && length(fract(W*7.0) - 0.5) < 0.24 && ch2 > 0.35 && bd > 0.0)
      g = fh > 0.985 ? vec3(1.0, 0.48, 0.75) : (fh > 0.97 ? vec3(0.96, 0.94, 0.13) : vec3(0.97, 0.97, 0.96));
    /* grass tufts hang over the water's edge */
    float tuft = 0.022*(vn(vec2(dw*23.0, sign(rx)*7.0)) + 0.6*vn(vec2(dw*61.0, sign(rx)*3.0 + 1.0)));
    if (v < 28.6 && bd < -tuft){
      float far = smoothstep(3.0, 26.0, v);
      vec3 wc = mix(vec3(0.07, 0.16, 0.66), vec3(0.18, 0.33, 0.84), far) + (ch - 0.5)*0.02;
      vec4 dt = rvDots(rx, dw, vec3(gz, Z, e));
      wc = mix(wc, dt.rgb, dt.a);
      /* pads: crisp ovals lying on the water */
      vec2 lw = vec2(rx, dw)*2.3 + vec2(7.0, 0.0);
      vec2 lid = floor(lw);
      if (h21(lid + 2.0) > 0.62){
        vec2 f = (fract(lw) - 0.5 - 0.15*(vec2(h21(lid + 4.0), h21(lid + 6.0)) - 0.5))/2.3;
        float r = (0.20 + 0.14*h21(lid + 5.0))/2.3;
        float kA = GK*Z*uUnit/gLandAt.z;
        vec2 rp = vec2(r*kA/v, r*kA/(v*v));
        float en = length(vec2(f.x*kA/v, f.y*kA/(v*v))/rp) - 1.0;
        float pc = step(en, 0.0);
        /* a lily pad's notch: a wedge toward its stem */
        float na = h21(lid + 9.0)*6.2832;
        vec2 fn = f/r;
        float nang = abs(mod(atan(fn.y, fn.x) - na + 3.1416, 6.2832) - 3.1416);
        pc *= step(0.20, nang) + step(length(fn), 0.18);
        float hp = h21(lid + 8.0);
        vec3 pcol = hp > 0.80 ? vec3(0.96, 0.98, 0.93) : (hp > 0.40 ? vec3(0.56, 0.82, 0.46) : vec3(0.40, 0.70, 0.36));
        pcol *= 0.84 + 0.20*smoothstep(-0.8, 0.8, fn.y) + 0.06*(ch - 0.5);
        wc = mix(wc, pcol, pc);
      }
      g = wc;
      plate = 2.0;
    } else plate = 1.0;
    col = g;
  }

  /* trees, far to near. Each has its own kind (a broadleaf of lobes, a pruned pine of pads on a leaning
     trunk, a column), size and lean, and is lit from the head; their shadows are laid on the ground above. */
  vec2 Hsun = vec2(0.0, H0 + 0.115);
  /* the boards stand among the trees by their distance, the further first */
  int bf = uBd[0].w >= uBd[1].w ? 0 : 1;
  float bdA = 0.0, bdB = 0.0;
  gFace = 0.0; gBdZ = 99.0;
  for (int i = 0; i < NT; i++){
    vec3 t = TREES[i];
    if (bdA < 0.5 && t.y < uBd[bf].w){ col = billboard(col, q, cq, gz, bf, plate); bdA = 1.0; }
    if (bdB < 0.5 && t.y < uBd[1 - bf].w){ col = billboard(col, q, cq, gz, 1 - bf, plate); bdB = 1.0; }
    float v = (t.y - gz)/0.45;
    if (v < 1.7 || v > 27.0) continue;
    float s = GK/v;
    float fi = float(i);
    float hv = h21(vec2(fi, 7.1)), hk = h21(vec2(fi, 2.9)), hl = h21(vec2(fi, 5.3));
    float R = t.z*s*(0.75 + 0.6*hv);
    vec2 base = vec2((rivX(t.y) + t.x)*s, H0 - s);
    vec2 d = q - base;
    if (abs(d.x) > R*3.2 || d.y > R*4.6 || d.y < -R*0.2) continue;
    float lean = (hl - 0.5)*0.55;
    int kind = hk < 0.42 ? 0 : (hk < 0.78 ? 1 : 2);
    vec2 ld = normalize(Hsun - base);
    float wt = w;
    /* every crown is held by its trunk. A broadleaf is a cluster of lobes around one crown, so no lobe
       stands apart; a pine's trunk bends up through all its pads to the top one, and each pad crosses the trunk,
       so no pad floats. The trunk never thins below a pixel and a half. */
    float tw0 = max(R*0.065, 0.75*cq), tw1 = max(R*0.035, 0.75*cq);
    float dc = 1e9; vec2 nc = vec2(0.0, 1.0); float pine = 0.0;
    float tr = 1e9;
    if (kind == 0){
      vec2 C = vec2(lean*R*1.6, R*2.0);
      vec2 tt = C;
      tr = length(d - tt*clamp(dot(d, tt)/dot(tt, tt), 0.0, 1.0)) - mix(tw0, tw1, clamp(d.y/tt.y, 0.0, 1.0));
      for (int k = 0; k < 7; k++){
        float fk = float(k);
        float an = fk*0.8976 + (h21(vec2(fi, fk + 1.0)) - 0.5)*0.6;
        vec2 c = k == 0 ? C : C + vec2(cos(an)*1.15, sin(an)*0.80)*R*(0.42 + 0.14*h21(vec2(fi, fk + 9.0)));
        float r = k == 0 ? R*0.66 : R*(0.36 + 0.16*h21(vec2(fi, fk + 17.0)));
        vec2 e2 = d - c;
        float a2 = atan(e2.y, e2.x);
        float dd = length(e2) - r*(1.0 + 0.10*(vn(vec2(a2*2.2 + fk*4.0, fi*5.0)) - 0.5) + 0.05*(vn(vec2(a2*6.5, fk*9.0 + fi)) - 0.5));
        if (dd < dc){ dc = dd; nc = (d - C)/R + 0.6*e2/max(r, 1e-5); }
      }
    } else if (kind == 1){
      pine = 1.0;
      /* four tiers: three pads to alternate sides, then the crown on the trunk's top */
      float s0 = hv < 0.5 ? -1.0 : 1.0;
      float Ht = R*2.74;
      float bend = (h21(vec2(fi, 4.4)) - 0.5)*2.0;
      /* the trunk as three straight runs along a gentle bend */
      vec2 P0 = vec2(0.0), P3 = vec2(lean*R*1.9, Ht);
      vec2 P1 = mix(P0, P3, 0.34) + vec2(bend*R*0.16, 0.0), P2 = mix(P0, P3, 0.68) + vec2(bend*R*0.10, 0.0);
      for (int k = 0; k < 3; k++){
        vec2 a0 = k == 0 ? P0 : (k == 1 ? P1 : P2), a1 = k == 0 ? P1 : (k == 1 ? P2 : P3);
        vec2 ab = a1 - a0;
        float hh = clamp(dot(d - a0, ab)/dot(ab, ab), 0.0, 1.0);
        float yy = (a0.y + ab.y*hh)/Ht;
        tr = min(tr, length(d - a0 - ab*hh) - mix(tw0, tw1, yy));
      }
      for (int k = 0; k < 4; k++){
        float fk = float(k);
        bool crown = k == 3;
        float y = crown ? Ht + R*0.05 : R*(1.12 + 0.54*fk + 0.08*h21(vec2(fi, fk + 3.0)));
        float ty = clamp(y/Ht, 0.0, 1.0);
        float tx = ty < 0.34 ? mix(P0.x, P1.x, ty/0.34) : (ty < 0.68 ? mix(P1.x, P2.x, (ty - 0.34)/0.34) : mix(P2.x, P3.x, (ty - 0.68)/0.32));
        float sd = crown ? 0.0 : s0*(mod(fk, 2.0) < 0.5 ? 1.0 : -1.0);
        vec2 rr = crown ? R*vec2(0.44, 0.21) : R*vec2(0.64 - 0.07*fk + 0.08*h21(vec2(fi, fk + 11.0)), 0.20 - 0.012*fk);
        vec2 c = vec2(tx + sd*R*(0.34 - 0.05*fk), y);
        /* a pad is a cloud: three bumps along a flat underside */
        float dp = 1e9; vec2 np = vec2(0.0, 1.0);
        for (int j = 0; j < 3; j++){
          float fj = float(j) - 1.0;
          vec2 bc = c + vec2(fj*0.48*rr.x, (j == 1 ? 0.22 : 0.0)*rr.y);
          vec2 br = vec2(0.58*rr.x, rr.y*(j == 1 ? 1.0 : 0.80));
          vec2 e2 = (d - bc)/br;
          float a2 = atan(e2.y, e2.x);
          float dd = (length(e2) - 1.0 - 0.07*(vn(vec2(a2*2.6 + fk*5.0 + fj, fi*3.0)) - 0.5))*min(br.x, br.y);
          if (dd < dp){ dp = dd; np = e2; }
        }
        dp = max(dp, (c.y - 0.62*rr.y) - d.y);
        if (dp < dc){ dc = dp; nc = np; }
      }
    } else {
      vec2 tt = vec2(lean*R*1.9, R*2.2);
      tr = length(d - tt*clamp(dot(d, tt)/dot(tt, tt), 0.0, 1.0)) - mix(tw0, tw1, clamp(d.y/tt.y, 0.0, 1.0));
      vec2 c = vec2(lean*R*1.2, R*2.35);
      vec2 rr = R*vec2(0.52 + 0.12*hv, 1.55 + 0.30*hl);
      vec2 e2 = (d - c)/rr;
      dc = (length(e2) - 1.0 - 0.06*sin(atan(e2.y, e2.x)*11.0 + fi))*rr.x;
      nc = e2;
    }
    if (tr < 0.0 && dc > 0.0){ col = vec3(0.10, 0.07, 0.05); plate = 1.0; gFace = 0.0; gBdZ = 99.0; }
    float cc = step(dc, 0.0);
    if (cc > 0.0){
      float lit = dot(normalize(nc + vec2(0.0, 0.001)), ld);
      float Lc = 0.52 + 0.40*lit + (ch - 0.5)*0.5 - 0.16*smoothstep(-0.25*R, 0.0, dc) + 0.26*smoothstep(-0.12*R, 0.0, dc)*max(lit, 0.0);
      vec3 cg = pine > 0.5
        ? pick4(Lc, vec3(0.05, 0.20, 0.15), vec3(0.09, 0.31, 0.20), vec3(0.17, 0.45, 0.25), vec3(0.44, 0.66, 0.34))
        : (kind == 2 ? pick4(Lc, vec3(0.05, 0.18, 0.08), vec3(0.11, 0.32, 0.12), vec3(0.24, 0.48, 0.15), vec3(0.55, 0.72, 0.24))
                     : pick4(Lc, vec3(0.03, 0.16, 0.10), vec3(0.06, 0.28, 0.13), vec3(0.13, 0.42, 0.16), vec3(0.34, 0.62, 0.22)));
      col = mix(col, cg, cc);
      plate = 1.0; gFace = 0.0; gBdZ = 99.0;
    }
  }
  if (bdA < 0.5) col = billboard(col, q, cq, gz, bf, plate);
  if (bdB < 0.5) col = billboard(col, q, cq, gz, 1 - bf, plate);

  /* the inhabitants, far to near */
  for (int i = 0; i < NF; i++){
    vec4 f = FIGS[i];
    float v = (f.y - gz)/0.45;
    if (v < 1.6 || v > 27.0) continue;
    float s = GK/v;
    float hgt = 12.0*max(1.0, floor(f.w*s/12.0/cq + 0.5))*cq;
    float fi = float(i);
    float walk = step(f.z, 3.5);
    float wat = step(abs(f.x), 0.32);
    float stp = step(0.5, fract(uT*2.2 + fi*0.37));
    vec2 base = vec2((rivX(f.y) + f.x + walk*0.10*sin(uT*0.25 + fi*1.7))*s, H0 - s + wat*hgt*0.04*sin(uT*1.6 + fi) + walk*hgt*0.05*stp);
    vec2 uv = (q - cellCorner(base - vec2(0.5*hgt, 0.0), q, cq))/hgt;
    if (uv.x < 0.0 || uv.x >= 1.0 || uv.y < -0.08 || uv.y >= 1.0) continue;
    if (uv.y < 0.0){ if (wat < 0.5 && abs(uv.x - 0.5) < 0.3 && f.y < gBdZ) col *= 0.6; continue; }
    vec4 sp = sprite(f.z + walk*stp, uv);
    if (sp.a > 0.5 && f.y < gBdZ){ col = sp.rgb; plate = 1.0; gFace = 0.0; }
  }

  /* the wood on either side: this is its clearing */
  float ax = abs(q.x);
  float ex = (uH.x + 0.03)*(1.0 + gz*0.30) + 0.045*sin(q.y*11.0 + sign(q.x)*1.3) + 0.03*sin(q.y*27.0 + 2.0);
  float fr = max(ex - ax, q.y - (H0 + 0.24 + 0.05*sin(ax*13.0 + 1.0) + 0.03*sin(ax*31.0) + (ax - ex)*0.9));
  if (fr < 0.0){ plate = 1.0; gFace = 0.0; col = pick4(0.20 + (ch - 0.5)*0.7 + 0.35*fbm(q*7.0) + 0.28*smoothstep(-0.05, 0.0, fr),
                            vec3(0.02, 0.10, 0.07), vec3(0.03, 0.16, 0.09), vec3(0.06, 0.24, 0.12), vec3(0.14, 0.36, 0.16)); }

  /* dusk comes on as we close on the head: the sun has set behind it, and grain by grain the clearing takes
     PL-58's Dusk ramp by its own light (#0E1A30, #28388F, #2C4660, #7E9A8E). The shade goes first and the
     lit grains last; which grain goes when is read from the blue-noise map, so the change spreads evenly. A board's
     face keeps its lamps' light */
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722)) + (ch - 0.5)*0.08;
  if (e > 0.0 && gFace < 0.5 && bn(gc + 17.0) < clamp(e*1.6 - 0.6*lum, 0.0, 1.0)){
    col = lum < 0.12 ? vec3(0.055, 0.102, 0.188) : (lum < 0.30 ? vec3(0.157, 0.220, 0.561) : (lum < 0.50 ? vec3(0.173, 0.275, 0.376) : vec3(0.494, 0.604, 0.557)));
  }

  /* the head, and the river leaving by its mouth */
  q = Hc + (p0 - mix(Hc, vec2(0.0), e))/Z;
  vec2 hq = (q - Hc)/Hh;
  vec4 hk = logoT(hq);
  float hw = min(w/Hh, 0.03);
  float hs = cov(hk.r, hw);
  if (hs > 0.0){
    float ink = max(max(cov(hk.g, hw), cov(hk.b, hw)), cov(hk.a, hw));
    float hd;
    PRINT(hd, q, pitch*0.8, w, dotN(vec2(pitch*0.8), vec2(w)), 2, 2.0, clamp(0.6*(hq.x - hq.y + (DQ.x - DQ.y)*w/Hh) - 0.12, 0.0, 0.38));
    vec3 hc = mix(PAPERW, vec3(0.64, 0.65, 0.68), (1.0 - e)*hd);
    hc = mix(hc, INK, ink);
    vec2 mq = hq - vec2(0.044, -0.215);
    if (abs(mq.x) < 0.030 && mq.y < 0.0)
      hc = mix(hc, pick4(0.45 + (ch - 0.5)*0.9 + 0.3*sin(mq.y*90.0 + uT*5.0), vec3(0.08, 0.18, 0.74), vec3(0.20, 0.36, 0.93), vec3(0.55, 0.70, 1.0), vec3(1.0)), 1.0 - e);
    col = mix(col, hc, hs);
    if (hs > 0.5) plate = 0.0;
  }
  if (pr > 0.84){
    /* IV to V: the head stays, and the park leaves from around it by plates, one at a time: the ground, then the
       water, then the sky, each thinning out on the sheet's screen (a fixed blue-noise threshold to a cell) until
       the mark stands alone in its own eye's dark, V's first frame; last, its ink is printed again as V's */
    float t0 = plate < 0.5 ? 0.965 : 0.85 + (plate - 1.0)*0.04;
    float g = clamp((pr - t0)/0.045, 0.0, 1.0);
    if (g > 0.0 && bn(floor(gl_FragCoord.xy/(7.146*uDpr/3.0)) + 37.0 + plate*11.0) < g) col = sEye(p0, 0.0, gr, w0);
  }
  return col;
}

/* ---------- III. the corridor: planes with an opening, lit from their edges ---------- */
vec2 tpath(float z){
  float k = (1.0 - smoothstep(ZN - 3.5, ZN + 0.5, z))*smoothstep(-1.5, 1.5, z);
  return k*vec2(sin(z*0.47)*0.26 + sin(z*0.19 + 1.0)*0.16, cos(z*0.37)*0.15);
}
vec3 sTunnel(vec2 p, float cam, float gr, float w0){
  /* the lens of the leap, and how much it stretches one screen pixel (along the radius, the larger way) */
  float lens = 1.0 + 0.9*uVortex*dot(p, p);
  p *= 1.0 + uVortex*0.30*dot(p, p);
  float mk = 1.0 - smoothstep(ZN - 2.5, ZN + 0.4, cam + 1.0);
  vec2 cp = tpath(cam + 0.7) + uM*0.07*mk;
  vec3 fog = vec3(0.012, 0.012, 0.035);
  vec2 Ld = normalize(vec2(0.25, -1.0) + uM*1.2);
  vec3 col = vec3(0.0);
  float A = 0.0;
  /* the leap's three strands lie on a tube of radius RH down the corridor's path: the depth dd at which this
     pixel sees the tube, and how much of the strands there the frames in front of it let through (sT) */
  const float RH = 0.16;
  float dd = -1.0, sT = 1.0;
  if (uVortex > 0.001){
    dd = RH/max(length(p), 1e-3);
    for (int k = 0; k < 2; k++) dd = RH/max(length(p - (tpath(cam + dd) - cp)/dd), 1e-3);
  }
  float z0 = max(floor(cam) + 1.0, 1.0);
  for (int k = 0; k < 8; k++){
    float z = z0 + float(k);
    if (z > ZN + 0.5) break;
    float d = z - cam;
    if (d < 0.04) continue;
    vec2 q = p*d - (tpath(z) - cp);
    float m2 = smoothstep(6.5, 10.0, z);
    float m1 = smoothstep(1.5, 5.0, z);
    float ang = (z*0.55 + 0.2*sin(uT*0.13 + z*1.7))*(1.0 - m2) + uVortex*0.55*max(d - 0.6, 0.0);
    vec2 qr = rot(ang)*q;
    float R0 = 0.33 + 0.03*sin(z*2.1);
    float dC = length(qr) - R0;
    vec2 bb = abs(qr) - vec2(R0*0.9 - 0.09);
    float dB = length(max(bb, 0.0)) + min(max(bb.x, bb.y), 0.0) - 0.09;
    float sd = mix(dC, dB, m1*(1.0 - m2));
    if (m2 > 0.0) sd = mix(sd, sdSil(qr/0.74)*0.74, m2);
    float cv = cov(-sd, w0*d*lens);
    if (d < dd) sT *= 1.0 - cv;
    if (cv > 0.001){
      float t = sd/0.40 + gr*0.04;
      float lit = smoothstep(-0.7, 0.7, dot(normalize(q + 1e-5), Ld));
      vec3 c = mix(ramp(t*1.25, 13.0), ramp(t, 10.0 + mod(z, 3.0)), lit);
      float fg = 1.0 - exp(-max(d - 0.6, 0.0)*0.33);
      c = mix(c, fog, fg);
      col += (1.0 - A)*cv*c;
      A += (1.0 - A)*cv;
      if (A > 0.995) break;
    }
  }
  float dE = ZN + 1.5 - cam;
  if (A < 0.995){
    /* daylight at the far end: the clearing */
    vec3 bg = fog;
    if (dE > 0.0){
      /* the clearing seen down the corridor: its dots and pads print on the screen's pixels through the same view */
      gLandAt = vec3(cp, dE); gLandK = uVortex*0.30;
      bg = mix(sLand(p*dE + cp, 0.0, gr, w0*dE), fog, 1.0 - exp(-max(dE - 1.0, 0.0)*0.4));
      gLandAt = vec3(0.0, 0.0, 1.0); gLandK = 0.0;
    }
    col += (1.0 - A)*bg;
  }
  if (dd > 0.05 && dd < dE && sT > 0.002){
    /* the leap: three strands of light down the axis, after Mir's helix, drawn as ST-22's light helices: a core
       and two skirts of fixed width in CSS px (the sheet's light.core and light.glow, the second skirt five times
       wider, as its bloom), added to the corridor, never laid over it. They carry the speed: they wind as the
       camera runs, and the beads of light along them stream past */
    float zz = cam + dd;
    vec2 v = p - (tpath(zz) - cp)/dd;
    float rho = max(length(v), 1e-4);
    float phi = atan(v.y, v.x);
    float tw = zz*2.4 + uT*0.6;
    /* across the strand: arc length at this depth, foreshortened by how steeply the helix winds on screen */
    float kw = 2.4*RH/rho;
    float toPx = 1.0/(w0*uDpr*lens*sqrt(1.0 + kw*kw));
    /* where neighboring turns crowd closer than a few px, toward the far end, the strands give way to the fog */
    float gap = 2.0944*rho/kw/(w0*uDpr*lens);
    float far = smoothstep(5.0, 16.0, gap)*exp(-max(dd - 0.6, 0.0)*0.22);
    /* as the camera runs the strands turn forward; the light each left a moment ago trails behind it, over an
       angle that grows with the speed */
    float tl = 0.10 + 0.55*uVortex;
    for (int n = 0; n < 3; n++){
      float fn = float(n);
      float sa = mod(phi - tw - fn*2.0943951 + PI, 2.0*PI) - PI;
      float x = rho*abs(sa)*toPx;
      float trail = sa < 0.0 ? exp(sa/tl)*smoothstep(0.0, 6.0, x) : 0.0;
      if (x > 60.0 && trail < 0.01) continue;
      float x2 = x*x;
      float L = exp(-x2/(2.0*0.9*0.9)) + 0.62*exp(-x2/(2.0*3.52*3.52)) + 0.10*exp(-x2/(2.0*17.0*17.0));
      float bead = 0.40 + 0.60*pow(0.5 + 0.5*sin(zz*3.1 - fn*2.2 - uT*0.8), 3.0);
      vec3 ink = n == 0 ? vec3(0.780, 0.925, 1.000) : (n == 1 ? vec3(0.659, 0.914, 0.110) : vec3(0.902, 0.478, 0.725));
      col += ink*(L*1.15 + 0.42*trail*uVortex)*bead*far*sT*uVortex;
    }
  }
  return col;
}

/* ---------- I. one disc, one mark, the first rings ----------
   The night it hangs in is also the last thing on the page: the journey ends
   by coming back to this disc from far off, so ground and body are kept apart. */
/* the stars: each one device pixel, a few two by two, at most one to a 2 x 2 CSS px cell; seeded once, fixed to
   the screen, breathing slowly on the bodies' clock */
float stars(vec2 p, float w0){
  float cp = 2.0*uDpr;
  vec2 cell = floor(gl_FragCoord.xy/cp);
  float h = h21(cell + 41.0);
  if (h > 0.0019) return 0.0;
  float big = step(h, 0.00028);
  vec2 at = cell*cp + floor(vec2(h21(cell + 3.1), h21(cell + 7.7))*(cp - big));
  vec2 dp = floor(gl_FragCoord.xy) - at;
  if (dp.x < 0.0 || dp.y < 0.0 || dp.x > big || dp.y > big) return 0.0;
  float b = 0.45 + 0.55*h21(cell + 2.2);
  return b*(0.84 + 0.16*sin(gT*(0.3 + 0.9*h21(cell + 5.5)) + h*7000.0));
}
/* The night is read as heat: the first disc is the one source, and its light, spread into the dark, goes
   through a heat ramp of the page's own inks: cold is the page's ink, then deep blue, cobalt, teal, the page's
   lime, its yellow, and orange against the disc's rim. The halo is the whole rainbow near the disc; its outermost
   band, the deep blue, closes into a dark ring and the night beyond it is the page's ink. */
const vec3 HT[7] = vec3[7](vec3(0.043, 0.039, 0.071), vec3(0.031, 0.075, 0.290), vec3(0.110, 0.420, 1.000),
  vec3(0.224, 0.902, 0.769), vec3(0.714, 0.902, 0.329), vec3(0.965, 0.937, 0.133), vec3(1.000, 0.616, 0.180));
const float HTS[7] = float[7](0.0, 0.18, 0.40, 0.53, 0.66, 0.84, 1.0);
vec3 heat(float t){
  t = clamp(t, 0.0, 1.0);
  for (int i = 1; i < 7; i++){
    if (t <= HTS[i]) return mix(HT[i - 1], HT[i], (t - HTS[i - 1])/(HTS[i] - HTS[i - 1]));
  }
  return HT[6];
}
/* the first disc's light at p: its mask spread by distance past the rim (radius r, centered on c), a hot narrow
   corona over a wide cool glow that never climbs past cobalt and ends in the dark ring (0.24 to 0.46 u past the rim,
   at the night's depth). zs is the night's depth scale; 1 in I */
float heroRing(float x){ return 1.0 - smoothstep(0.24, 0.46, x); }
float heroLight(vec2 p, vec2 c, float r, float zs){
  float x = max(length(p - c) - r, 0.0)/zs;
  return 0.62*exp(-x/0.035) + (0.40*exp(-x/0.20) + 0.04*exp(-x/0.50))*heroRing(x);
}
/* I's night: the page's ink, warmed by the disc's light up to the front it has reached (fr), by slow lava-lamp
   swells and by the pointer; stars are the hot points. The disc has radius r about c, seen at depth scale zs;
   it is the intro, pr how far the scroll has carried I. The end comes back to this night: see heroBody */
vec3 heroNight(vec2 p, vec2 c, float r, float zs, float gr, float w0, float it, float pr, float fr){
  float dc = length(p - c);
  float reach = 1.0 - smoothstep(fr - w0, fr + w0, dc);
  float h = heroLight(p, c, r, zs)*it*reach;
  h += 0.10*(fbm(p*1.3 + vec2(0.0, gT*0.015)) - 0.50) + 0.05*exp(-length(p - uM)*2.6);
  vec3 col = heat(h + gr*0.02);
  col += vec3(1.0)*stars(p, w0)*0.55*it*(1.0 - smoothstep(0.1, 0.5, pr));
  return col;
}
/* the first disc of radius r about c, its mark at scale S, laid over its night col: first the echo rings, lines of
   equal heat round the disc (circles about it, spaced as the light falls off), only as far as the halo reaches: they
   end with it in the dark ring. K is how much of the night plate is still printed here (1 in I and in the end);
   where it has gone the bare stock shows */
vec3 heroDraw(vec3 col, vec2 p, vec2 c, float r, float S, float pr, float gr, float w0, float it, float zs, float K){
  vec2 q = (p - c)/S;
  float d = max(length(p - c) - r, 0.0)/S;
  float ph = log(d + 0.045)*4.2 - gT*0.09 - pr*3.0;
  float fw = 4.2/(d + 0.045)*(w0/S);
  float line = (1.0 - smoothstep(0.0, fw*1.4, abs(fract(ph) - 0.5)))*(1.0 - smoothstep(0.2, 0.5, fw));
  float lit = 0.3 + 0.7*exp(-length(p - uM)*1.6);
  float reach = 1.0 - smoothstep(uFront - w0, uFront + w0, length(p - c));
  col += heat(heroLight(p, c, r, zs) + 0.30)*line*exp(-d*0.9)*smoothstep(0.0, 0.02, d)*lit*0.30*it*(1.0 - pr)*reach
       *heroRing(max(length(p - c) - r, 0.0)/zs);
  if (K < 1.0) col = mix(PAPER*(1.0 - 0.02*fbm(p*2.2)), col, K);

  vec4 o = orb(p, c, r, 7.0, 1.7, gr, w0);
  col = mix(col, mix(o.rgb, PAPER, smoothstep(0.35, 0.9, pr)), o.a);

  vec4 m = mark(q, min(w0/S, 0.03), PAPER, INK, blinkT());
  /* it fades in as its white face first, then its ink over the white, and leaves the same way, so no ink is ever
     laid thin over the red disc (which would read as a dark red) */
  float ma = it*(1.0 - smoothstep(0.25, 0.55, pr))*K;
  col = mix(col, PAPER, m.a*smoothstep(0.0, 0.55, ma));
  col = mix(col, m.rgb, m.a*smoothstep(0.45, 1.0, ma));
  return col;
}
vec3 heroBody(vec3 col, vec2 p, float pr, float gr, float w0, float it, float zs){
  float S = 0.36*mix(0.6, 1.0, it)*exp(pr*2.6)*zs;
  float r = max(0.285*it*exp(pr*5.2)*zs, 1e-4);
  return heroDraw(col, p, vec2(0.0, 0.01) + uM*0.012, r, S, pr, gr, w0, it, zs, 1.0);
}
/* ---------- I's warp (Julia's hero tool, V08): each line of the title is a bubble in the disc's light ----------
   As a line opens it pushes the light out from behind itself, past the radius where the night is dark enough for
   white type at the contrast she set, so the title stays white and readable; the rings it pushes squeeze into the
   bubble's skin and bend, swirl and split around it. main.js draws the title into four small fields once per
   layout (heroFields; units 9 to 12), each line in its own channel (r the lead, g "Remember", b "When?"): the
   title grown by its margin, read tight (uWEdge) and wide (uWBub), and the set title's slope across and down
   (uWSx, uWSy; 0.5 is flat). Each frame it sends how open each line is and where it stands. Scrolling on, the
   letters leave and their impression stays in the light a while, rounding as it heals. */
uniform sampler2D uWEdge, uWBub, uWSx, uWSy, uWRaw;
uniform vec2 uWSr;       /* the set letters' field size (uWRaw, unit 13: the title as set, fine, for its print) */
uniform vec3 uWNR;       /* each line's peak in it */
uniform vec4 uWSz;       /* the edge field's size and the bubble field's, in texels */
uniform vec2 uWSg;       /* the slope fields' size */
uniform vec3 uWNE, uWNB; /* each line's peak in the edge and bubble fields */
uniform vec4 uWW[3];     /* each line: center and half size, buffer px, y up */
uniform vec3 uWO, uWOE;  /* each line's bubble, and its letter-scale bend, open 0 to 1 */
uniform vec3 uWP;        /* each line's print: how strongly its letters stay in the plate as it thins, 0 to 1 */
uniform vec4 uWA;        /* the parting radius (u, at the full intro), the leap's barrel, its reach (line sizes), its vortex (rad) */
uniform vec4 uWB;        /* the glyph push (CSS px at 1440 wide), swirl (rad), drift, the drift's scale (CSS px at 1440 wide) */
uniform vec4 uWC;        /* the color split, motion, speed, the disc's zoom */
uniform vec2 uWShift;    /* the title's parallax, buffer px, y up */
uniform vec3 uHeroC;     /* I's disc at rest: its center (u) and zoom */
/* a smooth (B-spline) read of a small field in four taps, so its slope has no creases at any scale */
vec4 wBsp(sampler2D t, vec2 uv, vec2 ts){
  vec2 st = uv*ts - 0.5, i = floor(st), f = st - i, f2 = f*f, f3 = f2*f;
  vec2 w0 = (1.0 - 3.0*f + 3.0*f2 - f3)/6.0, w1 = (4.0 - 6.0*f2 + 3.0*f3)/6.0, w2 = (1.0 + 3.0*f + 3.0*f2 - 3.0*f3)/6.0, w3 = f3/6.0;
  vec2 s0 = w0 + w1, s1 = w2 + w3, t0 = (i - 0.5 + w1/s0)/ts, t1 = (i + 1.5 + w3/s1)/ts;
  return s0.y*(s0.x*texture(t, t0) + s1.x*texture(t, vec2(t1.x, t0.y))) + s1.y*(s0.x*texture(t, vec2(t0.x, t1.y)) + s1.x*texture(t, t1));
}
/* the end of the tunnel, p(1 + k r^2) with its vortex, about one line, as far as that line is open */
vec2 wLeap(vec2 q, vec4 W, float o, float k, float a){
  if (W.z < 1.0 || o < 0.001) return q;
  vec2 d = q - W.xy, rr = d/(W.zw*uWA.z);
  float r2 = dot(rr, rr), f = exp(-0.5*r2)*o;
  return W.xy + rot(a*f)*d*(1.0 + k*r2*f);
}
/* where the night is read for this pixel: along dir at radius rs from the disc's center c (u), red and blue at rs -/+ ks */
struct HWarp { vec2 dir; float rs; float ks; float P; };
HWarp heroWarp(vec2 p, vec2 c, float it){
  HWarp h;
  vec2 rel0 = p - c; float r0 = length(rel0);
  h.dir = rel0/max(r0, 1e-5); h.rs = r0; h.ks = 0.0; h.P = 0.0;
  if (max(max(max(uWO.x, uWO.y), uWO.z), max(max(max(uWOE.x, uWOE.y), uWOE.z), max(max(uWP.x, uWP.y), uWP.z))) < 0.001) return h;
  vec2 fc = gl_FragCoord.xy, fs = fc - uWShift, uv = vec2(fs.x/uR.x, 1.0 - fs.y/uR.y);
  float T = gT*uWC.z, m = uWC.y*sin(T*0.9), k1440 = uR.x/1440.0;
  /* the leap lens; its vortex turns the other way here than in the tool, whose y runs down */
  float k = uWA.y*(1.0 + 0.3*m), a = -(uWA.w + 0.5*m);
  vec2 q = wLeap(wLeap(wLeap(fc, uWW[0], uWOE.x, k, a), uWW[1], uWOE.y, k, a), uWW[2], uWOE.z, k, a);
  /* the glyph lens: the letters' own slope */
  vec3 gx = wBsp(uWSx, uv, uWSg).rgb*2.0 - 1.0, gy = wBsp(uWSy, uv, uWSg).rgb*2.0 - 1.0;
  q += vec2(dot(gx, uWOE), -dot(gy, uWOE))*uWB.x*k1440*(1.0 + 0.25*m);
  /* the parting: the letters and their margin go first, the bubble around them heals after */
  vec3 fe = wBsp(uWEdge, uv, uWSz.xy).rgb/uWNE, fb = wBsp(uWBub, uv, uWSz.zw).rgb/uWNB;
  vec3 le = smoothstep(0.06, 0.5, fe);
  if (max(max(uWP.x, uWP.y), uWP.z) > 0.001){ vec3 pp = smoothstep(0.25, 0.6, wBsp(uWRaw, uv, uWSr).rgb/uWNR)*uWP; h.P = max(pp.x, max(pp.y, pp.z)); }
  vec3 bw = max(le*uWOE, smoothstep(0.04, 0.6, fb)*uWO);
  float B = max(bw.x, max(bw.y, bw.z));
  vec2 rel = (q - 0.5*uR)/uUnit - c;
  float r = length(rel), R0 = max(uWA.x*it, 1e-4);
  float dr = (max(r, R0) - r)*B, skin = 4.0*B*(1.0 - B);
  /* the skin: swirl with depth, a slow drift along the edge, the color split */
  vec2 np = fc/(uWB.w*k1440) + vec2(0.0, T*0.08);
  float n1 = vn(np) + 0.5*vn(np*2.03 + 7.1), n2 = vn(np + 13.7) + 0.5*vn(np*2.03 + 3.3);
  h.rs = r + dr + uWB.z*(n1/1.5 - 0.5)*skin*0.35*R0;
  float an = (uWB.y + 0.4*m)*dr/R0 + uWB.z*(n2/1.5 - 0.5)*skin*1.2;
  h.dir = rot(an)*(rel/max(r, 1e-5));
  h.ks = uWC.x*(0.06*dr + 0.009*uWC.w*skin + 0.04*length(q - fc)/uUnit);
  return h;
}
/* heroLight by radius d from the disc's center */
float heroLightR(float d, float r, float zs){
  float x = max(d - r, 0.0)/zs;
  return 0.62*exp(-x/0.035) + (0.40*exp(-x/0.20) + 0.04*exp(-x/0.50))*heroRing(x);
}
/* heroNight, read where the warp says: the light and the swells at the bent point, red and blue split; the stars and
   the pointer's warmth stay on the screen */
vec3 heroNightW(vec2 p, HWarp hw, vec2 c, float r, float zs, float gr, float w0, float it, float fr){
  vec2 pw = c + hw.dir*hw.rs;
  float sw = 0.10*(fbm(pw*1.3 + vec2(0.0, gT*0.015)) - 0.50) + 0.05*exp(-length(p - uM)*2.6) + gr*0.02;
  vec3 col;
  if (hw.ks < 1e-6){
    col = heat(heroLightR(hw.rs, r, zs)*it*(1.0 - smoothstep(fr - w0, fr + w0, hw.rs)) + sw);
  } else {
    vec3 rr = vec3(max(hw.rs - hw.ks, 0.0), hw.rs, hw.rs + hw.ks);
    vec3 L = vec3(heroLightR(rr.x, r, zs), heroLightR(rr.y, r, zs), heroLightR(rr.z, r, zs))*it*(1.0 - smoothstep(fr - w0, fr + w0, rr));
    col = vec3(heat(L.x + sw).r, heat(L.y + sw).g, heat(L.z + sw).b);
  }
  col += vec3(1.0)*stars(p, w0)*0.55*it;
  return col;
}
/* heroDraw, read where the warp says: the echo rings by the bent radius, so they bend with the light, and the disc
   at the bent point, so its rim gives way to the title too; the mark is never bent */
vec3 heroDrawW(vec3 col, vec2 p, HWarp hw, vec2 c, float r, float S, float gr, float w0, float it, float zs, float K){
  float d = max(hw.rs - r, 0.0)/S;
  float ph = log(d + 0.045)*4.2 - gT*0.09;
  float fw = 4.2/(d + 0.045)*(w0/S);
  float line = (1.0 - smoothstep(0.0, fw*1.4, abs(fract(ph) - 0.5)))*(1.0 - smoothstep(0.2, 0.5, fw));
  float lit = 0.3 + 0.7*exp(-length(p - uM)*1.6);
  float reach = 1.0 - smoothstep(uFront - w0, uFront + w0, hw.rs);
  col += heat(heroLightR(hw.rs, r, zs) + 0.30)*line*exp(-d*0.9)*smoothstep(0.0, 0.02, d)*lit*0.30*it*reach
       *heroRing(max(hw.rs - r, 0.0)/zs);
  if (K < 1.0) col = mix(PAPER*(1.0 - 0.02*fbm(p*2.2)), col, K);
  vec4 o = orb(c + hw.dir*hw.rs, c, r, 7.0, 1.7, gr, w0);
  col = mix(col, o.rgb, o.a);
  vec4 m = mark((p - c)/S, min(w0/S, 0.03), PAPER, INK, blinkT());
  float ma = it*K;
  col = mix(col, PAPER, m.a*smoothstep(0.0, 0.55, ma));
  col = mix(col, m.rgb, m.a*smoothstep(0.45, 1.0, ma));
  return col;
}
/* I to II: the disc stays. As the scroll carries I it takes its place and size as the first of II's discs (uOrb[0],
   set by main.js), while the night and the mark leave as a plate thinning to the bare stock: on the sheet's screen
   (PL-154's lattice), each dot of the plate shrinks and drops out at its own moment (a fixed blue-noise threshold,
   so the plate thins evenly), read at its center, the ones against the disc last. Where the warp has moved the
   light, the dots read the moved radius; and inside the title's letters, as they stood, they drop out sooner, so the title prints once more as bare stock in the thinning plate, the first of II's sheet. At
   the end of I the frame is II's first */
vec3 sHero(vec2 p, float pr, float gr, float w0){
  float it = uIntro*uIntro*(3.0 - 2.0*uIntro);
  float mv = smoothstep(0.12, 0.85, pr), f = smoothstep(0.20, 0.90, pr);
  vec2 c = mix(uHeroC.xy + uM*0.012, uOrb[0].xy, mv);
  float r = max(mix(0.285*uHeroC.z*it, uOrb[0].z, mv), 1e-4);
  float zs = uHeroC.z;
  HWarp hw = heroWarp(p, c, it);
  float bend = hw.rs - length(p - c);
  float K = 1.0;
  if (f > 0.0){
    K = 0.0;
    float cell = 7.146*uDpr/3.0;
    vec2 o = floor(gl_FragCoord.xy), i0 = floor(o/cell);
    for (int k = 0; k < 9; k++){
      vec2 id = i0 + vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
      vec2 cq = p + ((id + 0.5)*cell - o - 0.5)*w0;
      float T = (1.0 - f)*(1.15 + 0.55*exp(-2.2*max(length(cq - c) + bend - r, 0.0)/CS_F))*(1.0 - 0.6*hw.P);
      float g = clamp((T - 0.8*bn(id + 23.0))/0.35, 0.0, 1.0);
      if (g > 0.0 && plOpen(o, id, g, cell)){ K = 1.0; break; }
    }
  }
  vec3 col = K > 0.0 ? heroNightW(p, hw, c, r, zs, gr, w0, it, uFront) : vec3(0.0);
  col = heroDrawW(col, p, hw, c, r, r*0.36/0.285, gr, w0, it, zs, K);
  /* the bare stock is the sheet, and carries its grain */
  return grainPass(col, GRAIN_SHEET*f);
}

/* ---------- II. two, three, seven: discs that overprint where they meet ---------- */
vec3 sRel(vec2 p, float pr, float gr, float w0){
  /* the paper alone, white as the page's type is white, so the discs print on it at their own color */
  vec3 col = PAPER*(1.0 - 0.02*fbm(p*2.2));
  for (int i = 0; i < 7; i++){
    vec3 ob = uOrb[i];
    if (ob.z < 0.002) continue;
    /* the first is I's disc, in I's ink */
    vec4 o = orb(p, ob.xy, ob.z, i == 0 ? 7.0 : float(i), i == 0 ? 1.7 : float(i)*1.37 + 0.4, gr, w0);
    if (o.a <= 0.0) continue;
    col = mix(col, mix(o.rgb, o.rgb*col, 0.82), o.a);
  }
  if (uPortal > 0.0){
    /* the one disc becomes the corridor's first frame: its cut edge is held, and the frame's light, ST-19's ramp over
       the distance to that edge (reach a quarter of the frame), runs in from it across the disc's face; nothing is
       painted outside the edge. main.js carries the disc toward the camera until its edge leaves the frame, while
       the way through opens at its middle */
    float x = pow(uPortal/1.6, 1.0/2.4);
    float Rd = uOrb[6].z, dist = Rd - length(p);
    if (dist > -w0){
      float run = Rd*smoothstep(0.0, 0.45, x);
      vec3 fr = ramp(max(dist, 0.0)/(0.5*uH.y) + gr*0.03, 10.0);
      col = mix(col, fr, cov(-dist, w0)*(1.0 - smoothstep(run - 0.06, run, dist)));
    }
    float pa = cov(length(p) - uPortal, w0);
    if (pa > 0.0) col = mix(col, sTunnel(p, uCam, gr, w0), pa);
  }
  return col;
}

/* VIII's sheet, and the sheet that drops on VII to bring it: the page's paper white, as PL-154 prints on white */
vec3 statsGround(vec2 p, float gr){ return PAPERW; }

/* ---------- V-VI. the sheet: every inked cell carries the level of one field ---------- */
vec3 chartRules(vec3 col, vec2 p, float CW, float base, float HH, float w0, float a);   /* VIII's rules, defined below */
vec3 sPaper(vec2 p, float pr, float gr, float w0){
  float zt = smoothstep(0.42, 0.74, pr);
  float S = exp(mix(log(5.2), log(0.62), zt));
  vec2 focus = mix(uEyeC + vec2(0.07, 0.10), vec2(0.0), zt);
  float N = 46.0;
  /* at each rest (near, and the whole sheet) a cell is a whole number of device pixels and its edges fall on
     pixel edges; between the rests the sheet is moving */
  if (zt < 1e-4){
    vec3 r = paperRest(w0);
    focus = r.xy; S = r.z;
  } else if (zt > 1.0 - 1e-4){
    float S2 = max(1.0, floor(S/N/w0 + 0.5))*N*w0;
    vec2 o = floor(0.5*uR - focus*S2/w0 + 0.5);
    focus = (0.5*uR - o)*w0/S2;
    S = S2;
  }
  vec3 col = sheetCells(paperBase(p, gr), p/S + focus, S, focus, zt, w0, false);
  /* a fresh sheet drops over it, VIII's chart already printed on it (its rules here, its labels in the DOM), with
     ST-34's hard shadow: 4 CSS px under its edge, no blur, tone 0.35 */
  float wx = clamp((pr - 0.90)/0.10, 0.0, 1.0);
  if (wx > 0.0){
    float edge = mix(uH.y + 0.06, -uH.y - 0.06, wx*wx);
    float d = edge - p.y;
    col *= 1.0 - 0.35*(cov(d - 4.0*PXU, w0) - cov(d, w0));
    float sa = cov(d, w0);
    if (sa > 0.0){
      vec2 ps = vec2(p.x, p.y - (edge + uH.y + 0.06));
      float CW = min(uH.x*1.68, 1.6);
      vec3 sheet = chartRules(statsGround(p, gr), ps, CW, -uH.y + 0.17, uChartH, w0, 1.0);
      col = mix(col, sheet, sa);
    }
  }
  return col;
}

/* ---------- VIII. counts printed as dots, dropped onto a baseline ----------
   The bars print as PL-154 prints its counts, at Julia's preset (stipple-strand dpx 5, cell .794, den .605),
   in one ramp of the brand's greens (the waitlist button's, btn.js): deep green for answers, a light sage for
   recall, and the brand lime for the bar the figure names. */
const vec3 PL_DG = vec3(0.078, 0.388, 0.227);   /* #14633A, answers and the chart's rules */
const vec3 PL_PU = vec3(0.651, 0.808, 0.118);   /* #A6CE1E, the bar the figure names */
const vec3 PL_TE = vec3(0.498, 0.749, 0.557);   /* #7FBF8E, recall */
/* PL-154's screen, read in its deck's own units (a deck unit is a CSS px here; the preset was set where a unit is
   3 device px): square cells of 3 x .794 units (4.76 device px at a ratio of 2); a cell whose center is on the bar
   prints 3 x .605 x d dots, d .72 in the body and .98 in the top row; each dot is a square of whole device pixels,
   5/3 units (3 at a ratio of 2, Julia's 5 at 3), set anywhere in its cell, and prints only if its center is on the
   bar, so no dot is cut. The screen is one lattice for the whole sheet, laid from the chart's left end on its
   baseline, so every bar is a window on the same dots. o is the pixel's place on that lattice, the bar runs from x0
   to x1 and stands h tall on the baseline, all in device px.
   A bar fills (f, 0 to 1): its dots fall down their own columns from well above the frame (yt over the baseline is
   the frame's top), a row at a time from the foot up, each column a few rows ahead of or behind its neighbors, under
   gravity, each dot up to a row's moment late, and each stops where it prints; the last row lands at f = 1. */
const float BAR_T = 1.1;    /* seconds from the first row's fall to the last row's landing (main.js FILL) */
const float BAR_F = 0.46;   /* seconds a dot takes to fall from its start, a little above the frame, to the baseline */
const float BAR_J = 6.0;    /* how many rows a column's release may lag its neighbors' */
float barSpan(float yt, float h){ return max(1.15*yt, h + 1.0); }
float barDl(float span, float R, float cell){ return (BAR_T - BAR_F*sqrt(max(span - (R - 1.0)*cell, 0.0)/span))/(R + BAR_J); }
float pl154(vec2 o, float x0, float x1, float h, float f, float yt){
  float k = uDpr/3.0;
  float cell = 7.146*k;
  float n = max(1.0, floor(5.0*k + 0.5));
  float top = 6.6*k;
  float R = max(1.0, ceil(h/cell));
  float t = f*BAR_T;
  float span = barSpan(yt, h);
  float g = 2.0*span/(BAR_F*BAR_F);
  float dl = barDl(span, R, cell);
  /* the time since a row at this height let go, were it still falling here */
  float tr = t - BAR_F*sqrt(clamp((span - o.y)/span, 0.0, 1.0));
  float i0 = floor(o.x/cell);
  for (int i = -1; i <= 1; i++){
    float cx = i0 + float(i);
    if ((cx + 1.0)*cell < x0 || cx*cell > x1) continue;
    float lag = BAR_J*h21(vec2(cx, 5.7));
    /* the highest row of this column that has come down to this height: landed rows stand under o.y/cell, falling
       ones under the row whose drop has reached it */
    float r0 = floor(o.y/cell);
    if (f < 1.0) r0 = floor(min(r0, tr/dl - lag));
    for (int j = -2; j <= 1; j++){
      float r = r0 + float(j);
      if (r < 0.0 || r > R - 1.0) continue;
      vec2 id = vec2(cx, r);
      vec2 cc = (id + 0.5)*cell;
      if (cc.x < x0 || cc.x > x1 || cc.y > h) continue;
      /* how far above its place this dot still is */
      float D = 0.0;
      if (f < 1.0){
        float ts = t - (r + lag + h21(id + 3.3))*dl;
        D = ts > 0.0 ? max(0.0, span - r*cell - 0.5*g*ts*ts) : span - r*cell;
      }
      float m = (h - cc.y < top ? 0.98 : 0.72)*3.0*0.605;
      float kk = floor(m) + step(h21(id + 13.0), fract(m));
      for (int q = 0; q < 2; q++){
        float fq = float(q);
        if (fq >= kk) break;
        vec2 c = (id + vec2(h21(id*vec2(7.0, 1.0) + fq*31.0), h21(id*vec2(1.0, 5.0) + fq*17.0 + 7.0)))*cell;
        if (c.x < x0 || c.x > x1 || c.y < 0.0 || c.y > h) continue;
        vec2 rr = o - floor(c + vec2(0.0, D) - 0.5*n + 0.5);
        if (rr.x >= 0.0 && rr.y >= 0.0 && rr.x < n && rr.y < n) return 1.0;
      }
    }
  }
  return 0.0;
}
/* one bar, from the scene's units: org is where the lattice starts (the chart's left end on its baseline, carried
   with the bar when it moves), foot the bar's lower left corner on that baseline, f how far it has filled. Corner,
   size and lattice are put on whole device pixels */
float barInk(vec2 p, vec2 org, vec2 foot, vec2 size, float w0, float f){
  if (f <= 0.0) return 0.0;
  vec2 G = floor(gl_FragCoord.xy + (org - p)/w0 + 0.5);
  float x0 = floor((foot.x - org.x)/w0 + 0.5), x1 = x0 + floor(size.x/w0 + 0.5), h = floor(size.y/w0 + 0.5);
  vec2 o = floor(gl_FragCoord.xy) - G;
  float yt = uR.y - G.y + 8.0*uDpr;
  if (o.x < x0 - 8.0 || o.x > x1 + 8.0 || o.y < -8.0 || o.y > (f < 1.0 ? yt + 8.0 : h + 8.0)) return 0.0;
  return pl154(o, x0, x1, h, f, yt);
}
/* how tall a bar's stack stands at fill f, in scene units (the rows of its leading column that have landed), for the guides */
float barStack(float h, float f, float w0, float yt){
  if (f >= 1.0) return h;
  float cell = 7.146*uDpr/3.0*w0, R = max(1.0, ceil(h/cell)), span = barSpan(yt, h);
  float dl = barDl(span, R, cell);
  float t = f*BAR_T, lo = 0.0, hi = R;
  for (int i = 0; i < 9; i++){
    float r = floor(0.5*(lo + hi));
    if (r*dl + BAR_F*sqrt(max(span - r*cell, 0.0)/span) <= t) lo = r + 1.0; else hi = r;
  }
  return min(h, lo*cell);
}
/* a bar turning solid: its own dots grow and close on its own lattice (as barInk lays it), g 0 to 1 */
float barGrow(vec2 p, vec2 org, vec2 foot, vec2 size, float w0, float g){
  vec2 G = floor(gl_FragCoord.xy + (org - p)/w0 + 0.5);
  float x0 = floor((foot.x - org.x)/w0 + 0.5), x1 = x0 + floor(size.x/w0 + 0.5), h = floor(size.y/w0 + 0.5);
  vec2 o = floor(gl_FragCoord.xy) - G;
  if (o.x < x0 - 8.0 || o.x > x1 + 8.0 || o.y < -8.0 || o.y > h + 8.0) return 0.0;
  float cell = 7.146*uDpr/3.0;
  vec2 i0 = floor(o/cell);
  for (int k = 0; k < 9; k++){
    vec2 id = i0 + vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
    vec2 cc = (id + 0.5)*cell;
    if (cc.x < x0 || cc.x > x1 || cc.y < 0.0 || cc.y > h) continue;
    if (plOpen(o, id, g, cell)) return 1.0;
  }
  return 0.0;
}
/* the scale: guides at each quarter, 1 CSS px, dashed 2 on 4, and the baseline, 1 CSS px of the bars' green, on
   whole pixels. A guide stops short of a bar wherever the bar is. */
vec3 chartRules(vec3 col, vec2 p, float CW, float base, float HH, float w0, float a){
  if (a <= 0.0 || abs(p.x) > CW*0.5 + 0.03) return col;
  vec2 fp = floor(gl_FragCoord.xy);
  float lw = max(1.0, floor(uDpr + 0.5));
  float x0 = floor(gl_FragCoord.x + (-CW*0.5 - 0.03 - p.x)/w0 + 0.5);
  float pit = CW/9.0, bi = floor((p.x + CW*0.5)/pit), hw = pit*0.31, gap = 4.0*uDpr*w0;
  bool dash = mod(floor((fp.x - x0)/lw), 6.0) < 2.0;
  for (int k = 1; k <= 4; k++){
    float gy = base + HH*float(k)*0.25;
    float row = floor(gl_FragCoord.y + (gy - p.y)/w0 + 0.5);
    if (!dash || fp.y < row || fp.y >= row + lw) continue;
    /* the guide stops short of the bar's stack as far up as its rows have landed */
    float b1 = -1e9;
    if (bi >= 0.0 && bi <= 8.0){
      int i = int(bi);
      if (uBars[i] > 0.0 && uPct[i] > 0.0 && abs(p.x - (-CW*0.5 + (bi + 0.5)*pit)) < hw + gap)
        b1 = base + barStack(uPct[i]*HH, uBars[i], w0, uH.y - base + 8.0*uDpr*w0) + gap;
    }
    if (gy > b1) col = mix(col, PL_DG, 0.30*a);
  }
  float rb = floor(gl_FragCoord.y + (base - p.y)/w0 + 0.5);
  if (fp.y >= rb - lw && fp.y < rb) col = mix(col, PL_DG, a);
  return col;
}
vec3 sStats(vec2 p, float pr, float gr, float w0){
  float CW = min(uH.x*1.68, 1.6);
  float pit = CW/9.0;
  float base = -uH.y + 0.17;
  float HH = uChartH;
  vec3 col = chartRules(statsGround(p, gr), p, CW, base, HH, w0, 1.0);   /* printed before the sheet lands */
  float bi = floor((p.x + CW*0.5)/pit);
  if (bi >= 0.0 && bi <= 8.0){
    int i = int(bi);
    float pos = uBars[i];
    float xc = -CW*0.5 + (bi + 0.5)*pit;
    float hw = pit*0.31;
    float h = uPct[i]*HH;
    if (i < 8 || uFore < 0.5){
      if (pos > 0.0 && h > 0.0){
        float ink = barInk(p, vec2(-CW*0.5, base), vec2(xc - hw, base), vec2(2.0*hw, h), w0, pos);
        col = mix(col, abs(bi - uHot) < 0.5 ? PL_PU : (uKind[i] > 0.5 ? PL_TE : PL_DG), ink);
      }
    } else {
      /* IX is still to come: its expected height, dashed */
      vec2 b = vec2(p.x - xc, p.y - base - h*0.5);
      float dr = max(abs(b.x) - hw, abs(b.y) - h*0.5);
      col = mix(col, INKG, (1.0 - smoothstep(0.0, w0*1.4, abs(dr)))*step(0.5, fract((b.x + b.y)/0.016))*pos*0.8);
    }
  }
  return col;
}

/* ---------- IX. the cove, the sky, the night ----------
   The chart was a pier all along: nine bars of rising height are nine equal
   posts walking away to the left. The sheet takes dots until it is sea and
   sky, the posts step back into the distance, and we go through the row.
   Sky, cloud, coil and bead are after Mir's daydream of Julia's three skies. */

/* the sky as ST-33 prints it at Julia's preset: flat blue; under a rising edge,
   a white wedge; blue sprayed down into the white over the falloff, pink sprayed along the edge from above, a
   sparse white speckle in the blue; far overhead (at ys) the burst of sixteen rays, sprayed. q is (x, height
   above the horizon); off fixes the spray to the sky, so it slides with the sky and never swims. */
const vec3 SEA_N = vec3(0.08, 0.26, 0.75), SEA_F = vec3(0.22, 0.46, 0.89);
const vec3 WHT = vec3(0.980, 0.980, 0.969);
const vec3 PINK = vec3(0.98, 0.66, 0.64);
const vec3 LIMEY = vec3(0.86, 0.94, 0.43), GRN = vec3(0.05, 0.47, 0.30);
/* the sky scene's clouds in the scene's own clean inks: the dark cloud in a deep ultramarine (the sea's near ink, deepened), sprayed with the sky's
   own blue and white; the white clouds dotted in the airbrushed bellies' blue; the lavender clouds as the cove's.
   gHeat (0 in the cove, 1 in the sky scene) is kept for anything that must know the eye has lifted off the water. */
float gHeat = 0.0;
const vec3 CL0_G = vec3(0.063, 0.165, 0.612), CL0_D = SKY_H;   /* #102A9C: the sea's ink, deepened for depth */
const vec3 CL1_D = vec3(0.70, 0.76, 0.93);
const vec3 CLS = vec3(0.676, 0.712, 0.860);   /* the airbrushed clouds' shade: WHT 68 %, the dark cloud's ink 32 % */
const vec3 CLP = vec3(0.206, 0.364, 0.755);   /* their stipple: the dark cloud's ink 55 %, the first sky's blue 45 % */
const vec3 CL2_B = LAV_B, CL2_D = LAV_D;
/* the sky's fields, read at a point (and so at each dot's own center): the white wedge's edge at x, then how densely
   blue is sprayed down into the white, white speckled into the blue, pink along the edge and the burst at ys */
float csWe(float x){ return 0.070 + 0.090*clamp(0.5 - x*0.40, 0.0, 1.0) + 0.016*(vn(vec2(x*3.2, 3.1)) - 0.5); }
float csBlue(vec2 q){ float tE = csWe(q.x) - q.y; return tE > 0.0 ? (1.0 - smoothstep(-0.004, 0.8*CS_F, tE))*(0.9 + 0.2*vn(q/0.035)) : 0.0; }
float csSpeck(vec2 q){ float tE = csWe(q.x) - q.y; return tE > 0.0 ? 0.0 : 0.119*smoothstep(-2.8*CS_F, -0.6*CS_F, tE); }
float csPink(vec2 q){
  float tE = csWe(q.x) - q.y;
  return 0.25*(0.6 + 0.5*vn(q/vec2(0.078, 0.058) + 7.0))*smoothstep(-1.05*CS_F, -0.05*CS_F, tE)*(1.0 - smoothstep(0.2*CS_F, 1.1*CS_F, tE));
}
float csBurst(vec2 sv){
  float sr = length(sv);
  if (sr >= 0.80) return 0.0;
  float ray = pow(max(0.0, cos(atan(sv.y, sv.x)*16.0)), 2.6);
  return clamp(smoothstep(0.30, 0.03, sr)*0.95 + ray*smoothstep(0.70, 0.10, sr)*0.78, 0.0, 0.96);
}
vec3 coastSky(vec2 q, float ys, vec2 off){
  vec2 n = sprN(), pc = sprP(n);
  vec2 np = vec2(max(1.0, floor(1.15*1.35*uDpr + 0.5))), pp = sprP(np);
  vec3 sky = mix(SKY_H, SKY_T, smoothstep(0.10, 0.95, q.y));
  vec3 wht = WHT, pnk = PINK, bst = WHT;
  vec2 Q = gl_FragCoord.xy + off;
  float k = 1.0/uUnit, a;
  float tE = csWe(q.x) - q.y;     /* how far below the edge, into the white */
  vec3 col = tE > 0.0 ? wht : sky;
  if (tE > -3.0*CS_F){
    PRINT(a, Q, pc, 1.0, n, 0, 21.0, csBlue(q + DQ*k)); if (a > 0.5) col = sky;
    PRINT(a, Q, pc, 1.0, n, 0, 23.0, csSpeck(q + DQ*k)); if (a > 0.5) col = wht;
    PRINT(a, Q, pp, 1.0, np, 0, 25.0, csPink(q + DQ*k)); if (a > 0.5) col = pnk;
  }
  if (length(q - vec2(0.0, ys)) < 0.81){ PRINT(a, Q, pc, 1.0, n, 0, 27.0, csBurst(q + DQ*k - vec2(0.0, ys))); if (a > 0.5) col = bst; }
  return col;
}

/* how densely the comet's dust lies at p, behind the head hp along dir, the tail Ld long */
float cometDust(vec2 p, vec2 hp, vec2 dir, float Ld){
  vec2 r = p - hp;
  float al = -dot(r, dir), ac = dot(r, vec2(dir.y, -dir.x)), kd = al/Ld;
  if (al <= 0.0 || kd >= 1.0) return 0.0;
  float x = (ac - 0.010*al - 0.062*al*al)/(0.0055 + 0.060*al);
  return pow(1.0 - kd, 1.25)*exp(-x*x);
}
/* a comet goes up the sky ahead of the eye as it lifts from the water. uStar is its flight, 0 to 1, read from the
   scroll, or below 0 where there is none. It is drawn on the screen, not on the sky, so it keeps rising while the
   eye turns up after it; land and cloud pass in front of it. It has the two tails a comet has: a straight needle of
   light, and dust that lifts off the line and fans. */
vec3 comet(vec3 col, vec2 p, float w0){
  if (uStar < 0.0) return col;
  float u = uStar;
  float e = 0.5*u + 0.5*u*u*(3.0 - 2.0*u);
  vec2 A = vec2(0.70*uH.x, 0.20 - 0.10*uH.y), B = vec2(-0.62*uH.x, uH.y + 0.10);
  vec2 hp = mix(A, B, e) + vec2(0.0, 0.06*sin(PI*e));
  vec2 dir = normalize(B - A + vec2(0.0, 0.19*cos(PI*e)));
  vec2 r = p - hp;
  float al = -dot(r, dir);                  /* how far behind the head */
  float ac = dot(r, vec2(dir.y, -dir.x));   /* how far to the side of its line */
  float show = smoothstep(0.0, 0.05, u)*(1.0 - smoothstep(0.88, 1.0, u));
  float grow = smoothstep(0.0, 0.26, u);
  const float R = 0.0105;
  const vec3 HOT = vec3(1.0), ICE = vec3(0.78, 0.90, 1.0);
  if (al > 0.0 && al < 0.86 && ac > -0.03 && ac < 0.17){
    /* the dust: dots that stay where they were shed, thinning and warming as the head leaves them */
    float Ld = 0.84*grow + 1e-4, kd = al/Ld;
    if (kd < 1.0){
      float x = (ac - 0.010*al - 0.062*al*al)/(0.0055 + 0.060*al);
      float tone = pow(1.0 - kd, 1.25)*exp(-x*x);
      col = mix(col, PAPER, tone*0.24*show);
      float a;
      PRINT(a, p, 3.875*PXS, w0, dotN(vec2(3.875*PXS), vec2(w0)), 2, 71.0, cometDust(p + DQ*w0, hp, dir, Ld)*0.97);
      col = mix(col, mix(HOT, mix(PAPER, LAV_B, smoothstep(0.45, 1.0, kd)), smoothstep(0.0, 0.3, kd)), a*show);
      /* and a few larger motes among them that flicker before they go out */
      vec2 mq = p/0.0135, mi = floor(mq);
      float mh = h21(mi + 77.0);
      vec2 mf = mq - mi - 0.5 - (vec2(h21(mi + 1.3), h21(mi + 4.9)) - 0.5)*0.55;
      float mr = 0.11 + 0.15*(0.5 + 0.5*sin(uT*12.0 + mh*57.0));   /* under two flickers a second */
      col = mix(col, HOT, step(mh, tone*0.42)*cov(length(mf) - mr, w0/0.0135)*show);
    }
    /* the needle: straight behind the head, as wide as the head where it leaves it */
    float Li = 0.58*grow + 1e-4, ki = al/Li;
    if (ki < 1.0){
      float hw = R*(0.22*(1.0 - ki) + 0.78*exp(-al/0.042));
      /* its cover: the line, 2 hw wide, through the page's edge (a box 1.2 px wide), so as it thins below a
         pixel it fades by its width instead of breaking up */
      float ew = 0.5*EDGE*w0, ax = abs(ac);
      float cn = max(0.0, min(ax + hw, ew) - max(ax - hw, -ew))/(2.0*ew);
      col = mix(col, mix(HOT, ICE, smoothstep(0.04, 0.6, ki)), cn*pow(1.0 - ki, 0.6)*show);
    }
  }
  float dl = length(r);
  if (dl < 0.10){
    /* the head's thin coma, in dots */
    float a;
    PRINT(a, p + 0.11, 3.875*PXS, w0, dotN(vec2(3.875*PXS), vec2(w0)), 2, 75.0, exp(-dot(r + DQ*w0, r + DQ*w0)/0.0010)*0.80);
    col = mix(col, PAPER, a*show);
  }
  if (dl < 0.22){
    /* the head as ST-22 draws a light: a core and two skirts, the wide one five times the near, so the point is
       white only where its core is and the light falls off round it without a drawn rim */
    float sc = 0.42*R, sg = 2.9*sc;
    col = mix(col, HOT, exp(-0.5*dl*dl/(sc*sc))*show);
    col += ICE*(0.17*exp(-0.5*dl*dl/(sg*sg)) + 0.035*exp(-0.02*dl*dl/(sg*sg)))*show;
  }
  return col;
}

/* the water. Its foam is printed on the water, not on the screen: a lattice fixed to the sea (X across,
   Dw along, the way gone included) that thins by octaves with distance, as the river does (D-LP-010), so the
   screen pitch stays between 2.4 and 4.8 CSS px at every depth. Each dot is one whole block of device pixels,
   stretched like ST-33's foam and a step larger near. The foam is ST-33's at Julia's preset (waves 2, foam 1.28):
   a sparse speckle and a few broken streaks, not rows across the whole sea. */
const float CS_A0 = 0.010, CS_W0 = 0.012, CS_SEAM = 0.3;
float csFoam(float X, float Dw){
  float r = Dw*1.6 + 0.25*sin(X*0.9 + Dw*0.5);
  float ri = floor(r), fr = fract(r) - 0.5;
  float row = exp(-fr*fr/(2.0*0.045*0.045));
  float dash = smoothstep(0.56, 0.72, vn(vec2(X*0.75 + ri*7.1, ri*3.3)));
  return min(1.0, row*dash*0.75 + 0.022);
}
float seaDots(float X, float Dw, float D, float t, float K, float Hz, float L, vec2 sh){
  float PM = 2.4*uDpr;
  int ma = int(floor(log2(PM*D/(CS_A0*uUnit)))) - 1;
  int mw = int(floor(log2(PM*D*D/(CS_W0*K*uUnit)))) - 1;
  float sa = CS_A0*exp2(float(ma)), sw = CS_W0*exp2(float(mw));
  int ka0 = int(floor(X/sa + 0.5)), kw0 = int(floor(Dw/sw + 0.5));
  vec2 fp = floor(gl_FragCoord.xy);
  for (int j = -2; j <= 2; j++){
    for (int i = -1; i <= 1; i++){
      int ka = ka0 + i, kw = kw0 + j;
      float a = float(ka)*sa, dw = float(kw)*sw;
      float Dc = dw - t;
      if (Dc < 0.3) continue;
      vec2 id = vec2(a*997.0, dw*131.0);
      float h1 = h21(id + 1.3), h2 = h21(id + 5.1), h3 = h21(id + 9.7), h4 = h21(id + 13.1), h5 = h21(id + 17.9);
      float oa = log2(PM*Dc/(CS_A0*uUnit)), ow = log2(PM*Dc*Dc/(CS_W0*K*uUnit));
      if (float(ma + rvTz(ka)) < oa - CS_SEAM*h1 || float(mw + rvTz(kw)) < ow - CS_SEAM*h2) continue;
      if (h5 >= csFoam(a, dw)*(1.0 - 0.55*smoothstep(6.0, 30.0, Dc))) continue;
      a += (h3 - 0.5)*0.40*CS_A0*exp2(ceil(oa - 0.15));
      dw += (h4 - 0.5)*0.40*CS_W0*exp2(ceil(ow - 0.15));
      Dc = dw - t;
      vec2 cp = (vec2(a/Dc, Hz - K/Dc - L) - sh)*uUnit + 0.5*uR;
      vec2 sz = Dc < 1.6 ? vec2(2.2, 1.4) : (Dc < 4.0 ? vec2(1.7, 1.05) : vec2(1.15, 1.0));
      vec2 n = max(vec2(1.0), floor(sz*uDpr + 0.5));
      vec2 o = fp - floor(cp - 0.5*n + 0.5);
      if (o.x >= 0.0 && o.y >= 0.0 && o.x < n.x && o.y < n.y) return 1.0;
    }
  }
  return 0.0;
}
vec3 coveSea(float y, float X, float D, float t, float K, float Hz, float L, vec2 sh){
  float dep = max(-y, 1e-4);
  vec3 c = mix(SEA_F, SEA_N, smoothstep(0.02, 0.9, 1.0/D));
  c = mix(c, mix(SEA_F, WHT, 0.18), 1.0 - smoothstep(0.0, 0.012, dep));
  if (D < 60.0 && seaDots(X, D + t, D, t, K, Hz, L, sh) > 0.5) c = WHT;
  return c;
}

/* a dome as ST-33 lays its hills: lime-yellow inside, green sprayed up from below past a lit band, black
   sprayed on the shadowed underside, keyed in black (line.key, 1.5 px) along its top. e is the dome's own frame
   (its outline at |e| = 1), rr its radii in units, side where the light comes from (+1 the right). It returns its
   color and its cover, cut on the page's one edge. */
const vec4 MND[5] = vec4[5](
  vec4(-0.02, 0.070, 0.200, 0.085), vec4(0.10, 0.040, 0.180, 0.066), vec4(-0.14, 0.035, 0.150, 0.070),
  vec4(0.20, 0.012, 0.140, 0.046), vec4(0.04, 0.008, 0.120, 0.040));
/* a dome's green, sprayed up from below past its lit band, and its shadow, at a point e of its frame */
float domeG(vec2 e, vec2 rr, float side, float seed){
  float lb = 0.22*rr.y + 0.004, fl = 0.55*rr.y + 0.02;
  float g = (sqrt(max(1.0 - e.x*e.x, 0.0)) - e.y)*rr.y - lb + (vn(e*vec2(3.0, 2.2) + seed) - 0.5)*0.5*fl - side*e.x*0.12*fl;
  return smoothstep(0.0, fl, g);
}
float domeSh(vec2 e, float side){ return smoothstep(0.55, 1.0, length(e))*smoothstep(-0.35, 0.40, -e.y*0.6 - side*e.x*0.8); }
vec4 dome(vec2 e, vec2 rr, float side, vec2 off, float seed){
  vec2 n = sprN(), pc = sprP(n), Q = gl_FragCoord.xy + off, k = 1.0/(uUnit*rr);
  vec3 c = LIMEY;
  float a;
  PRINT(a, Q, pc, 1.0, n, 0, seed + 1.0, domeG(e + DQ*k, rr, side, seed)); if (a > 0.5) c = GRN;
  PRINT(a, Q, pc, 1.0, n, 0, seed + 2.0, 0.75*domeSh(e + DQ*k, side)); if (a > 0.5) c = INKD;
  float ce = length(e);
  float gd = length(vec2(e.x/rr.x, e.y/rr.y))/max(ce, 1e-4);
  float sd = (ce - 1.0)/max(gd, 1e-4);
  /* the key where the dome stands against sea or sky, its nib lifting as it comes round under the shoulder */
  float kw = 1.5*uDpr/uUnit*smoothstep(-0.30, -0.05, e.y);
  return vec4(mix(c, INKD, cov(-sd - kw, 1.0/uUnit)*step(1e-5, kw)), cov(sd, 1.0/uUnit));
}
/* how far out of a dome's frame its edge pixels reach */
float domeR(vec2 rr){ return 1.0 + 1.5/(uUnit*min(rr.x, rr.y)); }
/* a post's fields at b, measured from the middle of its foot (h its height, hwI its half width, fi its number);
   each is read at a dot's own center. The reflection's dashes, in one of its two inks (band 0 near, 1 far) */
float postRefl(vec2 b, float h, float hwI, float fi, float band){
  float k = -b.y/h;
  if (b.y >= 0.0 || k >= 0.75 || (k < 0.5) != (band < 0.5)) return 0.0;
  float sl = max(3.0*PXU, 0.10*hwI);
  float si = floor(-b.y/sl);
  float hs1 = h21(vec2(si, fi + 3.0)), hs2 = h21(vec2(si, fi + 7.0)), hs3 = h21(vec2(si, fi + 11.0));
  float ox = hwI*(0.30*sin(si*0.9 + uT*1.1 + fi) + (hs1 - 0.5)*0.5)*min(1.0, k*3.0 + 0.15);
  float hs = hwI*(0.50 + 0.50*hs2)*(1.0 - 0.35*k/0.75);
  return 0.78*pow(1.0 - k/0.75, 1.2)*step(hs3, 0.82 - 0.5*k)*step(abs(b.x - ox), hs);
}
/* foam at the foot, either side, and one ring going out */
/* a post's stipple: the shade round its curve and up from its tide line (0 to 1), and the light on its black side */
float postShade(vec2 b, float h, float hwI, float fi){
  float u = clamp(b.x/hwI, -1.0, 1.0);
  float lam = dot(vec2(u, sqrt(max(1.0 - u*u, 0.0))), vec2(-0.55, 0.835));
  float wan = vn(vec2(u*2.2 + fi*3.1, b.y/(hwI*1.6) + fi*5.0)) - 0.5;
  float sv = b.y - 0.5*h - (vn(vec2(b.x/hwI*1.3 + fi*7.0, fi)) - 0.5)*min(0.07*h, 0.6*hwI);
  float fP = min(0.20*h, 16.0*uDpr/uUnit)*(0.75 + 0.5*vn(vec2(b.x/hwI*2.0 + fi*11.0, 2.0)));
  /* the core shadow round the far side, eased again at the very edge by the sea's light */
  float tShade = (1.0 - smoothstep(-0.35, 0.62, lam + 0.20*wan))*(1.0 - 0.75*smoothstep(0.76, 0.94, u));
  float tTide = sv >= 0.0 ? pow(1.0 - smoothstep(0.0, fP, sv), 1.6) : 0.0;
  return max(tShade, tTide);
}
float postLit(vec2 b, float hwI){
  float u = clamp(b.x/hwI, -1.0, 1.0);
  return smoothstep(0.55, 0.95, dot(vec2(u, sqrt(max(1.0 - u*u, 0.0))), vec2(-0.55, 0.835)));
}
/* the light on the paint, toward the key light, and the sea's light caught on the far side (0 to 1) */
float postHi(vec2 b, float hwI){
  float u = clamp(b.x/hwI, -1.0, 1.0);
  return smoothstep(0.86, 1.0, dot(vec2(u, sqrt(max(1.0 - u*u, 0.0))), vec2(-0.55, 0.835)));
}
float postBack(vec2 b, float hwI){ float u = b.x/hwI; return smoothstep(0.70, 0.88, u)*(1.0 - smoothstep(0.93, 1.0, u)); }
/* the paint dipping into the black under the tide line, in stipple */
float postSink(vec2 b, float h, float hwI, float fi){
  float sv = b.y - 0.5*h - (vn(vec2(b.x/hwI*1.3 + fi*7.0, fi)) - 0.5)*min(0.07*h, 0.6*hwI);
  float fP = min(0.20*h, 16.0*uDpr/uUnit)*(0.75 + 0.5*vn(vec2(b.x/hwI*2.0 + fi*11.0, 6.0)));
  return sv < 0.0 ? 0.80*pow(1.0 - smoothstep(0.0, 0.6*fP, -sv), 1.8) : 0.0;
}
/* the silhouette, in stipple: dark dots dense along the edge and thinning out into the sea, so no edge is a drawn
   line; ew and fy are the bands inside and outside the contour, in u */
float postEdge(vec2 b, float h, float hwI, float ew, float fy){
  if (b.y < 0.0 || b.y > h) return 0.0;
  float ax = abs(b.x) - hwI;
  return ax < 0.0 ? 0.92*smoothstep(-ew, 0.0, ax) : 0.55*pow(1.0 - smoothstep(0.0, fy, ax), 2.0);
}
/* the same round the top: sd the distance out of the cap's ellipse */
float capEdge(vec2 b, float h, float hwI, float ew, float fy){
  vec2 rr = vec2(hwI, hwI*0.30), ec = vec2(b.x, b.y - h)/rr;
  float ce = length(ec), gd = length(vec2(ec.x/rr.x, ec.y/rr.y))/max(ce, 1e-4), sd = (ce - 1.0)/max(gd, 1e-4);
  if (ec.y < 0.0 && sd > 0.0 && abs(ec.x) < 0.98) return 0.0;   /* the front arc frays up into the top, never down the post */
  return sd < 0.0 ? 0.92*smoothstep(-ew, 0.0, sd) : 0.55*pow(1.0 - smoothstep(0.0, fy, sd), 2.0);
}
float postFoam(vec2 b, float hwI, float fi){
  if (b.y >= 0.0) return 0.0;
  float fd = 0.65*(1.0 - smoothstep(0.0, 2.4*hwI, abs(b.x)))*(1.0 - smoothstep(0.0, 0.28*hwI + 4.0*PXU, -b.y));
  float rr = length(vec2(b.x, b.y*3.2))/hwI;
  float ph = fract(uT*0.16 + fi*0.37);
  return max(fd, exp(-pow((rr - 1.2 - ph*1.8)/0.10, 2.0))*(1.0 - ph)*0.80);
}
vec3 stamp(vec3 col, vec2 P, vec2 foot, float hgt, float idx){
  vec2 uv = (P - foot)/hgt + vec2(0.5, 0.0);
  if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0){ vec4 sp = sprite(idx, uv); if (sp.a > 0.5) return sp.rgb; }
  return col;
}

/* VIII to IX: the world comes in on the chart's own screen (PL-154's lattice, laid from the chart's left end on its
   baseline). Each cell opens at its own moment, read at its center: first against the bars, thinning away from them
   over ST-33's falloff (its reach wandering along the edge), then everywhere, and each grows until the cells close and the sheet is the world. bar is the
   nearest bar as it stands (center, half size); f runs 0 to 1 */
float coveSpray(vec2 p, vec2 org, float f, float w0, vec4 bar){
  if (f <= 0.0) return 0.0;
  if (f >= 1.0) return 1.0;
  vec2 G = floor(gl_FragCoord.xy + (org - p)/w0 + 0.5);
  vec2 o = floor(gl_FragCoord.xy) - G;
  float cell = 7.146*uDpr/3.0;
  vec2 i0 = floor(o/cell);
  for (int k = 0; k < 9; k++){
    vec2 id = i0 + vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
    vec2 cq = p + ((id + 0.5)*cell - o - 0.5)*w0;           /* the cell's center, in the scene */
    vec2 bd = max(abs(cq - bar.xy) - bar.zw, 0.0);
    float reach = CS_F*(0.45 + 1.1*vn(cq/0.06 + 3.1));      /* the falloff wanders along the edge, as a hand spray does */
    float T = f*1.45 - 0.30 + 0.55*exp(-2.2*length(bd)/reach);
    float g = clamp((T - 0.8*h21(id + 41.0))/0.35, 0.0, 1.0);
    if (g > 0.0 && plOpen(o, id, g, cell)) return 1.0;
  }
  return 0.0;
}

vec3 sCove(vec2 p, float pr, float gr, float w0){
  vec2 sh = uShake*0.014*vec2(sin(uT*83.0), cos(uT*67.0));
  p += sh;
  float CW = min(uH.x*1.68, 1.6), pit = CW/9.0, base = -uH.y + 0.17, HH = uChartH, hw = pit*0.31;
  float K = HH*1.22, Hz = base + K;                       /* eye height, horizon */
  float m = smoothstep(0.06, 0.30, pr);                   /* chart to distance */
  float fl = smoothstep(0.02, 0.20, pr);                  /* sheet to world */
  float tu = clamp((pr - 0.30)/0.58, 0.0, 1.0);
  float t = 2.7*tu*tu*(3.0 - 2.0*tu);                     /* the way gone, the nearest post standing at 1 */
  float lx = clamp((pr - 0.70)/0.30, 0.0, 1.0);
  float L = (Hz + uH.y + 0.45)*lx*lx*(3.0 - 2.0*lx);      /* then the eye lifts and the world slides down */
  vec2 P = vec2(p.x, p.y + L);
  vec2 offS = (sh + vec2(0.0, L - Hz))*uUnit - 0.5*uR;     /* the sky's spray lattice, fixed to the horizon */
  float kw = 1.5*uDpr*w0;                                 /* line.key */
  float xc0 = -CW*0.5 + 0.5*pit, xc8 = -CW*0.5 + 8.5*pit;
  float bv = (xc0 - PCT[0]*xc8)/(1.0 - PCT[0]);           /* where the row vanishes */
  float av = xc8 - bv;

  vec3 col = chartRules(statsGround(p, gr), p, CW, base, HH, w0, 1.0 - smoothstep(0.02, 0.12, pr));
  /* the bar nearest this point as it stands, for the spray that brings the world in against the bars */
  vec4 nb = vec4(0.0, 0.0, -1.0, -1.0);
  if (fl > 0.0 && fl < 1.0){
    float bd = 1e9;
    for (int i = 0; i < 9; i++){
      if (uPct[i] <= 0.0 || (i == 8 && uFore > 0.5)) continue;
      float zi = 1.0/PCT[i], sc = 1.0/(zi - t);
      float x = mix(-CW*0.5 + (float(i) + 0.5)*pit, (av + bv*zi)*sc, m);
      float by = mix(base, Hz - K*sc, m) - L;
      vec2 hs = vec2(hw*mix(1.0, sc, m), 0.5*HH*mix(uPct[i], sc, m));
      vec2 c = vec2(x, by + hs.y);
      float dd = length(max(abs(p - c) - hs, 0.0));
      if (dd < bd){ bd = dd; nb = vec4(c, hs); }
    }
  }

  if (fl > 0.0){
    vec3 wc;
    float y = P.y - Hz;
    if (y > 0.0){
      wc = comet(coastSky(vec2(P.x, y), 2.0*uH.y + 1.35, offS), p, w0);
      for (int k = 0; k < 2; k++){
        vec2 rr = k == 0 ? vec2(0.34, 0.034) : vec2(0.40, 0.030);
        vec2 e = (vec2(P.x + t*0.012, y) - vec2(k == 0 ? 0.18*uH.x : 1.02*uH.x, 0.0))/rr;
        if (length(e) < domeR(rr)){ vec4 dm = dome(e, rr, 0.4, offS, 41.0 + float(k)*7.0); wc = mix(wc, mix(dm.rgb, SKY_H, 0.10), dm.a); }
      }
    } else {
      float D = K/max(-y, 1e-4);
      wc = coveSea(y, P.x*D, D, t, K, Hz, L, sh);
      /* the horizon, keyed as ST-33 keys it */
      wc = mix(wc, INKD, cov(-y - kw, w0));
    }
    /* a rower and a duck */
    float d1 = 1.8 - t, d2 = 1.3 - t;
    if (d1 > 0.2) wc = stamp(wc, P, vec2((-0.35 + 0.05*sin(uT*0.21))/d1, Hz - (K + 0.02 - 0.004*sin(uT*1.6))/d1), 0.20/d1, 8.0);
    if (d2 > 0.2) wc = stamp(wc, P, vec2((0.80 + 0.03*sin(uT*0.3))/d2, Hz - (K + 0.008 - 0.003*sin(uT*2.1))/d2), 0.09/d2, 7.0);
    /* the headland, and who sits on it */
    float gh = 9.5/(9.5 - t);
    vec2 A = vec2((bv + 0.16)*gh, Hz - K/9.5*gh);
    if (P.y > A.y && P.x < A.x + 0.40*gh){
      for (int k = 0; k < 5; k++){
        vec2 rr = MND[k].zw*gh;
        vec2 e = (P - A - MND[k].xy*gh)/rr;
        if (length(e) < domeR(rr)){ vec4 dm = dome(e, rr, 0.4, offS, 51.0 + float(k)*5.0); wc = mix(wc, dm.rgb, dm.a); }
      }
      wc = stamp(wc, P, A + vec2(-0.02, 0.150)*gh, 0.050*gh, 12.0);
      wc = stamp(wc, P, A + vec2(0.10, 0.098 + 0.002*sin(uT*2.2))*gh, 0.078*gh, 19.0);
      wc = stamp(wc, P, A + vec2(0.20 + 0.02*sin(uT*0.3), 0.054)*gh, 0.040*gh, step(0.5, fract(uT*2.2)));
    }
    col = mix(col, wc, coveSpray(p, vec2(-CW*0.5, base), fl, w0, nb));
  }

  /* the posts, far to near, as ST-33 draws them: green over black, the black stippled up into the green and in from
     the side away from the light, a lit top, a key down both sides and round the top, foam sprayed at the foot, one
     ring of foam going out, and a reflection sprayed in broken bands. Printed without edge blending: every edge is a
     pixel's edge and every dot a whole one, placed by blue noise. Each post's spray and stipple is fixed to its foot. */
  vec2 n = sprN(), pc = sprP(n), nf = sprNF(), pf = sprP(nf);
  for (int i = 0; i < 9; i++){
    float fi = float(i);
    float zi = 1.0/PCT[i];
    float d = zi - t;
    if (d < 0.06) continue;
    float sc = 1.0/d;
    float x = mix(-CW*0.5 + (fi + 0.5)*pit, (av + bv*zi)*sc, m);
    float by = mix(base, Hz - K*sc, m) - L;
    float hwI = hw*mix(1.0, sc, m);
    /* a bar stands as tall as its count; a post as tall as its distance makes it. A slot with no count
       has no height on the sheet, so its post grows out of the water as the sheet becomes the sea. */
    float h = HH*mix(uPct[i], sc, m);
    if (h < 1e-4) continue;
    vec2 b = vec2(p.x - x, p.y - by);
    if (abs(b.x) > hwI*3.4 + 8.0*w0 || b.y > h + hwI*0.5 + kw || b.y < -max(h, hwI*1.2)) continue;
    float nr = smoothstep(0.06, 0.16, d);
    float wet = m*fl*nr;
    bool hot = abs(fi - uHot) < 0.5;
    /* the paint: green, with butter yellow and violet among them along the row (2, 6 and 8 yellow, 4 violet), so every
       window shows all three; the hot one violet */
    vec3 up = hot || i == 4 ? VIOLET : (i == 2 || i == 6 || i == 8 ? vec3(0.96, 0.91, 0.42) : vec3(0.047, 0.54, 0.335));
    vec2 offP = (sh - vec2(x, by))*uUnit - 0.5*uR;
    /* the key: ST-33's post key at Julia's preset (1.3 x ink .75 x max(.6, scale) of its plate px, 1.5 CSS px on a
       near post), in whole device px */
    float kp = max(1.0, floor(1.5*uDpr*clamp(mix(1.0, sc, m), 0.6, 1.0) + 0.5))*w0;
    vec2 Qp = gl_FragCoord.xy + offP;
    float rch = max(3.875*PXS, 5.0*PXU), a;   /* the reach of the post's stipple past its contour */
    if (wet > 0.0 && b.y < 4.0*PXU){
      /* its reflection: the post upside down, black first, cut by the swell into dashes, each its own
         width and drift, fewer and thinner going down; each dot takes its band's color at its center */
      PRINT(a, Qp, pc, 1.0, n, 0, 70.0 + fi, postRefl(b + DQ*w0, h, hwI, fi, 0.0)*wet); if (a > 0.5) col = vec3(0.03, 0.09, 0.30);
      PRINT(a, Qp, pc, 1.0, n, 0, 70.0 + fi, postRefl(b + DQ*w0, h, hwI, fi, 1.0)*wet); if (a > 0.5) col = up*0.55;
      /* foam at the foot, either side, and one ring going out */
      PRINT(a, Qp, pf, 1.0, nf, 0, 80.0 + fi, postFoam(b + DQ*w0, hwI, fi)*wet); if (a > 0.5) col = WHT;
    }
    if (b.y > -rch && b.y < h + rch && abs(b.x) < hwI + rch){
      /* the chart's dots (PL-154), then the same dots growing on the bar's own lattice until they close into the
         post; once it stands solid and keyed they are done */
      float sm = smoothstep(0.0, 0.6, m);
      vec2 org = vec2(x - hwI - (fi + 0.5)*pit + hw, by);
      float dt = ((i < 8 || uFore < 0.5) && uBars[i] > 0.0 && sm < 1.0) ? barInk(p, org, vec2(x - hwI, by), vec2(2.0*hwI, h), w0, uBars[i]) : 0.0;
      float solid = sm >= 1.0 ? step(abs(b.x), hwI)*step(b.y, h)*step(0.0, b.y)
                  : (sm > 0.0 ? barGrow(p, org, vec2(x - hwI, by), vec2(2.0*hwI, h), w0, sm) : 0.0);
      /* shaded as a round thing is stippled: the light from the upper left, the shade following the curve of the
         post (dense at its far edge, gone before the middle) and wandering a little up its length; the wet black meets
         the paint along a tide line that rises and falls, and climbs it in stipple; on the black, the lit side catches
         a sparse stipple of the paint's own dark. Each dot reads its tone at its own center */
      float sp = max(2.0, floor(2.2*uDpr + 0.5)), sn = max(1.5, floor(1.6*uDpr + 0.5));
      float spU = sp*w0, ew = min(1.2*spU, 0.25*hwI), fy = min(1.1*spU, 0.25*hwI + 0.5*spU);
      float tide = b.y - 0.5*h - (vn(vec2(b.x/hwI*1.3 + fi*7.0, fi)) - 0.5)*min(0.07*h, 0.6*hwI);
      vec3 pcol = tide < 0.0 ? INKD : up;
      float ink, lt;
      if (tide >= 0.0){
        /* the paint: the core shadow and the tide's black in dark dots; the lit side in lighter ones */
        PRINT(ink, Qp, sp, 1.0, postShade(b, h, hwI, fi) > 0.75 ? sn + 1.0 : sn, 4, 90.0 + fi, postShade(b + DQ*w0, h, hwI, fi)*0.96);
        if (ink > 0.5) pcol = INKD;
        else {
          PRINT(lt, Qp, sp, 1.0, sn, 4, 96.0 + fi, max(postHi(b + DQ*w0, hwI)*0.30, postBack(b + DQ*w0, hwI)*0.26));
          if (lt > 0.5) pcol = postBack(b, hwI) > 0.3 ? mix(up, SEA_F, 0.45) : mix(up, WHT, 0.30);
        }
      } else {
        /* the black: the paint dipping under the tide line, the lit side's paint dark, the sea's light on the far side */
        PRINT(ink, Qp, sp, 1.0, sn, 4, 94.0 + fi, max(postLit(b + DQ*w0, hwI)*0.42, postSink(b + DQ*w0, h, hwI, fi)));
        if (ink > 0.5) pcol = postSink(b, h, hwI, fi) > 0.2 ? up : mix(INKD, up, 0.30);
        else {
          PRINT(lt, Qp, sp, 1.0, sn, 4, 98.0 + fi, postBack(b + DQ*w0, hwI)*0.30);
          if (lt > 0.5) pcol = mix(INKD, SEA_F, 0.42);
        }
      }
      /* the silhouette in stipple: a dot of the key's ink where the edge's tone says, inside or out over the sea */
      float ed = 0.0;
      if (sm >= 1.0){ PRINT(ed, Qp, sp, 1.0, sn, 4, 92.0 + fi, postEdge(b + DQ*w0, h, hwI, ew, fy)); }
      if (ed > 0.5) pcol = INKD;
      else if (sm < 1.0) pcol = hwI - abs(b.x) < kp ? INKD : pcol;
      vec3 c = mix(hot ? PL_PU : (uKind[i] > 0.5 ? PL_TE : PL_DG), pcol, m);
      col = mix(col, c, max(max(dt, solid), ed)*nr);
    }
    float capA = smoothstep(0.5, 0.9, m)*nr;
    if (capA > 0.0){
      vec2 rr = vec2(hwI, hwI*0.30);
      vec2 ec = vec2(b.x, b.y - h)/rr;
      float ce = length(ec);
      float gd = length(vec2(ec.x/rr.x, ec.y/rr.y))/max(ce, 1e-4);
      float sd = (ce - 1.0)/max(gd, 1e-4);
      float sp = max(2.0, floor(2.2*uDpr + 0.5)), sn = max(1.5, floor(1.6*uDpr + 0.5));
      float spU = sp*w0, ew = min(1.2*spU, 0.25*hwI), fy = min(1.1*spU, 0.25*hwI + 0.5*spU);
      if (sd < fy + spU){
        vec3 top = mix(up, WHT, 0.32);
        /* the top: lit, with a few of the paint's own dots toward the far side; its rim in stipple as the sides are */
        float td, ce2;
        vec2 Qc = gl_FragCoord.xy + offP;
        PRINT(td, Qc, sp, 1.0, sn, 4, 88.0 + fi, smoothstep(0.2, 1.0, (b.x + DQ.x*w0)/hwI)*0.30);
        if (td > 0.5) top = up;
        PRINT(ce2, Qc, sp, 1.0, sn, 4, 92.0 + fi, capEdge(b + DQ*w0, h, hwI, ew, fy));
        if (ce2 > 0.5) top = INKD;
        col = mix(col, top, max(step(sd, 0.0), ce2)*capA);
      }
    }
    if (i == 8 && uFore > 0.5 && m < 0.6){
      /* IX stood as a forecast: its outline goes as the post arrives */
      vec2 bb = vec2(b.x, b.y - h*0.5);
      float dr = max(abs(bb.x) - hwI, abs(bb.y) - h*0.5);
      col = mix(col, INKG, (1.0 - smoothstep(0.0, w0*1.4, abs(dr)))*step(0.5, fract((bb.x + bb.y)/0.016))*uBars[8]*0.8*(1.0 - smoothstep(0.0, 0.6, m)));
    }
  }
  return col;
}

/* a cloud in its own square, v from -1 to 1 across and -.56 to .56 up, one unit across the same on the screen both
   ways: its lobes (CLA, CLR) joined by a small smooth union, so the cusps between billows stay crisp but never pinch.
   cloudSD gives the signed distance to its outline, in v; it also leaves the billow in front at v: how far its face is
   turned to the sun (gBL, -1 to 1) and how deep it lies in the shadow of a billow in front of it, just past that
   billow's edge (gBC: what makes the cloud read as layered) */
const int NL = ${NLB};
const vec4 CLA[${NCL * NLB}] = vec4[${NCL * NLB}](${CLA_SRC});
const vec4 CLR[${NCL * NLB}] = vec4[${NCL * NLB}](${CLR_SRC});
/* a near cloud leaving by its own edge: every lobe draws in toward the cloud's middle together, the outer ones a
   little ahead of those at its heart, so the outline keeps its billows at every moment and the cloud closes in on
   itself until it is gone. gLS holds each lobe's scale while one is leaving (gLeave); gCI is the cloud being read */
const vec2 CLC = vec2(0.0, -0.06);
float gLS[NL];
bool gLeave = false;
int gCI = 0;
float gBL = 0.0, gBC = 0.0;
void cloudLeave(float g){
  gLeave = g > 0.0;
  for (int k = 0; k < NL; k++){ float o = 0.16*(1.0 - min(abs(CLA[gCI*NL + k].x), 1.0)); gLS[k] = 1.0 - smoothstep(o, o + 0.8, g); }
}
float cloudSD(vec2 v){
  float D = 9.0, df = 9.0, dout = 9.0;
  vec2 lf = vec2(0.0);
  for (int k = 0; k < NL; k++){
    vec4 L = CLA[gCI*NL + k], P = CLR[gCI*NL + k];
    vec2 c = L.xy, r = L.zw;
    if (gLeave){ float sk = gLS[k]; if (sk < 1e-3) continue; c = CLC + (c - CLC)*sk; r *= sk; }
    vec2 lv = (v - c)/r;
    float l = length(lv) + 1e-6;
    float d = (l - 1.0 - P.x*(abs(cos(P.z*atan(lv.y, lv.x) + P.y)) - 0.6366))*min(r.x, r.y);
    float h = max(0.05 - abs(D - d), 0.0)/0.05;
    D = min(D, d) - h*h*0.0125;
    if (d < 0.0){ df = d; lf = lv; dout = 9.0; } else dout = min(dout, d);
  }
  gBL = clamp(dot(lf, vec2(0.53, 0.85)), -1.0, 1.0);
  /* the shadow a billow casts on the one behind it, just past its own edge */
  gBC = df < 0.0 ? (1.0 - smoothstep(0.0, 0.085, dout))*smoothstep(0.01, 0.045, -D) : 0.0;
  return D;
}
/* a cloud's stipple: one ink on the sky's own lattice (Q, buffer px, fixed to the sky), so its dots keep the sheet's
   pitch and size however near the cloud comes; the cloud is only the frisket and the field of tone. The tone is read
   at each dot's center (v + DQ x S, S one buffer pixel in v); a dot whose center is inside prints whole, over the
   outline if it falls on it, and the dots where the tone passes .3 print a pixel larger. Tone gathers toward the
   outline and along the contours where a billow lies over the one behind, and the billows' faces turned from the sun
   take more: so the stipple draws each cloud as billows piled on billows. */
float cloudTone(vec2 v, float ty, float layer){
  float D = cloudSD(v);
  if (D > 0.0) return 0.0;
  float e = smoothstep(-0.15, 0.0, D), ed = smoothstep(-0.07, 0.0, D);
  float shd = smoothstep(0.35, -0.85, gBL);
  if (ty < 0.5) return layer < 0.5 ? clamp(0.28 + 0.40*max(e, 0.85*gBC) + 0.14*max(gBL, 0.0), 0.0, 0.9) : 0.40*ed + 0.22*gBC*max(gBL, 0.0);
  float belly = smoothstep(0.08, -0.30, v.y);
  if (ty < 1.5) return clamp(0.70*belly*(0.45 + 0.55*shd) + 0.30*gBC + 0.16*shd*e, 0.0, 0.85);
  return clamp(0.66*belly*(0.55 + 0.45*shd) + 0.30*gBC, 0.0, 0.8);
}
/* the tone of the small dots (big 0) or of the larger ones (big 1) */
float cloudToneS(vec2 v, float ty, float layer, float big){ float t = cloudTone(v, ty, layer); return (t > 0.3) == (big > 0.5) ? t : 0.0; }
float cloudDots(vec2 v, float ty, vec2 S, vec2 Q, float layer){
  float pc = max(2.0, floor(3.4*uDpr + 0.5)), n = max(1.0, floor(1.7*uDpr + 0.5)), sd = 61.0 + 2.0*ty + 2.0*layer + float(gCI)*0.37, a, b;
  PRINT(a, Q, pc, 1.0, n, 3, sd, cloudToneS(v + DQ*S, ty, layer, 0.0));
  PRINT(b, Q, pc, 1.0, min(n + 1.0, pc - 1.0), 3, sd, cloudToneS(v + DQ*S, ty, layer, 1.0));
  return max(a, b);
}
/* the airbrushed cloud's shade at v, 0 to 1: its belly, its outline, each billow's face turned from the sun and the
   contour where it lies over the one behind */
float cloudShade(vec2 v, float D){
  float belly = smoothstep(0.10, -0.32, v.y);
  float shd = smoothstep(0.30, -0.90, gBL);
  return clamp(0.62*belly + 0.30*smoothstep(-0.10, 0.0, D) + 0.26*shd*(0.4 + 0.6*belly) + 0.42*gBC, 0.0, 1.0);
}
float cloudShadeT(vec2 v){
  float D = cloudSD(v);
  if (D > 0.0) return 0.0;
  float belly = smoothstep(0.06, -0.30, v.y);
  return 0.19*gBC + 0.12*smoothstep(0.0, -0.9, gBL)*belly + 0.04*belly;
}
/* the cloud at v: its fill and its cover, cut on the page's edge (S: one buffer pixel in v); its stipple comes back in
   d1 and d2 (ink, cover). 0 navy with cornflower stipple, 1 white with a blue-gray belly, 2 lavender with soft violet,
   4 airbrushed: white, the shade sprayed in a tint of the dark cloud's ink, and where the shade is deepest a stipple
   of that ink on the first sky's lattice, so the second sky's clouds are printed as the first sky's were. */
vec4 cloud(vec2 v, float ty, vec2 S, vec2 Q, out vec4 d1, out vec4 d2){
  float D = cloudSD(v);
  float mk = cov(D, abs(S.y));
  vec3 col;
  d1 = vec4(0.0); d2 = vec4(0.0);
  if (ty > 3.5){
    float sh = cloudShade(v, D);
    col = mix(WHT, CLS, sh);
    col = mix(col, WHT, smoothstep(0.25, 0.95, gBL)*(1.0 - smoothstep(-0.08, 0.0, D))*0.55*(1.0 - gBC));
    float pc = max(2.0, floor(3.4*uDpr + 0.5)), n = max(1.0, floor(1.7*uDpr + 0.5)), a;
    PRINT(a, Q, pc, 1.0, n, 3, 67.0 + float(gCI)*0.37, cloudShadeT(v + DQ*S));
    d1 = vec4(CLP, a);
    return vec4(col, mk);
  }
  if (ty < 0.5){
    col = CL0_G;
    d1 = vec4(CL0_D, cloudDots(v, ty, S, Q, 0.0));
    d2 = vec4(WHT, cloudDots(v, ty, S, Q, 1.0));
    return vec4(col, mk);
  }
  if (ty < 1.5){
    col = WHT;
    d1 = vec4(CL1_D, cloudDots(v, ty, S, Q, 0.0));
    return vec4(col, mk);
  }
  col = CL2_B;
  d1 = vec4(CL2_D, cloudDots(v, ty, S, Q, 0.0));
  return vec4(col, mk);
}
const int NC = 17;
const vec4 CLD[NC] = vec4[NC](
  vec4(-0.56, -0.42, 1.00, 0.86), vec4(0.58, -0.40, 1.06, 0.86), vec4(-0.48, -0.30, 1.40, 0.84), vec4(0.46, -0.31, 1.46, 0.84),
  vec4(0.86, -0.06, 1.66, 0.80), vec4(-0.86, -0.12, 1.72, 0.74), vec4(-0.62, -0.30, 2.40, 0.78), vec4(0.68, -0.26, 2.80, 0.78),
  vec4(-0.74, -0.14, 3.30, 0.74), vec4(0.58, -0.22, 3.80, 0.82), vec4(-0.48, -0.28, 4.30, 0.78),
  vec4(0.50, 0.22, 5.4, 0.62), vec4(-0.62, 0.20, 6.2, 0.64), vec4(0.10, -0.62, 7.1, 0.66), vec4(-0.62, 0.40, 8.0, 0.62),
  vec4(0.70, -0.32, 8.9, 0.64), vec4(-0.30, -0.46, 9.7, 0.62));
const float CTY[NC] = float[NC](0.0, 0.0, 1.0, 1.0, 0.0, 2.0, 1.0, 0.0, 2.0, 1.0, 0.0, 4.0, 4.0, 4.0, 4.0, 4.0, 4.0);

/* the cloth's sett, one repeat across the first disc, mirrored about its middle: the disc's own heat, woven. From the
   middle out: the dark check (the page's ink, the opening the end pushes through), deep blue, teal, a line of ink,
   lime, yellow, orange, a line of ink, and the disc's pinks at the rim, so the cloth carries the halo it rests in.
   Thirty-six threads to a half; every stripe is two threads or more, so the 2/2 twill steps through it and no stripe
   breaks into dashes */
vec3 sett(float x){
  float m = abs(fract(x) - 0.5)*2.0;
  if (m < 0.305) return INK;                                  /* 11 */
  if (m < 0.36) return vec3(0.031, 0.075, 0.290);             /* 2, deep blue */
  if (m < 0.47) return vec3(0.224, 0.902, 0.769);             /* 4, teal */
  if (m < 0.53) return INK;                                   /* 2 */
  if (m < 0.64) return vec3(0.714, 0.902, 0.329);             /* 4, lime */
  if (m < 0.70) return vec3(0.965, 0.937, 0.133);             /* 2, yellow */
  if (m < 0.81) return vec3(1.000, 0.616, 0.180);             /* 4, orange */
  if (m < 0.865) return INK;                                  /* 2 */
  if (m < 0.95) return vec3(1.000, 0.239, 0.467);             /* 3, the disc's pink */
  return vec3(1.000, 0.549, 0.796);                           /* 2, its light pink */
}


/* ST-22's shade ramp, p10.js line 9: [theta, base factor, white mix], eased between stops */
const vec3 RST[18] = vec3[18](vec3(0.0, .75, .19), vec3(.25, .68, .12), vec3(.5, .47, .17), vec3(.72, .75, .07), vec3(.9, .98, 0.0), vec3(1.3, 1.0, 0.0),
  vec3(1.55, .72, .07), vec3(1.75, .44, .13), vec3(2.05, .88, .055), vec3(2.4, .58, .12), vec3(2.75, .32, .08), vec3(3.14, .18, .06),
  vec3(3.6, .07, .04), vec3(4.2, .04, .035), vec3(4.71, .04, .035), vec3(5.3, .08, .04), vec3(5.8, .34, .1), vec3(6.2832, .75, .19));
vec2 rampST(float th){
  vec3 a = RST[0], b = RST[1];
  for (int i = 0; i < 17; i++){ if (th >= RST[i].x){ a = RST[i]; b = RST[i + 1]; } }
  float t = clamp((th - a.x)/max(b.x - a.x, 1e-4), 0.0, 1.0); t = t*t*(3.0 - 2.0*t);
  return mix(a.yz, b.yz, t);
}

/* the coil's print unit. ST-22 gives its lengths in plate px (u); here u is 1.5 buffer px, and every one of them is
   taken from it: the frisket edge (.797 u, the page's 1.2 px edge), the light helices' cores and skirts (1.3 u, 3.8 u,
   19 u), the cut ends' glow (3 u, 13 u), the beads' halo (6 u), the spray streaks (34 u), the mottle (7.5 u at
   quarter size) and the grain's blur (.75 u). Its bloom (7 u, 10.5 px) is the page's bloom radius at the 2x buffer. */
const float SU = 1.5;
const vec3 RIB = vec3(0.0, 179.0, 57.0)/255.0, RIMI = vec3(4.0, 98.0, 67.0)/255.0;
const vec3 TG = vec3(1.0 - 0.35*(1.0 - 237.0/255.0), 1.0 - 0.35*(1.0 - 73.0/255.0), 1.0 - 0.35*(1.0 - 18.0/255.0));
const vec3 LUMA = vec3(0.299, 0.587, 0.114);
const float CZA = 3.2, CZB = 13.2;     /* where the band starts and stops along the axis: it comes up from a long low run */
/* the road: ST-22's band laid along a road through the sky instead of round one axis. Its middle line winds left and
   right, rises and dips, and climbs toward the sun's vanishing point; each piece of it is a straight cut across the
   road in the plane z (as ST-22 cuts its ends), banked into its turn the way a track is banked (its side tilts so the
   road's normal leans with the turn's pull against a steady fall), and widest at the height of each turn. The camera
   keeps flying down the axis at the same speed; the road winds round its line. */
const int RVAR = 0;
const float RW0 = 0.085;
const vec3 RLK = vec3(0.4815, 0.5885, -0.6491);            /* the key light: (.45, .55, .70) toward the eye */
const float HWK = 1.15;                                     /* the helices' turn, rad a unit of road */
const vec3 RLE = vec3(0.80, 0.98, 0.52);                   /* the lifted edge's light: the lime helix's, toward white */
void roadAt(float z, out vec2 C, out vec2 C1, out vec2 B, out float w){
  float t = z - 5.0, ph = 2.4*t - 0.055*t*t - 0.6, dp = 2.4 - 0.11*t;
  float E = smoothstep(CZB + 0.3, CZB - 2.6, z);
  float sp = sin(ph), cp = cos(ph);
  float A = RVAR == 0 ? 0.22 + 0.05*t : 0.26 + 0.05*t;
  float X = E*A*sp, X1 = E*A*dp*cp, ax = -X*dp*dp;
  float Y, Y1, ay;
  if (RVAR == 0){
    float sy = sin(1.3*z + 0.3);
    float ta = clamp((5.6 - z)/2.4, 0.0, 1.0);
    Y = -0.36 + 0.29*smoothstep(4.5, CZB, z) + 0.06*sy*E - 0.30*ta*ta*(3.0 - 2.0*ta);
    Y1 = 0.078*cos(1.3*z + 0.3)*E + 0.04 + 0.75*ta*(1.0 - ta); ay = -0.1014*sy*E;
  } else {
    Y = -0.30 + 0.20*smoothstep(4.5, CZB, z) + 1.5*X*X; Y1 = 3.0*X*X1 + 0.03; ay = 3.0*(X1*X1 + X*ax);
  }
  C = vec2(X, Y); C1 = vec2(X1, Y1);
  B = normalize(vec2(0.5*ay + (RVAR == 0 ? 1.6 : 0.7), -0.5*ax));
  /* and, as a ribbon does, it rolls a little about its own line between the turns */
  float tw = 0.22*sin(1.45*z + 2.0)*E;
  B = B + tw*vec2(-B.y, B.x);
  B /= sqrt(1.0 + tw*tw);
  w = RW0*(1.0 + 0.18*abs(sp));
}
float crs(vec2 a, vec2 b){ return a.x*b.y - a.y*b.x; }
/* the road at this pixel, worked out once and laid later at its own depths among the clouds and beads: up to two
   layers of band (the road seen through its own gel where it crosses itself), each with its gel (gRK) and its own light
   (gRE) at its depth (gRZ); what lies behind the farthest takes the band's bloom (gCA); over the nearest, the glow of
   its cut ends (gCF). gCZ the nearest depth (99 where there is none), gCC its cover, gCO how many px this pixel lies
   out of the band. */
vec3 gCA = vec3(0.0), gCF = vec3(0.0);
vec3 gRK[2], gRE[2];
float gRZ[2];
int gRN = 0;
float gCZ = 99.0, gCC = 0.0, gCO = 99.0, gCG = 99.0;
/* a cloud is a body, not a sheet: where the band runs into one, the cloud's fill is laid again over it, thickening
   from nothing a fifth of a unit in front of the cloud to the cloud's own cover at it, so the band goes into the cloud
   instead of being cut by a line where it crosses */
vec4 gCD = vec4(0.0);
const float CLT = 0.20;
/* light added to a color, rolled off against the headroom it lands on, so it never goes past .96 */
vec3 addLight(vec3 c, vec3 l){ vec3 h = max(vec3(0.96) - c, vec3(1e-4)); return c + h*(1.0 - exp(-l/h)); }
/* one layer of band where the ray crosses the road's cut at z: its cover, and its color through ST-22's ramp */
void roadHit(vec2 s, float z, float cam, float w0, float A2){
  vec2 C, C1, B, w2C, w2C1, B2; float w, w2;
  roadAt(z, C, C1, B, w);
  roadAt(z + 1e-3, w2C, w2C1, B2, w2);
  vec2 Bd = (B2 - B)*1e3; float wd = (w2 - w)*1e3;
  float d = z - cam;
  vec2 q = s*d - C;
  float u = dot(q, B)/w;
  /* how u and z move with the pixel: the cut through z holds the ray (F = 0), so dz/ds = -dF/ds / dF/dz */
  float Fz = crs(s - C1, B) + crs(q, Bd);
  vec2 dzs = -d*vec2(B.y, -B.x)/(abs(Fz) > 1e-6 ? Fz : 1e-6);
  float uz = (dot(s - C1, B) + dot(q, Bd))/w - u*wd/w;
  vec2 dus = d*B/w + uz*dzs;
  float gu = max(length(dus), 1e-6), gz = max(length(dzs), 1e-6);
  /* px out across its side: along the cut it is (|u| - 1) w / d; across the edge no less than a quarter of that, so a
     cut seen end on, where dz/ds runs away, cannot pull a far pixel onto the band */
  float xo = max(abs(u) - 1.0, 0.0)*max(1.0/gu, 0.25*w/d)/w0;
  float ea = (z - CZA)/gz/w0, eb = (CZB - z)/gz/w0;         /* px in from each end */
  float o = length(vec2(xo, max(-min(ea, eb), 0.0)));
  /* the cut ends' glow (ST-22's under-light, 3 u and 13 u), from the nearest place the pixel lies by an end */
  if (o < gCO){ gCO = o; gCG = d; }
  float g2a = xo*xo + ea*ea, g2b = xo*xo + eb*eb, s1 = 3.0*SU, s2 = 13.0*SU;
  float rg = 0.8*(exp(-0.5*g2a/(s1*s1)) + exp(-0.5*g2b/(s1*s1))) + 0.55*(exp(-0.5*g2a/(s2*s2)) + exp(-0.5*g2b/(s2*s2)));
  if (rg > 1e-3 && d <= gCG + 1e-4) gCF = max(gCF, (RIMI*0.6 + vec3(60.0, 75.0, 105.0)/255.0)*rg);
  float cc = clamp((1.0 - abs(u))/(gu*0.797*SU*w0) + 0.5, 0.0, 1.0)*clamp(ea/(0.797*SU) + 0.5, 0.0, 1.0)*clamp(eb/(0.797*SU) + 0.5, 0.0, 1.0);
  if (cc <= 0.0 || gRN >= 2) return;
  /* the face turned to us, and its light: ST-22's 18-stop ramp over the angle its normal makes, keyed so a face turned
     up and to the right, to the sun, is the full-bright stop; a face turned down takes the under-light */
  vec3 T = vec3(C1, 1.0);
  vec3 nU = normalize(vec3(-B.y, B.x, B.y*T.x - B.x*T.y));
  vec3 nv = dot(nU, vec3(s, 1.0)) < 0.0 ? nU : -nU;
  /* the band is crowned a little across its width, its face leaning out toward each edge, so its light and its sheen
     run along it as streaks */
  nv = normalize(nv + 0.42*clamp(u, -1.0, 1.0)*vec3(B, 0.0));
  /* the angle between the face and the key light (upper right, from behind the eye, as the beads are lit) runs the
     ramp from its full-bright stop: a face banked to the light goes through ST-22's bands of light as it turns */
  float th = 1.30 + acos(clamp(dot(nv, RLK), -1.0, 1.0));
  vec2 rm = rampST(th);
  float dn = max(0.0, -nv.y), bl = dn*dn*dn*0.28;
  float lamp = mix(1.0 - 0.38, 1.0, smoothstep(0.0, 0.7, gl_FragCoord.x/uR.x));
  float acx = u/gu/w0;                                       /* px across the band from its middle */
  float st = 1.0 + (vn(vec2(acx/(34.0*SU), z*0.6)) - 0.5)*0.12;   /* the gun's passes, 34 u streaks along the band */
  vec3 cr = RIB*rm.x*lamp + vec3(rm.y) + RIMI*bl;
  /* the gel's sheen: where the face turns the key light to the eye, a broad soft lift toward white that slides along
     the road as it banks */
  vec3 hv = normalize(RLK - normalize(vec3(s, 1.0)));
  float gl = pow(max(dot(nv, hv), 0.0), 22.0);
  cr = mix(cr, vec3(0.93, 0.98, 0.88), 0.50*gl);
  /* the edge turned from the light keeps a dark lip of the rim ink (1.6 u), so the band reads as a strip with an edge */
  float sl = dot(vec3(B, 0.0), RLK) >= 0.0 ? -1.0 : 1.0;
  float dk = max(1.0 - u*sl, 0.0)/gu/w0;
  cr = mix(cr, RIMI*0.85, 0.42*exp(-0.5*dk*dk/(2.56*SU*SU)));
  /* the edge a turn lifts catches the light: a core and a skirt (1.3 u, 3.8 u) along the raised side, as strong as the
     bank is steep and the face is turned to the light */
  float sg = B.y >= 0.0 ? 1.0 : -1.0;
  float de = max(1.0 - u*sg, 0.0)/gu/w0;
  float lit = smoothstep(0.06, 0.40, abs(B.y))*smoothstep(-0.2, 0.6, dot(nv, RLK));
  cr += RLE*lit*(0.75*exp(-0.5*de*de/(1.69*SU*SU)) + 0.22*exp(-0.5*de*de/(14.44*SU*SU)));
  float c2 = cc*A2;
  gRK[gRN] = (1.0 - c2 + c2*TG)*(1.0 - 0.84*c2);
  gRE[gRN] = cr*c2*st;
  gRZ[gRN] = d;
  gRN++;
}
/* a helix of radius r round the road's middle line, its angle HWK z + a0 (a little over one turn in the road's length
   ahead, so each runs along the band, over its face, out past an edge and under it): the point where it stands in the cut at z */
vec2 helixAt(float z, float r, float a0, out vec2 B){
  vec2 C, C1; float w;
  roadAt(z, C, C1, B, w);
  float a = HWK*z + a0;
  return C + r*(cos(a)*B + sin(a)*vec2(-B.y, B.x));
}
/* how many px this pixel lies from that helix, where its ray crosses the helix's line along the cut between za and zb
   (ga, gb its sides): the crossing by false position, and the distance across it from how the crossing moves with the
   pixel, as for the band; d the crossing's depth */
float helixPx(vec2 s, float cam, float w0, float r, float a0, float za, float zb, float ga, float gb, out float d){
  vec2 B, B2;
  float z = za - ga*(zb - za)/(gb - ga);
  vec2 H = helixAt(z, r, a0, B);
  float g = crs(s*(z - cam) - H, B);
  if ((g > 0.0) == (ga > 0.0)){ za = z; ga = g; } else { zb = z; gb = g; }
  z = za - ga*(zb - za)/(gb - ga);
  H = helixAt(z, r, a0, B);
  vec2 H2 = helixAt(z + 1e-3, r, a0, B2);
  vec2 Hd = (H2 - H)*1e3, Bd = (B2 - B)*1e3;
  d = z - cam;
  vec2 q = s*d - H;
  float Fz = crs(s - Hd, B) + crs(q, Bd);
  vec2 dzs = -d*vec2(B.y, -B.x)/(abs(Fz) > 1e-6 ? Fz : 1e-6);
  vec2 gu = d*B + (dot(s - Hd, B) + dot(q, Bd))*dzs;
  return abs(dot(q, B))/max(length(gu), 0.25*d)/w0;
}
void coilAt(vec2 s, float cam, float w0, float A2){
  gCA = vec3(0.0); gCF = vec3(0.0); gCZ = 99.0; gCC = 0.0; gCO = 99.0; gCG = 99.0; gCD = vec4(0.0); gRN = 0;
  gRZ[0] = 99.0; gRZ[1] = 99.0;
  /* nothing of the road, its helices or its bloom stands this high on the screen */
  if (A2 <= 0.0 || uDbg > 1.5 || s.y > 0.16) return;
  const int NS = 44;
  float z0 = max(CZA - 1.0, cam + 0.03), z1 = CZB + 1.0;
  if (z1 <= z0) return;
  float dz = (z1 - z0)/float(NS);
  vec2 C, C1, B; float w;
  float gp = 0.0, zp = z0;
  /* ST-22's three light helices, wound round the road's middle line at radii a little past its edges, so each passes
     over the band, out past an edge and under it: lime, pink, ice. Each is found where the ray crosses the line through
     it along the cut (gh = g + r sin a), its light read from how far across that line the pixel lies; a helix met before
     any band is in front, one met after is seen through the gel. Their angles turn by one step's rotation (er). */
  const vec3 HR = vec3(1.22, 1.42, 1.12)*RW0, HP = vec3(2.1, 4.3, 6.5);
  vec2 er = vec2(cos(HWK*dz), sin(HWK*dz));
  vec2 e0 = vec2(cos(HWK*z0 + HP.x + uT*0.4), sin(HWK*z0 + HP.x + uT*0.4));
  vec2 e1 = vec2(cos(HWK*z0 + HP.y + uT*0.4), sin(HWK*z0 + HP.y + uT*0.4));
  vec2 e2 = vec2(cos(HWK*z0 + HP.z + uT*0.4), sin(HWK*z0 + HP.z + uT*0.4));
  vec3 hgp = vec3(0.0), hup = vec3(0.0);
  vec3 front = vec3(0.0), back = vec3(0.0);
  vec3 HX[3] = vec3[3](vec3(168.0, 233.0, 28.0)/255.0, vec3(230.0, 122.0, 185.0)/255.0, vec3(199.0, 236.0, 255.0)/255.0);
  for (int i = 0; i <= NS; i++){
    float z = z0 + float(i)*dz;
    roadAt(z, C, C1, B, w);
    vec2 q = s*(z - cam) - C;
    float g = crs(q, B), ub = dot(q, B);
    vec3 hg = g + HR*vec3(e0.y, e1.y, e2.y), hu = ub - HR*vec3(e0.x, e1.x, e2.x);
    if (i > 0){
      for (int j = 0; j < 3; j++){
        if ((hg[j] > 0.0) == (hgp[j] > 0.0)) continue;
        float f = hgp[j]/(hgp[j] - hg[j]), zr = mix(zp, z, f), dr = zr - cam;
        if (dr < 0.02 || abs(mix(hup[j], hu[j], f))/dr/w0 > 520.0) continue;
        float dpx = helixPx(s, cam, w0, HR[j], HP[j] + uT*0.4, zp, z, hgp[j], hg[j], dr);
        float sc = 1.0/max(dr, 0.35);
        float sgc = max(1.3*SU*sc, 0.9), sgg = max(3.8*SU*sc, 2.0);
        float I = 0.80*(1.3*SU/sgc)*exp(-0.5*dpx*dpx/(sgc*sgc))
                + (3.8*SU/sgg)*(0.17*exp(-0.5*dpx*dpx/(sgg*sgg)) + 0.035*exp(-0.02*dpx*dpx/(sgg*sgg)));
        zr = cam + dr;
        vec3 L = HX[j]*I*smoothstep(CZA - 0.3, CZA + 0.5, zr)*(1.0 - smoothstep(CZB - 0.6, CZB + 0.4, zr));   /* ST-22's taper at a light's ends */
        if (gRN > 0) back += L; else front += L;
      }
    }
    hgp = hg; hup = hu;
    e0 = vec2(e0.x*er.x - e0.y*er.y, e0.x*er.y + e0.y*er.x);
    e1 = vec2(e1.x*er.x - e1.y*er.y, e1.x*er.y + e1.y*er.x);
    e2 = vec2(e2.x*er.x - e2.y*er.y, e2.x*er.y + e2.y*er.x);
    if (i > 0 && (g > 0.0) != (gp > 0.0)){
      /* the crossing, by false position on the road itself */
      float za = zp, zb = z, ga = gp, gb = g;
      for (int r = 0; r < 2; r++){
        float zr = za - ga*(zb - za)/(gb - ga);
        roadAt(zr, C, C1, B, w);
        float gr = crs(s*(zr - cam) - C, B);
        if ((gr > 0.0) == (ga > 0.0)){ za = zr; ga = gr; } else { zb = zr; gb = gr; }
      }
      roadHit(s, za - ga*(zb - za)/(gb - ga), cam, w0, A2);
    }
    gp = g; zp = z;
  }
  /* the lights together are held under +30 levels of luma over what they land on (a soft knee), so a core keeps its
     ink and never goes to white; the band's bloom is its light past its sides and ends (bloom.radius, gain .0415),
     the emissive mask */
  float lt = dot(back + front + gCF, LUMA);
  float kc = lt > 1e-5 ? (30.0/255.0)*(1.0 - exp(-lt*255.0/30.0))/lt : 1.0;
  gCA = (back*kc + RIB*0.9*bloom(gCO))*A2;
  gCF = (front + gCF)*kc*A2;
  gCC = 0.0;
  for (int k = 0; k < 2; k++) if (k < gRN) gCC = max(gCC, 1.0 - gRK[k].r);
  gCC = clamp(gCC/0.84, 0.0, 1.0);
  if (gRN == 2 && gRZ[1] < gRZ[0]){ vec3 tk = gRK[0]; gRK[0] = gRK[1]; gRK[1] = tk; tk = gRE[0]; gRE[0] = gRE[1]; gRE[1] = tk; float tz = gRZ[0]; gRZ[0] = gRZ[1]; gRZ[1] = tz; }
  if (gRN > 0) gCZ = gRZ[0];
  if (gCG > 98.0) gCG = gCZ;
}
/* the road's layers with depth over z, laid over col far to near: the bloom behind the farthest, each layer's gel and
   light, then over the nearest its cut ends' glow and the cloud it runs into */
float gRL = 1e9;   /* the depth down to which the road has been laid */
float roadNext(){
  float z = -1e4;
  for (int k = 0; k < 2; k++) if (k < gRN && gRZ[k] < gRL - 1e-5) z = max(z, gRZ[k]);
  if (gRN == 0 && gCG < gRL - 1e-5) z = max(z, gCG);
  return z;
}
vec3 roadOver(vec3 col){
  float z = roadNext();
  bool first = gRL > 1e8;
  if (first) col = addLight(col, gCA);
  for (int k = 1; k >= 0; k--) if (k < gRN && abs(gRZ[k] - z) < 1e-5) col = col*gRK[k] + gRE[k];
  gRL = z;
  if (roadNext() < -1e3){ col = addLight(col, gCF); col = mix(col, gCD.rgb, gCD.a); }
  return col;
}
/* how fast the camera goes along the axis for each unit of the scene's progress */
float skyCamRate(float pr){
  float t = clamp((pr - 0.12)/0.58, 0.0, 1.0), x = clamp((pr - 0.66)/0.30, 0.0, 1.0);
  return 9.9*6.0*t*(1.0 - t)/0.58 + 90.0*x*x/0.30;
}
/* one bank of cloud, i, d in front of the camera, laid over col by its cover; where the band is just in front of it,
   it keeps its fill to lay again over the band (gCD) */
vec3 cloudOver(vec3 col, int i, vec2 s, float d, float w0, vec2 Q, float A2){
  if (d < 0.42 || d > 7.0) return col;
  vec4 c = CLD[i];
  vec2 v = (s*d - c.xy)/c.w;
  if (abs(v.x) > 1.0 || abs(v.y) > 0.56) return col;
  vec2 S = vec2(w0*d/c.w);
  vec4 d1, d2;
  gCI = i;
  /* a near cloud leaves by its own edge (cloudLeave): its fill, outline and stipple all follow the lobes drawing in */
  float nf = smoothstep(0.42, 0.90, d);
  cloudLeave(1.0 - nf);
  vec4 k = cloud(v, CTY[i], S, Q, d1, d2);
  gLeave = false;
  float fade = 1.0 - smoothstep(5.0, 7.0, d);
  if (CTY[i] > 3.5) fade *= A2;   /* the airbrushed clouds belong to the second sky: they arrive with it */
  if (gCZ < d && d - gCZ < CLT){ float f = k.a*fade*(1.0 - smoothstep(0.0, CLT, d - gCZ)); if (f > gCD.a) gCD = vec4(k.rgb, f); }
  col = mix(col, k.rgb, k.a*fade);
  col = mix(col, d1.rgb, d1.a*k.a*fade);
  return mix(col, d2.rgb, d2.a*fade);
}
/* one bead of dew, fi, d in front of the camera, at BDP (along the road, then round the line into the sun): a sphere in one of ST-22's sphere inks, cut on the page's edge, lit
   from the sun (the sun's own light vector, upper right), with ST-22's overspray halo outside its mask (.25 x a 6 u
   blur of its light; the blur of a disc, worked out). While the reader moves it sheds a trail behind it along its
   line, as long as it travels on the screen while the camera goes dz (one frame's travel); at rest it is round. */
const vec2 BDP[64] = vec2[64](${BDP_SRC});
const vec3 SPH[5] = vec3[5](vec3(0.800, 0.412, 0.0), vec3(1.0, 0.933, 0.0), vec3(0.318, 0.416, 0.961), vec3(0.875, 0.165, 0.412), vec3(0.843, 0.933, 0.890));
vec3 beadOver(vec3 col, float fi, vec2 s, float d, float w0, float A2, float dz){
  float an = fi*2.39996;
  vec2 bc = BDP[int(fi)]/d;
  float rb = 0.017*(0.55 + mod(fi, 5.0)*0.18)/d;
  vec2 dv = s - bc;
  float rho = length(dv), sgh = 6.0*SU*w0;
  float lb = length(bc);
  float tl = min(lb*abs(dz)/max(d - dz, 0.05), min(4.0*rb, 0.18));
  if (rho > rb + 3.0*sgh + tl) return col;
  float al = A2*(1.0 - smoothstep(4.5, 6.0, d));
  vec3 b0 = SPH[int(mod(fi, 5.0))];
  if (tl > 2.0*w0){
    vec2 er = bc/max(lb, 1e-5);
    float ta = -dot(dv, er)*sign(dz), tp = abs(dot(dv, vec2(-er.y, er.x)));
    if (ta > 0.0 && ta < tl){
      float k = ta/tl;
      col = mix(col, b0*0.85, cov(tp - rb*(1.0 - 0.85*k), w0)*(1.0 - k)*(1.0 - k)*0.6*al);
    }
  }
  float cv = cov(rho - rb, w0);
  float sr = rb/sgh;
  float H = (1.0 - exp(-0.5*sr*sr))*mix(1.0, 0.5, smoothstep(0.0, 2.0, sr))*exp(-0.5*pow(max(rho - rb, 0.0)/sgh, 2.0));
  col += dot(b0, LUMA)*0.75*vec3(0.8, 0.95, 1.3)*0.25*H*(1.0 - cv)*al;
  if (cv > 0.0){
    vec2 lv = dv/rb;
    float nz = sqrt(max(1.0 - dot(lv, lv), 0.0));
    float lit = clamp(dot(vec3(lv, nz), normalize(vec3(0.45, 0.55, 0.70))), 0.0, 1.0);
    vec3 bcol = b0*(0.38 + 0.72*smoothstep(-0.1, 0.8, lit));
    bcol = mix(bcol, vec3(1.0), smoothstep(0.88, 0.97, lit));
    bcol = mix(bcol, b0*0.30, smoothstep(0.30, 0.12, nz)*0.6);
    col = mix(col, bcol, cv*al);
  }
  return col;
}

/* ---------- IX, the end: from the second sky to the first disc again ----------
   Six steps on one fixed point, the first disc's center. Each world opens into the next through a shape already
   in it (the sun, the cloth's dark check, the mark's eyes); push and pull alternate; a swap of worlds is made under
   a flare of light the scene already has (its mask, then its blur, then grain), or off the edge of the frame.
   main.js keeps the same bounds. */
const float EB1 = 0.14, EB2 = 0.26, EB3 = 0.44, EB4 = 0.62, EB5 = 0.76;
const float NTR = 36.0;                 /* threads from the center of a cloth disc to its rim */
const float NTH = 72.0;                 /* threads in one repeat of the sett */
const float RN = 0.22;                  /* the first disc at rest in the night */
const float SD0 = 0.64, SD1 = 1.152;    /* the mark inside the first disc: at rest, and as the rings flare */
vec2 fixP(){ return vec2(0.0, 0.01) + uM*0.012; }
/* a disc this wide covers the screen from the fixed point */
float coverR(){ return length(uH + 0.03)*1.05; }
/* a flare's strength: full over a short plateau where the swap is made, gone at w either side */
float flareE(float e, float c, float w){ return smoothstep(w, w*0.12, abs(e - c))*uFG; }
/* a mask's edge after a gaussian blur of sg (logistic fit), for the flares' light */
float blurM(float d, float sg){ return 1.0/(1.0 + exp(1.702*d/sg)); }

/* the cloth: the sett crossed with itself in a 2/2 twill, the same thread size and the same sett everywhere on it.
   q is in threads. Each thread is round: lit by the scene's light (the sun's, from the upper right) across its
   crown, rising out of the cloth at one end of its float and diving under its neighbours at the other, and shaded
   where it goes under. rel is how much of that a thread this size can show; seen from far a thread is its mean
   (CLOTH_SH), so the cloth keeps one tone at every size */
const vec3 CLOTH_L = vec3(0.406, 0.528, 0.761);
const float CLOTH_SH = 0.784;
/* a thread's color under shade s (no oxblood, no brown). The disc's pinks turn toward the cloth's ink-violet as they
   go into shade instead of darkening to a deep red; the orange keeps an amber floor */
vec3 shadeT(vec3 c, float s){
  bool pk = c.r > 0.9 && c.b > 0.4 && c.g < 0.6;
  bool og = c.r > 0.9 && c.g > 0.5 && c.g < 0.8 && c.b < 0.3;
  if (og) s = max(s, 0.72);
  vec3 m = c*s;
  if (pk && s < 1.0) m *= mix(vec3(1.0), vec3(0.78, 0.95, 1.40), smoothstep(0.0, 0.45, 1.0 - s));
  return m;
}
vec3 twill(vec2 q, float rel){
  vec2 id = floor(q), f = q - id;
  float k = mod(id.x + id.y, 4.0);
  bool up = k < 1.5;                                        /* the warp floats over two wefts, then under two */
  vec3 c = up ? sett((id.x + 0.5)/NTH + 0.5) : sett((id.y + 0.5)/NTH + 0.5);
  float a = up ? 2.0*f.x - 1.0 : 2.0*f.y - 1.0;              /* across the thread */
  float along = up ? (k + f.y)*0.5 : (k - 2.0 + f.x)*0.5;    /* along its float */
  float nz = sqrt(max(1.0 - a*a, 0.0)), tilt = 0.55*cos(PI*along);
  vec3 n = normalize(up ? vec3(a, -tilt, nz) : vec3(-tilt, a, nz));
  float lam = max(dot(n, CLOTH_L), 0.0);
  float ao = 0.72 + 0.28*sin(PI*along)*nz;
  float sh = max((0.55 + 0.60*lam)*ao, 0.55);
  float sp = pow(max(dot(n, normalize(CLOTH_L + vec3(0.0, 0.0, 1.0))), 0.0), 30.0);
  return shadeT(c, mix(CLOTH_SH, sh, rel)) + 0.10*sp*rel;
}
/* four samples on a rotated grid across the pixel's footprint fp (threads per device pixel) give every thread edge
   its coverage; under two pixels a thread loses its shading, and under one the check is read as its mean */
vec3 weave(vec2 q, float fp){
  float rel = 1.0 - smoothstep(0.25, 0.6, fp);
  vec3 c = twill(q + fp*vec2(0.125, 0.375), rel) + twill(q + fp*vec2(-0.375, 0.125), rel)
         + twill(q + fp*vec2(-0.125, -0.375), rel) + twill(q + fp*vec2(0.375, -0.125), rel);
  c *= 0.25;
  float mn = smoothstep(0.6, 1.2, fp);
  if (mn > 0.0) c = mix(c, 0.5*(shadeT(sett(q.x/NTH + 0.5), CLOTH_SH) + shadeT(sett(q.y/NTH + 0.5), CLOTH_SH)), mn);
  return c;
}

/* the cloth unweaving at the opening: each thread leaves at its own moment, the warp first and then the weft;
   where both threads of a crossing have gone, what lies behind shows. op runs 0 to 1; four samples give the edges */
float unwoven(vec2 q, float fp, float op){
  float a = 0.0;
  for (int k = 0; k < 4; k++){
    vec2 o = k == 0 ? vec2(0.125, 0.375) : (k == 1 ? vec2(-0.375, 0.125) : (k == 2 ? vec2(-0.125, -0.375) : vec2(0.375, -0.125)));
    vec2 id = floor(q + fp*o);
    a += step(0.9*h21(vec2(id.x, 13.0)), op)*step(0.1 + 0.9*h21(vec2(id.y, 29.0)), op);
  }
  return a*0.25;
}

/* steps 1 and 2 in the sky: the camera along the coil, the push's speed, the sun's place and size, the cloth on it */
float gCam = -1.0, gSpd = 0.0, gSunR = 0.12, gWv = 0.0, gTurn = 0.0;
vec2 gSunC = vec2(0.34, 0.27);
void endSky(){
  gCam = -1.0; gSpd = 0.0; gSunR = 0.12; gWv = 0.0; gTurn = 0.0; gSunC = vec2(0.34, 0.27);
  if (uE < 0.0) return;
  float t1 = clamp(uE/EB1, 0.0, 1.0), t2 = clamp((uE - EB1)/(EB2 - EB1), 0.0, 1.0);
  /* step 1: the coil keeps the speed it had and eases off; step 2: the push runs past the coil's far end and
     the last bead (z 18.2) before the frame is all cloth */
  float c0 = 9.9*smoothstep(0.12, 0.70, 0.52);
  float c1 = c0 + 4.09*0.7;
  gCam = uE < EB1 ? c0 + 4.09*(t1 - 0.3*t1*t1) : c1 + 1.4*t2 + 6.5*t2*t2*(3.0 - 2.0*t2);
  gSpd = uE < EB1 ? 0.0 : 4.0*t2*(1.0 - t2)*(1.0 - uRM);
  /* the sun drifts to the coil's vanishing point, which is the fixed point, and grows a little as it comes */
  float dr = smoothstep(0.0, 1.0, t1);
  gSunC = mix(vec2(0.34, 0.27), fixP() - uM*0.03, dr);
  float r1 = mix(0.12, 0.15, dr);
  gSunR = r1*exp(log(coverR()/0.15)*smoothstep(0.0, 1.0, t2));
  /* the swap, under the sun's flare: its face becomes the cloth, turned a little, squaring as it rushes up */
  gWv = smoothstep(EB1 - 0.003, EB1 + 0.003, uE);
  gTurn = 0.14*(1.0 - smoothstep(0.0, 1.0, t2));
}
/* in the end's first two steps the camera is gCam (endSky): its travel for a unit of the sky's progress. The sky is
   5.4 screens and the end runs from its 0.52 to the last frame, 0.48 x 5.4 + 4.6 screens (main.js SCENES, END) */
float endCamRate(){
  float k = 5.4/(0.48*5.4 + 4.6);
  if (uE < EB1) return 4.09*(1.0 - 0.6*uE/EB1)/EB1*k;
  float t2 = clamp((uE - EB1)/(EB2 - EB1), 0.0, 1.0);
  return (1.4 + 39.0*t2*(1.0 - t2))/(EB2 - EB1)*k;
}
/* the cloth on a disc of radius r centered d away; w is one device pixel */
vec3 clothFace(vec2 d, float r, float w, float turn){
  vec2 q = rot(turn)*d/r*NTR;
  return weave(q, w/r*NTR);
}

/* the first sky to the second: the second comes in on the first sky's own spray lattice (fixed to the sky by off),
   its dots as large as the lattice is fine, so it closes. Each cell is sprayed at its own moment, read at its center:
   first along the outlines of the second sky's clouds (its reach wandering along them), thinning away into the sky
   and into the cloud, then everywhere, until the cells close. f runs 0 to 1; one mask for everything that belongs to
   the second sky */
float skyOpen(vec2 s, float f, float w0, float cam, vec2 off){
  if (f <= 0.0) return 0.0;
  if (f >= 1.0) return 1.0;
  float pc = sprP(sprN()).x;
  vec2 Q = gl_FragCoord.xy + off;
  vec2 id = floor(Q/pc);
  vec2 cq = s + ((id + 0.5)*pc - Q)*w0;                    /* the cell's center, in the sky */
  float sd = 1e9;
  for (int i = 11; i < NC; i++){
    if (CTY[i] < 3.5) continue;
    vec4 c = CLD[i];
    float d = c.z - cam;
    if (d < 0.42 || d > 7.0) continue;
    vec2 v = (cq*d - c.xy)/c.w;
    if (abs(v.x) > 1.3 || abs(v.y) > 0.9) continue;
    gCI = i;
    /* how far from its outline */
    sd = min(sd, abs(cloudSD(v))*c.w/d);
  }
  float reach = CS_F*(0.45 + 1.1*vn(cq/0.06 + 5.3));
  float T = f*1.45 - 0.30 + 0.55*exp(-2.2*sd/reach);
  return T > 0.8*h21(id + 47.0) ? 1.0 : 0.0;
}

/* the road far off, before the second sky arrives: how densely the first sky's spray prints it at s, from its far
   part only (more than .7 ahead): a thin stripe down the road's middle, thinning to nothing well inside its edges */
float roadGlimpse(vec2 s, float cam){
  float z0 = max(CZA, cam + 0.7);
  float dmin = z0 - cam;
  if (s.y < -0.42/dmin - 0.03 || s.y > 0.06 || abs(s.x) > 0.75/dmin) return 0.0;
  vec2 C, C1, B; float w;
  const int NG = 20;
  float dz = (CZB - z0)/float(NG), gp = 0.0, up = 0.0;
  for (int i = 0; i <= NG; i++){
    float z = z0 + float(i)*dz;
    roadAt(z, C, C1, B, w);
    vec2 q = s*(z - cam) - C;
    float g = crs(q, B), u = dot(q, B)/w;
    if (i > 0 && (g > 0.0) != (gp > 0.0)){
      float uu = mix(up, u, gp/(gp - g));
      if (abs(uu) < 1.0) return (1.0 - smoothstep(0.22, 0.62, abs(uu)))*smoothstep(0.7, 1.6, z - cam);
    }
    gp = g; up = u;
  }
  return 0.0;
}
vec3 sSky(vec2 p, float pr, float gr, float w0){
  endSky();
  float v = gSpd;                                                         /* speed: the push into the sun */
  float lk = 0.24*v;                                                      /* the speed lens; edges keep one pixel under it */
  w0 *= 1.0 + 3.0*lk*dot(p, p);
  p *= 1.0 + lk*dot(p, p);
  float T = (uH.y + 0.9)*(1.0 - smoothstep(0.0, 0.16, pr));               /* still looking up: the burst stands this far above center */
  vec2 s = vec2(p.x, p.y - T) - uM*0.03*smoothstep(0.05, 0.2, pr);
  float YS = 2.0*uH.y + 1.35;
  float cam = 9.9*smoothstep(0.12, 0.70, pr) + 30.0*pow(clamp((pr - 0.66)/0.30, 0.0, 1.0), 3.0);

  vec2 offY = (vec2(0.0, YS - T) - uM*0.03*smoothstep(0.05, 0.2, pr))*uUnit - 0.5*uR;   /* the cove's sky lattice, carried on */
  gHeat = smoothstep(0.02, 0.16, pr);                                     /* the eye lifts off the water */
  vec3 col = comet(coastSky(vec2(s.x, s.y + YS), YS, offY), p, w0);
  float a2 = smoothstep(0.40, 0.48, pr);                                 /* the second sky waits for the first line to leave */
  if (gCam >= 0.0) cam = gCam;
  /* the road is already there far off in the first sky, sprayed in its green on the first sky's lattice, behind the
     first sky's clouds, before its gel comes in with the second sky */
  float rgl = smoothstep(0.26, 0.36, pr)*(1.0 - a2);
  if (rgl > 0.0){
    /* never under the line that is up: it thins away over 7 % of the screen's height before the line's box */
    vec2 fq = gl_FragCoord.xy;
    float m = 0.07*uR.y;
    vec2 ob = max(max(uLineR.xy - fq, fq - uLineR.zw), 0.0);
    float lb = uLineA > 0.0 && uLineR.z > uLineR.x ? 1.0 - smoothstep(0.0, m, length(ob))*1.0 : 0.0;
    float t = roadGlimpse(s, cam)*rgl*0.85*(1.0 - lb*min(uLineA*1.5, 1.0));
    if (t > 0.0 && sprayPx(offY, sprP(sprN()), sprN(), t, 29.0) > 0.5) col = RIB;
  }
  /* everything of the second sky (its teal, its clouds, the coil and its beads) comes in through one mask */
  float A2 = skyOpen(s, a2, w0, cam, offY);
  if (a2 > 0.0){
    /* the second sky arrives as dots: woven teal, a butter sun */
    /* ST-22's sky at Julia's preset (#a4e0f4), lifted toward the sun; the sun is one of ST-22's lit spheres */
    vec2 SUNP = gSunC;
    vec3 teal = mix(vec3(0.560, 0.800, 0.905), vec3(0.643, 0.878, 0.957), smoothstep(-0.9, 0.6, s.y));
    /* the teal keeps the first sky's spray: its blue and its white speckle, sparse, on the same lattice */
    vec2 pcs = sprP(sprN());
    if (sprayPx(offY, pcs, sprN(), 0.012 + 0.018*smoothstep(0.1, -0.5, s.y), 31.0) > 0.5) teal = mix(teal, SKY_H, 0.7);
    else if (sprayPx(offY, pcs, sprN(), 0.008, 33.0) > 0.5) teal = WHT;
    float dsu = length(s - SUNP);
    teal += vec3(1.0, 0.97, 0.80)*0.16*exp(-dsu*dsu*5.0);
    vec2 qs = (s - SUNP)/gSunR;
    float l2s = dot(qs, qs);
    if (l2s < 4.0){
      float nzs = sqrt(max(1.0 - l2s, 0.0));
      float lts = dot(vec3(qs, nzs), normalize(vec3(0.45, 0.55, 0.70)));
      vec3 sc = mix(vec3(0.800, 0.412, 0.0), vec3(1.0, 0.933, 0.0), smoothstep(-0.35, 0.75, lts));
      sc = mix(sc, vec3(1.0), smoothstep(0.90, 0.985, lts));
      sc = mix(sc, vec3(0.80, 0.41, 0.0)*0.7, smoothstep(0.32, 0.10, nzs)*0.5);
      if (gWv > 0.0) sc = mix(sc, clothFace(s - SUNP, gSunR, w0, gTurn), gWv);
      teal += vec3(1.0, 0.933, 0.0)*bloom(max(sqrt(l2s) - 1.0, 0.0)*gSunR/w0);   /* the sun's bloom, an emissive mask */
      teal = mix(teal, sc, cov(sqrt(l2s) - 1.0, w0/gSunR));
    }
    col = mix(col, teal, A2);
  }

  /* clouds, the coil and its beads, far to near, each laid over what lies behind it by its own cover: a cloud passes
     in front of the band and the band in front of a cloud wherever they are, their edges included, and a bead behind
     the band is seen through its gel. They come with the second sky, through its mask (A2, above). */
  coilAt(s, cam, w0, A2);
  vec2 Q = gl_FragCoord.xy + offY;
  float dz = (uE >= 0.0 ? endCamRate() : skyCamRate(pr))*uVel/60.0 + 0.30*v;   /* the camera's travel over one frame, and the push's own speed */
  int ic = NC - 1, ib = A2 > 0.0 ? 63 : -1;
  gRL = 1e9;
  bool rin = gRN == 0 && gCG > 98.0;
  for (int k = 0; k < NC + 64; k++){
    if (ic < 0 && ib < 0) break;
    float zc = ic >= 0 ? CLD[ic].z - cam : -1e4;
    float zb = ib >= 0 ? 5.0 + float(ib)*0.21 - cam : -1e4;
    for (int r = 0; r < 3; r++) if (!rin && roadNext() > max(zc, zb)){ col = roadOver(col); rin = roadNext() < -1e3; }
    if (zc >= zb){ col = cloudOver(col, ic, s, zc, w0, Q, A2); ic--; }
    else { if (zb > 0.06 && zb < 6.0) col = beadOver(col, float(ib), s, zb, w0, A2, dz); ib--; }
  }
  for (int r = 0; r < 3; r++) if (!rin){ col = roadOver(col); rin = roadNext() < -1e3; }

  /* the sun's flare at the first swap: its disc is the mask, a gaussian spreads it, and the light is
     tone-mapped so the face is white through the swap; grain comes after */
  if (uE >= 0.0){
    float f1 = flareE(uE, EB1, 0.035);
    if (f1 > 0.0){
      float sg = gSunR*(0.22 + 0.55*f1);
      float L = 9.0*f1*blurM(length(s - gSunC) - gSunR, sg);
      col = mix(col, WHT, 1.0 - exp(-L));
    }
  }
  /* the sky's grain, its last pass: ST-33's ink grain on the sprayed sky until the second sky comes, then ST-22's scan
     grain on that, the sun's cloth included */
  col = grainPass(col, GRAIN_INK*(1.0 - a2)*(1.0 - v));
  if (a2 > 0.0){
    /* ST-22's scan grain at Julia's preset (grain 3.1): a pair of hashes to a buffer pixel blurred by .75 u (a 3 x 3
       gaussian) x 4.2, a mottle of three octaves at 7.5 u on a quarter-size grid x 3, 1.2 % specks, a slight
       red-blue split; heavier on the band. Seeded once by the pixel, never animated. */
    vec2 gp = floor(gl_FragCoord.xy);
    float gn = 0.0, gw = 0.0;
    for (int k = 0; k < 9; k++){
      vec2 o = vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
      float w = exp(-0.5*dot(o, o)/(0.5625*SU*SU));
      gn += (h21(gp + o + 17.0) + h21(gp + o + 91.0) - 1.0)*w; gw += w;
    }
    gn *= 0.7245/gw;   /* a 3 x 3 tap keeps more of the noise than the gaussian it stands for: scaled to the true one's */
    vec2 mq = gl_FragCoord.xy/(30.0*SU);
    float mot = (0.5*vn(mq) + 0.25*vn(mq*2.0 + vec2(17.3, -9.1)) + 0.125*vn(mq*4.0 + vec2(34.6, -18.2)))/0.875 - 0.5;
    float n = (gn*4.2*3.1 + mot*3.0*3.1)*(1.0 + 0.45*gCC) + (h21(gp + 7.0) < 0.012 ? 2.5*3.1 : 0.0);
    float chg = (h21(gp + 33.0) - 0.5)*3.1*0.6;
    col += vec3(n + chg, n, n - chg)/255.0*a2;
  }
  if (uDbg > 0.5 && uDbg < 1.5) return vec3(gCC, clamp(gCZ/9.0, 0.0, 1.0), 0.0);
  return col;
}

/* the seven discs of II hang in the night around the first disc: where each rests on the screen (a share of the
   half-screen), its depth (the first disc stands at 10), its radius at rest; far to near. NDROW: each one's ramp */
const vec4 NDK[7] = vec4[7](
  vec4(0.05, -0.90, 13.8, 0.050), vec4(-0.95, -0.10, 12.6, 0.065), vec4(0.80, 0.66, 11.5, 0.110),
  vec4(0.93, -0.18, 9.0, 0.090), vec4(0.46, -0.74, 8.6, 0.060), vec4(-0.78, 0.62, 8.2, 0.085), vec4(-0.50, -0.62, 7.0, 0.075));
const float NDROW[7] = float[7](6.0, 4.0, 1.0, 3.0, 5.0, 0.0, 2.0);

/* the first disc's radius in the night: step 3 pulls out from covering the screen to rest; step 4 holds, then
   pushes until the cloth's dark check (0.3 of the radius) fills the screen */
float r1N(float e){
  if (e < EB3) return coverR()*exp(log(RN/coverR())*smoothstep(EB2, EB3, e));
  float x = clamp(((e - EB3)/(EB4 - EB3) - 0.5)/0.5, 0.0, 1.0);
  float rO = max(uH.x, uH.y + 0.03)/0.29;
  return RN*exp(log(rO/RN)*x*x*(2.0 - x));
}
float czN(float e){ return 10.0 - 1.0/r1N(e); }

/* one disc of the seven: a cut disc, its glow the bloom of its own mask; it draws out along its line from the
   fixed point as fast as the camera carries it past (the night's speed) */
vec3 nightDisc(vec3 col, vec2 p, int i, float cz, float dcz, float gr, float w0){
  vec4 k = NDK[i];
  float d0 = k.z - (10.0 - 1.0/RN), d = k.z - cz;
  if (d < 0.06) return col;
  vec2 c = vec2(k.x*uH.x, k.y*(k.y > 0.0 ? min(uH.y, 0.62) : uH.y))*d0/d - uM*0.03/d;   /* clear of the line on a tall screen */
  float r = k.w*d0/d;
  float sp = length(c)*abs(dcz)/d;
  float st = 1.0 + clamp(sp*0.008/(2.0*r), 0.0, 1.5);
  vec2 rd = normalize(c + 1e-5), tg = vec2(-rd.y, rd.x), dp = p - c;
  vec2 ps = c + rd*dot(dp, rd)/st + tg*dot(dp, tg);
  float dl = length(ps - c);
  if (dl > r*3.0) return col;
  float al = smoothstep(0.06, 0.25, d);
  float row = NDROW[i];
  vec4 o = orb(ps, c, r, row, row*1.37 + 0.4, gr, w0);
  col += ramp(0.0, row)*exp(-max(dl - r, 0.0)*5.0/r)*(1.0 - o.a)*0.28*al;
  return mix(col, o.rgb, o.a*al);
}

/* the eyes gone hypnotic. Inside each eye the rings are lines of equal depth in the eye's own field, softened (the
   field averaged over a ring a third of the eye's depth across, so they round off where the depth folds instead of
   creasing), so every one follows its outline and its crescent bite and closes on its heart; t carries them out
   from the heart to the rim. Their ink is the page's heat ramp in a smooth wave, about six bands to an eye, hottest
   (yellow to orange) at the heart and cooling to teal at the rim, so the bands are fine and never step. tb is the
   eye field at q */
vec3 heatBand(float u, float ph){ return heat(0.50 + 0.44*u + 0.18*(0.5 + 0.5*cos(6.2832*ph) - 0.5)); }
vec3 eyeRings(vec2 q, float tb, float t){
  float R = 0.6*uFix.z, sd = 0.30*R, a = tb;
  for (int k = 0; k < 8; k++){
    float an = float(k)*0.7854;
    a += logoT(q + sd*vec2(cos(an), sin(an))).b;
  }
  float u = clamp(-(a/9.0)/(0.86*R), 0.0, 1.0);
  return heatBand(u, 6.0*u + t);
}
/* the same heat behind the mark, at the third flare: circles about the two eyes' hearts, from the eyes' rim heat
   (teal) out to their hottest (orange) as they spread, at the lava's brightness or above, so the flare is one rise */
vec3 ringsOut(vec2 q, float t){
  float d = min(length(q - uEyeC), length(q - uEyeC2));
  float u = 1.0 - exp(-max(d - 0.6*uFix.z, 0.0)/0.30);
  return heat(0.56 + 0.36*u + 0.12*(0.5 + 0.5*cos(6.2832*(t - d/0.016)) - 0.5));
}
/* the rings' clock: slow, so no point of the screen changes ring more than a few times a second */
float ringT(float e){ return gT*0.35 + e*12.0; }
/* the third flare: the rings run out of the eyes behind the mark until they cover everything behind it.
   The eyes are the mask, it is dilated and blurred, the rings lift toward white at the peak */
float ringMask(vec2 q, float f){
  float dE = min(length(q - uEyeC), length(q - uEyeC2)) - 0.07;
  return blurM(dE - 2.4*f, 0.03 + 0.25*f);
}
float sD(float e){
  float t = clamp((e - EB4)/(EB5 - EB4), 0.0, 1.0), x = clamp((t - 0.58)/0.42, 0.0, 1.0);
  return SD0*exp(log(SD1/SD0)*(0.08*t + 0.92*x*x*(2.0 - x)));
}

/* inside the first disc with the mark at scale S: its heat as a lava lamp (the disc's pinks and the last disc's
   reds), the mark standing in it, and through its eyes the rings of heat; fl is the flare, the lava's light lifted */
vec3 insideAt(vec2 p, float S, float e, float fl, float w0){
  vec2 c = fixP();
  vec2 g = (p - c)/sqrt(S);
  float n1 = fbm(g*1.1 + vec2(gT*0.030, -gT*0.020));
  float n2 = fbm(g*1.7 + n1*1.8 + vec2(-gT*0.025, gT*0.035) + 4.0);
  vec2 gp = floor(gl_FragCoord.xy);
  float dz = (h21(gp + 0.37) + h21(gp + 5.1) - 1.0)*0.012;
  float h = smoothstep(0.22, 0.78, n2);
  vec3 col = mix(ramp(h + dz, 7.0), ramp(0.25 + 0.75*h + dz, 20.0), smoothstep(0.35, 0.65, n1));
  col = 1.0 - (1.0 - col)*exp(-1.0*fl);
  vec2 q = (p - c)/S;
  float fw = w0/S, w = min(fw, 0.03);
  float f3 = flareE(e, EB5, 0.035);
  if (f3 > 0.0) col = mix(col, mix(ringsOut(q, ringT(e)), WHT, 0.35*f3*f3), ringMask(q, f3));
  /* the mark holds its eyes open: the rings are its stare. Each eye keeps a key of its own black, line.key wide
     (1.5 CSS px), round the rings */
  vec4 m = mark(q, w, PAPER, INK, 0.0);
  col = mix(col, m.rgb, m.a);
  float tb = logoT(q).b, win = cov(tb + 1.5*uDpr*fw, w)*m.a;
  if (win > 0.0) col = mix(col, mix(eyeRings(q, tb, ringT(e)), WHT, 0.35*f3*f3), win);
  return col;
}
/* step 5: inside, the mark held while the aside reads, then a push toward its eyes */
vec3 endInside(vec2 p, float e, float gr, float w0){
  return insideAt(p, sD(e), e, flareE(e, EB4, 0.03), w0);
}

/* steps 3 and 4: the night. The cloth is the first disc's skin; the seven come in from behind the camera as it pulls
   back, and the near ones rush out past it as it pushes in */
vec3 endNight(vec2 p, float e, float gr, float w0){
  float r1 = r1N(e), cz = 10.0 - 1.0/r1;
  float dcz = (czN(e + 0.002) - czN(e - 0.002))/0.004;
  vec2 c1 = fixP();
  float dl = length(p - c1), zs = r1/0.285;
  /* I's night, lit by the first disc as in I: the end leaves and returns to the same heat */
  vec3 col = heroNight(p, c1, r1, zs, gr, w0, 1.0, 0.0, 99.0);
  for (int i = 0; i < 3; i++) col = nightDisc(col, p, i, cz, dcz, gr, w0);
  float a = cov(dl - r1, w0);
  /* in the night the cloth has only the disc's own glow on it, a little less light than the sky's sun gave it */
  if (a > 0.0) col = mix(col, 0.84*clothFace(p - c1, r1, w0, 0.0), a);
  for (int i = 3; i < 7; i++) col = nightDisc(col, p, i, cz, dcz, gr, w0);
  /* the dark check is the opening: near the end of the push its threads leave one by one and the inside of the disc
     shows through, deeper and growing more slowly; the second flare is the inside's light spilling over the cloth
     from the opening (its mask is the window, then the blur) */
  float op = smoothstep(EB4 - 0.065, EB4 - 0.006, e);
  if (op > 0.0){
    vec2 dq = abs(p - c1);
    float dsq = max(dq.x, dq.y) - 0.30*r1;
    float f2 = flareE(e, EB4, 0.03);
    float wa = cov(dsq, w0)*unwoven((p - c1)/r1*NTR, w0/r1*NTR, op);
    float rO = max(uH.x, uH.y + 0.03)/0.29;
    if (wa > 0.0) col = mix(col, insideAt(p, SD0*sqrt(r1/rO), e, f2, w0), wa);
    col = mix(col, vec3(1.0, 0.80, 0.86), (1.0 - exp(-2.2*f2*blurM(dsq, 0.02 + 0.12*f2)))*(1.0 - cov(dsq, w0)));
  }
  return col;
}

/* step 6: pull back to the first disc, the hero's, and stop. The third flare's rings run back into the eyes */
vec3 endHero(vec2 p, float e, float gr, float w0){
  float t6 = clamp((e - EB5)/(1.0 - EB5), 0.0, 1.0), x = clamp(t6/0.6, 0.0, 1.0);
  float zs = exp(log(SD1/0.36)*(1.0 - x)*(1.0 - x)*(1.0 - x));
  vec3 col = heroNight(p, fixP(), 0.285*zs, zs, gr, w0, 1.0, 0.0, 99.0);
  col = heroBody(col, p, 0.0, gr, w0, 1.0, zs);
  float f3 = flareE(e, EB5, 0.035);
  if (f3 > 0.0){
    float S = 0.36*zs;
    vec2 q = (p - fixP())/S;
    float fw = w0/S, w = min(fw, 0.03);
    vec4 tx = logoT(q);
    float sil = cov(tx.r, w), win = cov(tx.b + 1.5*uDpr*fw, w)*sil, k3 = smoothstep(0.0, 0.3, f3);
    col = mix(col, mix(ringsOut(q, ringT(e)), WHT, 0.35*f3*f3), ringMask(q, f3)*(1.0 - sil)*k3);
    if (win > 0.0) col = mix(col, mix(eyeRings(q, tx.b, ringT(e)), WHT, 0.35*f3*f3), ringMask(q, f3)*win*k3);
  }
  return col;
}

vec3 sEnd(vec2 p, float gr, float w0){
  gT = uTE;
  /* the eyes stay open while they are rings (step 5 and the flare out of it), and once the clock stops */
  gBlink = (1.0 - smoothstep(0.86, 0.985, uE))*step(EB5 + 0.04, uE);
  float e = max(uE, EB2);
  vec3 col = e < EB4 ? endNight(p, e, gr, w0) : (e < EB5 ? endInside(p, e, gr, w0) : endHero(p, e, gr, w0));
  /* the night and I's night keep the grain read into their heat; the inside of the disc gets its own last pass,
     a static mono multiply on buffer pixels */
  if (e >= EB4 && e < EB5){
    vec2 gp = floor(gl_FragCoord.xy);
    col *= 1.0 + 0.02*(h21(gp + 17.0) + h21(gp + 91.0) - 1.0);
  }
  return col;
}

/* Each world carries one grain, its own last pass, and none is laid across worlds: the paper worlds (II, VI to VIII) a
   sheet grain; the cove's spray its ink grain, from the chart's sheet as the sheet becomes the world; the sky its own
   (sSky). The night, the hero, the corridor, the eye and the park keep the grain read into their ramps and inks. */
vec3 scene(int s, float pr, vec2 p, float gr, float w0){
  gHeat = 0.0;
  if (s == 0) return sHero(p, pr, gr, w0);
  if (s == 1) return grainPass(sRel(p, pr, gr, w0), GRAIN_SHEET);
  if (s == 2) return sTunnel(p, uCam, gr, w0);
  if (s == 3) return sLand(p, pr, gr, w0);
  if (s == 4) return sEye(p, uZoom, gr, w0);
  if (s == 5) return grainPass(sPaper(p, pr, gr, w0), GRAIN_SHEET);
  if (s == 6) return grainPass(sStats(p, pr, gr, w0), GRAIN_SHEET);
  if (s == 7) return grainPass(sCove(p, pr, gr, w0), mix(GRAIN_SHEET, GRAIN_INK, smoothstep(0.02, 0.20, pr)));
  if (s == 8) return sSky(p, pr, gr, w0);
  return sEnd(p, gr, w0);
}

/* the headline's stipple: its tone at c (buffer px) from the mask of its words, in one of three dot sizes (band) */
float plateTone(vec2 c, float band){
  vec2 uv = (c - uPlateR.xy)/max(uPlateR.zw - uPlateR.xy, vec2(1.0));
  if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) return 0.0;
  float mk = texture(uPlateM, vec2(uv.x, 1.0 - uv.y)).a;
  float tone = uPlateA*smoothstep(0.03, 0.50, mk + 0.10*(vn(uv*vec2(9.0, 4.0)) - 0.5));
  return (tone > 0.82 ? 2.0 : (tone > 0.5 ? 1.0 : 0.0)) == band ? tone*0.98 : 0.0;
}

void main(){
  vec2 p = (gl_FragCoord.xy - 0.5*uR)/uUnit;
  float w0 = 1.0/uUnit;
  PXU = uDpr/uUnit;
  PXM = max(1.0, floor(uDpr + 0.5));
  PXS = PXU*exp2(min(0.0, floor(log2(uUnit/(uDpr*775.0)) + 0.5)));
  /* the grain field read into the ramps: one cell to a buffer pixel, static (a print does not animate) */
  vec2 fc = floor(gl_FragCoord.xy);
  float gr = (h21(fc) + h21(fc + vec2(37.1, 17.3)))*0.5 - 0.5;
  gT = uT;
  vec3 col = scene(uScene, uP, p, gr, w0);
  if (uMix > 0.0) col = mix(col, scene(uScene2, uP2, p, gr, w0), uMix);
  /* under a headline that sits on busy art, a stipple of white that hugs its letters: the mask is the
     words themselves, softened, so the stipple is dense around every stroke, fills the counters, follows the
     rag of the lines and thins out into the art. Blue-noise stipple, one CSS px dots, fixed to the words; each dot
     reads the mask at its own center, and the dots grow with the tone until, close to the strokes, they close into white */
  if (uPlateA > 0.0 && all(greaterThan(gl_FragCoord.xy, uPlateR.xy - 4.0)) && all(lessThan(gl_FragCoord.xy, uPlateR.zw + 4.0))){
    vec2 Q = gl_FragCoord.xy - floor(uPlateR.xy);
    float sp = max(1.5, floor(1.35*uDpr + 0.5)), sn = max(1.0, floor(1.0*uDpr + 0.5)), a, on = 0.0;
    PRINT(a, Q, sp, 1.0, sn, 1, 61.0, plateTone(gl_FragCoord.xy + DQ, 0.0)); on = max(on, a);
    PRINT(a, Q, sp, 1.0, sn + 1.0, 1, 61.0, plateTone(gl_FragCoord.xy + DQ, 1.0)); on = max(on, a);
    PRINT(a, Q, sp, 1.0, sp, 1, 61.0, plateTone(gl_FragCoord.xy + DQ, 2.0)); on = max(on, a);
    if (on > 0.5) col = WHT;
  }
  /* the output: a static dither of one buffer pixel, triangular, a level each way, so a slow gradient written to
     eight bits does not band */
  col += (h21(fc + 0.37) + h21(fc + 51.9) - 1.0)/255.0;
  O = vec4(col, 1.0);
}
`;
})();
