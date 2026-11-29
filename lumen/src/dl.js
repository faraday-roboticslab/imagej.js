/* LUMEN dl : StarDist (modèles pré-entraînés officiels, convertis en ONNX) dans le navigateur */
(function () {
'use strict';
var X = window.LX, O = X.onnx, C = window.LumenCore;
var CDN_ORT = O.BASE, GH = 'https://cdn.jsdelivr.net/gh/faraday-roboticslab/imagej.js@lumen/lumen/';
var HTTP = /^https?:/.test(location.protocol);
O.SD = {
  fluo: { file: 'models/stardist_2D_versatile_fluo.onnx', ch: 1, prob: 0.479071, nms: 0.3, label: 'Fluorescence (noyaux DAPI, Hoechst…)', ref: '2D_versatile_fluo' },
  he: { file: 'models/stardist_2D_versatile_he.onnx', ch: 3, prob: 0.692478, nms: 0.3, label: 'Histologie H&E (image couleur)', ref: '2D_versatile_he' }
};
function loadScript(src) { return new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { s.remove(); ko(new Error('script')); }; document.head.append(s); }); }
/* ONNX Runtime : copie locale (ort/) d'abord, CDN ensuite */
O.loadORT = function () {
  if (window.ort) return Promise.resolve(window.ort);
  if (!O.ortPromise) O.ortPromise = (async function () {
    var bases = (HTTP ? [new URL('ort/', location.href).href] : []).concat([CDN_ORT]);
    for (var i = 0; i < bases.length; i++) {
      try { await loadScript(bases[i] + 'ort.min.js'); if (!window.ort) continue; window.ort.env.wasm.wasmPaths = bases[i]; window.ort.env.wasm.numThreads = 1; O.ortBase = bases[i]; return window.ort; } catch (e) { /* base suivante */ }
    }
    O.ortPromise = null; throw new Error('ONNX Runtime Web inaccessible (réseau ou accès bloqué)');
  })();
  return O.ortPromise;
};
var sess = {};
O.sdSession = function (kind, onProgress) {
  if (!sess[kind]) sess[kind] = (async function () {
    var ort = await O.loadORT(), M = O.SD[kind], urls = (HTTP ? [new URL(M.file, location.href).href] : []).concat([GH + M.file]), buf = null, err;
    var get = async function (u) { var r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); var b = await r.arrayBuffer(); if (b.byteLength < 1e6) throw new Error('fichier incomplet'); return b; };
    if (onProgress) onProgress('Téléchargement du modèle StarDist (5,7 Mo)…');
    if (HTTP) { try { buf = await get(urls[0]); } catch (e) { err = e; } }
    if (!buf) { /* variante encodée en JavaScript (hébergements qui ne servent pas les .onnx) */
      try { await loadScript(new URL(M.file + '.js', location.href).href); var b64 = window.LX_SD && window.LX_SD[kind]; if (b64) { var bin = atob(b64), u8 = new Uint8Array(bin.length); for (var q = 0; q < bin.length; q++) u8[q] = bin.charCodeAt(q); buf = u8.buffer; window.LX_SD[kind] = null; } } catch (e) { err = e; }
    }
    if (!buf) { try { buf = await get(GH + M.file); } catch (e) { err = e; } }
    if (!buf) throw new Error('Modèle StarDist inaccessible (' + (err && err.message) + ')');
    if (onProgress) onProgress('Initialisation du réseau…');
    return ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ['wasm'] });
  })().catch(function (e) { sess[kind] = null; throw e; });
  return sess[kind];
};
function refl(i, n) { if (n === 1) return 0; var p = 2 * (n - 1); i = ((i % p) + p) % p; return i < n ? i : p - i; }
var cache = { key: null, val: null };
function sig(a, extra) { var hsh = 2166136261, st = Math.max(1, Math.floor(a.length / 4096)); for (var i = 0; i < a.length; i += st) { hsh ^= Math.round(a[i] * 16) & 0xffff; hsh = Math.imul(hsh, 16777619); } return extra + ':' + a.length + ':' + (hsh >>> 0); }
/* src : {gray: Float32Array} ou {rgba: Uint8ClampedArray} ; renvoie {prob, dist, gw, gh} (grille 2) */
O.sdPredict = async function (src, w, h, kind, onProgress) {
  var M = O.SD[kind], ch = M.ch, data = ch === 3 ? src.rgba : src.gray; if (!data) throw new Error(ch === 3 ? 'Le modèle H&E attend une image couleur (RVB)' : 'Image en niveaux de gris requise');
  if (w * h > 6.6e6) throw new Error('Image de ' + (w * h / 1e6).toFixed(1) + ' Mpx : au-delà de 6,5 Mpx, utilisez le mode lame entière (analyse par tuiles)');
  var key = sig(data, kind + ':' + w + 'x' + h); if (cache.key === key) return cache.val;
  var session = await O.sdSession(kind, onProgress), ort = window.ort, n = w * h, i, c;
  /* normalisation percentile 1 à 99,8 (commune aux canaux), comme csbdeep.normalize */
  var vals; if (ch === 3) { vals = new Float32Array(n * 3); for (i = 0; i < n; i++) { vals[i * 3] = data[i * 4]; vals[i * 3 + 1] = data[i * 4 + 1]; vals[i * 3 + 2] = data[i * 4 + 2]; } } else vals = data;
  var pc = C.percentiles(vals, [1, 99.8]), lo = pc[0], k = 1 / (pc[1] - lo + 1e-20);
  var gw = Math.ceil(w / 2), gh = Math.ceil(h / 2), prob = new Float32Array(gw * gh), dist = new Float32Array(gw * gh * 32);
  var run = async function (x0, y0, tw, th, ox, oy, cw, chh) { /* fenêtre d'entrée (x0,y0,tw,th), zone utile (ox,oy,cw,chh) en pixels image */
    var inp = new Float32Array(tw * th * ch);
    for (var y = 0; y < th; y++) { var sy = refl(y0 + y, h); for (var x = 0; x < tw; x++) { var sx = refl(x0 + x, w), o = (y * tw + x) * ch; if (ch === 3) { var s4 = (sy * w + sx) * 4; inp[o] = (data[s4] - lo) * k; inp[o + 1] = (data[s4 + 1] - lo) * k; inp[o + 2] = (data[s4 + 2] - lo) * k; } else inp[o] = (data[sy * w + sx] - lo) * k; } }
    var feeds = {}; feeds[session.inputNames[0]] = new ort.Tensor('float32', inp, [1, th, tw, ch]);
    var out = await session.run(feeds), P = out.prob || out[session.outputNames[0]], D = out.dist || out[session.outputNames[1]], pw2 = tw / 2;
    for (var gy = oy / 2; gy < (oy + chh) / 2; gy++) for (var gx = ox / 2; gx < (ox + cw) / 2; gx++) {
      var ty = gy - y0 / 2, tx = gx - x0 / 2; if (gy >= gh || gx >= gw) continue; var si = ty * pw2 + tx, di = gy * gw + gx;
      prob[di] = P.data[si]; for (var r = 0; r < 32; r++) dist[di * 32 + r] = D.data[si * 32 + r];
    }
  };
  var ph = Math.ceil(h / 16) * 16, pw = Math.ceil(w / 16) * 16;
  if (ph <= 1024 && pw <= 1024) { if (onProgress) onProgress('Inférence StarDist…'); await run(0, 0, pw, ph, 0, 0, pw, ph); }
  else {
    var T = 512, Mg = 48, ny = Math.ceil(h / T), nx = Math.ceil(w / T), q = 0;
    for (var ty2 = 0; ty2 < ny; ty2++) for (var tx2 = 0; tx2 < nx; tx2++) { if (onProgress) onProgress('Inférence StarDist : tuile ' + (++q) + ' / ' + nx * ny); await new Promise(function (r) { setTimeout(r, 0); }); await run(tx2 * T - Mg, ty2 * T - Mg, T + 2 * Mg, T + 2 * Mg, tx2 * T, ty2 * T, T, T); }
  }
  cache.key = key; cache.val = { prob: prob, dist: dist, gw: gw, gh: gh, pgw: pw / 2, pgh: ph / 2 }; return cache.val;
};
/* ---------- Cellpose (modèle ONNX fourni par l'utilisateur : entrée [1,2,H,W], sortie [1,3,H,W] = dY, dX, probabilité) ---------- */
function resize(src, w, h, W, H) { /* bilinéaire */
  if (W === w && H === h) return src; var out = new Float32Array(W * H), ky = h / H, kx = w / W;
  for (var y = 0; y < H; y++) { var sy = Math.min(h - 1, Math.max(0, (y + 0.5) * ky - 0.5)), y0 = sy | 0, y1 = Math.min(h - 1, y0 + 1), wy = sy - y0; for (var x = 0; x < W; x++) { var sx = Math.min(w - 1, Math.max(0, (x + 0.5) * kx - 0.5)), x0 = sx | 0, x1 = Math.min(w - 1, x0 + 1), wx = sx - x0; out[y * W + x] = (src[y0 * w + x0] * (1 - wx) + src[y0 * w + x1] * wx) * (1 - wy) + (src[y1 * w + x0] * (1 - wx) + src[y1 * w + x1] * wx) * wy; } }
  return out;
}
var cpCache = { key: null, val: null };
O.cpPredict = async function (gray, w, h, p, onProgress) {
  var rec = O.models[p.model]; if (!rec) throw new Error('Modèle Cellpose « ' + (p.model || '?') + ' » non chargé : chargez un fichier .onnx dans l\'étape');
  var diam = p.diam > 0 ? +p.diam : 30, mean = +p.mean > 0 ? +p.mean : 30, sc = mean / diam, rw = Math.max(16, Math.round(w * sc)), rh = Math.max(16, Math.round(h * sc));
  if (rw * rh > 4.2e6) throw new Error('Image trop grande pour Cellpose à ce diamètre (' + (rw * rh / 1e6).toFixed(1) + ' Mpx après mise à l\'échelle) : augmentez le diamètre ou analysez par tuiles (mode lame)');
  var key = sig(gray, 'cp:' + p.model + ':' + rec.sha + ':' + w + 'x' + h + ':' + diam + ':' + mean); if (cpCache.key === key) return cpCache.val;
  var ort = await O.loadORT(), pc = C.percentiles(gray, [1, 99]), lo = pc[0], k = 1 / (pc[1] - lo + 1e-20), nrm = new Float32Array(w * h), i;
  for (i = 0; i < nrm.length; i++) nrm[i] = (gray[i] - lo) * k;
  var im = resize(nrm, w, h, rw, rh), dY = new Float32Array(rw * rh), dX = new Float32Array(rw * rh), cp = new Float32Array(rw * rh), session = rec.session;
  var run = async function (x0, y0, tw, th, ox, oy, cw, ch) {
    var inp = new Float32Array(2 * tw * th);
    for (var y = 0; y < th; y++) { var sy = refl(y0 + y, rh); for (var x = 0; x < tw; x++) inp[y * tw + x] = im[sy * rw + refl(x0 + x, rw)]; }
    var feeds = {}; feeds[session.inputNames[0]] = new ort.Tensor('float32', inp, [1, 2, th, tw]);
    var out = await session.run(feeds), T = null; session.outputNames.forEach(function (nm) { var d = out[nm].dims; if (!T && d.length === 4 && d[1] === 3) T = out[nm]; });
    if (!T) throw new Error('Ce modèle ne ressemble pas à un réseau Cellpose (sortie [1, 3, H, W] attendue)');
    var n2 = tw * th;
    for (var yy = oy; yy < Math.min(rh, oy + ch); yy++) for (var xx = ox; xx < Math.min(rw, ox + cw); xx++) { var si = (yy - y0) * tw + (xx - x0), di = yy * rw + xx; dY[di] = T.data[si]; dX[di] = T.data[n2 + si]; cp[di] = T.data[2 * n2 + si]; }
  };
  var ph = Math.ceil(rh / 16) * 16, pw = Math.ceil(rw / 16) * 16;
  if (ph <= 640 && pw <= 640) { if (onProgress) onProgress('Inférence Cellpose…'); await run(0, 0, pw, ph, 0, 0, pw, ph); }
  else { var T0 = 256, Mg = 32, ny = Math.ceil(rh / T0), nx = Math.ceil(rw / T0), q = 0; for (var ty = 0; ty < ny; ty++) for (var tx = 0; tx < nx; tx++) { if (onProgress) onProgress('Inférence Cellpose : tuile ' + (++q) + ' / ' + nx * ny); await new Promise(function (r) { setTimeout(r, 0); }); await run(tx * T0 - Mg, ty * T0 - Mg, T0 + 2 * Mg, T0 + 2 * Mg, tx * T0, ty * T0, T0, T0); } }
  /* retour à la taille d'origine (les flux sont des directions : pas de mise à l'échelle des valeurs) */
  cpCache.key = key; cpCache.val = { dY: resize(dY, rw, rh, w, h), dX: resize(dX, rw, rh, w, h), cp: resize(cp, rw, rh, w, h) }; return cpCache.val;
};
O.cellpose = async function (gray, w, h, p, onProgress) {
  var R = await O.cpPredict(gray, w, h, p, onProgress); if (onProgress) onProgress('Cellpose : reconstruction des cellules…');
  return C.cpMasks(R.dY, R.dX, R.cp, w, h, { cellprob: +p.cellprob || 0, flow: p.flow == null ? 0.4 : +p.flow, niter: Math.max(50, Math.round(200 * Math.max(1, (p.diam || 30) / (+p.mean || 30)))) });
};
O.stardist = async function (src, w, h, p, onProgress) {
  var kind = O.SD[p.kind] ? p.kind : 'fluo', M = O.SD[kind], R = await O.sdPredict(src, w, h, kind, onProgress);
  var out = C.sdLabels(R.prob, R.dist, R.gw, R.gh, 32, 2, w, h, p.prob > 0 ? +p.prob : M.prob, p.nms > 0 ? +p.nms : M.nms, R.pgw, R.pgh);
  return out;
};
})();
