/* LUMEN core : algorithmes d'analyse d'image (purs, sans DOM) */
(function (root) {
'use strict';
var C = { VERSION: '1.0' };

/* ---------- canaux & points ---------- */
C.toChannel = function (rgba, w, h, ch) {
  var n = w * h, out = new Float32Array(n), i;
  if (ch === 'r') { for (i = 0; i < n; i++) out[i] = rgba[i * 4]; }
  else if (ch === 'g') { for (i = 0; i < n; i++) out[i] = rgba[i * 4 + 1]; }
  else if (ch === 'b') { for (i = 0; i < n; i++) out[i] = rgba[i * 4 + 2]; }
  else { for (i = 0; i < n; i++) out[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]; }
  return out;
};
/* image 16 bits (ou plus) : valeurs ramenées à l'échelle 0..255 en virgule flottante, sans perte */
C.fromRaw = function (raw, maxv, minv) { minv = minv || 0; var n = raw.length, o = new Float32Array(n), k = 255 / Math.max(1e-30, maxv - minv); for (var i = 0; i < n; i++) o[i] = (raw[i] - minv) * k; return o; };
C.toU8 = function (f) { return new Uint8ClampedArray(f); };
C.invert = function (g) { var o = new Float32Array(g.length); for (var i = 0; i < g.length; i++) o[i] = 255 - g[i]; return o; };
function clamp255(v) { return v < 0 ? 0 : (v > 255 ? 255 : v); }
C.brightnessContrast = function (g, b, c) {
  var o = new Float32Array(g.length);
  for (var i = 0; i < g.length; i++) o[i] = clamp255((g[i] - 128) * c + 128 + b);
  return o;
};

/* ---------- flou gaussien (3 passes de boîte, O(n) quel que soit sigma) ---------- */
function boxSizes(sigma, n) {
  var wIdeal = Math.sqrt(12 * sigma * sigma / n + 1);
  var wl = Math.floor(wIdeal); if (wl % 2 === 0) wl--;
  var wu = wl + 2;
  var mIdeal = (12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4);
  var m = Math.round(mIdeal), s = [];
  for (var i = 0; i < n; i++) s.push(i < m ? wl : wu);
  return s;
}
function blurLine(src, dst, off, stride, len, r) {
  var norm = 1 / (2 * r + 1), sum = 0, k, idx, i, a, b;
  for (k = -r; k <= r; k++) { idx = k < 0 ? 0 : (k >= len ? len - 1 : k); sum += src[off + idx * stride]; }
  dst[off] = sum * norm;
  for (i = 1; i < len; i++) {
    a = i + r; if (a >= len) a = len - 1;
    b = i - r - 1; if (b < 0) b = 0;
    sum += src[off + a * stride] - src[off + b * stride];
    dst[off + i * stride] = sum * norm;
  }
}
C.blur = function (src, w, h, sigma) {
  var a = new Float32Array(src), b = new Float32Array(w * h);
  if (!(sigma > 0)) return a;
  var sizes = boxSizes(sigma, 3), s, r, x, y;
  for (s = 0; s < 3; s++) {
    r = (sizes[s] - 1) >> 1;
    if (r < 1) continue;
    for (y = 0; y < h; y++) blurLine(a, b, y * w, 1, w, r);
    for (x = 0; x < w; x++) blurLine(b, a, x, w, h, r);
  }
  return a;
};
C.flatten = function (g, w, h, radius) {
  var bg = C.blur(g, w, h, radius), n = w * h, m = 0, i, o = new Float32Array(n);
  for (i = 0; i < n; i++) m += bg[i];
  m /= n;
  for (i = 0; i < n; i++) o[i] = clamp255(g[i] - bg[i] + m);
  return o;
};

/* ---------- histogramme & seuillage ---------- */
C.hist = function (g) { var h = new Uint32Array(256), v; for (var i = 0; i < g.length; i++) { v = g[i]; h[v <= 0 ? 0 : (v >= 255 ? 255 : (v | 0))]++; } return h; };
C.otsu = function (hist) {
  var total = 0, sumAll = 0, t, wB = 0, sumB = 0, best = -1, thr = 0;
  for (t = 0; t < 256; t++) { total += hist[t]; sumAll += t * hist[t]; }
  for (t = 0; t < 256; t++) {
    wB += hist[t]; if (wB === 0) continue;
    var wF = total - wB; if (wF === 0) break;
    sumB += t * hist[t];
    var mB = sumB / wB, mF = (sumAll - sumB) / wF;
    var between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) { best = between; thr = t; }
  }
  return thr;
};
C.isodata = function (hist) {
  var tot = 0, sum = 0, i, t, w1, s1, m1, m2, nt;
  for (i = 0; i < 256; i++) { tot += hist[i]; sum += i * hist[i]; }
  if (!tot) return 127;
  t = Math.round(sum / tot);
  for (var it = 0; it < 200; it++) {
    w1 = 0; s1 = 0; for (i = 0; i <= t; i++) { w1 += hist[i]; s1 += i * hist[i]; }
    if (w1 === 0 || w1 === tot) break;
    m1 = s1 / w1; m2 = (sum - s1) / (tot - w1); nt = Math.round((m1 + m2) / 2);
    if (nt === t) break; t = nt;
  }
  return t;
};
C.triangle = function (hist) {
  var h = Array.prototype.slice.call(hist), min = 0, max = 0, dmax = 0, min2 = 0, i;
  for (i = 0; i < 256; i++) if (h[i] > 0) { min = i; break; }
  if (min > 0) min--;
  for (i = 255; i > 0; i--) if (h[i] > 0) { min2 = i; break; }
  if (min2 < 255) min2++;
  for (i = 0; i < 256; i++) if (h[i] > dmax) { max = i; dmax = h[i]; }
  var inv = false;
  if ((max - min) < (min2 - max)) { inv = true; h.reverse(); min = 255 - min2; max = 255 - max; }
  if (min === max) return min;
  var nx = h[max], ny = min - max, d = Math.sqrt(nx * nx + ny * ny); nx /= d; ny /= d; d = nx * min + ny * h[min];
  var split = min, sd = 0, nd;
  for (i = min + 1; i <= max; i++) { nd = nx * i + ny * h[i] - d; if (nd > sd) { split = i; sd = nd; } }
  split--;
  return inv ? 255 - split : split;
};
C.li = function (hist) {
  var num = 0, mean = 0, i;
  for (i = 0; i < 256; i++) { num += hist[i]; mean += i * hist[i]; }
  if (!num) return 127; mean /= num;
  var newT = mean, oldT, thr = 0, it = 0, sb, nb, so, no, mb, mo, tmp;
  do {
    oldT = newT; thr = Math.floor(oldT + 0.5); sb = nb = so = no = 0;
    for (i = 0; i <= thr; i++) { sb += i * hist[i]; nb += hist[i]; }
    for (i = thr + 1; i < 256; i++) { so += i * hist[i]; no += hist[i]; }
    mb = nb === 0 ? 0 : sb / nb; mo = no === 0 ? 0 : so / no;
    if (mb <= 0 || mo <= 0) break;
    tmp = (mb - mo) / (Math.log(mb) - Math.log(mo));
    newT = tmp < -2.220446049250313e-16 ? Math.floor(tmp - 0.5) : Math.floor(tmp + 0.5);
  } while (Math.abs(newT - oldT) > 0.5 && ++it < 200);
  return thr;
};
C.autoThreshold = function (method, hist) {
  if (method === 'li') return C.li(hist);
  if (method === 'triangle') return C.triangle(hist);
  if (method === 'isodata') return C.isodata(hist);
  return C.otsu(hist);
};
/* seuil t : un pixel est "objet clair" si son niveau entier dépasse t, soit valeur >= t + 1 */
C.threshold = function (g, t, objects) {
  var m = new Uint8Array(g.length), i, lim = t + 1;
  if (objects === 'dark') { for (i = 0; i < g.length; i++) m[i] = g[i] < lim ? 1 : 0; }
  else { for (i = 0; i < g.length; i++) m[i] = g[i] >= lim ? 1 : 0; }
  return m;
};
/* seuillage local : comparaison à la moyenne gaussienne du voisinage */
C.adaptive = function (g, w, h, radius, offset, objects) {
  var bg = C.blur(g, w, h, radius), m = new Uint8Array(g.length), i;
  if (objects === 'dark') { for (i = 0; i < g.length; i++) m[i] = g[i] < bg[i] - offset ? 1 : 0; }
  else { for (i = 0; i < g.length; i++) m[i] = g[i] > bg[i] + offset ? 1 : 0; }
  return m;
};

/* ---------- morphologie binaire ---------- */
function minmax3(src, w, h, isMax) {
  var tmp = new Uint8Array(w * h), out = new Uint8Array(w * h), x, y, i, v, l, r;
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    i = y * w + x; v = src[i]; l = x > 0 ? src[i - 1] : v; r = x < w - 1 ? src[i + 1] : v;
    tmp[i] = isMax ? (v | l | r) : (v & l & r);
  }
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    i = y * w + x; v = tmp[i]; l = y > 0 ? tmp[i - w] : v; r = y < h - 1 ? tmp[i + w] : v;
    out[i] = isMax ? (v | l | r) : (v & l & r);
  }
  return out;
}
C.morph = function (mask, w, h, mode, n) {
  var m = mask, k;
  n = Math.max(1, n | 0);
  if (mode === 'erode') { for (k = 0; k < n; k++) m = minmax3(m, w, h, false); }
  else if (mode === 'dilate') { for (k = 0; k < n; k++) m = minmax3(m, w, h, true); }
  else if (mode === 'open') { for (k = 0; k < n; k++) m = minmax3(m, w, h, false); for (k = 0; k < n; k++) m = minmax3(m, w, h, true); }
  else if (mode === 'close') { for (k = 0; k < n; k++) m = minmax3(m, w, h, true); for (k = 0; k < n; k++) m = minmax3(m, w, h, false); }
  return m;
};
C.fillHoles = function (mask, w, h) {
  var n = w * h, seen = new Uint8Array(n), st = new Int32Array(n), sp = 0, i, x, y, p;
  function push(j) { if (!mask[j] && !seen[j]) { seen[j] = 1; st[sp++] = j; } }
  for (x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (sp) {
    p = st[--sp]; x = p % w; y = (p / w) | 0;
    if (x > 0) push(p - 1); if (x < w - 1) push(p + 1);
    if (y > 0) push(p - w); if (y < h - 1) push(p + w);
  }
  var out = new Uint8Array(n);
  for (i = 0; i < n; i++) out[i] = (mask[i] || !seen[i]) ? 1 : 0;
  return out;
};

/* ---------- étiquetage (8-connexité) ---------- */
C.label = function (mask, w, h) {
  var n = w * h, lab = new Int32Array(n), st = new Int32Array(n), cnt = 0, i, sp, p, x, y, dx, dy, nx, ny, j;
  for (i = 0; i < n; i++) {
    if (!mask[i] || lab[i]) continue;
    cnt++; lab[i] = cnt; sp = 0; st[sp++] = i;
    while (sp) {
      p = st[--sp]; x = p % w; y = (p / w) | 0;
      for (dy = -1; dy <= 1; dy++) {
        ny = y + dy; if (ny < 0 || ny >= h) continue;
        for (dx = -1; dx <= 1; dx++) {
          nx = x + dx; if (nx < 0 || nx >= w) continue;
          j = ny * w + nx;
          if (mask[j] && !lab[j]) { lab[j] = cnt; st[sp++] = j; }
        }
      }
    }
  }
  return { lab: lab, n: cnt };
};

/* ---------- distance euclidienne approchée (chanfrein 3-4) ---------- */
C.distance = function (mask, w, h) {
  var n = w * h, d = new Float32Array(n), INF = 1e9, i, x, y, v;
  for (i = 0; i < n; i++) d[i] = mask[i] ? INF : 0;
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    i = y * w + x; if (d[i] === 0) continue; v = d[i];
    if (x > 0 && d[i - 1] + 3 < v) v = d[i - 1] + 3;
    if (y > 0) {
      if (d[i - w] + 3 < v) v = d[i - w] + 3;
      if (x > 0 && d[i - w - 1] + 4 < v) v = d[i - w - 1] + 4;
      if (x < w - 1 && d[i - w + 1] + 4 < v) v = d[i - w + 1] + 4;
    }
    d[i] = v;
  }
  for (y = h - 1; y >= 0; y--) for (x = w - 1; x >= 0; x--) {
    i = y * w + x; if (d[i] === 0) continue; v = d[i];
    if (x < w - 1 && d[i + 1] + 3 < v) v = d[i + 1] + 3;
    if (y < h - 1) {
      if (d[i + w] + 3 < v) v = d[i + w] + 3;
      if (x < w - 1 && d[i + w + 1] + 4 < v) v = d[i + w + 1] + 4;
      if (x > 0 && d[i + w - 1] + 4 < v) v = d[i + w - 1] + 4;
    }
    d[i] = v;
  }
  for (i = 0; i < n; i++) d[i] = d[i] >= INF ? 0 : d[i] / 3;
  return d;
};

