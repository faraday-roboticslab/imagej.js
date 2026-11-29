/* LUMEN core : algorithmes d'analyse d'image (purs, sans DOM) */
(function (root) {
'use strict';
var C = { VERSION: '0.5' };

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

if (typeof module !== 'undefined' && module.exports) module.exports = C; else root.LumenCore = C;
})(typeof self !== 'undefined' ? self : this);
