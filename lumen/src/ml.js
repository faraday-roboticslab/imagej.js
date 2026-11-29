/* LUMEN ml : apprentissage interactif. Caractéristiques multi-échelles (mêmes filtres gaussiens que scipy.ndimage, bords « reflect »),
   forêt aléatoire, séparation des colorants (Ruifrok et Johnston 2001, mêmes vecteurs que scikit-image), caractéristiques d'objets. Code propre à LUMEN. */
(function (root) {
'use strict';
var M = {};
/* noyau gaussien de scipy (_gaussian_kernel1d) : ordre 0, 1 ou 2, tronqué à 4 sigma */
function kernel(sigma, order) { var r = Math.floor(4 * sigma + 0.5), n = 2 * r + 1, k = new Float64Array(n), s = 0, i, x; for (i = 0; i < n; i++) { x = i - r; k[i] = Math.exp(-0.5 * x * x / (sigma * sigma)); s += k[i]; }
  for (i = 0; i < n; i++) { x = i - r; k[i] /= s; if (order === 1) k[i] *= -x / (sigma * sigma); else if (order === 2) k[i] *= x * x / Math.pow(sigma, 4) - 1 / (sigma * sigma); } return k; }
/* convolution 1D le long d'un axe, bords par réflexion (d c b a | a b c d) */
function conv1(src, w, h, k, alongX) { var out = new Float32Array(w * h), r = (k.length - 1) >> 1, len = alongX ? w : h, lines = alongX ? h : w, buf = new Float64Array(len + 2 * r), L, i, j, p2 = 2 * len;
  for (L = 0; L < lines; L++) { for (i = -r; i < len + r; i++) { var q = ((i % p2) + p2) % p2; if (q >= len) q = p2 - 1 - q; buf[i + r] = alongX ? src[L * w + q] : src[q * w + L]; }
    for (i = 0; i < len; i++) { var s = 0; for (j = 0; j < k.length; j++) s += buf[i + 2 * r - j] * k[j]; if (alongX) out[L * w + i] = s; else out[i * w + L] = s; } }
  return out; }
M.gauss = function (src, w, h, sigma, ox, oy) { return conv1(conv1(src, w, h, kernel(sigma, ox || 0), true), w, h, kernel(sigma, oy || 0), false); };
M.FEATS = ['lissage', 'gradient', 'laplacien', 'hessienne 1', 'hessienne 2'];
/* caractéristiques d'un canal : intensité brute puis, par sigma : lissage, norme du gradient, laplacien, deux valeurs propres de la hessienne */
M.features = function (chan, w, h, sigmas) { var out = [Float32Array.from(chan)], n = w * h;
  sigmas.forEach(function (s) { var g = M.gauss(chan, w, h, s, 0, 0), gx = M.gauss(chan, w, h, s, 1, 0), gy = M.gauss(chan, w, h, s, 0, 1), hxx = M.gauss(chan, w, h, s, 2, 0), hyy = M.gauss(chan, w, h, s, 0, 2), hxy = M.gauss(chan, w, h, s, 1, 1), gm = new Float32Array(n), lap = new Float32Array(n), e1 = new Float32Array(n), e2 = new Float32Array(n);
    for (var i = 0; i < n; i++) { gm[i] = Math.sqrt(gx[i] * gx[i] + gy[i] * gy[i]); lap[i] = hxx[i] + hyy[i]; var m = (hxx[i] + hyy[i]) / 2, d = Math.sqrt(Math.pow((hxx[i] - hyy[i]) / 2, 2) + hxy[i] * hxy[i]); e1[i] = m + d; e2[i] = m - d; }
    out.push(g, gm, lap, e1, e2); }); return out; };
/* ---------- forêt aléatoire (classification) ---------- */
function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
/* X : tableau de lignes (Float32Array), y : classes 0..K-1 */
M.rfTrain = function (X, y, K, opt) { opt = opt || {}; var nT = opt.trees || 40, maxD = opt.depth || 14, minLeaf = opt.minLeaf || 1, n = X.length, F = X[0].length, mtry = opt.mtry || Math.max(1, Math.round(Math.sqrt(F))), R = rng(opt.seed || 12345), trees = [];
  for (var t = 0; t < nT; t++) { var idx = new Int32Array(n), i; for (i = 0; i < n; i++) idx[i] = Math.floor(R() * n); var feat = [], thr = [], left = [], right = [], dist = [];
    (function build(ids, depth) { var node = feat.length, cnt = new Float64Array(K), q; for (q = 0; q < ids.length; q++) cnt[y[ids[q]]]++; feat.push(-1); thr.push(0); left.push(-1); right.push(-1); var d = Array.from(cnt).map(function (c) { return c / ids.length; }); dist.push(d);
      var pure = cnt.some(function (c) { return c === ids.length; }); if (pure || depth >= maxD || ids.length < 2 * minLeaf || ids.length < 2) return node;
      var best = { g: Infinity }, tried = {}, nTry = 0;
      while (nTry < mtry) { var f = Math.floor(R() * F); if (tried[f]) { if (Object.keys(tried).length >= F) break; continue; } tried[f] = 1; nTry++;
        var ord = Array.from(ids).sort(function (a, b) { return X[a][f] - X[b][f]; }), lc = new Float64Array(K), rc = Float64Array.from(cnt), nl = 0, nr = ids.length;
        for (q = 0; q < ord.length - 1; q++) { var c = y[ord[q]]; lc[c]++; rc[c]--; nl++; nr--; var v0 = X[ord[q]][f], v1 = X[ord[q + 1]][f]; if (v0 === v1 || nl < minLeaf || nr < minLeaf) continue; var gl = 1, gr = 1, k2; for (k2 = 0; k2 < K; k2++) { gl -= (lc[k2] / nl) * (lc[k2] / nl); gr -= (rc[k2] / nr) * (rc[k2] / nr); } var g = (nl * gl + nr * gr) / ids.length; if (g < best.g) best = { g: g, f: f, t: (v0 + v1) / 2 }; } }
      if (best.g === Infinity) return node; var L = [], Rr = []; for (q = 0; q < ids.length; q++) (X[ids[q]][best.f] <= best.t ? L : Rr).push(ids[q]); if (!L.length || !Rr.length) return node;
      feat[node] = best.f; thr[node] = best.t; left[node] = build(L, depth + 1); right[node] = build(Rr, depth + 1); return node; })(idx, 0);
    trees.push({ f: feat, t: thr.map(function (v) { return +v.toPrecision(7); }), l: left, r: right, d: dist.map(function (d, i2) { return feat[i2] < 0 ? d.map(function (v) { return +v.toFixed(4); }) : 0; }) }); }
  return { K: K, F: F, trees: trees }; };
/* probabilités par classe pour n échantillons ; get(i, f) lit la caractéristique f de l'échantillon i */
M.rfPredict = function (model, n, get) { var K = model.K, out = new Float32Array(n * K), T = model.trees.length;
  for (var t = 0; t < T; t++) { var tr = model.trees[t], f = tr.f, th = tr.t, l = tr.l, r = tr.r, d = tr.d; for (var i = 0; i < n; i++) { var nd = 0; while (f[nd] >= 0) nd = get(i, f[nd]) <= th[nd] ? l[nd] : r[nd]; var p = d[nd]; for (var k = 0; k < K; k++) out[i * K + k] += p[k]; } }
  for (var j = 0; j < out.length; j++) out[j] /= T; return out; };
/* ---------- classification de pixels ---------- */
/* canaux d'une image : valeurs 0..255 (gris, ou R, V, B pour une image couleur) */
M.channels = function (img, grayFn) { if (img.raw) return [grayFn()]; var n = img.w * img.h, rgba = img.rgba, color = false, i; for (i = 0; i < n; i += 97) if (rgba[i * 4] !== rgba[i * 4 + 1] || rgba[i * 4] !== rgba[i * 4 + 2]) { color = true; break; }
  if (!color) { var g = new Float32Array(n); for (i = 0; i < n; i++) g[i] = rgba[i * 4]; return [g]; } var c = [new Float32Array(n), new Float32Array(n), new Float32Array(n)]; for (i = 0; i < n; i++) { c[0][i] = rgba[i * 4]; c[1][i] = rgba[i * 4 + 1]; c[2][i] = rgba[i * 4 + 2]; } return c; };
M.pixelFeatures = function (chans, w, h, sigmas) { var F = []; chans.forEach(function (c) { F = F.concat(M.features(c, w, h, sigmas)); }); return F; };
/* labels : Uint8Array (0 = non annoté, 1..K) ; renvoie le modèle */
M.pixelTrain = function (F, labels, K, opt) { opt = opt || {}; var per = opt.maxPerClass || 3000, byC = [], k, i, R = rng(opt.seed || 7); for (k = 0; k < K; k++) byC.push([]); for (i = 0; i < labels.length; i++) if (labels[i]) byC[labels[i] - 1].push(i);
  var X = [], y = []; byC.forEach(function (ids, c) { if (ids.length > per) { for (var q = ids.length - 1; q > 0; q--) { var j = Math.floor(R() * (q + 1)), t = ids[q]; ids[q] = ids[j]; ids[j] = t; } ids = ids.slice(0, per); } ids.forEach(function (p) { var row = new Float32Array(F.length); for (var f = 0; f < F.length; f++) row[f] = F[f][p]; X.push(row); y.push(c); }); });
  if (byC.filter(function (a) { return a.length; }).length < 2) throw new Error('Annotez au moins deux classes'); return M.rfTrain(X, y, K, opt); };
M.pixelPredict = function (model, F, n) { return M.rfPredict(model, n, function (i, f) { return F[f][i]; }); };
/* ---------- séparation des colorants ---------- */
M.STAINS = { 'H&E': [[0.65, 0.70, 0.29], [0.07, 0.99, 0.11], [0.27, 0.57, 0.78]], 'H-DAB': [[0.650, 0.704, 0.286], [0.268, 0.570, 0.776], null] };
M.STAIN_NAMES = { 'H&E': ['hématoxyline', 'éosine', 'DAB'], 'H-DAB': ['hématoxyline', 'DAB', 'résidu'] };
function inv3(m) { var a = m[0][0], b = m[0][1], c = m[0][2], d = m[1][0], e = m[1][1], f = m[1][2], g = m[2][0], h = m[2][1], i = m[2][2], A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g) / det, (a * e - b * d) / det]]; }
/* mêmes matrices que scikit-image (rgb_from_hed, rgb_from_hdx) : lignes non normalisées, troisième ligne = produit vectoriel si absente */
M.stainMatrix = function (name) { var S = M.STAINS[name].map(function (v) { return v ? v.slice() : null; }); if (!S[2]) { var a = S[0], b = S[1]; S[2] = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; } return S; };
/* concentrations des trois colorants ; convention de scikit-image : OD = -ln(max(rgb/255, 1e-6)) / ln(1e-6), concentrations = OD · inverse(matrice) */
M.separate = function (rgba, n, name, raw) { var S = raw || M.stainMatrix(name), inv = inv3(S), out = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], lg = Math.log(1e-6);
  for (var i = 0; i < n; i++) { var r = Math.log(Math.max(rgba[i * 4] / 255, 1e-6)) / lg, g = Math.log(Math.max(rgba[i * 4 + 1] / 255, 1e-6)) / lg, b = Math.log(Math.max(rgba[i * 4 + 2] / 255, 1e-6)) / lg;
    for (var k = 0; k < 3; k++) { var v = r * inv[0][k] + g * inv[1][k] + b * inv[2][k]; out[k][i] = v > 0 ? v : 0; } } return out; };