/* ---------- watershed sur carte de distance, avec fusion des cols peu profonds ---------- */
function maxFilter(src, w, h, R) {
  var tmp = new Float32Array(w * h), out = new Float32Array(w * h), x, y, k, m, a, b;
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    a = Math.max(0, x - R); b = Math.min(w - 1, x + R); m = -1;
    for (k = a; k <= b; k++) if (src[y * w + k] > m) m = src[y * w + k];
    tmp[y * w + x] = m;
  }
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    a = Math.max(0, y - R); b = Math.min(h - 1, y + R); m = -1;
    for (k = a; k <= b; k++) if (tmp[k * w + x] > m) m = tmp[k * w + x];
    out[y * w + x] = m;
  }
  return out;
}
C.watershed = function (mask, w, h, sep, tol) {
  var n = w * h, i, k, x, y, dx, dy, nx, ny, j;
  sep = Math.max(1, sep | 0); tol = tol == null ? 1 : tol;
  var dist = C.distance(mask, w, h);
  var sm = C.blur(dist, w, h, 1);
  for (i = 0; i < n; i++) if (!mask[i]) sm[i] = 0;
  var mf = maxFilter(sm, w, h, sep);
  var seed = new Uint8Array(n);
  for (i = 0; i < n; i++) if (mask[i] && sm[i] >= 1.5 && sm[i] >= mf[i] - 1e-4) seed[i] = 1;
  var L0 = C.label(seed, w, h), labels = L0.lab, nSeeds = L0.n;
  if (nSeeds < 2) return { mask: mask, lines: 0, seeds: nSeeds };

  // ordre de traitement : distance décroissante (tri par seaux)
  var Q = 0, q, cnt, ord, m = 0;
  for (i = 0; i < n; i++) if (mask[i]) { q = Math.round(sm[i] * 4); if (q > Q) Q = q; m++; }
  cnt = new Int32Array(Q + 2);
  for (i = 0; i < n; i++) if (mask[i]) cnt[Q - Math.round(sm[i] * 4) + 1]++;
  for (k = 1; k < cnt.length; k++) cnt[k] += cnt[k - 1];
  ord = new Int32Array(m);
  for (i = 0; i < n; i++) if (mask[i]) ord[cnt[Q - Math.round(sm[i] * 4)]++] = i;

  var LINE = -1, lines = [], changed = true, passes = 0, L, a, b, l;
  while (changed && passes < 400) {
    changed = false; passes++;
    for (k = 0; k < m; k++) {
      i = ord[k]; if (labels[i] !== 0) continue;
      x = i % w; y = (i / w) | 0; L = 0; b = 0;
      for (dy = -1; dy <= 1 && !b; dy++) {
        ny = y + dy; if (ny < 0 || ny >= h) continue;
        for (dx = -1; dx <= 1; dx++) {
          nx = x + dx; if (nx < 0 || nx >= w || (dx === 0 && dy === 0)) continue;
          l = labels[ny * w + nx];
          if (l > 0) { if (L === 0) L = l; else if (l !== L) { b = l; break; } }
        }
      }
      if (b) { labels[i] = LINE; lines.push(i, L, b); changed = true; }
      else if (L > 0) { labels[i] = L; changed = true; }
    }
  }
  // fusion des régions séparées par un col peu profond
  var peak = new Float32Array(nSeeds + 1);
  for (i = 0; i < n; i++) { l = labels[i]; if (l > 0 && sm[i] > peak[l]) peak[l] = sm[i]; }
  var saddle = {}, key;
  for (k = 0; k < lines.length; k += 3) {
    a = lines[k + 1]; b = lines[k + 2]; if (a > b) { var t = a; a = b; b = t; }
    key = a * (nSeeds + 1) + b;
    if (saddle[key] === undefined || sm[lines[k]] > saddle[key]) saddle[key] = sm[lines[k]];
  }
  var parent = new Int32Array(nSeeds + 1);
  for (i = 0; i <= nSeeds; i++) parent[i] = i;
  function find(v) { while (parent[v] !== v) { parent[v] = parent[parent[v]]; v = parent[v]; } return v; }
  for (key in saddle) {
    var kk = +key; a = Math.floor(kk / (nSeeds + 1)); b = kk % (nSeeds + 1);
    if (Math.min(peak[a], peak[b]) - saddle[key] < tol) { var ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; }
  }
  var out = new Uint8Array(mask), nLines = 0;
  for (k = 0; k < lines.length; k += 3) {
    if (find(lines[k + 1]) !== find(lines[k + 2])) { out[lines[k]] = 0; nLines++; }
  }
  return { mask: out, lines: nLines, seeds: nSeeds };
};

