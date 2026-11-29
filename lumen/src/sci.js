/* LUMEN sci : déconvolution Richardson-Lucy (2D et 3D) et analyse FRAP. Code propre à LUMEN, sans dépendance.
   La déconvolution suit skimage.restoration.richardson_lucy (convolution « same » à bords nuls) ; l'ajustement FRAP est comparé à scipy.optimize.curve_fit. */
(function (root) {
'use strict';
var Q = {};
function pow2(n) { var p = 1; while (p < n) p <<= 1; return p; }
/* FFT complexe en place, longueur puissance de 2, sur une ligne d'un tableau (pas « stride ») */
function fftLine(re, im, off, stride, n, inv, cosT, sinT) {
  var i, j = 0, k, t;
  for (i = 0; i < n - 1; i++) { if (i < j) { var a = off + i * stride, b = off + j * stride; t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } k = n >> 1; while (k <= j) { j -= k; k >>= 1; } j += k; }
  for (var len = 2; len <= n; len <<= 1) { var half = len >> 1, step = n / len;
    for (i = 0; i < n; i += len) for (k = 0; k < half; k++) { var wr = cosT[k * step], wi = inv ? sinT[k * step] : -sinT[k * step], p = off + (i + k) * stride, q = off + (i + k + half) * stride, xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; } }
}
function tables(n) { var c = new Float64Array(n / 2 || 1), s = new Float64Array(n / 2 || 1); for (var i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = Math.sin(2 * Math.PI * i / n); } return [c, s]; }
/* FFT n-dimensionnelle (dims = [nx, ny, nz]) */
function fftN(re, im, dims, inv) { var nx = dims[0], ny = dims[1], nz = dims[2] || 1, x, y, z, t;
  t = tables(nx); for (z = 0; z < nz; z++) for (y = 0; y < ny; y++) fftLine(re, im, (z * ny + y) * nx, 1, nx, inv, t[0], t[1]);
  if (ny > 1) { t = tables(ny); for (z = 0; z < nz; z++) for (x = 0; x < nx; x++) fftLine(re, im, z * ny * nx + x, nx, ny, inv, t[0], t[1]); }
  if (nz > 1) { t = tables(nz); for (y = 0; y < ny; y++) for (x = 0; x < nx; x++) fftLine(re, im, y * nx + x, nx * ny, nz, inv, t[0], t[1]); }
  if (inv) { var s = 1 / (nx * ny * nz); for (var i = 0; i < re.length; i++) { re[i] *= s; im[i] *= s; } } }
/* convolueur « same » à bords nuls pour un noyau donné (dimensions impaires) */
function convolver(shape, kernel, kshape) {
  var w = shape[0], h = shape[1], d = shape[2] || 1, kw = kshape[0], kh = kshape[1], kd = kshape[2] || 1, P = [pow2(w + kw - 1), pow2(h + kh - 1), d > 1 || kd > 1 ? pow2(d + kd - 1) : 1], N = P[0] * P[1] * P[2];
  function spec(k) { var re = new Float64Array(N), im = new Float64Array(N); for (var z = 0; z < kd; z++) for (var y = 0; y < kh; y++) for (var x = 0; x < kw; x++) re[(z * P[1] + y) * P[0] + x] = k[(z * kh + y) * kw + x]; fftN(re, im, P, false); return [re, im]; }
  var flipped = new Float64Array(kernel.length); for (var i = 0; i < kernel.length; i++) flipped[i] = kernel[kernel.length - 1 - i];
  var K = spec(kernel), KF = spec(flipped), ox = (kw - 1) >> 1, oy = (kh - 1) >> 1, oz = (kd - 1) >> 1, re = new Float64Array(N), im = new Float64Array(N);
  return function (src, mirror) { var S = mirror ? KF : K, x, y, z, i2; re.fill(0); im.fill(0);
    for (z = 0; z < d; z++) for (y = 0; y < h; y++) { var o = (z * P[1] + y) * P[0], s = (z * h + y) * w; for (x = 0; x < w; x++) re[o + x] = src[s + x]; }
    fftN(re, im, P, false); for (i2 = 0; i2 < N; i2++) { var a = re[i2], b = im[i2]; re[i2] = a * S[0][i2] - b * S[1][i2]; im[i2] = a * S[1][i2] + b * S[0][i2]; } fftN(re, im, P, true);
    var out = new Float64Array(w * h * d); for (z = 0; z < d; z++) for (y = 0; y < h; y++) { var o2 = ((z + oz) * P[1] + y + oy) * P[0] + ox, s2 = (z * h + y) * w; for (x = 0; x < w; x++) out[s2 + x] = re[o2 + x]; } return out; };
}
/* PSF gaussienne normalisée ; sigma en pixels (sz facultatif pour la 3D) ; rayon = 4 sigma */
Q.gaussPSF = function (sxy, sz) { var r = Math.max(1, Math.ceil(4 * sxy)), n = 2 * r + 1, rz = sz ? Math.max(1, Math.ceil(4 * sz)) : 0, nz = 2 * rz + 1, k = new Float64Array(n * n * nz), s = 0, x, y, z;
  for (z = -rz; z <= rz; z++) for (y = -r; y <= r; y++) for (x = -r; x <= r; x++) { var v = Math.exp(-(x * x + y * y) / (2 * sxy * sxy) - (sz ? z * z / (2 * sz * sz) : 0)); k[((z + rz) * n + y + r) * n + x + r] = v; s += v; }
  for (x = 0; x < k.length; x++) k[x] /= s;
  var g1 = function (sg, rr) { var a = new Float64Array(2 * rr + 1), t = 0, i; for (i = -rr; i <= rr; i++) { a[i + rr] = Math.exp(-i * i / (2 * sg * sg)); t += a[i + rr]; } for (i = 0; i < a.length; i++) a[i] /= t; return a; };
  return { k: k, shape: [n, n, nz], sep: [g1(sxy, r), g1(sxy, r), sz ? g1(sz, rz) : null] }; };
/* convolution séparable « same » à bords nuls (noyaux symétriques) : même résultat que la FFT, beaucoup plus rapide pour une PSF gaussienne */
function sepConvolver(shape, sep) { var w = shape[0], h = shape[1], d = shape[2] || 1, n = w * h * d, tmp = new Float64Array(n);
  function pass(src, dst, k, len, stride, lines) { var r = (k.length - 1) >> 1; for (var L = 0; L < lines.length; L++) { var off = lines[L]; for (var i = 0; i < len; i++) { var a = i - r < 0 ? 0 : i - r, b = i + r >= len ? len - 1 : i + r, s = 0; for (var j = a; j <= b; j++) s += src[off + j * stride] * k[j - i + r]; dst[off + i * stride] = s; } } }
  var lx = [], ly = [], lz = [], x, y, z; for (z = 0; z < d; z++) for (y = 0; y < h; y++) lx.push((z * h + y) * w); for (z = 0; z < d; z++) for (x = 0; x < w; x++) ly.push(z * h * w + x); for (y = 0; y < h; y++) for (x = 0; x < w; x++) lz.push(y * w + x);
  return function (src) { var out = new Float64Array(n); pass(src, tmp, sep[0], w, 1, lx); pass(tmp, out, sep[1], h, w, ly); if (d > 1 && sep[2]) { tmp.set(out); pass(tmp, out, sep[2], d, w * h, lz); } return out; }; }
/* écart-type de la PSF d'un microscope à champ large, approximation gaussienne paraxiale (Zhang, Zerubia, Olivo-Marin 2007) ; longueurs en nm */
Q.psfSigma = function (na, lambda, pixelNm, nIndex, zStepNm) { var o = { xy: 0.21 * lambda / na / pixelNm }; if (zStepNm) o.z = 0.66 * lambda * (nIndex || 1) / (na * na) / zStepNm; return o; };
/* Richardson-Lucy ; img : valeurs dans [0, 1] ; shape [w, h] ou [w, h, d] ; renvoie Float64Array */
Q.richardsonLucy = function (img, shape, psf, iter, clip, onStep) {
  var conv = psf.sep && !psf.forceFFT ? sepConvolver(shape, psf.sep) : convolver(shape, psf.k, psf.shape), n = img.length, est = new Float64Array(n).fill(0.5), rel = new Float64Array(n), i, c, b;
  for (var it = 0; it < iter; it++) { c = conv(est, false); for (i = 0; i < n; i++) rel[i] = img[i] / (c[i] + 1e-12); b = conv(rel, true); for (i = 0; i < n; i++) est[i] *= b[i]; if (onStep) onStep(it + 1); }
  if (clip !== false) for (i = 0; i < n; i++) { if (est[i] > 1) est[i] = 1; else if (est[i] < -1) est[i] = -1; }
  return est; };
/* variante pratique : bords prolongés par réflexion avant la déconvolution (évite les anneaux aux bords), puis recadrage */
Q.deconvolve = function (img, shape, psf, iter, onStep) { var w = shape[0], h = shape[1], d = shape[2] || 1, px = (psf.shape[0] - 1), py = (psf.shape[1] - 1), pz = d > 1 ? (psf.shape[2] - 1) : 0, W = w + 2 * px, H = h + 2 * py, D = d + 2 * pz, big = new Float64Array(W * H * D), x, y, z;
  var rf = function (i, n) { if (n === 1) return 0; var p = 2 * (n - 1); i = ((i % p) + p) % p; return i < n ? i : p - i; };
  for (z = 0; z < D; z++) { var sz = rf(z - pz, d); for (y = 0; y < H; y++) { var sy = rf(y - py, h); for (x = 0; x < W; x++) big[(z * H + y) * W + x] = img[(sz * h + sy) * w + rf(x - px, w)]; } }
  var est = Q.richardsonLucy(big, d > 1 ? [W, H, D] : [W, H], psf, iter, true, onStep), out = new Float64Array(w * h * d);
  for (z = 0; z < d; z++) for (y = 0; y < h; y++) for (x = 0; x < w; x++) out[(z * h + y) * w + x] = est[((z + pz) * H + y + py) * W + x + px]; return out; };
Q.convolve = function (img, shape, psf) { return convolver(shape, psf.k, psf.shape)(img, false); };

/* ---------------- FRAP ---------------- */
function box(a, w, h, r) { var t = new Float64Array(a.length), o = new Float64Array(a.length), x, y, s, k;
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) { s = 0; for (k = -r; k <= r; k++) { var xx = x + k; xx = xx < 0 ? 0 : xx >= w ? w - 1 : xx; s += a[y * w + xx]; } t[y * w + x] = s; }
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) { s = 0; for (k = -r; k <= r; k++) { var yy = y + k; yy = yy < 0 ? 0 : yy >= h ? h - 1 : yy; s += t[yy * w + x]; } o[y * w + x] = s / ((2 * r + 1) * (2 * r + 1)); } return o; }
function otsu(vals) { var mn = Infinity, mx = -Infinity, i; for (i = 0; i < vals.length; i++) { if (vals[i] < mn) mn = vals[i]; if (vals[i] > mx) mx = vals[i]; } if (!(mx > mn)) return mn; var H = new Float64Array(256), sc = 255.999 / (mx - mn); for (i = 0; i < vals.length; i++) H[Math.floor((vals[i] - mn) * sc)]++;
  var tot = vals.length, sum = 0, wB = 0, sB = 0, best = -1, bt = 0; for (i = 0; i < 256; i++) sum += i * H[i]; for (i = 0; i < 256; i++) { wB += H[i]; if (!wB) continue; var wF = tot - wB; if (!wF) break; sB += i * H[i]; var d = sB / wB - (sum - sB) / wF, v = wB * wF * d * d; if (v > best) { best = v; bt = i; } } return mn + (bt + 1) / sc; }
