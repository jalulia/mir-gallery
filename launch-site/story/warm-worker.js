/* Generated. Compiles and draws the film's program once, off the page's thread (see story/field.js, start). */
self.window = self;
importScripts('../src/landing/js/frag.js');
self.onmessage = function (e) {
  var t0 = Date.now();
  try {
    /* build/perf.html's first-visit test passes a number: the same invisible constant it adds on the page, so that
       neither compile can be answered from a cache */
    var frag = e.data ? self.LI.FRAG.replace(/O = vec4\(col, 1\.0\);\s*\}\s*$/, 'O = vec4(col + vec3(' + e.data + '), 1.0);\n}\n') : self.LI.FRAG;
    var gl = new OffscreenCanvas(64, 64).getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2 in a worker');
    var sh = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    var prog = gl.createProgram();
    gl.bindAttribLocation(prog, 0, 'a');
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, "#version 300 es\nin vec2 a;\nvoid main(){ gl_Position = vec4(a, 0.0, 1.0); }"));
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