/* ---------- analyse de particules ---------- */
C.analyze = function (mask, gray, w, h, o) {
  o = o || {};
  var Lb = C.label(mask, w, h), lab = Lb.lab, n = Lb.n, N = n + 1;
  var A = new Float64Array(N), SX = new Float64Array(N), SY = new Float64Array(N), SXX = new Float64Array(N),
      SYY = new Float64Array(N), SXY = new Float64Array(N), SI = new Float64Array(N),
      I0 = new Float64Array(N), I90 = new Float64Array(N), IA = new Float64Array(N), IB = new Float64Array(N),
      x0 = new Int32Array(N).fill(1e9), y0 = new Int32Array(N).fill(1e9), x1 = new Int32Array(N).fill(-1), y1 = new Int32Array(N).fill(-1);
  var x, y, i, L, lr, ll, lu, ld;
  function at(xx, yy) { return (xx < 0 || yy < 0 || xx >= w || yy >= h) ? 0 : lab[yy * w + xx]; }
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    i = y * w + x; L = lab[i]; if (!L) continue;
    A[L]++; SX[L] += x; SY[L] += y; SXX[L] += x * x; SYY[L] += y * y; SXY[L] += x * y; SI[L] += gray[i];
    if (x < x0[L]) x0[L] = x; if (x > x1[L]) x1[L] = x; if (y < y0[L]) y0[L] = y; if (y > y1[L]) y1[L] = y;
    if (at(x + 1, y) !== L) I0[L]++; if (at(x - 1, y) !== L) I0[L]++;
    if (at(x, y + 1) !== L) I90[L]++; if (at(x, y - 1) !== L) I90[L]++;
    if (at(x + 1, y + 1) !== L) IA[L]++; if (at(x - 1, y - 1) !== L) IA[L]++;
    if (at(x + 1, y - 1) !== L) IB[L]++; if (at(x - 1, y + 1) !== L) IB[L]++;
  }
  var rows = [], map = new Int32Array(N), id = 0, Lq;
  for (Lq = 1; Lq <= n; Lq++) {
    var a = A[Lq]; if (!a) continue;
    if (o.minArea && a < o.minArea) continue;
    if (o.maxArea && a > o.maxArea) continue;
    if (o.excludeEdges && (x0[Lq] === 0 || y0[Lq] === 0 || x1[Lq] === w - 1 || y1[Lq] === h - 1)) continue;
    var mx = SX[Lq] / a, my = SY[Lq] / a;
    var vx = SXX[Lq] / a - mx * mx + 1 / 12, vy = SYY[Lq] / a - my * my + 1 / 12, cv = SXY[Lq] / a - mx * my;
    var tr = (vx + vy) / 2, disc = Math.sqrt(Math.max(0, tr * tr - (vx * vy - cv * cv)));
    var l1 = tr + disc, l2 = Math.max(1e-9, tr - disc);
    var major = 4 * Math.sqrt(l1), minor = 4 * Math.sqrt(l2);
    var ang = -0.5 * Math.atan2(2 * cv, vx - vy) * 180 / Math.PI; if (ang < 0) ang += 180;
    var per = Math.PI / 8 * (I0[Lq] + I90[Lq] + (IA[Lq] + IB[Lq]) / Math.SQRT2);
    var circ = Math.min(1, 4 * Math.PI * a / (per * per));
    if (o.minCirc && circ < o.minCirc) continue;
    id++; map[Lq] = id;
    rows.push({ id: id, x: mx + 0.5, y: my + 0.5, area: a, perim: per, circ: circ, major: major, minor: minor,
      ar: major / minor, angle: ang, mean: SI[Lq] / a, rawInt: SI[Lq], ed: Math.sqrt(4 * a / Math.PI),
      bx: x0[Lq], by: y0[Lq], bw: x1[Lq] - x0[Lq] + 1, bh: y1[Lq] - y0[Lq] + 1 });
  }
  var kept = new Int32Array(w * h);
  for (i = 0; i < w * h; i++) if (lab[i]) kept[i] = map[lab[i]];
  return { rows: rows, labels: kept, nRaw: n };
};
C.summary = function (rows, w, h) {
  var n = rows.length, tot = 0, i, m, sd = 0, med = 0;
  if (!n) return { count: 0, total: 0, mean: 0, sd: 0, median: 0, fraction: 0 };
  var ar = rows.map(function (r) { return r.area; });
  for (i = 0; i < n; i++) tot += ar[i];
  m = tot / n;
  if (n > 1) { for (i = 0; i < n; i++) sd += (ar[i] - m) * (ar[i] - m); sd = Math.sqrt(sd / (n - 1)); }
  var s = ar.slice().sort(function (p, q) { return p - q; });
  med = n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  return { count: n, total: tot, mean: m, sd: sd, median: med, fraction: tot / (w * h) * 100 };
};