/* détection automatique : image de blanchiment, zone blanchie, cellule, fond. frames : tableaux de valeurs (w*h) */
Q.frapDetect = function (frames, w, h) {
  var T = frames.length, n = w * h, best = -1, tb = 1, t, i, r = Math.max(1, Math.round(Math.min(w, h) / 64)), sm = frames.map(function (f) { return box(f, w, h, r); }), bestMap = null;
  for (t = 1; t < T; t++) { var mxd = -Infinity; for (i = 0; i < n; i++) { var d = sm[t - 1][i] - sm[t][i]; if (d > mxd) mxd = d; } if (mxd > best) { best = mxd; tb = t; } }
  var pre = new Float64Array(n); for (t = 0; t < tb; t++) for (i = 0; i < n; i++) pre[i] += sm[t][i] / tb;
  var drop = new Float64Array(n), mi = 0; for (i = 0; i < n; i++) { drop[i] = pre[i] - sm[tb][i]; if (drop[i] > drop[mi]) mi = i; }
  var roi = new Uint8Array(n), st = [mi], half = drop[mi] / 2; roi[mi] = 1; while (st.length) { var p = st.pop(), x = p % w, y = (p / w) | 0, nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]; for (var q = 0; q < 4; q++) { var j = nb[q]; if (j >= 0 && !roi[j] && drop[j] >= half) { roi[j] = 1; st.push(j); } } }
  var th = otsu(pre), cell = new Uint8Array(n), bg = new Uint8Array(n); for (i = 0; i < n; i++) { cell[i] = pre[i] > th ? 1 : 0; bg[i] = pre[i] <= th * 0.5 ? 1 : 0; } var nbg = 0; for (i = 0; i < n; i++) nbg += bg[i]; if (nbg < n * 0.01) for (i = 0; i < n; i++) bg[i] = cell[i] ? 0 : 1;
  for (i = 0; i < n; i++) if (roi[i]) cell[i] = 1;
  return { tb: tb, roi: roi, cell: cell, bg: bg };
};
function meanIn(f, m) { var s = 0, c = 0; for (var i = 0; i < f.length; i++) if (m[i]) { s += f[i]; c++; } return c ? s / c : 0; }
/* ajustement I(t) = i0 + a (1 - exp(-k t)) : k par recherche à une dimension, i0 et a par moindres carrés linéaires (projection de variables) */
Q.fitExp = function (t, y) {
  var n = t.length, sse = function (k) { var s1 = 0, sg = 0, sgg = 0, sy = 0, sgy = 0, i, g; for (i = 0; i < n; i++) { g = 1 - Math.exp(-k * t[i]); s1++; sg += g; sgg += g * g; sy += y[i]; sgy += g * y[i]; } var det = s1 * sgg - sg * sg; if (Math.abs(det) < 1e-300) return { e: Infinity }; var i0 = (sy * sgg - sg * sgy) / det, a = (s1 * sgy - sg * sy) / det, e = 0; for (i = 0; i < n; i++) { g = i0 + a * (1 - Math.exp(-k * t[i])) - y[i]; e += g * g; } return { e: e, i0: i0, a: a, k: k }; };
  var span = t[n - 1] - t[0] || 1, lo = Math.log(1e-3 / span), hi = Math.log(1e3 / span), best = null, i, G = 400; for (i = 0; i <= G; i++) { var r = sse(Math.exp(lo + (hi - lo) * i / G)); if (!best || r.e < best.e) { best = r; best.i = i; } }
  var a = lo + (hi - lo) * Math.max(0, best.i - 1) / G, b = lo + (hi - lo) * Math.min(G, best.i + 1) / G, gr = (Math.sqrt(5) - 1) / 2, c = b - gr * (b - a), d = a + gr * (b - a);
  for (i = 0; i < 200; i++) { if (sse(Math.exp(c)).e < sse(Math.exp(d)).e) b = d; else a = c; c = b - gr * (b - a); d = a + gr * (b - a); }
  var f = sse(Math.exp((a + b) / 2)), my = 0, st = 0; for (i = 0; i < n; i++) my += y[i] / n; for (i = 0; i < n; i++) st += (y[i] - my) * (y[i] - my); f.r2 = st > 0 ? 1 - f.e / st : 1; return f; };
