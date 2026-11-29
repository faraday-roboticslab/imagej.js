/* LUMEN scripts : moteur natif pour les macros ImageJ (IJM) et les scripts Groovy et Jython pilotés par IJ.run.
   Les commandes s'appuient sur les portages ImageJ de ijport.js (mêmes résultats qu'ImageJ). Aucune JVM, aucun code d'ImageJ exécuté. */
(function (root) {
'use strict';
var S = {}, fr = Math.fround;
function E(m) { var e = new Error(m); e.lumen = true; return e; }

/* ---------- images ---------- */
function mkImg(px, w, h, bits, title) { return { px: px, w: w, h: h, bits: bits, title: title || 'image', thr: null, id: 0 }; }
function maxOf(im) { return im.bits === 8 ? 255 : im.bits === 16 ? 65535 : 0; }
function minmax(px) { var mn = Infinity, mx = -Infinity; for (var i = 0; i < px.length; i++) { var v = px[i]; if (v < mn) mn = v; if (v > mx) mx = v; } return [mn, mx]; }
function to8(im) { /* règle d'ImageJ : (v-min)*256/(max-min+1) pour les entiers, 256/(max-min) pour le flottant */
  if (im.bits === 8) return im.px; var mm = im.range || minmax(im.px), mn = mm[0], mx = mm[1], n = im.px.length, o = new Float32Array(n), sc = im.bits === 16 ? 256 / (mx - mn + 1) : 256 / ((mx - mn) || 1), v;
  for (var i = 0; i < n; i++) { v = im.px[i] - mn; if (v < 0) v = 0; v = Math.trunc(v * sc + 0.5); o[i] = v > 255 ? 255 : v; } return o; }
function hist256(px) { var h = new Array(256).fill(0); for (var i = 0; i < px.length; i++) h[px[i]]++; return h; }
function isBinary(im) { if (im.bits !== 8) return false; for (var i = 0; i < im.px.length; i++) if (im.px[i] !== 0 && im.px[i] !== 255) return false; return true; }
function maskOf(im) { var n = im.px.length, m = new Uint8Array(n), i; if (im.thr) { var lo = im.thr[0], hi = im.thr[1]; for (i = 0; i < n; i++) m[i] = im.px[i] >= lo && im.px[i] <= hi ? 1 : 0; } else { if (!isBinary(im)) throw E('Image non seuillée : appelez setAutoThreshold ou setThreshold avant cette commande'); for (i = 0; i < n; i++) m[i] = im.px[i] === 255 ? 1 : 0; } return m; }
function fromMask(im, m) { for (var i = 0; i < m.length; i++) im.px[i] = m[i] ? 255 : 0; im.thr = null; }
function fillHoles(mask, w, h) { var n = w * h, seen = new Uint8Array(n), st = new Int32Array(n), sp = 0, x, y, p, push = function (j) { if (!mask[j] && !seen[j]) { seen[j] = 1; st[sp++] = j; } };
  for (x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (sp) { p = st[--sp]; x = p % w; y = (p / w) | 0; if (x > 0) push(p - 1); if (x < w - 1) push(p + 1); if (y > 0) push(p - w); if (y < h - 1) push(p + w); }
  var o = new Uint8Array(n); for (p = 0; p < n; p++) o[p] = mask[p] || !seen[p] ? 1 : 0; return o; }

/* ---------- arguments de run("Commande...", "clé=valeur drapeau") ---------- */
function parseArgs(s) { var o = { _flags: [] }, re = /([\w.'-]+)(?:=(\[[^\]]*\]|"[^"]*"|\S*))?/g, m; s = String(s || '');
  while ((m = re.exec(s))) { if (m[2] === undefined) o._flags.push(m[1].toLowerCase()); else o[m[1].toLowerCase()] = m[2].replace(/^\[|\]$/g, '').replace(/^"|"$/g, ''); } o.has = function (f) { return o._flags.indexOf(f) >= 0; }; return o; }
function num(v, d) { var x = parseFloat(v); return isFinite(x) ? x : d; }

/* ---------- contexte ---------- */
S.newCtx = function (px, w, h, bits, title, hooks) {
  var c = { images: [], cur: 0, nextId: -1, results: [], cols: [], summary: [], log: [], opts: { iterations: 1, count: 1, black: true }, meas: { area: 1, mean: 1, min: 1, redirect: null, decimal: 3 }, scale: null, roi: 0, files: [], particles: null, hooks: hooks || {}, ops: 0, dialog: [] };
  var im = mkImg(Float32Array.from(px), w, h, bits, title); im.id = c.nextId--; c.images.push(im); return c; };
function cur(c) { var im = c.images[c.cur]; if (!im) throw E('Aucune image ouverte'); return im; }
function find(c, key) { if (typeof key === 'number' && key > 0) return key <= c.images.length ? key - 1 : -1; for (var i = 0; i < c.images.length; i++) if (c.images[i].id === key || c.images[i].title === key) return i; return -1; }
function addRow(c, row) { Object.keys(row).forEach(function (k) { if (c.cols.indexOf(k) < 0) c.cols.push(k); }); c.results.push(row); }
function stats(im, m) { var n = 0, s = 0, s2 = 0, mn = Infinity, mx = -Infinity, v; for (var i = 0; i < im.px.length; i++) { if (m && !m[i]) continue; v = im.px[i]; n++; s += v; s2 += v * v; if (v < mn) mn = v; if (v > mx) mx = v; }
  return { n: n, mean: n ? s / n : NaN, min: mn, max: mx, std: n > 1 ? Math.sqrt(Math.max(0, (n * s2 - s * s) / n / (n - 1))) : 0, sum: s }; }
function px2(c, im) { im = im || c.images[c.cur]; return im && im.scale ? 1 / im.scale : 1; }

function setAuto(c, spec) { var im = cur(c), parts = String(spec).trim().split(/\s+/), method = parts[0], dark = parts.indexOf('dark') >= 0;
  if (root.IJT.METHODS.indexOf(method) < 0) throw E('Méthode de seuillage inconnue : ' + method);
  if (parts.indexOf('16-bit') >= 0) throw E('setAutoThreshold : l\'option « 16-bit » (histogramme complet) n\'est pas prise en charge');
  var p8 = to8(im), t = root.IJT.getThreshold(method, hist256(p8)), lower = dark ? t + 1 : 0, upper = dark ? 255 : t; if (lower > 255) lower = 255;
  if (im.bits !== 8) { var mm = minmax(im.px), mn = mm[0], mx = mm[1]; if (mx > mn) { lower = lower === 0 ? (im.bits === 32 ? Math.min(mn, -1e30) : 0) : mn + (lower / 255) * (mx - mn); upper = upper === 255 ? (im.bits === 16 ? 65535 : Math.max(mx, 1e30)) : mn + (upper / 255) * (mx - mn); } else lower = upper = mn; if (im.bits === 16) { lower = Math.round(lower); upper = Math.round(upper); } else { lower = fr(lower); upper = fr(upper); } }
  im.thr = [lower, upper]; return t; }

/* ---------- commandes de run() ---------- */
var CMD = {};
CMD['8-bit'] = function (c) { var im = cur(c); if (im.bits === 8) return; im.px = to8(im); im.bits = 8; im.thr = null; im.range = null; };
CMD['16-bit'] = function (c) { var im = cur(c); if (im.bits === 16) return; if (im.bits === 32) { for (var i = 0; i < im.px.length; i++) { var v = Math.round(im.px[i]); im.px[i] = v < 0 ? 0 : v > 65535 ? 65535 : v; } } im.bits = 16; im.thr = null; };
CMD['32-bit'] = function (c) { cur(c).bits = 32; cur(c).thr = null; };
CMD['invert'] = function (c) { var im = cur(c), mx = maxOf(im), i; if (!mx) { var mm = minmax(im.px); for (i = 0; i < im.px.length; i++) im.px[i] = mm[1] - (im.px[i] - mm[0]); } else if (im.bits === 16) { var m2 = minmax(im.px); for (i = 0; i < im.px.length; i++) im.px[i] = m2[1] - (im.px[i] - m2[0]); } else for (i = 0; i < im.px.length; i++) im.px[i] = mx - im.px[i]; };
CMD['gaussian blur...'] = function (c, a) { var im = cur(c), s = num(a.sigma, 2); if (a.has('scaled') && im.scale) s = s * im.scale; im.px = root.IJG.blur(im.px, im.w, im.h, s, maxOf(im)); };
CMD['subtract background...'] = function (c, a) { var im = cur(c); if (a.has('sliding') || a.has('create') || a.has('disable')) throw E('Subtract Background : seules les options rolling= et light sont prises en charge');
  if (im.bits === 32) throw E('Subtract Background : images 8 et 16 bits uniquement'); im.px = root.IJB.subtract(im.px, im.w, im.h, num(a.rolling, 50), maxOf(im), { light: a.has('light') }); };
CMD['convert to mask'] = CMD['make binary'] = function (c) { var im = cur(c); if (!im.thr) { if (isBinary(im)) return; throw E('Convert to Mask : seuillez d\'abord l\'image (setAutoThreshold ou setThreshold)'); } var m = maskOf(im); im.px = new Float32Array(m.length); im.bits = 8; fromMask(im, m); };
CMD['fill holes'] = function (c) { var im = cur(c); fromMask(im, fillHoles(maskOf(im), im.w, im.h)); };
CMD['watershed'] = function (c) { var im = cur(c); fromMask(im, root.IJW.watershed(maskOf(im), im.w, im.h)); };
['erode', 'dilate', 'open', 'close-'].forEach(function (k) { CMD[k] = function (c) { var im = cur(c); if (c.opts.count !== 1) throw E('Morphologie binaire : seul count=1 est pris en charge'); fromMask(im, root.IJG.morph(maskOf(im), im.w, im.h, k.replace('-', ''), c.opts.iterations)); }; });
CMD['options...'] = function (c, a) { if (a.iterations !== undefined) c.opts.iterations = Math.max(1, Math.round(num(a.iterations, 1))); if (a.count !== undefined) c.opts.count = Math.round(num(a.count, 1)); c.opts.black = a.has('black'); if (a.has('pad')) throw E('Options : « pad edges » n\'est pas pris en charge'); };
CMD['duplicate...'] = function (c, a) { var im = cur(c), d = mkImg(Float32Array.from(im.px), im.w, im.h, im.bits, a.title || im.title + '-1'); d.thr = im.thr ? im.thr.slice() : null; d.scale = im.scale; d.unit = im.unit; d.id = c.nextId--; c.images.push(d); c.cur = c.images.length - 1; };
CMD['set scale...'] = function (c, a) { var d = num(a.distance, 0), k = num(a.known, 0); var im = cur(c); im.scale = d > 0 && k > 0 ? d / k : null; im.unit = a.unit || 'pixel'; };
CMD['set measurements...'] = function (c, a) { var m = { redirect: a.redirect && a.redirect !== 'None' ? a.redirect : null, decimal: num(a.decimal, 3) }; ['area', 'mean', 'standard', 'min', 'centroid', 'perimeter', 'bounding', 'fit', 'shape', 'feret\'s', 'integrated', 'display'].forEach(function (k) { if (a.has(k)) m[k.replace('\'s', '')] = 1; });
  ['modal', 'center', 'median', 'skewness', 'kurtosis', 'area_fraction', 'stack', 'limit', 'nan', 'invert'].forEach(function (k) { if (a.has(k)) throw E('Set Measurements : la mesure « ' + k + ' » n\'est pas prise en charge'); }); c.meas = m; };
CMD['clear results'] = function (c) { c.results = []; c.cols = []; };
CMD['measure'] = function (c) { var im = cur(c), s = stats(im), k = px2(c), m = c.meas, r = {}; if (m.area) r.Area = im.w * im.h * k * k; if (m.mean) r.Mean = s.mean; if (m.standard) r.StdDev = s.std; if (m.min) { r.Min = s.min; r.Max = s.max; } if (m.centroid) { r.X = im.w / 2 * k; r.Y = im.h / 2 * k; } if (m.integrated) { r.IntDen = im.w * im.h * k * k * s.mean; r.RawIntDen = s.sum; } addRow(c, r); };
function mathOp(name, f) { CMD[name] = function (c, a) { var im = cur(c), v = num(a.value, 0), mx = maxOf(im), i, x; for (i = 0; i < im.px.length; i++) { x = f(im.px[i], v, im.bits); if (mx) { x = x < 0 ? 0 : x > mx ? mx : x; } else x = fr(x); im.px[i] = x; } }; }
mathOp('add...', function (p, v, b) { return b === 32 ? p + v : p + Math.trunc(v); }); mathOp('subtract...', function (p, v, b) { return b === 32 ? p - v : p - Math.trunc(v); });
mathOp('multiply...', function (p, v, b) { return b === 32 ? p * v : Math.round(p * v); }); mathOp('divide...', function (p, v, b) { return b === 32 ? p / v : (v === 0 ? p : Math.trunc(p / v)); });
mathOp('min...', function (p, v) { return p < v ? v : p; }); mathOp('max...', function (p, v) { return p > v ? v : p; });
CMD['analyze particles...'] = function (c, a) {
  var im = cur(c), m = maskOf(im), k = px2(c), sz = String(a.size || '0-Infinity').split('-'), cz = String(a.circularity || '0.00-1.00').split('-'), pixel = a.has('pixel') || !im.scale, ka = pixel ? 1 : k * k;
  var redirect = c.meas.redirect ? c.images[find(c, c.meas.redirect)] : null; if (c.meas.redirect && !redirect) throw E('Set Measurements : image de redirection introuvable (' + c.meas.redirect + ')');
  var src = redirect || im, opt = { minArea: num(sz[0], 0) / ka, maxArea: /inf/i.test(sz[1] || 'Infinity') ? 0 : num(sz[1], 0) / ka, minCirc: num(cz[0], 0), maxCirc: num(cz[1], 1), excludeEdges: a.has('exclude'), include: a.has('include') };
  if (a.has('stack') || a.has('composite')) throw E('Analyze Particles : les options stack et composite ne sont pas prises en charge');
  var out = root.IJP.analyze(m, src.px, im.w, im.h, opt), ms = c.meas, kr = k; k = redirect ? px2(c, redirect) : k; /* avec redirection, ImageJ prend l'étalonnage de l'image mesurée pour les statistiques et celui de l'image analysée pour le contour */ if (a.has('clear')) { c.results = []; c.cols = []; }
  if (a.has('display')) out.rows.forEach(function (r) { var o = {}; if (ms.area) o.Area = r.area * k * k; if (ms.mean) o.Mean = r.mean; if (ms.standard) o.StdDev = r.std; if (ms.min) { o.Min = r.min; o.Max = r.max; } if (ms.centroid) { o.X = r.x * k; o.Y = r.y * k; } if (ms.perimeter) o['Perim.'] = r.perim * kr; if (ms.bounding) { o.BX = r.bx * k; o.BY = r.by * k; o.Width = r.bw * k; o.Height = r.bh * k; }
    if (ms.fit) { o.Major = r.major * k; o.Minor = r.minor * k; o.Angle = r.angle; } if (ms.shape) o['Circ.'] = r.circ; if (ms.feret) { o.Feret = r.feret * kr; o.MinFeret = r.minFeret * kr; } if (ms.integrated) { o.IntDen = r.area * k * k * r.mean; o.RawIntDen = r.rawInt; } if (ms.shape) { o.AR = r.ar; o.Round = r.round; o.Solidity = r.solidity; } addRow(c, o); });
  if (a.has('add')) c.roi = out.rows.length; var tot = 0; out.rows.forEach(function (r) { tot += r.area; });
  if (a.has('summarize')) c.summary.push({ Slice: im.title, Count: out.rows.length, 'Total Area': tot * k * k, 'Average Size': out.rows.length ? tot * k * k / out.rows.length : NaN, '%Area': tot * 100 / (im.w * im.h) });
  c.particles = { rows: out.rows, labels: out.labels, meas: src.px, bits: src.bits }; var show = String(a.show || 'Nothing').toLowerCase();
  if (show !== 'nothing') { if (show === 'masks' || show === 'count masks') { var d = mkImg(new Float32Array(m.length), im.w, im.h, show === 'masks' ? 8 : 16, (show === 'masks' ? 'Mask of ' : 'Count Masks of ') + im.title); for (var i = 0; i < m.length; i++) d.px[i] = show === 'masks' ? (out.labels[i] ? 255 : 0) : out.labels[i]; d.id = c.nextId--; c.images.push(d); if (!a.has('in_situ')) c.cur = c.images.length - 1; } else throw E('Analyze Particles : show=[' + a.show + '] n\'est pas pris en charge (Nothing, Masks, Count Masks)'); }
};
CMD['median...'] = function (c, a) { var im = cur(c); im.px = root.IJG.rank(im.px, im.w, im.h, num(a.radius, 2), 'median', maxOf(im)); };
CMD['mean...'] = function (c, a) { var im = cur(c); im.px = root.IJG.rank(im.px, im.w, im.h, num(a.radius, 2), 'mean', maxOf(im)); };
CMD['unsharp mask...'] = function (c, a) { var im = cur(c); im.px = root.IJG.unsharp(im.px, im.w, im.h, num(a.radius, 1), Math.min(0.99, Math.max(0, num(a.mask, 0.6))), maxOf(im)); };
CMD['close all'] = function () {}; CMD['select none'] = function () {}; CMD['select all'] = function () {}; CMD['collect garbage'] = function () {}; CMD['invert lut'] = function () {}; CMD['grays'] = function () {};
CMD['auto threshold'] = function (c, a) { var im = cur(c); if (im.bits !== 8) throw E('Auto Threshold : image 8 bits requise'); var t = root.IJT.getThreshold(a.method || 'Default', hist256(im.px)), white = a.has('white'); for (var i = 0; i < im.px.length; i++) im.px[i] = (im.px[i] > t) === white ? 255 : 0; im.thr = null; };
S.commands = function () { return Object.keys(CMD); };
S.run = function (c, name, args) { var f = CMD[String(name).toLowerCase()]; if (!f) throw E('Commande ImageJ non prise en charge par LUMEN : run("' + name + '")'); f(c, parseArgs(args)); };
function imgCalc(c, op, a, b) { var A = c.images[find(c, a)], B = c.images[find(c, b)]; if (!A || !B) throw E('imageCalculator : image introuvable'); if (A.w !== B.w || A.h !== B.h) throw E('imageCalculator : tailles différentes'); var o = String(op).toLowerCase(), create = /create/.test(o), f32 = /32-bit/.test(o), n = A.px.length, out = new Float32Array(n), mx = f32 ? 0 : maxOf(A), i, x, p, q;
  var k = /^add/.test(o) ? 0 : /^sub/.test(o) ? 1 : /^mul/.test(o) ? 2 : /^div/.test(o) ? 3 : /^and/.test(o) ? 4 : /^or/.test(o) ? 5 : /^xor/.test(o) ? 6 : /^min/.test(o) ? 7 : /^max/.test(o) ? 8 : /^diff/.test(o) ? 9 : /^average/.test(o) ? 10 : -1; if (k < 0) throw E('imageCalculator : opération non prise en charge (' + op + ')');
  for (i = 0; i < n; i++) { p = A.px[i]; q = B.px[i]; x = k === 0 ? p + q : k === 1 ? p - q : k === 2 ? p * q : k === 3 ? (q === 0 && mx ? p : p / q) : k === 4 ? (p & q) : k === 5 ? (p | q) : k === 6 ? (p ^ q) : k === 7 ? Math.min(p, q) : k === 8 ? Math.max(p, q) : k === 9 ? Math.abs(p - q) : (p + q) / 2; if (mx) { x = Math.trunc(x); x = x < 0 ? 0 : x > mx ? mx : x; } else x = fr(x); out[i] = x; }
  if (create) { var d = mkImg(out, A.w, A.h, f32 ? 32 : A.bits, 'Result of ' + A.title); d.id = c.nextId--; c.images.push(d); c.cur = c.images.length - 1; } else { A.px = out; if (f32) A.bits = 32; c.cur = find(c, A.id); } }

/* ---------- fonctions intégrées (communes aux trois langages) ---------- */
function fmt(v) { if (typeof v === 'number') { if (Number.isInteger(v)) return String(v); var s = v.toFixed(4); if (parseFloat(s) === 0 && v !== 0) return v.toExponential(3).replace('e', 'E').replace('E+', 'E'); return s; } if (Array.isArray(v)) return v.map(fmt).join(','); return String(v); }
function csv(c) { var L = [' ,' + c.cols.join(',')]; c.results.forEach(function (r, i) { L.push([i + 1].concat(c.cols.map(function (k) { var v = r[k]; return typeof v === 'number' ? (Number.isInteger(v) ? v : v.toFixed(c.meas.decimal)) : (v === undefined ? '' : v); })).join(',')); }); return L.join('\n'); }
S.csv = csv;
S.builtins = function (c) {
  var B = {}, no = function (n) { return function () { throw E(n + ' : non disponible dans LUMEN (pas d\'accès aux fichiers ni aux fenêtres ; utilisez le lot de LUMEN pour traiter plusieurs images)'); }; };
  B.run = function (n, a) { S.run(c, n, a); }; B.print = function () { c.log.push(Array.prototype.map.call(arguments, fmt).join(' ')); };
  B.setAutoThreshold = function (s) { setAuto(c, s === undefined ? 'Default' : s); }; B.setThreshold = function (lo, hi) { var im = cur(c); im.thr = [im.bits === 8 ? lo : fr(lo), im.bits === 8 ? hi : fr(hi)]; }; B.resetThreshold = function () { cur(c).thr = null; };
  B.setOption = function (k, v) { if (/blackbackground/i.test(k)) c.opts.black = v !== false; }; B.setBatchMode = function () {}; B.requires = function () {}; B.updateDisplay = function () {}; B.updateResults = function () {}; B.resetMinAndMax = function () { cur(c).range = null; }; B.setMinAndMax = function (a, b) { var im = cur(c); if (im.bits !== 8) im.range = [a, b]; }; B.showStatus = function () {}; B.showProgress = function () {}; B.wait = function () {}; B.beep = function () {}; B.snapshot = function () {}; B.setSlice = function () {}; B.setTool = function () {}; B.setForegroundColor = function () {}; B.setBackgroundColor = function () {};
  B.waitForUser = function () {}; B.showMessage = function (a, b) { c.log.push('[message] ' + (b === undefined ? a : a + ' : ' + b)); }; B.exit = function (m) { if (m) c.log.push(String(m)); var e = new Error('exit'); e.exit = true; throw e; };
  B.getTitle = function () { return cur(c).title; }; B.getWidth = function () { return cur(c).w; }; B.getHeight = function () { return cur(c).h; }; B.bitDepth = function () { return cur(c).bits; }; B.getImageID = function () { return cur(c).id; }; B.rename = function (t) { cur(c).title = String(t); };
  B.selectImage = B.selectWindow = function (k) { if (k === 'Results' || k === 'Log' || k === 'Summary' || k === 'ROI Manager') return; var i = find(c, k); if (i < 0) throw E('Image introuvable : ' + k); c.cur = i; }; B.isOpen = function (k) { return find(c, k) >= 0 || k === 'Results'; };
  B.close = function (k) { if (k === undefined) { if (c.images.length > 1) { c.images.splice(c.cur, 1); c.cur = Math.min(c.cur, c.images.length - 1); } return; } if (k === '*' || k === '\\Others') return; var i = find(c, k); if (i >= 0 && c.images.length > 1) { c.images.splice(i, 1); c.cur = Math.min(c.cur, c.images.length - 1); } };
  B.getPixel = function (x, y) { var im = cur(c); x = Math.trunc(x); y = Math.trunc(y); return x < 0 || y < 0 || x >= im.w || y >= im.h ? 0 : im.px[y * im.w + x]; }; B.getValue = function (k, row) { if (k === 'results.count') return c.results.length; if (/^(Mean|Min|Max|StdDev|Area)$/.test(k)) { var s = stats(cur(c)), q = px2(c); return k === 'Mean' ? s.mean : k === 'Min' ? s.min : k === 'Max' ? s.max : k === 'StdDev' ? s.std : s.n * q * q; } throw E('getValue("' + k + '") : non pris en charge'); };
  B.setPixel = B.putPixel = function (x, y, v) { var im = cur(c); x = Math.trunc(x); y = Math.trunc(y); if (x >= 0 && y >= 0 && x < im.w && y < im.h) { var mx = maxOf(im); im.px[y * im.w + x] = mx ? (Math.trunc(v) & mx) : fr(v); } };
  B.getResult = function (col, row) { if (row === undefined) row = c.results.length - 1; var r = c.results[row]; if (!r || r[col] === undefined) return NaN; return r[col]; }; B.getResultString = function (col, row) { var v = B.getResult(col, row); return typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(c.meas.decimal)) : String(v); }; B.getResultLabel = function (row) { var r = c.results[row]; return r && r.Label !== undefined ? r.Label : ''; };
  B.setResult = function (col, row, v) { while (c.results.length <= row) c.results.push({}); if (c.cols.indexOf(col) < 0) c.cols.push(col); c.results[row][col] = v; }; B.roiManager = function (cmd) { var k = String(cmd).toLowerCase(); if (k === 'count') return c.roi; if (k === 'reset') { c.roi = 0; return; } if (k === 'show all' || k === 'show none' || k === 'deselect' || k === 'show all with labels' || k === 'show all without labels') return; throw E('roiManager("' + cmd + '") : non pris en charge (count, reset)'); };
  B.imageCalculator = function (op, a, b) { imgCalc(c, op, a, b); }; B.saveAs = B.save = function (fmtName, path) { if (path === undefined) { path = fmtName; fmtName = 'tiff'; } var name = String(path).split(/[\\/]/).pop() || 'resultats.csv'; if (/result|measure|text/i.test(fmtName)) c.files.push({ name: /\.\w+$/.test(name) ? name : name + '.csv', text: csv(c) }); else c.log.push('[saveAs ' + fmtName + ' ignoré : l\'image reste dans LUMEN, exportez-la depuis le menu Fichier]'); };
  B.open = no('open'); B.getDirectory = no('getDirectory'); B.getFileList = no('getFileList'); B.newImage = no('newImage'); B.exec = no('exec'); B.call = no('call'); B.eval = no('eval'); B.runMacro = no('runMacro'); B.makeRectangle = no('makeRectangle'); B.makeOval = no('makeOval'); B.makeLine = no('makeLine'); B.makePolygon = no('makePolygon'); B.doWand = no('doWand'); B.getProfile = no('getProfile'); B.getHistogram = no('getHistogram');
  B.getInfo = function (k) { if (k === 'image.title' || k === 'image.filename') return cur(c).title; if (k === 'log') return c.log.join('\n'); return ''; }; B.is = function (k) { k = String(k).toLowerCase(); if (k === 'binary') return isBinary(cur(c)); if (k === 'grayscale') return true; if (k === 'batch mode') return true; return false; };
  B.getBoolean = function () { return true; }; B.getNumber = function (p, d) { return d; }; B.getString = function (p, d) { return d; };
  B.newArray = function () { if (arguments.length === 1 && typeof arguments[0] === 'number') return new Array(Math.trunc(arguments[0])).fill(0); return Array.prototype.slice.call(arguments); }; B.lengthOf = function (x) { return x.length; };
  B.d2s = function (n, d) { return d < 0 ? Number(n).toExponential(-d).replace('e', 'E').replace('E+', 'E') : Number(n).toFixed(d); }; B.toString = function (n, d) { return d === undefined ? fmt(n) : Number(n).toFixed(d); }; B.parseInt = function (s, r) { var v = parseInt(s, r || 10); return v; }; B.parseFloat = function (s) { return parseFloat(s); }; B.isNaN = function (v) { return v !== v; };
  B.substring = function (s, a, b) { return b === undefined ? String(s).substring(a) : String(s).substring(a, b); }; B.indexOf = function (s, t, f) { return String(s).indexOf(t, f || 0); }; B.lastIndexOf = function (s, t) { return String(s).lastIndexOf(t); }; B.startsWith = function (s, t) { return String(s).indexOf(t) === 0; }; B.endsWith = function (s, t) { s = String(s); return s.slice(s.length - String(t).length) === String(t); };
  B.replace = function (s, a, b) { return String(s).replace(new RegExp(a, 'g'), b); }; B.split = function (s, d) { s = String(s); if (d === undefined) return s.split(/[ \t\n\r]+/).filter(Boolean); if (/^\(.*\)$/.test(d)) return s.split(new RegExp(d.slice(1, -1))); return s.split(new RegExp('[' + d.replace(/[\]\\^-]/g, '\\$&') + ']')).filter(Boolean); }; B.toLowerCase = function (s) { return String(s).toLowerCase(); }; B.toUpperCase = function (s) { return String(s).toUpperCase(); }; B.matches = function (s, r) { return new RegExp('^(?:' + r + ')$').test(s); }; B.fromCharCode = function () { return String.fromCharCode.apply(null, arguments); }; B.charCodeAt = function (s, i) { return String(s).charCodeAt(i); };
  ['abs', 'sqrt', 'floor', 'exp', 'log', 'sin', 'cos', 'tan', 'atan', 'atan2', 'pow', 'asin', 'acos', 'ceil'].forEach(function (k) { B[k] = Math[k]; }); B.round = function (v) { return Math.floor(v + 0.5); }; B.minOf = Math.min; B.maxOf = Math.max; B.random = function () { return Math.random(); }; B.getTime = function () { return Date.now(); };
  B.Math = { abs: Math.abs, sqrt: Math.sqrt, floor: Math.floor, ceil: Math.ceil, round: function (v) { return Math.floor(v + 0.5); }, exp: Math.exp, log: Math.log, log10: Math.log10, sin: Math.sin, cos: Math.cos, tan: Math.tan, atan: Math.atan, atan2: Math.atan2, pow: Math.pow, min: Math.min, max: Math.max, sqr: function (v) { return v * v; }, constrain: function (v, a, b) { return Math.min(b, Math.max(a, v)); }, PI: Math.PI };
  B.Array = { sort: function (a) { return a.sort(function (x, y) { return typeof x === 'number' ? x - y : String(x).localeCompare(String(y)); }); }, concat: function () { return Array.prototype.concat.apply([], arguments); }, slice: function (a, s, e) { return a.slice(s, e); }, reverse: function (a) { return a.reverse(); }, fill: function (a, v) { return a.fill(v); }, copy: function (a) { return a.slice(); }, trim: function (a, n) { return a.slice(0, n); }, print: function (a) { c.log.push(a.map(fmt).join(',')); }, getSequence: function (n) { var o = []; for (var i = 0; i < n; i++) o.push(i); return o; },
    getStatistics: function (a) { var mn = Infinity, mx = -Infinity, s = 0, s2 = 0, n = a.length; a.forEach(function (v) { if (v < mn) mn = v; if (v > mx) mx = v; s += v; s2 += v * v; }); return [mn, mx, s / n, n > 1 ? Math.sqrt(Math.max(0, (n * s2 - s * s) / n / (n - 1))) : 0]; } };
  B.String = { join: function (a, sep) { return a.map(fmt).join(sep === undefined ? ',' : sep); }, pad: function (n, l) { var s = String(n); while (s.length < l) s = '0' + s; return s; }, format: function (f, v) { var m = /%\.?(\d*)f/.exec(f); return m ? Number(v).toFixed(+m[1] || 0) : String(v); } };
  B.IJ = { log: B.print, pad: function (n, l) { return B.String.pad(n, l); }, run: function (a, b, d) { if (typeof a === 'string') S.run(c, a, b); else { if (a && a.__i !== undefined) sel(a); S.run(c, b, d); } }, getImage: function () { return wrap(cur(c)); }, setAutoThreshold: function (imp, s) { sel(imp); setAuto(c, s); }, setThreshold: function (imp, lo, hi) { if (typeof imp === 'number') B.setThreshold(imp, lo); else { sel(imp); B.setThreshold(lo, hi); } }, resetThreshold: function (imp) { sel(imp); cur(c).thr = null; }, showStatus: function () {}, showProgress: function () {}, showMessage: B.showMessage, openImage: no('IJ.openImage'), freeMemory: function () { return ''; }, d2s: B.d2s };
  B.Table = { size: function () { return c.results.length; }, get: function (col, row) { return B.getResult(col, row); }, getColumn: function (col) { return c.results.map(function (r) { return r[col]; }); }, headings: function () { return c.cols.join('\t'); }, set: function (col, row, v) { B.setResult(col, row, v); }, update: function () {}, reset: function () { c.results = []; c.cols = []; } };
  B.Dialog = { create: function () {}, addMessage: function () {}, addHelp: function () {}, show: function () { c.dq = c.dialog.slice(); }, addNumber: function (l, d) { c.dialog.push(d); }, addString: function (l, d) { c.dialog.push(d); }, addCheckbox: function (l, d) { c.dialog.push(d); }, addChoice: function (l, o, d) { c.dialog.push(d === undefined ? o[0] : d); }, addSlider: function (l, a, b, d) { c.dialog.push(d); }, getNumber: function () { return c.dq.shift(); }, getString: function () { return c.dq.shift(); }, getCheckbox: function () { return c.dq.shift(); }, getChoice: function () { return c.dq.shift(); } };
  var rt = { __size: function () { return c.results.length; }, size: function () { return c.results.length; }, getCounter: function () { return c.results.length; }, getValue: function (col, row) { return B.getResult(col, row); }, getColumn: function (col) { return c.results.map(function (r) { return r[col]; }); }, getHeadings: function () { return c.cols.slice(); }, reset: function () { c.results = []; c.cols = []; }, show: function () {}, getColumnHeadings: function () { return c.cols.join('\t'); } };
  B.ResultsTable = { getResultsTable: function () { return rt; } }; B.RoiManager = { getInstance: function () { return { getCount: function () { return c.roi; }, reset: function () { c.roi = 0; } }; }, getRoiManager: function () { return B.RoiManager.getInstance(); } };
  function sel(imp) { if (imp && imp.__i !== undefined) { var i = find(c, imp.__i); if (i >= 0) c.cur = i; } }
  function wrap(im) { return { __i: im.id, getTitle: function () { return im.title; }, setTitle: function (t) { im.title = t; }, getWidth: function () { return im.w; }, getHeight: function () { return im.h; }, getBitDepth: function () { return im.bits; }, getID: function () { return im.id; }, show: function () {}, close: function () {}, updateAndDraw: function () {}, getNSlices: function () { return 1; }, duplicate: function () { sel(this); S.run(c, 'Duplicate...', 'title=[' + im.title + '-1]'); return wrap(cur(c)); },
    getProcessor: function () { return { getPixel: function (x, y) { return im.px[y * im.w + x]; }, getf: function (x, y) { return im.px[y * im.w + x]; }, getWidth: function () { return im.w; }, getHeight: function () { return im.h; }, getPixels: function () { return Array.from(im.px); }, setThreshold: function (lo, hi) { im.thr = [lo, hi]; } }; } }; }
  /* variables de sortie : getStatistics(area, mean, min, max, std) etc. renvoient un tableau, affecté par le traducteur */
  B.__out = function (name) { var im = cur(c), s, k = px2(c); switch (name) {
    case 'getStatistics': case 'getRawStatistics': s = stats(im); return [name === 'getStatistics' ? s.n * k * k : s.n, s.mean, s.min, s.max, s.std, im.bits === 8 ? hist256(im.px) : []];
    case 'getDimensions': return [im.w, im.h, 1, 1, 1]; case 'getPixelSize': return [im.scale ? im.unit : 'pixels', k, k, 1]; case 'getVoxelSize': return [k, k, 1, im.scale ? im.unit : 'pixels'];
    case 'getThreshold': return im.thr ? [im.thr[0], im.thr[1]] : [-1, -1]; case 'getMinAndMax': s = im.bits === 8 ? [0, 255] : (im.range || minmax(im.px)); return [s[0], s[1]]; case 'getSelectionBounds': return [0, 0, im.w, im.h]; case 'getDateAndTime': var d = new Date(); return [d.getFullYear(), d.getMonth(), d.getDay(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()];
    case 'Array.getStatistics': return null; } throw E(name + ' : non pris en charge'); };
  return B;
};
var OUTS = ['getStatistics', 'getRawStatistics', 'getDimensions', 'getPixelSize', 'getVoxelSize', 'getThreshold', 'getMinAndMax', 'getSelectionBounds', 'getDateAndTime'];
var LIVE = { nResults: function (c) { return c.results.length; }, nImages: function (c) { return c.images.length; }, nSlices: function () { return 1; }, PI: function () { return Math.PI; }, NaN: function () { return NaN; }, 'true': function () { return true; }, 'false': function () { return false; } };

/* ---------- découpe du source en segments code / chaîne / commentaire ---------- */
function segs(src) { var out = [], i = 0, n = src.length, buf = '';
  var push = function (t, v) { if (t === 'c') buf += v; else { if (buf) { out.push(['c', buf]); buf = ''; } out.push([t, v]); } };
  while (i < n) { var ch = src[i], nx = src[i + 1];
    if (ch === '/' && nx === '/') { var e = src.indexOf('\n', i); if (e < 0) e = n; i = e; continue; }
    if (ch === '/' && nx === '*') { var e2 = src.indexOf('*/', i + 2); i = e2 < 0 ? n : e2 + 2; push('c', ' '); continue; }
    if (ch === '"' || ch === '\'') { var j = i + 1; while (j < n && src[j] !== ch) { if (src[j] === '\\') j++; if (src[j] === '\n') break; j++; } push('s', src.slice(i, j + 1)); i = j + 1; continue; }
    push('c', ch); i++; }
  if (buf) out.push(['c', buf]); return out; }
function join(sg) { return sg.map(function (s) { return s[1]; }).join(''); }
/* position de l'accolade fermante correspondant à l'ouvrante située à (si, ci) dans les segments */
function mapCode(sg, f) { return sg.map(function (s) { return s[0] === 'c' ? ['c', f(s[1])] : s; }); }
function flat(sg) { /* code avec chaînes remplacées par des jetons \u0001n\u0002 */ var strs = [], code = sg.map(function (s) { if (s[0] === 's') { strs.push(s[1]); return '\u0001' + (strs.length - 1) + '\u0002'; } return s[1]; }).join(''); return { code: code, strs: strs }; }
function unflat(code, strs) { return code.replace(/\u0001(\d+)\u0002/g, function (_, k) { return strs[+k]; }); }
function matchBrace(code, open) { var d = 0; for (var i = open; i < code.length; i++) { if (code[i] === '{') d++; else if (code[i] === '}') { d--; if (d === 0) return i; } } return -1; }
function extractFns(code, re, defs, paramClean) { /* sort les définitions de fonctions et les remplace par des appels à __def en tête */
  for (;;) { re.lastIndex = 0; var m = re.exec(code); if (!m) break; var open = code.indexOf('{', m.index + m[0].length - 1), close = matchBrace(code, open); if (close < 0) throw E('Accolade non fermée dans la fonction ' + m[1]);
    var params = m[2].split(',').map(function (p) { p = p.trim(); return paramClean ? p.split(/\s+/).pop() : p; }).filter(Boolean);
    defs.push('__def(' + JSON.stringify(m[1]) + ',' + JSON.stringify(params) + ',function(){' + code.slice(open + 1, close) + '\n});'); code = code.slice(0, m.index) + code.slice(close + 1); }
  return code; }
function outParams(code) { var re = new RegExp('(?<![.\\w])(' + OUTS.join('|') + ')\\s*\\(([\\w\\s,]*)\\)', 'g'); code = code.replace(re, function (_, f, args) { var a = args.split(',').map(function (x) { return x.trim(); }).filter(Boolean); return a.length ? '[' + a.join(',') + ']=__out("' + f + '")' : '__out("' + f + '")'; });
  return code.replace(/\bArray\.getStatistics\s*\(\s*([\w.\[\]]+)\s*,([\w\s,]*)\)/g, function (_, arr, args) { return '[' + args.split(',').map(function (x) { return x.trim(); }).join(',') + ']=Array.getStatistics(' + arr + ')'; }); }

/* ---------- IJM -> JavaScript ---------- */
S.ijmToJS = function (src) {
  var f = flat(segs(src)), code = f.code, globals = [], defs = [];
  code = code.replace(/\bmacro\s+\u0001\d+\u0002\s*\{/g, '{');
  var depth = 0, i; for (i = 0; i < code.length; i++) { if (code[i] === '{') depth++; else if (code[i] === '}') depth--; else if (depth === 0 && code.substr(i, 4) === 'var ' && (i === 0 || /[\s;{}]/.test(code[i - 1]))) { var end = code.indexOf(';', i), st = code.slice(i + 4, end < 0 ? code.length : end), d2 = 0, part = ''; (st + ',').split('').forEach(function (ch) { if (ch === '(' || ch === '[') d2++; if (ch === ')' || ch === ']') d2--; if (ch === ',' && d2 === 0) { var mm = /^\s*([A-Za-z_]\w*)/.exec(part); if (mm) globals.push(mm[1]); part = ''; } else part += ch; }); } }
  code = extractFns(code, /\bfunction\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/g, defs, false);
  code = code.replace(/\bvar\s+/g, ''); code = outParams(code); defs = defs.map(function (d) { return outParams(d.replace(/\bvar\s+/g, '')); });
  return { js: unflat(defs.join('\n') + '\n' + code, f.strs), globals: globals };
};
/* ---------- Groovy (sous-ensemble) -> JavaScript ---------- */
var GTYPES = 'def|int|long|double|float|boolean|String|ImagePlus|ImageProcessor|ResultsTable|RoiManager|var|final|Integer|Double|List|Object';
S.groovyToJS = function (src) {
  var sg = segs(src.replace(/^\s*#@\s*ImagePlus\s+(\w+).*$/gm, '$1 = IJ.getImage()').replace(/^\s*#@\s*\w+\s*\(([^)]*)\)\s*(\w+).*$/gm, function (_, o, n) { var m = /value\s*=\s*("[^"]*"|[\w.]+)/.exec(o); return n + ' = ' + (m ? m[1] : '0'); }).replace(/^\s*#@.*$/gm, ''));
  sg = sg.map(function (s) { if (s[0] === 's' && s[1][0] === '"' && /\$/.test(s[1])) return ['s', '`' + s[1].slice(1, -1).replace(/`/g, '\\`').replace(/\$(?!\{)([A-Za-z_]\w*(?:\.\w+)*)/g, '${$1}') + '`']; return s; });
  var f = flat(sg), code = f.code, defs = [];
  code = code.replace(/^\s*(import|package)\s+[^\n]*$/gm, '');
  code = extractFns(code, new RegExp('\\b(?:' + GTYPES + '|void)\\s+([A-Za-z_]\\w*)\\s*\\(([^)]*)\\)\\s*\\{', 'g'), defs, true);
  var tr = function (cd) {
    cd = cd.replace(/\bfor\s*\(\s*(?:\w+\s+)?(\w+)\s+in\s+([^.()\s]+|\([^)]*\))\s*\.\.(<?)\s*([^)]+)\)/g, function (_, v, a, lt, b) { return 'for (' + v + ' = ' + a + '; ' + v + (lt ? ' < ' : ' <= ') + b + '; ' + v + '++)'; });
    cd = cd.replace(/\bfor\s*\(\s*(?:\w+\s+)?(\w+)\s+in\s+/g, 'for ($1 of ').replace(/\bfor\s*\(\s*(?:\w+\s+)?(\w+)\s*:\s*/g, 'for ($1 of ');
    cd = cd.replace(new RegExp('\\b(?:' + GTYPES + ')\\s+([A-Za-z_]\\w*)\\s*(=|;|\\n|$)', 'g'), '$1 $2').replace(new RegExp('\\bfor\\s*\\(\\s*(?:' + GTYPES + ')\\s+', 'g'), 'for (');
    cd = cd.replace(/\bprintln\s*\(/g, 'print(').replace(/\bprintln[ \t]+([^\n;]+)/g, 'print($1)').replace(/\bprint[ \t]+(?!\()([^\n;]+)/g, 'print($1)');
    cd = cd.replace(/\.size\(\)/g, '.__size()');
    for (;;) { var m = /\.(each|eachWithIndex|collect|findAll|find|any|every|times)\s*\{/.exec(cd); if (!m) break; var open = m.index + m[0].length - 1, close = matchBrace(cd, open); if (close < 0) throw E('Accolade non fermée dans une closure'); var body = cd.slice(open + 1, close), pm = /^\s*([\w\s,]*?)\s*->/.exec(body), params = pm ? pm[1].split(',').map(function (x) { return x.trim().split(/\s+/).pop(); }).filter(Boolean) : ['it']; if (pm) body = body.slice(pm[0].length);
      if (m[1] !== 'each' && m[1] !== 'eachWithIndex' && m[1] !== 'times' && !/\breturn\b/.test(body) && body.trim().indexOf('\n') < 0) body = 'return ' + body.trim();
      var meth = { each: 'forEach', eachWithIndex: 'forEach', collect: 'map', findAll: 'filter', find: 'find', any: 'some', every: 'every', times: '__times' }[m[1]];
      cd = cd.slice(0, m.index) + '.' + meth + '(__cl(' + JSON.stringify(params) + ',function(){' + body + '\n}))' + cd.slice(close + 1); }
    return cd; };
  return { js: unflat(defs.map(tr).join('\n') + '\n' + tr(code), f.strs), globals: null };
};
/* ---------- Jython (Python 2) -> Python 3 pour Pyodide ---------- */
S.jythonPrep = function (src) { return src.replace(/^(\s*)print[ \t]+(?!\()(.*?)\s*$/gm, '$1print($2)').replace(/^\s*#@\s*ImagePlus\s+(\w+).*$/gm, '$1 = IJ.getImage()').replace(/^\s*#@.*$/gm, ''); };
S.PY_SHIM = [
'import sys, types',
'def _lumen_install(api):',
'    class _Imp(object):',
'        def __init__(self, j): self._j = j',
'        def getTitle(self): return self._j.getTitle()',
'        def setTitle(self, t): self._j.setTitle(t)',
'        def getWidth(self): return self._j.getWidth()',
'        def getHeight(self): return self._j.getHeight()',
'        def getBitDepth(self): return self._j.getBitDepth()',
'        def getID(self): return self._j.getID()',
'        def getNSlices(self): return 1',
'        def show(self): pass',
'        def close(self): pass',
'        def updateAndDraw(self): pass',
'        def duplicate(self): return _Imp(self._j.duplicate())',
'        def getProcessor(self): return self._j.getProcessor()',
'    def _j(a): return a._j if isinstance(a, _Imp) else a',
'    class IJ(object):',
'        @staticmethod',
'        def run(*a):',
'            if len(a) and isinstance(a[0], _Imp): api.IJ.run(a[0]._j, a[1], a[2] if len(a) > 2 else "")',
'            else: api.IJ.run(a[0], a[1] if len(a) > 1 else "")',
'        @staticmethod',
'        def getImage(): return _Imp(api.IJ.getImage())',
'        @staticmethod',
'        def log(s): api.print(str(s))',
'        @staticmethod',
'        def setAutoThreshold(imp, s): api.IJ.setAutoThreshold(_j(imp), s)',
'        @staticmethod',
'        def setThreshold(imp, lo, hi): api.IJ.setThreshold(_j(imp), lo, hi)',
'        @staticmethod',
'        def resetThreshold(imp): api.IJ.resetThreshold(_j(imp))',
'        @staticmethod',
'        def showStatus(s): pass',
'        @staticmethod',
'        def showProgress(*a): pass',
'        @staticmethod',
'        def d2s(n, d=3): return api.d2s(n, d)',
'        @staticmethod',
'        def openImage(*a): raise RuntimeError("IJ.openImage : non disponible dans LUMEN (le script travaille sur l\'image ouverte)")',
'    class _RT(object):',
'        def size(self): return int(api.nResults())',
'        def getCounter(self): return int(api.nResults())',
'        def getValue(self, col, row): return float(api.getResult(col, row))',
'        def getColumn(self, col): return [float(api.getResult(col, i)) for i in range(int(api.nResults()))]',
'        def getHeadings(self): return list(api.headings().to_py())',
'        def reset(self): api.run("Clear Results", "")',
'        def show(self, *a): pass',
'    class ResultsTable(object):',
'        @staticmethod',
'        def getResultsTable(): return _RT()',
'    class _RM(object):',
'        def getCount(self): return int(api.roiManager("count"))',
'        def reset(self): api.roiManager("reset")',
'    class RoiManager(object):',
'        @staticmethod',
'        def getInstance(): return _RM()',
'        @staticmethod',
'        def getRoiManager(): return _RM()',
'    class _Any(object):',
'        def __getattr__(self, k): raise RuntimeError("API Java non disponible dans LUMEN : " + k + " (pilotez l\'analyse avec IJ.run)")',
'    mods = {"ij": dict(IJ=IJ, ImagePlus=_Any(), WindowManager=_Any(), Prefs=_Any()), "ij.measure": dict(ResultsTable=ResultsTable, Measurements=_Any()), "ij.plugin.frame": dict(RoiManager=RoiManager), "ij.plugin": dict(), "ij.process": dict(), "ij.gui": dict(), "ij.plugin.filter": dict(), "ij.io": dict()}',
'    for name, d in mods.items():',
'        m = types.ModuleType(name); m.__dict__.update(d); m.__path__ = []; sys.modules[name] = m',
'    return dict(IJ=IJ, ResultsTable=ResultsTable, RoiManager=RoiManager)',
''].join('\n');

/* ---------- exécution (IJM et Groovy) ---------- */
S.exec = function (c, tr, lang) {
  var B = S.builtins(c), globals = {}, frames = [{}], gset = tr.globals ? new Set(tr.globals) : null, LIMIT = 4e8, miss = null;
  B.__def = function (name, params, fn) { B[name] = function () { var fr2 = {}; for (var i = 0; i < params.length; i++) fr2[params[i]] = arguments[i]; if (gset) frames.push(fr2); else Object.assign(globals, fr2); try { return fn.call(null); } finally { if (gset) frames.pop(); } }; };
  B.__cl = function (params, fn) { return function () { for (var i = 0; i < params.length; i++) (gset ? frames[frames.length - 1] : globals)[params[i]] = arguments[i]; return fn.call(null); }; };
  if (!gset) { ['__size'].forEach(function () {}); }
  var scope = new Proxy({}, {
    has: function (t, k) { return typeof k === 'string'; },
    get: function (t, k) { if (typeof k !== 'string') return undefined; if (++c.ops > LIMIT) throw E('Script interrompu : trop d\'opérations (boucle sans fin ?)');
      if (gset) { var f = frames[frames.length - 1]; if (k in f) return f[k]; if (gset.has(k) && k in globals) return globals[k]; if (k in frames[0]) return frames[0][k]; } else if (k in globals) return globals[k];
      if (LIVE[k]) return LIVE[k](c); if (k in B) return B[k]; if (k === 'undefined') return undefined; if (k === 'Infinity') return Infinity; if (k === 'null') return null; miss = k; return undefined; },
    set: function (t, k, v) { if (gset) { if (gset.has(k)) globals[k] = v; else frames[frames.length - 1][k] = v; } else globals[k] = v; return true; }
  });
  var proto = [[Array.prototype, '__size', function () { return this.length; }], [Array.prototype, '__times', null], [Number.prototype, '__times', function (f) { for (var i = 0; i < this; i++) f(i); }]], saved = [];
  proto.forEach(function (p) { if (p[2]) { saved.push([p[0], p[1], Object.getOwnPropertyDescriptor(p[0], p[1])]); Object.defineProperty(p[0], p[1], { value: p[2], configurable: true, writable: true }); } });
  try { var fn; try { fn = new Function('__s', 'with(__s){\n' + tr.js + '\n}'); } catch (e0) { throw E('Erreur de syntaxe (' + lang + ') : ' + e0.message); } fn.call(null, scope); }
  catch (e) { if (e.exit) return c; if (e.lumen) throw e; if (/is not a function/.test(e.message) && miss) throw E('Fonction « ' + miss + ' » non prise en charge par LUMEN'); throw E('Erreur du script (' + lang + ') : ' + e.message); }
  finally { saved.forEach(function (s) { if (s[2]) Object.defineProperty(s[0], s[1], s[2]); else delete s[0][s[1]]; }); }
  return c;
};
S.runIJM = function (c, src) { return S.exec(c, S.ijmToJS(src), 'IJM'); };
S.runGroovy = function (c, src) { return S.exec(c, S.groovyToJS(src), 'Groovy'); };
S.detect = function (name, src) { if (/\.(py|jy)$/i.test(name || '')) return 'jython'; if (/\.groovy$/i.test(name || '')) return 'groovy'; if (/\.(ijm|txt)$/i.test(name || '')) return 'ijm'; if (/^\s*(from\s+ij\b|import\s+ij\b[^\n;]*$)/m.test(src) && !/;\s*$/m.test(src)) return 'jython'; if (/\bdef\s+\w+\s*=|\bIJ\.run\s*\(|^\s*import\s+ij\./m.test(src)) return /^\s*def\s+\w+\s*\(.*\)\s*:/m.test(src) || /^\s*from\s+/m.test(src) ? 'jython' : 'groovy'; return 'ijm'; };
/* résultat pour LUMEN */
S.result = function (c) { var im = cur(c); return { px: im.px, bits: im.bits, w: im.w, h: im.h, binary: isBinary(im), thr: im.thr, particles: c.particles, log: c.log, results: c.results, cols: c.cols, files: c.files, summary: c.summary }; };
root.SCR = S; if (typeof module !== 'undefined' && module.exports) module.exports = S;
})(typeof self !== 'undefined' ? self : global);