/* ---------- 3D : étiquetage en composantes connexes (6 ou 26 voisins) ---------- */
C.label3d = function (masks, w, h, full) {
  var nz = masks.length, n = w * h, lab = new Int32Array(n * nz), par = [0], nl = 0, x, y, z, i, k;
  function find(a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }
  function uni(a, b) { a = find(a); b = find(b); if (a !== b) { if (a < b) par[b] = a; else par[a] = b; } }
  var offs = [];
  if (full) { for (var dz = -1; dz <= 0; dz++) for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { if (dz === 0 && (dy > 0 || (dy === 0 && dx >= 0))) continue; offs.push([dx, dy, dz]); } }
  else offs = [[-1, 0, 0], [0, -1, 0], [0, 0, -1]];
  for (z = 0; z < nz; z++) { var m = masks[z]; for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    i = y * w + x; if (!m[i]) continue; var cur = 0;
    for (k = 0; k < offs.length; k++) {
      var xx = x + offs[k][0], yy = y + offs[k][1], zz = z + offs[k][2];
      if (xx < 0 || yy < 0 || zz < 0 || xx >= w || yy >= h) continue;
      var l = lab[zz * n + yy * w + xx]; if (!l) continue;
      if (!cur) cur = l; else uni(cur, l);
    }
    if (!cur) { nl++; par.push(nl); cur = nl; }
    lab[z * n + i] = cur;
  } }
  var map = new Int32Array(nl + 1), cnt = 0;
  for (i = 1; i <= nl; i++) { var r = find(i); if (!map[r]) map[r] = ++cnt; map[i] = map[r]; }
  for (i = 0; i < lab.length; i++) if (lab[i]) lab[i] = map[lab[i]];
  return { lab: lab, n: cnt };
};
/* mesures 3D : volume (voxels), centre, étendue en z, intensité moyenne ; gray(z) renvoie le plan d'intensité */
C.analyze3d = function (L, w, h, nz, gray, o) {
  o = o || {}; var lab = L.lab, N = L.n + 1, n = w * h, V = new Float64Array(N), SX = new Float64Array(N), SY = new Float64Array(N), SZ = new Float64Array(N), SI = new Float64Array(N);
  var z0 = new Int32Array(N).fill(1e9), z1 = new Int32Array(N).fill(-1), edge = new Uint8Array(N), z, i, x, y, l;
  for (z = 0; z < nz; z++) { var g = gray ? gray(z) : null; for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    i = y * w + x; l = lab[z * n + i]; if (!l) continue;
    V[l]++; SX[l] += x; SY[l] += y; SZ[l] += z; if (g) SI[l] += g[i]; if (z < z0[l]) z0[l] = z; if (z > z1[l]) z1[l] = z;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge[l] = 1;
  } }
  var rows = [], map = new Int32Array(N), id = 0;
  for (l = 1; l < N; l++) {
    if (!V[l]) continue; if (o.minVox && V[l] < o.minVox) continue; if (o.excludeEdges && edge[l]) continue;
    id++; map[l] = id;
    rows.push({ id: id, x: SX[l] / V[l] + 0.5, y: SY[l] / V[l] + 0.5, z: SZ[l] / V[l], vox: V[l], zmin: z0[l], zmax: z1[l], dz: z1[l] - z0[l] + 1, mean: SI[l] / V[l], ed: Math.cbrt(6 * V[l] / Math.PI) });
  }
  var kept = new Int32Array(lab.length); for (i = 0; i < lab.length; i++) if (lab[i]) kept[i] = map[lab[i]];
  return { rows: rows, labels: kept };
};

/* ---------- contours exacts (bords de pixels) pour l'export GeoJSON / ImageJ ---------- */
C.rings = function (labels, w, h) {
  var E = {}, x, y, i, l, k;
  function push(l, a, b, c, d) { (E[l] || (E[l] = [])).push(a, b, c, d); }
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    i = y * w + x; l = labels[i]; if (!l) continue;
    if (y === 0 || labels[i - w] !== l) push(l, x, y, x + 1, y);
    if (x === w - 1 || labels[i + 1] !== l) push(l, x + 1, y, x + 1, y + 1);
    if (y === h - 1 || labels[i + w] !== l) push(l, x + 1, y + 1, x, y + 1);
    if (x === 0 || labels[i - 1] !== l) push(l, x, y + 1, x, y);
  }
  var out = {}, W1 = w + 1;
  Object.keys(E).forEach(function (key) {
    var e = E[key], ne = e.length / 4, from = {}, used = new Uint8Array(ne), loops = [];
    for (k = 0; k < ne; k++) { var s = e[k * 4 + 1] * W1 + e[k * 4]; (from[s] || (from[s] = [])).push(k); }
    for (k = 0; k < ne; k++) {
      if (used[k]) continue; var pts = [], cur = k;
      while (cur !== undefined && !used[cur]) {
        used[cur] = 1; pts.push([e[cur * 4], e[cur * 4 + 1]]);
        var tx = e[cur * 4 + 2], ty = e[cur * 4 + 3], cand = from[ty * W1 + tx] || [], nx;
        nx = undefined; for (var q = 0; q < cand.length; q++) if (!used[cand[q]]) { nx = cand[q]; break; }
        cur = nx;
      }
      // retire les sommets alignés
      var simp = []; for (var p = 0; p < pts.length; p++) { var a = pts[(p + pts.length - 1) % pts.length], b = pts[p], c = pts[(p + 1) % pts.length]; if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) simp.push(b); }
      var ar = 0; for (p = 0; p < simp.length; p++) { var u = simp[p], v = simp[(p + 1) % simp.length]; ar += u[0] * v[1] - v[0] * u[1]; }
      if (simp.length >= 3) loops.push({ pts: simp, area: ar / 2 });
    }
    var ext = loops.filter(function (lp) { return lp.area > 0; }), holes = loops.filter(function (lp) { return lp.area < 0; });
    function inside(pt, ring) { var c = false; for (var a = 0, b = ring.length - 1; a < ring.length; b = a++) { var xi = ring[a][0], yi = ring[a][1], xj = ring[b][0], yj = ring[b][1]; if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) c = !c; } return c; }
    var polys = ext.map(function (lp) { return { outer: lp.pts, holes: [], area: lp.area }; });
    holes.forEach(function (hl) {
      var probe = [(hl.pts[0][0] + hl.pts[1][0]) / 2 + 0.01, (hl.pts[0][1] + hl.pts[1][1]) / 2 + 0.01], best = null;
      polys.forEach(function (pl) { if (inside(probe, pl.outer) && (!best || pl.area < best.area)) best = pl; });
      if (best) best.holes.push(hl.pts);
    });
    out[key] = polys;
  });
  return out;
};

