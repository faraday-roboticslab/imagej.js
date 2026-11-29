/* LUMEN plugins : plugins JavaScript (Worker isolé), étapes Python personnalisées, segmentation par modèle ONNX local */
(function () {
'use strict';
var X = window.LX, $ = X.$;

/* ================= plugins JavaScript ================= */
function workerMain() {
  ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel'].forEach(function (k) { try { Object.defineProperty(self, k, { value: undefined, configurable: false, writable: false }); } catch (e) { /* non supprimable */ } });
  var def = null;
  function LumenPlugin(d) { def = d; }
  self.onmessage = function (e) {
    var m = e.data;
    try {
      if (m.type === 'init') {
        (new Function('LumenPlugin', m.src))(LumenPlugin);
        if (!def || typeof def.run !== 'function') throw new Error('Le code doit appeler LumenPlugin({ id, name, kind, params, run(input, w, h, p) { ... } })');
        self.postMessage({ type: 'def', def: { id: String(def.id || ''), name: String(def.name || def.id || 'Plugin'), kind: def.kind || 'gray', cat: def.cat || '', params: (def.params || []).map(function (p) { return { k: String(p.k), t: p.t || 'rng', l: String(p.l || p.k), min: p.min, max: p.max, step: p.step, u: p.u || '', def: p.def, o: p.o }; }) } });
      } else if (m.type === 'run') {
        Promise.resolve(def.run(m.input, m.w, m.h, m.params)).then(function (out) {
          if (!out || !out.buffer) throw new Error('run() doit renvoyer un tableau typé');
          self.postMessage({ type: 'out', out: out }, [out.buffer]);
        }).catch(function (err) { self.postMessage({ type: 'err', msg: String(err && err.message || err) }); });
      }
    } catch (err) { self.postMessage({ type: 'err', msg: String(err && err.message || err) }); }
  };
}
var P = X.plugins = { defs: {}, order: [] };
P.fnv = fnv;
function fnv(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
function makeWorker() {
  var url = URL.createObjectURL(new Blob(['(' + workerMain.toString() + ')()'], { type: 'text/javascript' }));
  var w = new Worker(url); URL.revokeObjectURL(url); return w;
}
function rpc(rec, msg, transfer, timeout) {
  return new Promise(function (res, rej) {
    var done = false, t = setTimeout(function () { if (done) return; done = true; try { rec.worker.terminate(); } catch (e) { /* déjà arrêté */ } rec.worker = null; rej(new Error('Plugin trop long (> ' + (timeout / 1000) + ' s), arrêté')); }, timeout);
    rec.worker.onmessage = function (e) { if (done) return; done = true; clearTimeout(t); if (e.data.type === 'err') rej(new Error(e.data.msg)); else res(e.data); };
    rec.worker.onerror = function (e) { if (done) return; done = true; clearTimeout(t); rej(new Error(e.message || 'erreur du plugin')); };
    rec.worker.postMessage(msg, transfer || []);
  });
}
/* enregistre un plugin à partir de son code source ; renvoie sa définition */
P.add = async function (src) {
  var rec = { src: src, worker: null, hash: fnv(src) };
  try { rec.worker = makeWorker(); } catch (e) { throw new Error('Worker indisponible dans ce contexte : ' + e.message); }
  var r = await rpc(rec, { type: 'init', src: src }, [], 8000);
  var def = r.def; def.id = def.id.replace(/[^a-zA-Z0-9_-]/g, '-').toLowerCase() || 'plugin-' + rec.hash;
  if (!/^(gray|mask|segment)$/.test(def.kind)) throw new Error('kind doit valoir gray, mask ou segment');
  rec.def = def; if (!P.defs[def.id]) P.order.push(def.id); P.defs[def.id] = rec;
  if (P.onChange) P.onChange(def);
  return def;
};
P.remove = function (id) { var r = P.defs[id]; if (r && r.worker) r.worker.terminate(); delete P.defs[id]; P.order = P.order.filter(function (x) { return x !== id; }); if (P.onChange) P.onChange(null); };
/* kind gray : Float32Array 0..255 -> Float32Array ; mask : Uint8Array -> Uint8Array ; segment : Float32Array -> Uint8Array */
P.run = async function (id, input, w, h, params) {
  var rec = P.defs[id]; if (!rec) throw new Error('Plugin « ' + id + ' » non chargé');
  if (!rec.worker) { rec.worker = makeWorker(); await rpc(rec, { type: 'init', src: rec.src }, [], 8000); }
  var copy = input.slice(0), r = await rpc(rec, { type: 'run', input: copy, w: w, h: h, params: params || {} }, [copy.buffer], 60000), out = r.out;
  if (out.length !== w * h) throw new Error('Le plugin doit renvoyer ' + (w * h) + ' valeurs (reçu ' + out.length + ')');
  if (rec.def.kind === 'gray') return out instanceof Float32Array ? out : Float32Array.from(out);
  var m = new Uint8Array(w * h); for (var i = 0; i < m.length; i++) m[i] = out[i] ? 1 : 0; return m;
};
P.EXAMPLES = {
  median: "LumenPlugin({\n  id: 'median3',\n  name: 'Médian 3×3',\n  kind: 'gray',          // gray : image -> image, mask : masque -> masque, segment : image -> masque\n  params: [{ k: 'passes', l: 'Passes', t: 'rng', min: 1, max: 5, step: 1, def: 1 }],\n  run(img, w, h, p) {\n    let src = img, out = new Float32Array(w * h);\n    for (let n = 0; n < p.passes; n++) {\n      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {\n        const v = [];\n        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {\n          const xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy));\n          v.push(src[yy * w + xx]);\n        }\n        v.sort((a, b) => a - b); out[y * w + x] = v[4];\n      }\n      src = out; out = new Float32Array(w * h);\n    }\n    return src;\n  }\n});",
  sigma: "LumenPlugin({\n  id: 'seuil-k-sigma',\n  name: 'Seuil moyenne + k·écart-type',\n  kind: 'segment',\n  params: [{ k: 'k', l: 'k', t: 'rng', min: 0, max: 6, step: 0.1, def: 2.5 }],\n  run(img, w, h, p) {\n    let s = 0, s2 = 0; const n = w * h;\n    for (let i = 0; i < n; i++) { s += img[i]; s2 += img[i] * img[i]; }\n    const m = s / n, sd = Math.sqrt(Math.max(0, s2 / n - m * m)), t = m + p.k * sd;\n    const out = new Uint8Array(n);\n    for (let i = 0; i < n; i++) out[i] = img[i] > t ? 1 : 0;\n    return out;\n  }\n});"
};

/* ================= étape Python personnalisée ================= */
X.PY_TEMPLATE = "# Disponibles : np, ndi (scipy.ndimage), filters, measure, morphology, segmentation, feature, restoration (scikit-image)\n# gray : tableau float32 (H, W) entre 0 et 255 ; mask : tableau booléen ou None\n# Renvoyez gray (float), mask (bool), ou le couple (gray, mask).\ndef process(gray, mask):\n    # exemple : filtre médian puis seuil de Yen\n    sm = ndi.median_filter(gray, size=3)\n    return sm > filters.threshold_yen(sm)\n";

/* ================= segmentation par modèle ONNX (apprentissage profond local) ================= */
var ORT_VER = '1.20.1', ORT_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@' + ORT_VER + '/dist/';
var O = X.onnx = { models: {}, ortPromise: null, BASE: ORT_BASE };
O.loadORT = function () {
  if (window.ort) return Promise.resolve(window.ort);
  if (!O.ortPromise) O.ortPromise = new Promise(function (res, rej) {
    var s = document.createElement('script'); s.src = ORT_BASE + 'ort.min.js';
    s.onload = function () { window.ort.env.wasm.wasmPaths = ORT_BASE; window.ort.env.wasm.numThreads = 1; res(window.ort); };
    s.onerror = function () { O.ortPromise = null; rej(new Error('ONNX Runtime Web inaccessible (réseau ou accès bloqué)')); };
    document.head.append(s);
  });
  return O.ortPromise;
};
O.addModel = async function (file) {
  var ort = await O.loadORT(), buf = await file.arrayBuffer(), head = new Uint8Array(buf, 0, Math.min(65536, buf.byteLength)), s = '';
  for (var i = 0; i < head.length; i += 97) s += String.fromCharCode(head[i]);
  var sess = await ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ['wasm'] });
  O.models[file.name] = { session: sess, name: file.name, size: buf.byteLength, sha: fnv(s + buf.byteLength) };
  return O.models[file.name];
};
function refl(i, n) { if (n === 1) return 0; var p = 2 * (n - 1); i = ((i % p) + p) % p; return i < n ? i : p - i; }
function normalize(g, mode) {
  var n = g.length, out = new Float32Array(n), lo, hi, i;
  if (mode === 'none') { for (i = 0; i < n; i++) out[i] = g[i] / 255; return out; }
  if (mode === 'minmax') { lo = Infinity; hi = -Infinity; for (i = 0; i < n; i++) { if (g[i] < lo) lo = g[i]; if (g[i] > hi) hi = g[i]; } }
  else { var hs = new Uint32Array(256); for (i = 0; i < n; i++) hs[Math.max(0, Math.min(255, g[i] | 0))]++; var a = 0, tl = n * 0.01, th = n * 0.998; lo = 0; hi = 255; var gotLo = false; for (i = 0; i < 256; i++) { a += hs[i]; if (!gotLo && a >= tl) { lo = i; gotLo = true; } if (a >= th) { hi = i; break; } } }
  var k = 1 / Math.max(1e-6, hi - lo); for (i = 0; i < n; i++) out[i] = Math.min(1, Math.max(0, (g[i] - lo) * k)); return out;
}
async function inferPatch(ort, sess, patch, ph, pw, p) {
  var C = p.ch === 3 ? 3 : 1, nhwc = p.layout === 'nhwc', data, dims, i, c;
  if (nhwc) { data = new Float32Array(ph * pw * C); for (i = 0; i < ph * pw; i++) for (c = 0; c < C; c++) data[i * C + c] = patch[i]; dims = [1, ph, pw, C]; }
  else { data = new Float32Array(C * ph * pw); for (c = 0; c < C; c++) data.set(patch, c * ph * pw); dims = [1, C, ph, pw]; }
  var feeds = {}; feeds[sess.inputNames[0]] = new ort.Tensor('float32', data, dims);
  var out = await sess.run(feeds), t = out[sess.outputNames[0]], d = t.dims, td = t.data, H, W, ch, get;
  if (d.length === 4 && !nhwc) { ch = d[1]; H = d[2]; W = d[3]; var oc = Math.min(p.outCh | 0, ch - 1); get = function (y, x) { return td[(oc * H + y) * W + x]; }; }
  else if (d.length === 4) { H = d[1]; W = d[2]; ch = d[3]; var oc2 = Math.min(p.outCh | 0, ch - 1); get = function (y, x) { return td[(y * W + x) * ch + oc2]; }; }
  else if (d.length === 3 && !nhwc) { ch = d[0]; H = d[1]; W = d[2]; var oc3 = Math.min(p.outCh | 0, ch - 1); get = function (y, x) { return td[(oc3 * H + y) * W + x]; }; }
  else if (d.length === 3) { H = d[0]; W = d[1]; ch = d[2]; var oc4 = Math.min(p.outCh | 0, ch - 1); get = function (y, x) { return td[(y * W + x) * ch + oc4]; }; }
  else if (d.length === 2) { H = d[0]; W = d[1]; get = function (y, x) { return td[y * W + x]; }; }
  else throw new Error('Forme de sortie non prise en charge : [' + d.join(',') + ']');
  var res = new Float32Array(ph * pw);
  for (var y = 0; y < ph; y++) { var sy = H === ph ? y : Math.min(H - 1, Math.floor(y * H / ph)); for (var x = 0; x < pw; x++) res[y * pw + x] = get(sy, W === pw ? x : Math.min(W - 1, Math.floor(x * W / pw))); }
  return res;
}
/* g : Float32Array 0..255 ; renvoie un masque Uint8Array */
O.run = async function (g, w, h, p) {
  var rec = O.models[p.model]; if (!rec) throw new Error('Modèle « ' + (p.model || '?') + ' » non chargé : utilisez « Charger un modèle .onnx »');
  var ort = await O.loadORT(), nrm = normalize(g, p.norm || 'percentile'), prob;
  if (p.tile > 0) {
    var T = p.tile | 0, ov = Math.max(4, T >> 3), step = T - 2 * ov; prob = new Float32Array(w * h);
    for (var y0 = 0; y0 < h; y0 += step) for (var x0 = 0; x0 < w; x0 += step) {
      var patch = new Float32Array(T * T);
      for (var yy = 0; yy < T; yy++) { var sy = refl(y0 - ov + yy, h); for (var xx = 0; xx < T; xx++) patch[yy * T + xx] = nrm[sy * w + refl(x0 - ov + xx, w)]; }
      var pr = await inferPatch(ort, rec.session, patch, T, T, p);
      for (yy = 0; yy < step && y0 + yy < h; yy++) for (xx = 0; xx < step && x0 + xx < w; xx++) prob[(y0 + yy) * w + x0 + xx] = pr[(yy + ov) * T + xx + ov];
    }
  } else {
    var m = Math.max(1, p.mult | 0 || 1), ph = Math.ceil(h / m) * m, pw = Math.ceil(w / m) * m, padded = new Float32Array(ph * pw);
    for (var y = 0; y < ph; y++) { var s2 = refl(y, h); for (var x = 0; x < pw; x++) padded[y * pw + x] = nrm[s2 * w + refl(x, w)]; }
    var full = await inferPatch(ort, rec.session, padded, ph, pw, p); prob = new Float32Array(w * h);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) prob[y * w + x] = full[y * pw + x];
  }
  var lo = Infinity, hi = -Infinity, i; for (i = 0; i < prob.length; i++) { if (prob[i] < lo) lo = prob[i]; if (prob[i] > hi) hi = prob[i]; }
  var sig = p.act === 'sigmoid' || (p.act !== 'none' && (lo < 0 || hi > 1)), mask = new Uint8Array(w * h), thr = p.prob == null ? 0.5 : p.prob;
  for (i = 0; i < prob.length; i++) { var v = sig ? 1 / (1 + Math.exp(-prob[i])) : prob[i]; mask[i] = v > thr ? 1 : 0; }
  return mask;
};
})();
