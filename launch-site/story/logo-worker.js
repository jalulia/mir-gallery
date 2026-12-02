/* Generated. Works out the mark's fields (src/landing/js/sdf.js, LI.buildLogo) off the page's thread. */
self.window = self;
self.document = { createElement: function () { return new OffscreenCanvas(1, 1); } };
importScripts("logo.js", '../src/landing/js/sdf.js');
self.onmessage = function () {
  try {
    var L = self.LI.buildLogo(), bufs = [];
    [L.tex, L.ftex, L.ntex].forEach(function (a) { if (a && a.buffer && bufs.indexOf(a.buffer) < 0) bufs.push(a.buffer); });
    self.postMessage(L, bufs);
  } catch (e) { self.postMessage({ error: String(e) }); }
};