/* ---------- StarDist : polygones étoilés -> étiquettes (suppression des non-maxima par recouvrement) ---------- */
/* prob : Float32 (gh*gw), dist : Float32 (gh*gw*nr) en pixels image ; grille g ; renvoie {labels:Int32Array, n, cand} */
C.sdLabels = function (prob, dist, gw, gh, nr, g, w, h, probT, nmsT, pgw, pgh) {
  /* comme la bibliothèque officielle : bande de 2 points exclue au bord de la grille complétée (pgw x pgh) */
  var cand = [], i, k, b = 2, xe = Math.min(gw, (pgw || gw) - b), ye = Math.min(gh, (pgh || gh) - b);
  for (var y = b; y < ye; y++) for (var x = b; x < xe; x++) { i = y * gw + x; if (prob[i] > probT) cand.push(i); }
  cand.sort(function (p, q) { return prob[q] - prob[p]; });
  var cs = new Float32Array(nr), sn = new Float32Array(nr); for (k = 0; k < nr; k++) { cs[k] = Math.cos(2 * Math.PI * k / nr); sn[k] = Math.sin(2 * Math.PI * k / nr); }
  var labels = new Int32Array(w * h), areas = [0], n = 0, px = new Float32Array(nr), py = new Float32Array(nr), buf = new Int32Array(4096), xs = new Float32Array(nr);
  for (var c = 0; c < cand.length; c++) {
    i = cand[c]; var cy = (i / gw | 0) * g, cx = (i % gw) * g;
    var y0 = Infinity, y1 = -Infinity;
    for (k = 0; k < nr; k++) { var d = Math.max(0, dist[i * nr + k]); px[k] = cx + d * cs[k]; py[k] = cy + d * sn[k]; if (py[k] < y0) y0 = py[k]; if (py[k] > y1) y1 = py[k]; }
    var ya = Math.max(0, Math.ceil(y0)), yb = Math.min(h - 1, Math.floor(y1)), np = 0, area = 0;
    for (var yy = ya; yy <= yb; yy++) {
      var m = 0;
      for (k = 0; k < nr; k++) { var k2 = (k + 1) % nr, ay = py[k], by = py[k2]; if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) xs[m++] = px[k] + (yy - ay) / (by - ay) * (px[k2] - px[k]); }
      if (m < 2) continue; var sub = xs.subarray(0, m); sub.sort();
      for (var q = 0; q + 1 < m; q += 2) { var xa = Math.max(0, Math.ceil(sub[q])), xb = Math.min(w - 1, Math.floor(sub[q + 1])); for (var xx = xa; xx <= xb; xx++) { if (np >= buf.length) { var nb = new Int32Array(buf.length * 2); nb.set(buf); buf = nb; } buf[np++] = yy * w + xx; } }
    }
    if (np < 1) continue; area = np;
    /* recouvrement avec les objets déjà retenus */
    var seen = {}, supp = false;
    for (k = 0; k < np; k++) { var L = labels[buf[k]]; if (L) seen[L] = (seen[L] || 0) + 1; }
    for (var key in seen) { if (seen[key] / Math.min(area, areas[key]) > nmsT) { supp = true; break; } }
    if (supp) continue;
    n++; areas[n] = area; for (k = 0; k < np; k++) if (!labels[buf[k]]) labels[buf[k]] = n;
  }
  return { labels: labels, n: n, cand: cand.length };
};
/* étiquettes -> masque binaire où deux objets voisins sont séparés (8-connexité) */
C.labelsToMask = function (labels, w, h) {
  var m = new Uint8Array(w * h);
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var i = y * w + x, L = labels[i]; if (!L) continue; var cut = false;
    for (var dy = -1; dy <= 1 && !cut; dy++) for (var dx = -1; dx <= 1; dx++) { var yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= h || xx >= w) continue; var L2 = labels[yy * w + xx]; if (L2 && L2 < L) { cut = true; break; } }
    m[i] = cut ? 0 : 1;
  }
  return m;
};
/* percentile exact (sous-échantillonné au-delà de 4 M de valeurs) */
C.percentiles = function (arr, ps) {
  var step = Math.max(1, Math.floor(arr.length / 4e6)), n = Math.ceil(arr.length / step), s = new Float32Array(n);
  for (var i = 0, j = 0; j < n; i += step, j++) s[j] = arr[i];
  s.sort(); return ps.map(function (p) { var r = p / 100 * (n - 1), lo = Math.floor(r), hi = Math.min(n - 1, lo + 1); return s[lo] + (s[hi] - s[lo]) * (r - lo); });
};

