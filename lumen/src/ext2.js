
/* ================= v0.4 : liens de partage, URL / OME-Zarr, API LUMEN, pont ImJoy et ImageJ.JS (idées reprises d'ImageJ.JS, MIT) ================= */
var LZ = window.LZString, STANDALONE = !!window.LX_STANDALONE;

/* ---- ouverture par URL : image classique, TIFF ou OME-Zarr ---- */
async function openUrl(url) {
  url = String(url).trim(); if (!/^https:\/\//i.test(url) && !/^http:\/\/localhost/i.test(url)) throw new Error('URL https attendue');
  if (/\.zarr(\/|$)/i.test(url)) {
    var m = /^(.*?\.zarr)(?:\/(\d+))?\/?$/i.exec(url); await openZarrSmart(m ? m[1] : url, m && m[2] ? +m[2] : 0); return;
  }
  var resp = await fetch(url); if (!resp.ok) throw new Error('HTTP ' + resp.status);
  var name = decodeURIComponent(url.split('?')[0].split('/').pop() || 'image'), blob = await resp.blob();
  await addFiles([new File([blob], name, { type: blob.type })]);
}
function openUrlModal() {
  X.textModal('Ouvrir une URL (image, TIFF ou OME-Zarr)', 'https://', function (t) { openUrl(t).catch(function (e) { toast('Ouverture impossible : ' + e.message + ' (le serveur doit autoriser le CORS)'); }); }, 'Ouvrir');
}

/* ---- lien de partage du pipeline ---- */
function shareLink(images) {
  var u = location.origin + location.pathname + '?pipeline=' + LZ.compressToEncodedURIComponent(pipeJSON());
  if (images && images.length) u += images.map(function (i) { return '&open=' + encodeURIComponent(i); }).join('');
  return u;
}
function copyShare() {
  var u = shareLink(); if (u.length > 7500) toast('Lien long (' + u.length + ' caractères) : certains services le tronquent, préférez le JSON');
  X.copy(u, 'Lien de partage');
}
function applyPipelineParam(lz) {
  var txt = LZ.decompressFromEncodedURIComponent(lz); if (!txt) throw new Error('lien corrompu'); var o = sanitize(JSON.parse(txt));
  var go = function () { P.steps = o.steps; if (o.scale) P.scale = o.scale; renderSteps(); schedule(); toast('Pipeline chargé depuis le lien'); };
  if (o.hasCode) X.modal({ title: '⚠️ Ce lien contient du code', body: h('p', {}, 'Le pipeline partagé embarque du code (plugin JavaScript ou étape Python) qui serait exécuté localement. Ne continuez que si vous faites confiance à son auteur.'), actions: [{ label: 'Charger et exécuter', primary: true, fn: go }, { label: 'Ignorer' }] }); else go();
}
async function processUrlParams() {
  var q = new URLSearchParams(location.search);
  try { if (q.has('pipeline')) applyPipelineParam(q.get('pipeline')); } catch (e) { toast('Lien de pipeline invalide : ' + e.message); }
  var opens = q.getAll('open'); for (var i = 0; i < opens.length; i++) { try { await openUrl(opens[i]); } catch (e) { toast('Ouverture impossible : ' + e.message); } }
  if (q.has('demo') && !opens.length) loadDemo();
}

/* ---- pont vers ImageJ.JS : macro équivalente installée par URL ---- */
function ijsMacro() { return IO.ijmPipeline(P.steps, pipeId(), P.scale); }
function openInImageJS() {
  var macro = ijsMacro();
  if (!STANDALONE) { X.copy(macro, 'Macro ImageJ'); toast('Collez la macro dans ImageJ.JS (Plugins > Macros > Run)'); return; }
  var base = window.LX_IJS_BASE || '../', url = base + '?install-macro=' + LZ.compressToEncodedURIComponent(JSON.stringify(macro));
  window.open(url, '_blank', 'noopener');
}

/* ---- API LUMEN : appelable depuis la console, un iframe ou ImJoy ---- */
function nd(arr, shape, dtype) { return { _rtype: 'ndarray', _rvalue: arr, _rshape: shape, _rdtype: dtype }; }
function ndarrayToImage(a, name) {
  var shape = a._rshape, dt = a._rdtype, buf = a._rvalue, h = shape[0], w = shape[1], ch = shape.length === 3 ? shape[2] : 1, n = w * h, i;
  if (shape.length < 2 || shape.length > 3 || ![1, 3, 4].includes(ch)) throw new Error('Forme attendue : [h, w] ou [h, w, 3|4]');
  var ab = buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  if (ch > 1) { if (dt !== 'uint8') throw new Error('Les images couleur doivent être uint8'); var u = new Uint8Array(ab), rgba = new Uint8ClampedArray(n * 4); for (i = 0; i < n; i++) { rgba[i * 4] = u[i * ch]; rgba[i * 4 + 1] = u[i * ch + 1]; rgba[i * 4 + 2] = u[i * ch + 2]; rgba[i * 4 + 3] = 255; } addImage(name, w, h, rgba, {}); return; }
  if (dt === 'uint8') { var g = new Uint8Array(ab), r8 = new Uint8ClampedArray(n * 4); for (i = 0; i < n; i++) { r8[i * 4] = r8[i * 4 + 1] = r8[i * 4 + 2] = g[i]; r8[i * 4 + 3] = 255; } addImage(name, w, h, r8, {}); return; }
  var T = { uint16: Uint16Array, int16: Int16Array, uint32: Uint32Array, int32: Int32Array, float32: Float32Array, float64: Float64Array }[dt]; if (!T) throw new Error('Type non pris en charge : ' + dt);
  var raw = new Float32Array(new T(ab)), mn = Infinity, mx = -Infinity; for (i = 0; i < n; i++) { var v = raw[i]; if (!isFinite(v)) { raw[i] = v = 0; } if (v < mn) mn = v; if (v > mx) mx = v; }
  var isInt16 = dt === 'uint16', bits = isInt16 ? (mx <= 255 ? 8 : mx <= 4095 ? 12 : 16) : 32, mxv = mx > mn ? mx : mn + 1, mnv = mn, satv = isInt16 ? (bits === 8 ? 255 : bits === 12 ? 4095 : 65535) : 0;
  addImage(name, w, h, IO.rgbaFromRaw(raw, w, h, mn, mx > mn ? mx : mn + 1), { raw: isInt16 ? new Uint16Array(ab) : raw, maxv: mxv, minv: mnv, satv: satv, bits: bits });
}
var API = window.LumenAPI = {
  version: C.VERSION,
  async viewImage(img, name) {
    if (img && img._rtype === 'ndarray') ndarrayToImage(img, name || 'image_externe'); else if (img instanceof ArrayBuffer || ArrayBuffer.isView(img)) await addFiles([new File([img], name || 'image.tif', { type: 'image/tiff' })]); else if (typeof img === 'string') await openUrl(img); else throw new Error('viewImage : ndarray, octets ou URL attendus');
    await refresh(); return { name: cur().name, w: cur().w, h: cur().h, bits: cur().bits };
  },
  async getImage() { var i = cur(); if (!i) throw new Error('Aucune image'); if (i.raw) return nd(i.raw.slice(), [i.h, i.w], i.raw instanceof Uint16Array ? 'uint16' : 'float32'); var g = new Uint8Array(i.w * i.h); for (var k = 0; k < g.length; k++) g[k] = i.rgba[k * 4 + 1]; return nd(g, [i.h, i.w], 'uint8'); },
  async setPipeline(json) { var o = sanitize(typeof json === 'string' ? JSON.parse(json) : json); P.steps = o.steps; if (o.scale) P.scale = o.scale; renderSteps(); await refresh(); return pipeId(); },
  getPipeline() { return pipeJSON(); },
  async run() { await refresh(); return API.getSummary(); },
  getSummary() { var s = res && res.particles && res.particles.summary; return s ? { count: s.count, meanArea: s.mean, medianArea: s.median, areaFractionPct: s.fraction, pipeline: pipeId(), engine: res.engine } : null; },
  getResults() { var i = cur(); if (!res || !res.particles) return []; return res.particles.rows.map(function (r) { return calRow(r, i.kint, i.minv); }); },
  async getLabels() { if (!res || !res.particles) throw new Error('Aucune analyse'); var l = res.particles.labels, u = new Uint16Array(l.length); for (var k = 0; k < l.length; k++) u[k] = Math.min(65535, l[k]); return nd(u, [cur().h, cur().w], 'uint16'); },
  async addPlugin(src) { var d = await addPlugin(src, true); return d.id; },
  getMethods(lang) { return methodsText(lang || 'fr'); },
  async openUrl(url) { await openUrl(url); return cur() ? { name: cur().name, w: cur().w, h: cur().h, bits: cur().bits } : null; },
  listImages() { return state.images.map(function (i, k) { return { index: k, name: i.name, w: i.w, h: i.h, bits: i.bits, planes: i.stack ? i.stack.frames.length : 1 }; }); },
  ijMacro() { return ijsMacro(); }
};
async function setupImJoy() {
  if (!window.imjoyRPC) await new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/imjoy-rpc@0.5.59/dist/imjoy-rpc.min.js'; s.onload = ok; s.onerror = function () { ko(new Error('imjoy-rpc inaccessible')); }; document.head.append(s); });
  var api = await window.imjoyRPC.setupRPC({ name: 'LUMEN', version: C.VERSION, description: 'LUMEN, analyse d\'images reproductible dans le navigateur (Faraday Lab)', type: 'rpc-window', defaults: { fullscreen: true } });
  var svc = { setup: function () { api.log('LUMEN chargé'); }, async run(ctx) { if (ctx && ctx.data && ctx.data.images) for (var i = 0; i < ctx.data.images.length; i++) await API.viewImage(ctx.data.images[i]); } };
  Object.keys(API).forEach(function (k) { if (typeof API[k] === 'function') svc[k] = API[k]; }); api.export(svc); return api;
}
/* démarrage des ponts : seulement hors artifact (page autonome) ou dans un iframe / avec ?imjoy */
if (STANDALONE) setTimeout(function () {
  var inFrame = window.parent !== window, q0 = new URLSearchParams(location.search);
  if (inFrame) setupImJoy().catch(function (e) { console.warn('ImJoy :', e.message); });
  processUrlParams();
  if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').catch(function () { /* hors ligne non disponible */ });
}, 0);