/* analyse complète ; times : instants (s) de chaque image ; rois facultatifs (sinon détection automatique) */
Q.frap = function (frames, w, h, times, rois) {
  var T = frames.length; if (T < 5) throw new Error('FRAP : au moins 5 images nécessaires'); var R = rois || Q.frapDetect(frames, w, h), tb = R.tb, t, i;
  if (tb < 1 || tb > T - 3) throw new Error('FRAP : blanchiment introuvable (il faut au moins une image avant et trois après)');
  var roi = [], cell = [], bg = []; for (t = 0; t < T; t++) { roi.push(meanIn(frames[t], R.roi)); cell.push(meanIn(frames[t], R.cell)); bg.push(meanIn(frames[t], R.bg)); }
  var preR = 0, preC = 0; for (t = 0; t < tb; t++) { preR += (roi[t] - bg[t]) / tb; preC += (cell[t] - bg[t]) / tb; }
  var norm = []; for (t = 0; t < T; t++) norm.push(((roi[t] - bg[t]) / (cell[t] - bg[t])) * (preC / preR));
  var tt = [], yy = []; for (t = tb; t < T; t++) { tt.push(times[t] - times[tb]); yy.push(norm[t]); }
  var f = Q.fitExp(tt, yy), i0 = f.i0, plateau = f.i0 + f.a, mobile = f.a / (1 - f.i0), fitc = []; for (t = 0; t < T; t++) fitc.push(t < tb ? null : f.i0 + f.a * (1 - Math.exp(-f.k * (times[t] - times[tb]))));
  var area = 0; for (i = 0; i < R.roi.length; i++) area += R.roi[i];
  return { tb: tb, times: times, roi: roi, cell: cell, bg: bg, norm: norm, fit: fitc, i0: i0, a: f.a, k: f.k, plateau: plateau, mobile: mobile, immobile: 1 - mobile, thalf: Math.LN2 / f.k, r2: f.r2, roiArea: area, depth: 1 - norm[tb], rois: R, gap: 1 - (cell[T - 1] - bg[T - 1]) / (preC || 1) };
};
root.SCI = Q; if (typeof module !== 'undefined' && module.exports) module.exports = Q;
})(typeof self !== 'undefined' ? self : global);