/* ---------- distance euclidienne 3D exacte (Felzenszwalb), voxels anisotropes : zr = pas Z / pas XY ---------- */
function edt1d(f, n, w2, d, v, zb) { /* f : carrés des distances le long d'une ligne, w2 : carré du pas */
  var k = 0, q, s; v[0] = 0; zb[0] = -Infinity; zb[1] = Infinity;
  for (q = 1; q < n; q++) {
    s = ((f[q] + w2 * q * q) - (f[v[k]] + w2 * v[k] * v[k])) / (2 * w2 * (q - v[k]));
    while (s <= zb[k]) { k--; s = ((f[q] + w2 * q * q) - (f[v[k]] + w2 * v[k] * v[k])) / (2 * w2 * (q - v[k])); }
    k++; v[k] = q; zb[k] = s; zb[k + 1] = Infinity;
  }
  k = 0; for (q = 0; q < n; q++) { while (zb[k + 1] < q) k++; var dq = q - v[k]; d[q] = w2 * dq * dq + f[v[k]]; }
}
C.edt3d = function (masks, w, h, zr) {
  var nz = masks.length, n = w * h, D = new Float32Array(n * nz), mx = Math.max(w, h, nz), f = new Float64Array(mx), d = new Float64Array(mx), v = new Int32Array(mx), zb = new Float64Array(mx + 1), x, y, z, i;
  for (z = 0; z < nz; z++) { var m = masks[z]; for (i = 0; i < n; i++) D[z * n + i] = m[i] ? 1e20 : 0; }
  for (z = 0; z < nz; z++) for (y = 0; y < h; y++) { var o = z * n + y * w; for (x = 0; x < w; x++) f[x] = D[o + x]; edt1d(f, w, 1, d, v, zb); for (x = 0; x < w; x++) D[o + x] = d[x]; }
  for (z = 0; z < nz; z++) for (x = 0; x < w; x++) { for (y = 0; y < h; y++) f[y] = D[z * n + y * w + x]; edt1d(f, h, 1, d, v, zb); for (y = 0; y < h; y++) D[z * n + y * w + x] = d[y]; }
  if (nz > 1) for (i = 0; i < n; i++) { for (z = 0; z < nz; z++) f[z] = D[z * n + i]; edt1d(f, nz, zr * zr, d, v, zb); for (z = 0; z < nz; z++) D[z * n + i] = d[z]; }
  var big = (w + h + nz * zr); for (i = 0; i < D.length; i++) D[i] = D[i] >= 1e19 ? big : Math.sqrt(D[i]);
  return D;
};
/* ---------- watershed 3D sur carte de distance : sépare les objets collés ; renvoie {lab, n, seeds} comme C.label3d ---------- */
C.watershed3d = function (masks, w, h, zr, sep) {
  zr = zr > 0 ? zr : 1; sep = Math.max(1, sep || 3); var nz = masks.length, n = w * h, N = n * nz, D = C.edt3d(masks, w, h, zr), x, y, z, i, k;
  /* lissage léger (3x3x3) pour éviter les maxima parasites */
  var S = new Float32Array(N);
  for (z = 0; z < nz; z++) for (y = 0; y < h; y++) for (x = 0; x < w; x++) { i = z * n + y * w + x; if (!D[i]) continue; var a = 0, c = 0; for (var dz = -1; dz <= 1; dz++) { var zz = z + dz; if (zz < 0 || zz >= nz) continue; for (var dy = -1; dy <= 1; dy++) { var yy = y + dy; if (yy < 0 || yy >= h) continue; for (var dx = -1; dx <= 1; dx++) { var xx = x + dx; if (xx < 0 || xx >= w) continue; a += D[zz * n + yy * w + xx]; c++; } } } S[i] = a / c; }
  /* germes : maxima locaux dans un voisinage ellipsoïdal de rayon sep (xy) et sep / zr (z) */
  var rz = Math.max(1, Math.round(sep / zr)), lab = new Int32Array(N), seeds = [], offs = [];
  for (dz = -rz; dz <= rz; dz++) for (dy = -sep; dy <= sep; dy++) for (dx = -sep; dx <= sep; dx++) { if (!dx && !dy && !dz) continue; if ((dx * dx + dy * dy) / (sep * sep) + (dz * dz) / (rz * rz) <= 1.0001) offs.push([dx, dy, dz]); }
  for (z = 0; z < nz; z++) for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    i = z * n + y * w + x; var s = S[i]; if (s < 1.0) continue; var isMax = true;
    for (k = 0; k < offs.length; k++) { xx = x + offs[k][0]; yy = y + offs[k][1]; zz = z + offs[k][2]; if (xx < 0 || yy < 0 || zz < 0 || xx >= w || yy >= h || zz >= nz) continue; var j = zz * n + yy * w + xx, sj = S[j]; if (sj > s || (sj === s && j < i)) { isMax = false; break; } }
    if (isMax) seeds.push(i);
  }
  /* inondation par priorité (file à seaux sur la distance quantifiée) */
  var mxD = 0; for (i = 0; i < N; i++) if (S[i] > mxD) mxD = S[i];
  var NB = 512, kq = (NB - 1) / Math.max(1e-6, mxD), buckets = []; for (k = 0; k < NB; k++) buckets.push([]);
  seeds.forEach(function (si, q) { lab[si] = q + 1; buckets[Math.round(S[si] * kq)].push(si); });
  var nb6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], level = NB - 1;
  while (level >= 0) {
    var B = buckets[level]; if (!B.length) { level--; continue; }
    i = B.pop(); z = (i / n) | 0; var r = i - z * n; y = (r / w) | 0; x = r - y * w;
    for (k = 0; k < 6; k++) { xx = x + nb6[k][0]; yy = y + nb6[k][1]; zz = z + nb6[k][2]; if (xx < 0 || yy < 0 || zz < 0 || xx >= w || yy >= h || zz >= nz) continue; j = zz * n + yy * w + xx; if (lab[j] || !masks[zz][yy * w + xx]) continue; lab[j] = lab[i]; var lv = Math.min(level, Math.round(S[j] * kq)); buckets[lv].push(j); }
  }
  /* voxels de masque sans germe atteint (îlots minuscules) : composantes connexes classiques */
  var rest = false; for (i = 0; i < N && !rest; i++) if (!lab[i] && masks[(i / n) | 0][i % n]) rest = true;
  var nlab = seeds.length;
  if (rest) { var rm = []; for (z = 0; z < nz; z++) { var m2 = new Uint8Array(n); for (i = 0; i < n; i++) m2[i] = masks[z][i] && !lab[z * n + i] ? 1 : 0; rm.push(m2); } var L2 = C.label3d(rm, w, h, true); for (i = 0; i < N; i++) if (L2.lab[i]) lab[i] = nlab + L2.lab[i]; nlab += L2.n; }
  return { lab: lab, n: nlab, seeds: seeds.length };
};

/* ---------- suivi d'objets dans le temps : affectation optimale image par image (LAP), fermeture de trous ---------- */
function hungarian(cost, n) { /* matrice carrée n x n (tableau plat), renvoie col[ligne] */
  var u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1), i, j;
  for (i = 1; i <= n; i++) {
    p[0] = i; var j0 = 0, minv = new Float64Array(n + 1).fill(Infinity), used = new Uint8Array(n + 1);
    do { used[j0] = 1; var i0 = p[j0], delta = Infinity, j1 = 0;
      for (j = 1; j <= n; j++) if (!used[j]) { var cur = cost[(i0 - 1) * n + j - 1] - u[i0] - v[j]; if (cur < minv[j]) { minv[j] = cur; way[j] = j0; } if (minv[j] < delta) { delta = minv[j]; j1 = j; } }
      for (j = 0; j <= n; j++) { if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta; }
      j0 = j1;
    } while (p[j0] !== 0);
    do { var j2 = way[j0]; p[j0] = p[j2]; j0 = j2; } while (j0);
  }
  var res = new Int32Array(n); for (j = 1; j <= n; j++) if (p[j]) res[p[j] - 1] = j - 1; return res;
}
/* frames[t] = [{x, y, ...}] ; opt : {maxDist (px), maxGap (images manquantes tolérées, défaut 1)} ; renvoie {tracks:[{id, pts:[{t, i, x, y}]}], links} */
C.track = function (frames, opt) {
  opt = opt || {}; var D = opt.maxDist > 0 ? opt.maxDist : 15, D2 = D * D, G = opt.maxGap == null ? 1 : opt.maxGap, tracks = [], open = [], t, i, j;
  for (t = 0; t < frames.length; t++) {
    var dets = frames[t] || [], act = open.filter(function (tr) { return t - tr.pts[tr.pts.length - 1].t <= G + 1; }), n = act.length, m = dets.length, assigned = new Int32Array(m).fill(-1);
    if (n && m) {
      var N = n + m;
      if (N <= 900) {
        var BIG = 1e12, cost = new Float64Array(N * N);
        for (i = 0; i < N; i++) for (j = 0; j < N; j++) {
          var c;
          if (i < n && j < m) { var lp = act[i].pts[act[i].pts.length - 1], dx = lp.x - dets[j].x, dy = lp.y - dets[j].y, d2 = dx * dx + dy * dy; c = d2 <= D2 ? d2 : BIG; }
          else if (i < n) c = (j - m === i) ? D2 : BIG;
          else if (j < m) c = (i - n === j) ? D2 : BIG;
          else c = 0;
          cost[i * N + j] = c;
        }
        var col = hungarian(cost, N); for (i = 0; i < n; i++) if (col[i] < m && cost[i * N + col[i]] < BIG) assigned[col[i]] = i;
      } else { /* très grand nombre d'objets : plus proches voisins d'abord */
        var pairs = []; for (i = 0; i < n; i++) { var l2 = act[i].pts[act[i].pts.length - 1]; for (j = 0; j < m; j++) { var ex = l2.x - dets[j].x, ey = l2.y - dets[j].y, e2 = ex * ex + ey * ey; if (e2 <= D2) pairs.push([e2, i, j]); } }
        pairs.sort(function (a, b) { return a[0] - b[0]; }); var usedT = new Uint8Array(n);
        pairs.forEach(function (p) { if (!usedT[p[1]] && assigned[p[2]] < 0) { usedT[p[1]] = 1; assigned[p[2]] = p[1]; } });
      }
    }
    for (j = 0; j < m; j++) {
      var pt = { t: t, i: j, x: dets[j].x, y: dets[j].y };
      if (assigned[j] >= 0) act[assigned[j]].pts.push(pt);
      else { var tr = { id: tracks.length + 1, pts: [pt] }; tracks.push(tr); open.push(tr); }
    }
    open = open.filter(function (tr) { return t - tr.pts[tr.pts.length - 1].t <= G; });
  }
  return { tracks: tracks };
};
/* statistiques d'une trajectoire (k : unité par pixel, dt : durée entre deux images) */
C.trackStats = function (tr, k, dt) {
  k = k || 1; dt = dt || 1; var p = tr.pts, path = 0, i; for (i = 1; i < p.length; i++) path += Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y);
  var net = Math.hypot(p[p.length - 1].x - p[0].x, p[p.length - 1].y - p[0].y), dur = (p[p.length - 1].t - p[0].t) * dt;
  return { id: tr.id, n: p.length, t0: p[0].t, t1: p[p.length - 1].t, duration: dur, path: path * k, net: net * k, speed: dur > 0 ? path * k / dur : 0, straight: path > 0 ? net / path : 0 };
};