/* ---------- classification d'objets ---------- */
M.OBJ = ['aire', 'périmètre', 'circularité', 'grand axe', 'petit axe', 'allongement', 'intensité moyenne'];
/* caractéristiques par objet : forme (lignes de l'analyse) + moyenne et écart-type de chaque canal fourni */
M.objectFeatures = function (rows, labels, chans, names) { var n = rows.length, C = chans.length, sum = [], sq = [], cnt = new Float64Array(n + 1), c, i; for (c = 0; c < C; c++) { sum.push(new Float64Array(n + 1)); sq.push(new Float64Array(n + 1)); }
  for (i = 0; i < labels.length; i++) { var L = labels[i]; if (!L) continue; cnt[L]++; for (c = 0; c < C; c++) { var v = chans[c][i]; sum[c][L] += v; sq[c][L] += v * v; } }
  var feats = M.OBJ.slice(); (names || []).forEach(function (nm) { feats.push(nm + ' moy.', nm + ' é.-t.'); });
  return { names: feats, X: rows.map(function (r) { var a = [r.area, r.perim, r.circ, r.major, r.minor, r.ar, r.mean]; for (var c2 = 0; c2 < C; c2++) { var m = sum[c2][r.id] / (cnt[r.id] || 1); a.push(m, Math.sqrt(Math.max(0, sq[c2][r.id] / (cnt[r.id] || 1) - m * m))); } return Float32Array.from(a); }) }; };
