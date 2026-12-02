/* WebGL2 wrapper: one triangle, one program, nine textures (blue noise, the headline mask, the mark's finer field,
   the digits and IV's board faces among them). It also owns the buffer: its size in whole device pixels and the ratio the shader
   draws at. */
(function () {
  const LI = (window.LI = window.LI || {});
  const VERT = `#version 300 es
in vec2 a;
void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;

  const BLUE64 = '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';

  const NO_BOARD = new Float32Array(4);
  LI.Field = function (canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    /* a lost context ends the field: the page goes on as composed pages (main.js) */
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); api.ready = false; if (api.onlost) api.onlost(); });

    function compile(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);   /* its status is read with the program's, once the link has finished (finish, below) */
      return s;
    }
    let vs = null, fs = null;
    const prog = gl.createProgram();
    gl.bindAttribLocation(prog, 0, 'a');
    /* Asking for COMPILE_STATUS or LINK_STATUS makes the browser finish the work there and then, on the main thread.
       Where it can compile off the thread it says when it is done; until then nothing here waits on it. Without the
       extension the status is read as before, one task after this one. */
    const par = gl.getExtension('KHR_parallel_shader_compile');
    let linked = false;
    const queued = [];
    function finish() {
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error('program link failed:\n' + gl.getProgramInfoLog(prog) + '\n' + (gl.getShaderInfoLog(vs) || '') + '\n' + (gl.getShaderInfoLog(fs) || ''));
        api.failed = true;
        if (api.onfail) api.onfail(new Error('program link failed')); else if (api.onlost) api.onlost();
        return;
      }
      gl.useProgram(prog);
      const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const info = gl.getActiveUniform(prog, i);
        U[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(prog, info.name);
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

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const U = {};   /* filled by finish() */

    function tex(unit, w, h, ifmt, fmt, type, data) {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }

    /* ---------- the buffer, in whole device pixels ----------
       k device pixels on each axis make one buffer pixel, k a whole number, so every buffer pixel lands on k x k
       device pixels and nothing is resampled: at k = 1 the buffer is the screen, pixel for pixel; at k > 1 it is
       shown nearest-neighbor. k starts at the least whole number that keeps the buffer at B.cap or fewer buffer px
       to a CSS px: with cap 2, k = 1 on every screen up to 2x and k = 2 on a 3x phone (1.5 buffer px to a CSS px,
       each shown as 2 x 2 device px), which draws fewer pixels than a 2x buffer stretched 1.5x. A fractional display
       ratio (1.25, 1.5) stays 1:1 with the screen; only a whole k ever divides it. cap 3 gives a 3x phone its full
       resolution (2.25 times the pixels); raise it only after frame time is measured on a real device. */
    const B = { D: window.devicePixelRatio || 1, cap: 2, k: 1, kMin: 1, kMax: 1, cssW: innerWidth, cssH: innerHeight, devW: 0, devH: 0 };
    function fit() {
      const D = window.devicePixelRatio || 1;
      B.D = D;
      B.kMin = Math.max(1, Math.ceil(D / B.cap - 1e-6));
      B.kMax = Math.max(B.kMin, Math.floor(D + 1e-6));
      B.k = Math.min(Math.max(B.k, B.kMin), B.kMax);
      /* the window's box for the canvas (100 % of the viewport, without a scrollbar) */
      canvas.style.width = canvas.style.height = '';
      const r = canvas.getBoundingClientRect();
      if (r.width > 1 && r.height > 1) { B.cssW = r.width; B.cssH = r.height; }
      /* at k = 1 the canvas is the window's box and its device-pixel size is read from the layout where the browser
         reports it; at k > 1 the box is set to a whole number of buffer pixels, never short of the window */
      const dw = (B.k === 1 && B.devW) || Math.round(B.cssW * D), dh = (B.k === 1 && B.devH) || Math.round(B.cssH * D);
      const lim = D / B.k > 1.5 + 1e-6;
      const cw = lim ? Math.max(2, Math.round(B.cssW * 1.5)) : Math.max(2, Math.ceil(dw / B.k)), ch = lim ? Math.max(2, Math.round(B.cssH * 1.5)) : Math.max(2, Math.ceil(dh / B.k));
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      canvas.style.width = B.k > 1 && !lim ? (cw * B.k) / D + 'px' : '';
      canvas.style.height = B.k > 1 && !lim ? (ch * B.k) / D + 'px' : '';
      canvas.style.imageRendering = B.k > 1 && !lim ? 'pixelated' : '';
      api.ratio = lim ? cw / B.cssW : D / B.k;
      api.k = B.k;
      return api.ratio;
    }
    try {
      new ResizeObserver((es) => {
        const s = es[es.length - 1].devicePixelContentBoxSize;
        if (B.k !== 1 || !s || !s[0]) return;
        /* taken only when it agrees with the box's CSS size times the ratio to a pixel or two: an emulated ratio may
           report the box in CSS px */
        const w = s[0].inlineSize, h = s[0].blockSize, D = window.devicePixelRatio || 1;
        if (Math.abs(w - canvas.clientWidth * D) > 2 || Math.abs(h - canvas.clientHeight * D) > 2) return;
        if (w !== B.devW || h !== B.devH) { B.devW = w; B.devH = h; fit(); }
      }).observe(canvas, { box: 'device-pixel-content-box' });
    } catch (e) { /* no device-pixel box here (Safari): the CSS size times a whole display ratio is exact */ }

    /* ---------- the governor ----------
       Frames are timed between draws, at least 30 frames and a second at a time. When the median interval stays over
       24 ms (slower than about 41 frames a second) for two such windows running, k steps up by one, never past the
       display's own whole ratio: a 3x phone at cap 2 goes 1.5x, 1x (at cap 3: 3x, 1.5x, 1x); a 2x screen 2x, 1x. It never steps back within a visit.
       A gap of over a second (a hidden tab, a stall) is not a frame. Automated captures (navigator.webdriver) hold
       their ratio: their frame time is not a reader's. */
    const G = { t: 0, t0: 0, iv: [], slow: 0, hold: !!navigator.webdriver };
    function govern(now) {
      if (G.hold || B.k >= B.kMax) return;
      const dt = now - G.t;
      G.t = now;
      if (dt <= 0 || dt > 1000 || document.hidden) return;
      if (!G.iv.length) G.t0 = now;
      G.iv.push(dt);
      if (G.iv.length < 30 || now - G.t0 < 1000) return;
      const med = G.iv.sort((a, b) => a - b)[G.iv.length >> 1];
      G.iv.length = 0;
      G.slow = med > 24 ? G.slow + 1 : 0;
      if (G.slow >= 2) { G.slow = 0; B.k++; B.devW = B.devH = 0; fit(); }
    }

    const HERO0 = new Float32Array([0, 0.01, 1]), ZERO3 = new Float32Array(3);
    const api = {
      gl,
      ready: false,
      ratio: 1,
      k: 1,
      /* logo: result of LI.buildLogo(); ramps: result of LI.buildRamps(); fix: [x, y, childScale] */
      load(logo, ramps, fix, sprites) {
        if (!linked) { queued.push(() => api.load(logo, ramps, fix, sprites)); return; }
        tex(0, logo.N, logo.N, gl.RGBA16F, gl.RGBA, gl.FLOAT, logo.tex);
        tex(1, logo.NF, logo.NF, gl.RGBA16F, gl.RGBA, gl.FLOAT, logo.ftex);
        /* the ramps in half float when they come as floats: an 8-bit ramp steps one level at a time across a
           slow gradient (the night ground) and the steps show as bands */
        if (ramps.fdata) tex(2, ramps.W, ramps.H, gl.RGBA16F, gl.RGBA, gl.FLOAT, ramps.fdata);
        else tex(2, ramps.W, ramps.H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, ramps.data);
        tex(3, sprites.W, sprites.H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, sprites.data);
        gl.uniform1i(U.uLogo, 0); gl.uniform1i(U.uFar, 1); gl.uniform1i(U.uRamp, 2); gl.uniform1i(U.uSpr, 3);
        /* a 64 x 64 blue-noise threshold map (void and cluster, sigma 1.9, made offline, seed 7) for stipple
           that spaces its dots evenly at every tone; and the mask under the headline that is up (unit 5) */
        const bn = Uint8Array.from(atob(BLUE64), (c) => c.charCodeAt(0));
        tex(4, 64, 64, gl.R8, gl.RED, gl.UNSIGNED_BYTE, bn);
        tex(5, 1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        if (U.uBlue) gl.uniform1i(U.uBlue, 4);
        if (U.uPlateM) gl.uniform1i(U.uPlateM, 5);
        /* the mark's finer field around its fixed point (unit 6), and the digits set in type (unit 7) */
        tex(6, logo.NN, logo.NN, gl.RGBA16F, gl.RGBA, gl.FLOAT, logo.ntex);
        tex(7, 1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        if (U.uNear) gl.uniform1i(U.uNear, 6);
        if (U.uDig) gl.uniform1i(U.uDig, 7);
        /* IV's two board faces (unit 8), printed by main.js */
        tex(8, 1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        if (U.uBoard) gl.uniform1i(U.uBoard, 8);
        /* I's warp: five small fields of the title (units 9 to 13), drawn by main.js (heroFields) */
        for (let u = 9; u <= 13; u++) tex(u, 1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
        if (U.uWEdge) { gl.uniform1i(U.uWEdge, 9); gl.uniform1i(U.uWBub, 10); gl.uniform1i(U.uWSx, 11); gl.uniform1i(U.uWSy, 12); }
        if (U.uWRaw) gl.uniform1i(U.uWRaw, 13);
        gl.uniform3f(U.uFix, fix[0], fix[1], fix[2]);
        gl.uniform2f(U.uEyeC, logo.eyeC[0], logo.eyeC[1]);
        if (U.uEyeC2 && logo.eyeC2) gl.uniform2f(U.uEyeC2, logo.eyeC2[0], logo.eyeC2[1]);
        gl.uniform1f(U.uEyeY, logo.eyeY);
        const err = gl.getError();
        if (err) console.error('texture upload error', err);
        api.ready = true;
        if (api.onready) api.onready();
      },
      /* the digits 1 to 9, set by main.js in a row of squares; read small, so with mipmaps */
      digits(cv) {
        gl.activeTexture(gl.TEXTURE7);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      },
      /* the boards' faces: read at the park's grain, so with mipmaps */
      boardFace(cv) {
        gl.activeTexture(gl.TEXTURE8);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      },
      /* I's warp: the title's five fields (main.js heroFields): three canvases, two slope arrays */
      heroFields(f) {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.activeTexture(gl.TEXTURE9); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, f.E);
        gl.activeTexture(gl.TEXTURE10); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, f.B);
        gl.activeTexture(gl.TEXTURE11); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, f.gw, f.gh, 0, gl.RGBA, gl.UNSIGNED_BYTE, f.gx);
        gl.activeTexture(gl.TEXTURE12); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, f.gw, f.gh, 0, gl.RGBA, gl.UNSIGNED_BYTE, f.gy);
        gl.activeTexture(gl.TEXTURE13); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, f.R);
        if (U.uWSr) { gl.uniform2f(U.uWSr, f.R.width, f.R.height); gl.uniform3fv(U.uWNR, f.nR); }
        if (U.uWSz) { gl.uniform4f(U.uWSz, f.E.width, f.E.height, f.B.width, f.B.height); gl.uniform2f(U.uWSg, f.gw, f.gh); gl.uniform3fv(U.uWNE, f.nE); gl.uniform3fv(U.uWNB, f.nB); }
      },
      /* the headline mask: a canvas, drawn by main.js from the words themselves */
      plateMask(cv) {
        gl.activeTexture(gl.TEXTURE5);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      },
      /* the window's size in CSS px; returns the ratio the buffer is drawn at, in buffer px per CSS px */
      resize(w, h) {
        B.cssW = w; B.cssH = h; B.devW = B.devH = 0;
        return fit();
      },
      render(P) {
        govern(performance.now());
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(U.uR, canvas.width, canvas.height);
        gl.uniform1f(U.uDpr, api.ratio);
        gl.uniform1f(U.uUnit, P.unit);
        gl.uniform2f(U.uH, P.hx, P.hy);
        gl.uniform1f(U.uT, P.time);
        gl.uniform2f(U.uM, P.mx, P.my);
        gl.uniform1i(U.uScene, P.scene);
        gl.uniform1f(U.uP, P.p);
        gl.uniform1i(U.uScene2, P.scene2);
        gl.uniform1f(U.uP2, P.p2);
        gl.uniform1f(U.uMix, P.mix);
        gl.uniform1f(U.uIntro, P.intro);
        if (U.uFront) gl.uniform1f(U.uFront, P.front != null ? P.front : 99);
        gl.uniform3fv(U.uOrb, P.orbBuf);
        gl.uniform1f(U.uPortal, P.portal);
        gl.uniform1f(U.uCam, P.cam);
        gl.uniform1f(U.uZoom, P.zoom);
        gl.uniform1f(U.uLime, P.lime);
        gl.uniform1f(U.uVortex, P.vortex);
        gl.uniform1fv(U.uBars, P.bars);
        gl.uniform1fv(U.uPct, P.pct);
        gl.uniform1f(U.uFore, P.fore);
        gl.uniform1f(U.uShake, P.shake);
        if (U.uVel) gl.uniform1f(U.uVel, P.vel || 0);
        if (U.uKind && P.kind) gl.uniform1fv(U.uKind, P.kind);
        if (U.uLand && P.land) gl.uniform1fv(U.uLand, P.land);
        if (U.uChartH) gl.uniform1f(U.uChartH, P.chartH || 0.4);
        gl.uniform1f(U.uHot, P.hot);
        gl.uniform1f(U.uStar, P.star);
        if (U.uE) gl.uniform1f(U.uE, P.end != null ? P.end : -1);
        if (U.uFG) gl.uniform1f(U.uFG, P.fg != null ? P.fg : 1);
        if (U.uRM) gl.uniform1f(U.uRM, P.rm ? 1 : 0);
        if (U.uTE) gl.uniform1f(U.uTE, P.tEnd != null ? P.tEnd : P.time);
        if (U.uBoardK) gl.uniform4fv(U.uBoardK, P.boardK || NO_BOARD);
        if (U.uBd && P.bd) gl.uniform4fv(U.uBd, P.bd);
        if (U.uBdS && P.bdS) gl.uniform4fv(U.uBdS, P.bdS);
        if (U.uPlateR && P.plateR) { gl.uniform4fv(U.uPlateR, P.plateR); gl.uniform1f(U.uPlateA, P.plateA); }   /* the headline plate */
        if (U.uHeroC) gl.uniform3fv(U.uHeroC, P.heroC || HERO0);
        if (U.uWO) {
          const w = P.warp;
          if (!w) { gl.uniform3fv(U.uWO, ZERO3); gl.uniform3fv(U.uWOE, ZERO3); if (U.uWP) gl.uniform3fv(U.uWP, ZERO3); }
          else { gl.uniform3fv(U.uWO, w.oB); gl.uniform3fv(U.uWOE, w.oE); if (U.uWP) gl.uniform3fv(U.uWP, w.oP); gl.uniform4fv(U.uWW, w.words); gl.uniform4fv(U.uWA, w.a); gl.uniform4fv(U.uWB, w.b); gl.uniform4fv(U.uWC, w.c); gl.uniform2fv(U.uWShift, w.shift); }
        }
        if (U.uLineR && P.lineR) { gl.uniform4fv(U.uLineR, P.lineR); gl.uniform1f(U.uLineA, P.lineA); }   /* the sky's line that is up */
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
    Promise.resolve(LI.warm).then(start, start);
    return api;
  };
})();