/* ---------- polygones -> étiquettes (remplissage pair-impair, trous compris) ---------- */
C.fillRings = function (labels, w, h, rings, id) { /* rings : [[x,y],...][] d'un même objet */
  var y0 = Infinity, y1 = -Infinity, r, k, n = 0; rings.forEach(function (R) { R.forEach(function (p) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }); });
  for (var y = Math.max(0, Math.floor(y0)); y <= Math.min(h - 1, Math.ceil(y1)); y++) {
    var yc = y + 0.5, xs = [];
    for (r = 0; r < rings.length; r++) { var R = rings[r]; for (k = 0; k < R.length; k++) { var a = R[k], b = R[(k + 1) % R.length]; if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } }
    xs.sort(function (p, q) { return p - q; });
    for (k = 0; k + 1 < xs.length; k += 2) { var xa = Math.max(0, Math.ceil(xs[k] - 0.5)), xb = Math.min(w - 1, Math.ceil(xs[k + 1] - 0.5) - 1); for (var x = xa; x <= xb; x++) { labels[y * w + x] = id; n++; } }
  }
  return n;
};
/* GeoJSON (QuPath, napari, autres) -> objets {kind:'polygon'|'point', rings, x, y, name, cls, type} */
C.parseGeoJSON = function (txt) {
  var o = typeof txt === 'string' ? JSON.parse(txt) : txt, feats = Array.isArray(o) ? o : o.type === 'FeatureCollection' ? o.features : o.type === 'Feature' ? [o] : [], out = [];
  feats.forEach(function (f) {
    var g = f.geometry, p = f.properties || {}; if (!g) return;
    var meta = { name: p.name || '', cls: p.classification && (p.classification.name || p.classification) || '', type: p.objectType || p.object_type || '' };
    var poly = function (coords) { var rings = coords.map(function (r) { var q = r.map(function (c) { return [c[0], c[1]]; }); if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop(); return q; }).filter(function (r) { return r.length >= 3; }); if (!rings.length) return; var sx = 0, sy = 0; rings[0].forEach(function (c) { sx += c[0]; sy += c[1]; }); out.push(Object.assign({ kind: 'polygon', rings: rings, x: sx / rings[0].length, y: sy / rings[0].length }, meta)); };
    if (g.type === 'Polygon') poly(g.coordinates);
    else if (g.type === 'MultiPolygon') g.coordinates.forEach(poly);
    else if (g.type === 'Point') out.push(Object.assign({ kind: 'point', x: g.coordinates[0], y: g.coordinates[1] }, meta));
    else if (g.type === 'MultiPoint') g.coordinates.forEach(function (c) { out.push(Object.assign({ kind: 'point', x: c[0], y: c[1] }, meta)); });
  });
  return out;
};

/* ---------- divisions : une piste qui naît près d'une piste qui continue devient sa fille ---------- */
/* tracks issus de C.track ; frames[t][i].area facultatif ; ajoute tr.parent (id) et renvoie le nombre de divisions */
C.trackDivisions = function (tracks, frames, opt) {
  opt = opt || {}; var D = opt.maxDist > 0 ? opt.maxDist : 15, D2 = D * D, at = {}, n = 0;
  tracks.forEach(function (tr) { tr.parent = 0; tr.pts.forEach(function (p, k) { (at[p.t] = at[p.t] || []).push({ tr: tr, k: k }); }); });
  var cands = [];
  tracks.forEach(function (B) {
    var b0 = B.pts[0], t = b0.t; if (t === 0 || B.pts.length < (opt.minLen || 2)) return;
    (at[t - 1] || []).forEach(function (e) {
      var A = e.tr, m = A.pts[e.k], nx = A.pts[e.k + 1]; if (A === B || !nx || nx.t !== t) return; /* la mère doit continuer à l'image suivante (l'autre fille) */
      var dx = m.x - b0.x, dy = m.y - b0.y, d2 = dx * dx + dy * dy; if (d2 > D2) return;
      if (opt.useArea !== false && frames) { var am = frames[t - 1][m.i].area, a1 = frames[t][nx.i].area, a2 = frames[t][b0.i].area; if (am > 0 && a1 > 0 && a2 > 0 && (a1 > 0.9 * am || a2 > 0.9 * am)) return; } /* chaque fille est plus petite que la mère */
      cands.push({ d2: d2, A: A, B: B, t: t });
    });
  });
  cands.sort(function (p, q) { return p.d2 - q.d2; }); var usedM = {};
  cands.forEach(function (c) { var key = c.A.id + '_' + c.t; if (c.B.parent || usedM[key]) return; c.B.parent = c.A.id; c.B.tdiv = c.t; usedM[key] = 1; n++; });
  return n;
};