M.objectTrain = function (X, picks, K, opt) { var xs = [], ys = []; Object.keys(picks).forEach(function (id) { var r = X[+id - 1]; if (r) { xs.push(r); ys.push(picks[id]); } }); var used = {}; ys.forEach(function (c) { used[c] = 1; }); if (Object.keys(used).length < 2) throw new Error('Cliquez des objets d\'au moins deux classes');
  return M.rfTrain(xs, ys, K, Object.assign({ trees: 60, depth: 10 }, opt || {})); };
M.objectPredict = function (model, X) { var p = M.rfPredict(model, X.length, function (i, f) { return X[i][f]; }), K = model.K; return X.map(function (_, i) { var b = 0; for (var k = 1; k < K; k++) if (p[i * K + k] > p[i * K + b]) b = k; return { cls: b, p: p[i * K + b] }; }); };
/* point dans un polygone (liste [x, y]) */
M.inPoly = function (pts, x, y) { var c = false; for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) { var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
/* masque (0/1) de l'union de polygones */
M.polyMask = function (polys, w, h) { var m = new Uint8Array(w * h); polys.forEach(function (pts) { var y0 = Infinity, y1 = -Infinity; pts.forEach(function (p) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }); y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(h - 1, Math.ceil(y1));
    for (var y = y0; y <= y1; y++) { var xs = [], yc = y + 0.5; for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) { var a = pts[i], b = pts[j]; if ((a[1] > yc) !== (b[1] > yc)) xs.push(a[0] + (yc - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); } xs.sort(function (p, q) { return p - q; }); for (var k = 0; k + 1 < xs.length; k += 2) { var xa = Math.max(0, Math.ceil(xs[k] - 0.5)), xb = Math.min(w - 1, Math.floor(xs[k + 1] - 0.5)); for (var x = xa; x <= xb; x++) m[y * w + x] = 1; } } }); return m; };
root.MLX = M; if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof self !== 'undefined' ? self : global);