/* ---------- Cellpose : des flux aux masques (post-traitement de Stringer et al. 2021) ---------- */
/* dY, dX, cellprob : Float32Array (w*h), à la taille de l'image ; opt {cellprob (0), flow (0.4), niter (200), minSize (15)} */
C.cpMasks = function (dY, dX, cellprob, w, h, opt) {
  opt = opt || {}; var n = w * h, thr = opt.cellprob == null ? 0 : opt.cellprob, niter = opt.niter || 200, i, k;
  var idx = []; for (i = 0; i < n; i++) if (cellprob[i] > thr) idx.push(i);
  var N = idx.length, labels = new Int32Array(n); if (!N) return { labels: labels, n: 0 };
  var py = new Float32Array(N), px = new Float32Array(N), fy = new Float32Array(n), fx = new Float32Array(n);
  for (k = 0; k < N; k++) { i = idx[k]; py[k] = (i / w) | 0; px[k] = i % w; fy[i] = dY[i] / 5; fx[i] = dX[i] / 5; }
  var H1 = h - 1, W1 = w - 1;
  for (var it = 0; it < niter; it++) for (k = 0; k < N; k++) {
    var y = py[k], x = px[k], y0 = y | 0, x0 = x | 0, y1 = y0 < H1 ? y0 + 1 : y0, x1 = x0 < W1 ? x0 + 1 : x0, wy = y - y0, wx = x - x0, a = y0 * w + x0, b = y0 * w + x1, c = y1 * w + x0, d = y1 * w + x1;
    var vy = (fy[a] * (1 - wx) + fy[b] * wx) * (1 - wy) + (fy[c] * (1 - wx) + fy[d] * wx) * wy, vx = (fx[a] * (1 - wx) + fx[b] * wx) * (1 - wy) + (fx[c] * (1 - wx) + fx[d] * wx) * wy;
    y += vy; x += vx; py[k] = y < 0 ? 0 : y > H1 ? H1 : y; px[k] = x < 0 ? 0 : x > W1 ? W1 : x;
  }
  /* histogramme des points d'arrivée, germes = maxima locaux (5x5) avec plus de 10 points, extension 5 fois en 3x3 là où h > 2 */
  var hist = new Int32Array(n), fin = new Int32Array(N);
  for (k = 0; k < N; k++) { i = (py[k] | 0) * w + (px[k] | 0); fin[k] = i; hist[i]++; }
  var seeds = [];
  for (i = 0; i < n; i++) { var hv = hist[i]; if (hv <= 10) continue; var yy = (i / w) | 0, xx = i % w, isMax = true; for (var dy = -2; dy <= 2 && isMax; dy++) for (var dx = -2; dx <= 2; dx++) { var y2 = yy + dy, x2 = xx + dx; if (y2 < 0 || x2 < 0 || y2 >= h || x2 >= w) continue; if (hist[y2 * w + x2] > hv) { isMax = false; break; } } if (isMax) seeds.push(i); }
  seeds.sort(function (p, q) { return hist[q] - hist[p]; });
  var M = new Int32Array(n);
  seeds.forEach(function (s, si) {
    var cur = [s], inSet = {}; inSet[s] = 1;
    for (var e = 0; e < 5; e++) { var nxt = []; cur.forEach(function (q) { var qy = (q / w) | 0, qx = q % w; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var y2 = qy + dy, x2 = qx + dx; if (y2 < 0 || x2 < 0 || y2 >= h || x2 >= w) continue; var j = y2 * w + x2; if (hist[j] > 2 && !inSet[j]) { inSet[j] = 1; nxt.push(j); } } }); cur = cur.concat(nxt); }
    cur.forEach(function (q) { M[q] = si + 1; });
  });
  var cnt = new Int32Array(seeds.length + 1); for (k = 0; k < N; k++) { var L = M[fin[k]]; labels[idx[k]] = L; cnt[L]++; }
  /* masques géants (> 40 % de l'image) et minuscules supprimés */
  var big = n * 0.4, minS = opt.minSize == null ? 15 : opt.minSize, keep = new Int32Array(seeds.length + 1), nk = 0;
  for (k = 1; k <= seeds.length; k++) if (cnt[k] >= minS && cnt[k] <= big) keep[k] = 1;
  /* contrôle de cohérence des flux : erreur quadratique moyenne entre flux du réseau et flux recalculés depuis chaque masque */
  var ft = opt.flow == null ? 0.4 : opt.flow;
  if (ft > 0) { var err = C.cpFlowError(labels, seeds.length, dY, dX, w, h); for (k = 1; k <= seeds.length; k++) if (keep[k] && err[k] > ft) keep[k] = 0; }
  for (k = 1; k <= seeds.length; k++) if (keep[k]) keep[k] = ++nk;
  for (i = 0; i < n; i++) labels[i] = keep[labels[i]];
  return { labels: labels, n: nk, seeds: seeds.length };
};
/* flux théoriques d'un masque : diffusion de chaleur depuis le centre, gradient normalisé (masks_to_flows) ; renvoie l'erreur par étiquette */
C.cpFlowError = function (labels, nl, dY, dX, w, h) {
  var bb = []; for (var k = 0; k <= nl; k++) bb.push([Infinity, Infinity, -1, -1, 0]);
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var L = labels[y * w + x]; if (!L) continue; var B = bb[L]; if (x < B[0]) B[0] = x; if (y < B[1]) B[1] = y; if (x > B[2]) B[2] = x; if (y > B[3]) B[3] = y; B[4]++; }
  var err = new Float32Array(nl + 1);
  for (k = 1; k <= nl; k++) {
    B = bb[k]; if (!B[4]) continue; var bw = B[2] - B[0] + 3, bh = B[3] - B[1] + 3, m = new Uint8Array(bw * bh), T = new Float64Array(bw * bh), T2 = new Float64Array(bw * bh), xs = [], ys = [], i, j;
    for (y = B[1]; y <= B[3]; y++) for (x = B[0]; x <= B[2]; x++) if (labels[y * w + x] === k) { m[(y - B[1] + 1) * bw + x - B[0] + 1] = 1; xs.push(x - B[0] + 1); ys.push(y - B[1] + 1); }
    /* centre : pixel du masque le plus proche de la médiane */
    var sx = xs.slice().sort(function (p, q) { return p - q; }), sy = ys.slice().sort(function (p, q) { return p - q; }), mx = sx[sx.length >> 1], my = sy[sy.length >> 1], best = 0, bd = Infinity;
    for (i = 0; i < xs.length; i++) { var dd = (xs[i] - mx) * (xs[i] - mx) + (ys[i] - my) * (ys[i] - my); if (dd < bd) { bd = dd; best = i; } }
    var ci = ys[best] * bw + xs[best], niter = 2 * (bw + bh - 4);
    for (var it = 0; it < niter; it++) {
      T[ci] += 1;
      for (i = 0; i < xs.length; i++) { j = ys[i] * bw + xs[i]; T2[j] = (T[j] + T[j - 1] + T[j + 1] + T[j - bw] + T[j + bw] + T[j - bw - 1] + T[j - bw + 1] + T[j + bw - 1] + T[j + bw + 1]) / 9; }
      for (i = 0; i < xs.length; i++) { j = ys[i] * bw + xs[i]; T[j] = T2[j]; }
    }
    var e = 0;
    for (i = 0; i < xs.length; i++) { j = ys[i] * bw + xs[i]; var gy = T[j + bw] - T[j - bw], gx = T[j + 1] - T[j - 1], nn = Math.sqrt(gy * gy + gx * gx) + 1e-20; gy /= nn; gx /= nn; var gi = (ys[i] - 1 + B[1]) * w + xs[i] - 1 + B[0], ey = gy - dY[gi] / 5, ex = gx - dX[gi] / 5; e += ey * ey + ex * ex; }
    err[k] = e / xs.length;
  }
  return err;
};

if (typeof module !== 'undefined' && module.exports) module.exports = C; else root.LumenCore = C;
})(typeof self !== 'undefined' ? self : this);
