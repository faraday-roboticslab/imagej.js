(function () {
'use strict';
var C = LumenCore, X = window.LX, $ = X.$, $$ = X.$$, h = X.h, fmt = X.fmt, toast = X.toast, E = X.engine;
function TR(s) { return X.tr(s); }
function L2(fr, en) { return X.lang === 'en' ? en : fr; }

/* ================= pipeline : schéma des opérations ================= */
var THR_M = [['otsu', 'Otsu (auto)'], ['li', 'Li (auto)'], ['triangle', 'Triangle (auto)'], ['isodata', 'IsoData (auto)'], ['adaptive', 'Local adaptatif'], ['manual', 'Manuel']].concat(IJT.METHODS.map(function (m) { return ['ij_' + m, 'ImageJ : ' + m]; }));
var OPS = {
  channel: { name: 'Canal', cat: 'prep', defs: { ch: 'gray', conv: 'lumen' }, ui: [{ k: 'ch', t: 'sel', l: 'Canal', o: [['gray', 'Gris (luminance)'], ['r', 'Rouge'], ['g', 'Vert'], ['b', 'Bleu']] }, { k: 'conv', t: 'sel', l: 'Conversion', o: [['lumen', 'LUMEN (précision native)'], ['ij', 'ImageJ 8 bits (= Fiji)']] }] },
  background: { name: 'Aplatir le fond', cat: 'prep', defs: { radius: 40, method: 'flat', bg: 'dark' }, ui: [{ k: 'method', t: 'sel', l: 'Méthode', o: [['flat', 'LUMEN (fond flou)'], ['ij', 'Rolling ball ImageJ']], rebuild: true }, { k: 'radius', t: 'rng', l: 'Rayon', min: 5, max: 200, step: 1, u: ' px' }, { k: 'bg', t: 'sel', l: 'Fond', o: [['dark', 'Sombre'], ['light', 'Clair']], show: function (s) { return s.method === 'ij'; } }] },
  blur: { name: 'Flou gaussien', cat: 'prep', defs: { sigma: 1, mode: 'lumen' }, ui: [{ k: 'mode', t: 'sel', l: 'Méthode', o: [['lumen', 'LUMEN'], ['ij', 'Gaussian Blur ImageJ']] }, { k: 'sigma', t: 'rng', l: 'Sigma', min: 0.5, max: 10, step: 0.5, u: ' px' }] },
  filter: { name: 'Filtre (médian, moyen, netteté)', cat: 'prep', defs: { kind: 'median', radius: 2, weight: 0.6 }, ui: [{ k: 'kind', t: 'sel', l: 'Filtre', o: [['median', 'Médian (ImageJ)'], ['mean', 'Moyen (ImageJ)'], ['unsharp', 'Netteté : Unsharp Mask (ImageJ)']], rebuild: true }, { k: 'radius', t: 'rng', l: 'Rayon', min: 0.5, max: 15, step: 0.5, u: ' px' }, { k: 'weight', t: 'rng', l: 'Poids du masque', min: 0.1, max: 0.9, step: 0.05, u: '', show: function (s) { return s.kind === 'unsharp'; } }] },
  deconv: { name: 'Déconvolution (Richardson-Lucy)', cat: 'prep', defs: { psf: 'sigma', sigma: 1.5, na: 1.4, lambda: 520, iter: 20 }, ui: [{ k: 'psf', t: 'sel', l: 'PSF', o: [['sigma', 'Gaussienne (sigma en px)'], ['optique', 'Calculée depuis l\'optique']], rebuild: true }, { k: 'sigma', t: 'rng', l: 'Sigma', min: 0.5, max: 8, step: 0.1, u: ' px', show: function (s) { return s.psf !== 'optique'; } }, { k: 'na', t: 'num', l: 'Ouverture num. (NA)', min: 0.05, show: function (s) { return s.psf === 'optique'; } }, { k: 'lambda', t: 'num', l: 'Émission (nm)', min: 200, show: function (s) { return s.psf === 'optique'; } }, { k: 'iter', t: 'rng', l: 'Itérations', min: 1, max: 100, step: 1, u: '' }] },
  bc: { name: 'Luminosité / contraste', cat: 'prep', defs: { b: 0, c: 1 }, ui: [{ k: 'b', t: 'rng', l: 'Luminosité', min: -100, max: 100, step: 1, u: '' }, { k: 'c', t: 'rng', l: 'Contraste', min: 0.2, max: 4, step: 0.05, u: '×' }] },
  invert: { name: 'Inverser', cat: 'prep', defs: {}, ui: [] },
  threshold: { name: 'Seuillage', cat: 'seg', defs: { method: 'otsu', value: 128, radius: 25, offset: 5, objects: 'bright' }, ui: [
    { k: 'method', t: 'sel', l: 'Méthode', o: THR_M, rebuild: true },
    { k: 'value', t: 'rng', l: 'Valeur', min: 0, max: 255, step: 1, u: '', show: function (s) { return s.method === 'manual'; } },
    { k: 'radius', t: 'rng', l: 'Voisinage', min: 3, max: 100, step: 1, u: ' px', show: function (s) { return s.method === 'adaptive'; } },
    { k: 'offset', t: 'rng', l: 'Décalage', min: 0, max: 50, step: 1, u: '', show: function (s) { return s.method === 'adaptive'; } },
    { k: 'objects', t: 'sel', l: 'Objets', o: [['bright', 'Clairs sur fond sombre'], ['dark', 'Sombres sur fond clair']] }] },
  morph: { name: 'Morphologie', cat: 'morph', defs: { mode: 'open', n: 1, impl: 'lumen' }, ui: [
    { k: 'impl', t: 'sel', l: 'Méthode', o: [['lumen', 'LUMEN'], ['ij', 'Binaire ImageJ']] },
    { k: 'mode', t: 'sel', l: 'Opération', o: [['open', 'Ouverture'], ['close', 'Fermeture'], ['erode', 'Érosion'], ['dilate', 'Dilatation']] },
    { k: 'n', t: 'rng', l: 'Itérations', min: 1, max: 10, step: 1, u: '' }] },
  fill: { name: 'Remplir les trous', cat: 'morph', defs: {}, ui: [] },
  watershed: { name: 'Séparer les objets', cat: 'morph', defs: { sep: 4, tol: 1, mode: 'lumen' }, ui: [
    { k: 'mode', t: 'sel', l: 'Méthode', o: [['lumen', 'LUMEN (réglable)'], ['ij', 'Watershed ImageJ']], rebuild: true },
    { k: 'sep', t: 'rng', l: 'Distance min.', min: 2, max: 12, step: 1, u: ' px', show: function (s) { return s.mode !== 'ij'; } },
    { k: 'tol', t: 'rng', l: 'Tolérance', min: 0, max: 4, step: 0.25, u: ' px', show: function (s) { return s.mode !== 'ij'; } }] },
  analyze: { name: 'Analyse de particules', cat: 'measure', defs: { minArea: 30, maxArea: 0, edges: true, minCirc: 0, mode: 'lumen' }, ui: [
    { k: 'mode', t: 'sel', l: 'Mesures', o: [['lumen', 'LUMEN'], ['ij', 'Particules ImageJ']] },
    { k: 'minArea', t: 'num', l: 'Aire min. (px²)', min: 0 },
    { k: 'maxArea', t: 'num', l: 'Aire max. (0=∞)', min: 0 },
    { k: 'minCirc', t: 'rng', l: 'Circ. min.', min: 0, max: 1, step: 0.05, u: '' },
    { k: 'edges', t: 'chk', l: 'Exclure les bords' }] }
};

var PRESET_ONNX_NORM = [['percentile', 'Percentiles 1-99,8 % (usuel)'], ['minmax', 'Min-max'], ['none', 'Aucune (÷255)']];
OPS.plugin = { name: 'Plugin JavaScript', cat: 'plug', defs: { pid: '', src: '', hash: '', params: {} }, ui: [], custom: function (st, card) { pluginUI(st, card); },
  fields: [{ k: 'pid', t: 'str', max: 64 }, { k: 'src', t: 'str', max: 200000 }, { k: 'hash', t: 'str', max: 16 }, { k: 'params', t: 'obj' }], code: true };
OPS.stardist = { name: 'StarDist (noyaux, IA)', cat: 'plug', defs: { kind: 'fluo', prob: 0, nms: 0.3 }, ui: [
  { k: 'kind', t: 'sel', l: 'Modèle', o: [['fluo', 'Fluorescence (DAPI…)'], ['he', 'Histologie H&E']] },
  { k: 'prob', t: 'rng', l: 'Seuil (0 = auto)', min: 0, max: 0.95, step: 0.01, u: '' },
  { k: 'nms', t: 'rng', l: 'Recouvrement', min: 0.05, max: 0.8, step: 0.05, u: '' }] };
OPS.cellpose = { name: 'Cellpose (cellules, IA)', cat: 'plug', defs: { model: '', sha: '', diam: 30, mean: '30', cellprob: 0, flow: 0.4 }, fields: [{ k: 'model', t: 'str', max: 120 }, { k: 'sha', t: 'str', max: 16 }], custom: function (st, card) { cellposeUI(st, card); }, ui: [
  { k: 'diam', t: 'rng', l: 'Diamètre', min: 5, max: 200, step: 1, u: ' px' },
  { k: 'mean', t: 'sel', l: 'Type', o: [['30', 'Cellules (cyto)'], ['17', 'Noyaux (nuclei)']] },
  { k: 'cellprob', t: 'rng', l: 'Seuil prob.', min: -6, max: 6, step: 0.5, u: '' },
  { k: 'flow', t: 'rng', l: 'Tolérance flux', min: 0, max: 3, step: 0.1, u: '' }] };
OPS.onnx = { name: 'Segmentation IA (ONNX)', cat: 'plug', defs: { model: '', sha: '', norm: 'percentile', ch: '1', layout: 'nchw', tile: '0', mult: 32, outCh: 0, act: 'auto', prob: 0.5 }, custom: function (st, card) { onnxUI(st, card); }, ui: [
  { k: 'norm', t: 'sel', l: 'Normalisation', o: PRESET_ONNX_NORM },
  { k: 'ch', t: 'sel', l: 'Canaux d\'entrée', o: [['1', '1 (niveaux de gris)'], ['3', '3 (gris répété)']] },
  { k: 'layout', t: 'sel', l: 'Format', o: [['nchw', 'NCHW (PyTorch)'], ['nhwc', 'NHWC (TensorFlow)']] },
  { k: 'tile', t: 'sel', l: 'Tuiles', o: [['0', 'Image entière'], ['256', 'Tuiles 256'], ['512', 'Tuiles 512']] },
  { k: 'mult', t: 'num', l: 'Taille multiple de', min: 1 }, { k: 'outCh', t: 'num', l: 'Canal de sortie', min: 0 },
  { k: 'act', t: 'sel', l: 'Activation', o: [['auto', 'Automatique'], ['sigmoid', 'Sigmoïde'], ['none', 'Aucune (probabilités)']] },
  { k: 'prob', t: 'rng', l: 'Seuil de probabilité', min: 0.05, max: 0.95, step: 0.05, u: '' }],
  fields: [{ k: 'model', t: 'str', max: 120 }, { k: 'sha', t: 'str', max: 16 }] };
OPS.pycode = { name: 'Étape Python (code)', cat: 'plug', defs: { code: '' }, ui: [], custom: function (st, card) { pyUI(st, card); }, fields: [{ k: 'code', t: 'str', max: 100000 }], code: true };
OPS.pixelclf = { name: 'Classifieur de pixels (entraîné)', cat: 'seg', defs: { model: '' }, ui: [], custom: function (st, card) { pixelclfUI(st, card); }, fields: [{ k: 'model', t: 'str', max: 4000000 }] };
OPS.stain = { name: 'Séparer les colorants (H&E, H-DAB)', cat: 'prep', defs: { stains: 'H-DAB', out: '0' }, ui: [{ k: 'stains', t: 'sel', l: 'Coloration', o: [['H-DAB', 'Hématoxyline + DAB (IHC)'], ['H&E', 'Hématoxyline + éosine']] }, { k: 'out', t: 'sel', l: 'Garder', o: [['0', 'Hématoxyline (noyaux)'], ['1', 'DAB (IHC) ou éosine (H&E)'], ['2', 'Troisième composante']] }] };
OPS.script = { name: 'Script (IJM, Groovy, Jython)', cat: 'plug', defs: { lang: 'ijm', code: '' }, ui: [], custom: function (st, card) { scriptUI(st, card); }, fields: [{ k: 'code', t: 'str', max: 200000 }, { k: 'lang', t: 'str', max: 8 }], code: true };
function S(op, over) { return Object.assign({ op: op, on: true }, JSON.parse(JSON.stringify(OPS[op].defs)), over || {}); }
var PRESETS = {
  nuclei: function () { return [S('channel'), S('background'), S('blur'), S('threshold'), S('fill'), S('watershed'), S('analyze')]; },
  stardist: function () { return [S('channel'), S('stardist'), S('analyze', { minArea: 10 })]; },
  stardist_he: function () { return [S('channel'), S('stardist', { kind: 'he' }), S('analyze', { minArea: 10 })]; },
  dark: function () { return [S('channel'), S('blur'), S('threshold', { objects: 'dark' }), S('analyze', { minArea: 20 })]; },
  uneven: function () { return [S('channel'), S('blur'), S('threshold', { method: 'adaptive', radius: 25, offset: 6 }), S('morph'), S('fill'), S('watershed'), S('analyze')]; },
  ihc: function () { return [S('stain', { stains: 'H-DAB', out: '0' }), S('blur', { sigma: 1.5 }), S('threshold', { method: 'otsu' }), S('watershed'), S('analyze', { minArea: 25 })]; },
  fiji: function () { return [S('channel', { conv: 'ij' }), S('background', { method: 'ij', radius: 50 }), S('threshold', { method: 'ij_Otsu' }), S('fill'), S('watershed', { mode: 'ij' }), S('analyze', { mode: 'ij' })]; },
  empty: function () { return []; }
};

/* ================= état ================= */
var P = { steps: PRESETS.nuclei() }, pendScale = null;
/* l'échelle appartient à l'image : P.scale lit et écrit celle de l'image courante (ou celle de la prochaine image si aucune n'est ouverte) */
Object.defineProperty(P, 'scale', { enumerable: true, get: function () { var im = state.images[state.cur]; return im ? im.scale || null : pendScale; }, set: function (v) { var im = state.images[state.cur]; if (im) im.scale = v || null; else pendScale = v || null; } });
var state = { images: [], cur: -1, tool: 'pan', view: 'overlay', sel: 0, lang: 'fr', live: null, calLine: null, batch: null, blind: false, errors: false, numbers: true, sweep: null, report: false };
var res = null, V = { s: 1, ox: 0, oy: 0 }, dispCanvas = null;
var applying = false;
function cur() { return state.images[state.cur]; }
function dname(i) { return state.blind ? 'S' + (i < 9 ? '0' : '') + (i + 1) : state.images[i].name; }

/* ================= exécution du pipeline (moteur JS) ================= */
async function runJS(img, pl) {
  var w = img.w, ht = img.h;
  var base = function (ch) { return img.raw ? C.fromRaw(img.raw, img.maxv, img.minv || 0) : C.toChannel(img.rgba, w, ht, ch); };
  var gray = base('gray'), meas = gray, mask = null, hs = null, thr = null, particles = null, info = [], warn = [], SC = 'scale' in img ? img.scale : P.scale;
  var si0 = function (i) { for (var q = 0; q < i; q++) { var s0 = pl.steps[q]; if (s0.on === false) continue; if (s0.op !== 'channel' || s0.conv === 'ij') return false; } return true; }; /* vrai si l'image est encore l'originale */
  var stepFn = async function (st, i) {
    if (st.on === false) { info[i] = null; return; }
    var need = function () { if (!mask) { warn.push('Étape ' + (i + 1) + ' : seuillage requis avant'); info[i] = { text: 'ignoré' }; return false; } return true; };
    switch (st.op) {
      case 'channel': gray = st.conv === 'ij' ? (img.raw ? IJ8.fromRaw(img.raw) : IJ8.fromRGBA(img.rgba, w * ht, st.ch)) : base(st.ch); meas = gray; mask = null; if (st.conv === 'ij') info[i] = { text: '8 bits ImageJ' }; break;
      case 'background': if (st.method === 'ij') { gray = IJB.subtract(IJ8.ints(gray), w, ht, st.radius, 255, { light: st.bg === 'light' }); info[i] = { text: 'rolling ball ImageJ' }; } else gray = C.flatten(gray, w, ht, st.radius); mask = null; break;
      case 'blur': gray = st.mode === 'ij' ? IJG.blur(IJ8.ints(gray), w, ht, st.sigma, 255) : C.blur(gray, w, ht, st.sigma); mask = null; break;
      case 'filter': { var g8 = IJ8.ints(gray); gray = st.kind === 'unsharp' ? IJG.unsharp(g8, w, ht, st.radius, st.weight, 255) : IJG.rank(g8, w, ht, st.radius, st.kind, 255); mask = null; info[i] = { text: st.kind === 'unsharp' ? 'Unsharp Mask ImageJ' : st.kind === 'mean' ? 'moyen ImageJ' : 'médian ImageJ' }; break; }
      case 'deconv': { var sg = st.sigma; if (st.psf === 'optique') { if (SC && /^(µm|um|nm|mm)$/.test(SC.unit)) { var nmpx = (SC.unit === 'nm' ? 1 : SC.unit === 'mm' ? 1e6 : 1000) / SC.ppu; sg = SCI.psfSigma(st.na, st.lambda, nmpx).xy; } else warn.push('Étape ' + (i + 1) + ' : calibrez l\'image (µm) pour calculer la PSF depuis l\'optique ; sigma manuel utilisé'); }
        sg = Math.max(0.3, Math.min(12, sg)); var dn = new Float64Array(gray.length), dq; for (dq = 0; dq < dn.length; dq++) dn[dq] = Math.max(0, gray[dq]) / 255; var de = SCI.deconvolve(dn, [w, ht], SCI.gaussPSF(sg), st.iter); gray = new Float32Array(de.length); for (dq = 0; dq < de.length; dq++) gray[dq] = de[dq] * 255; mask = null; info[i] = { text: 'sigma ' + sg.toFixed(2) + ' px, ' + st.iter + ' itérations' }; break; }
      case 'pixelclf': { var pc = runPixelClf(st, img, w, ht); if (pc.error) { warn.push('Étape ' + (i + 1) + ' : ' + pc.error); info[i] = { text: 'erreur' }; break; } mask = pc.mask; hs = C.hist(gray); thr = { t: null, otsu: C.otsu(hs), objects: 'bright', src: 'clf' }; info[i] = { text: pc.text }; break; }
      case 'stain': { var sn = runStain(st, img, w, ht); if (sn.error) { warn.push('Étape ' + (i + 1) + ' : ' + sn.error); info[i] = { text: 'ignoré' }; break; } gray = sn.gray; meas = gray; mask = null; info[i] = { text: sn.text }; break; }
      case 'script': { var hPre = C.hist(gray); var sr = await runScriptStep(st, i, img, gray, w, ht, si0(i)); if (sr.error) { warn.push('Étape ' + (i + 1) + ' : ' + sr.error); info[i] = { text: 'erreur' }; break; } gray = sr.gray; meas = sr.gray; mask = sr.mask; /* masque produit par le script : l'histogramme reste celui de l'image avant le script, pas celui du masque (deux barres) */ hs = mask ? hPre : C.hist(gray); thr = mask ? { t: null, otsu: C.otsu(hs), objects: 'bright', src: 'script' } : null; if (sr.particles) particles = { rows: sr.particles.rows, labels: sr.particles.labels, summary: C.summary(sr.particles.rows, w, ht) }; info[i] = { text: sr.text }; break; }
      case 'bc': gray = C.brightnessContrast(gray, st.b, st.c); mask = null; break;
      case 'invert': gray = C.invert(gray); mask = null; break;
      case 'threshold':
        hs = C.hist(gray); var o = C.otsu(hs), cnt = 0, q;
        if (st.method === 'adaptive') {
          mask = C.adaptive(gray, w, ht, st.radius, st.offset, st.objects); thr = { t: null, otsu: o, objects: st.objects };
          for (q = 0; q < mask.length; q++) cnt += mask[q]; info[i] = { text: 'local (' + (cnt / mask.length * 100).toFixed(1) + ' %)' };
        } else {
          var t = st.method === 'manual' ? Math.round(st.value) : (st.method.indexOf('ij_') === 0 ? IJT.getThreshold(st.method.slice(3), Array.from(hs)) : C.autoThreshold(st.method, hs));
          mask = C.threshold(gray, t, st.objects); thr = { t: t, otsu: o, objects: st.objects };
          for (q = 0; q < mask.length; q++) cnt += mask[q]; info[i] = { T: t, text: 'T = ' + t + ' (' + (cnt / mask.length * 100).toFixed(1) + ' %)' };
        }
        break;
      case 'morph': if (need()) mask = st.impl === 'ij' ? IJG.morph(mask, w, ht, st.mode, st.n) : C.morph(mask, w, ht, st.mode, st.n); break;
      case 'fill': if (need()) mask = C.fillHoles(mask, w, ht); break;
      case 'watershed': if (need()) { if (st.mode === 'ij') { mask = IJW.watershed(mask, w, ht); info[i] = { text: 'watershed ImageJ' }; } else { var ws = C.watershed(mask, w, ht, st.sep, st.tol); mask = ws.mask; info[i] = { text: ws.seeds + ' germes' }; } } break;
      case 'plugin': {
        var pd = PL.defs[st.pid];
        if (!pd && st.src) { try { await PL.add(st.src); pd = PL.defs[st.pid]; } catch (e1) { warn.push('Étape ' + (i + 1) + ' : plugin illisible (' + e1.message + ')'); info[i] = { text: 'erreur' }; break; } }
        if (!pd) { warn.push('Étape ' + (i + 1) + ' : plugin non chargé'); info[i] = { text: 'ignoré' }; break; }
        try {
          if (pd.def.kind === 'gray') { gray = await PL.run(st.pid, gray, w, ht, st.params); mask = null; info[i] = { text: pd.def.name }; }
          else if (pd.def.kind === 'mask') { if (need()) { mask = await PL.run(st.pid, mask, w, ht, st.params); info[i] = { text: pd.def.name }; } }
          else { mask = await PL.run(st.pid, gray, w, ht, st.params); hs = C.hist(gray); thr = { t: null, otsu: C.otsu(hs), objects: 'bright' }; info[i] = { text: pd.def.name + ' (segmentation)' }; }
        } catch (e2) { warn.push('Étape ' + (i + 1) + ' : ' + X.friendly(e2, 'plugin')); info[i] = { text: 'erreur' }; }
        break;
      }
      case 'cellpose':
        try {
          var cpo = await ONX.cellpose(gray, w, ht, st, function (m) { var e = document.getElementById('stPos'); if (e) e.textContent = m; }), e5 = document.getElementById('stPos'); if (e5 && /Cellpose/.test(e5.textContent)) e5.textContent = 'Prêt';
          mask = C.labelsToMask(cpo.labels, w, ht); hs = C.hist(gray); thr = { t: null, otsu: C.otsu(hs), objects: 'bright', src: 'seg' }; info[i] = { text: cpo.n + ' cellules détectées' };
        } catch (e6) { warn.push('Étape ' + (i + 1) + ' : ' + X.friendly(e6, 'modèle')); info[i] = { text: 'erreur' }; }
        break;
      case 'stardist':
        try {
          var sdSrc = st.kind === 'he' ? { rgba: img.raw ? null : img.rgba } : { gray: gray }, sd = await ONX.stardist(sdSrc, w, ht, st, function (m) { var e = document.getElementById('stPos'); if (e) e.textContent = m; });
          var e0 = document.getElementById('stPos'); if (e0 && /StarDist|réseau/.test(e0.textContent)) e0.textContent = 'Prêt'; mask = C.labelsToMask(sd.labels, w, ht); hs = C.hist(gray); thr = { t: null, otsu: C.otsu(hs), objects: 'bright', src: 'seg' }; info[i] = { text: sd.n + ' noyaux détectés' };
        } catch (e4) { warn.push('Étape ' + (i + 1) + ' : ' + X.friendly(e4, 'modèle')); info[i] = { text: 'erreur' }; }
        break;
      case 'onnx':
        try {
          var op = Object.assign({}, st, { ch: +st.ch, tile: +st.tile, mult: +st.mult, outCh: +st.outCh });
          mask = await ONX.run(gray, w, ht, op); hs = C.hist(gray); thr = { t: null, otsu: C.otsu(hs), objects: 'bright', src: 'seg' };
          var onc = 0, oq; for (oq = 0; oq < mask.length; oq++) onc += mask[oq]; info[i] = { text: (onc / mask.length * 100).toFixed(1) + ' % de pixels positifs' };
        } catch (e3) { warn.push('Étape ' + (i + 1) + ' : ' + X.friendly(e3, 'modèle')); info[i] = { text: 'erreur' }; }
        break;
      case 'pycode': warn.push('Étape ' + (i + 1) + ' : code Python ignoré par le moteur JavaScript (chargez le moteur Python)'); info[i] = { text: 'ignoré (moteur JS)' }; break;
      case 'analyze':
        if (need()) {
          if (img.regions && img.regions.length) { var rgm = MLX.polyMask(img.regions, w, ht), mk2 = new Uint8Array(mask.length); for (var rq = 0; rq < mk2.length; rq++) mk2[rq] = mask[rq] && rgm[rq] ? 1 : 0; mask = mk2; }
          var r = (st.mode === 'ij' ? IJP : C).analyze(mask, meas, w, ht, { minArea: st.minArea, maxArea: st.maxArea, excludeEdges: st.edges, minCirc: st.minCirc });
          particles = { rows: r.rows, labels: r.labels, summary: C.summary(r.rows, w, ht) }; info[i] = { text: r.rows.length + ' particules' };
        }
        break;
    }
  };
  /* un calcul périmé s'arrête entre deux étapes, et le fil principal respire pendant les longs pipelines */
  var tY = Date.now();
  for (var si = 0; si < pl.steps.length; si++) { if (pl.cancel && pl.cancel()) throw { cancelled: true }; await stepFn(pl.steps[si], si); if (pl.cancel && Date.now() - tY > 40) { await new Promise(function (ry) { setTimeout(ry, 0); }); tY = Date.now(); } }
  if (!hs) hs = C.hist(gray);
  return { gray: gray, mask: mask, hist: hs, thr: thr, particles: particles, info: info, warn: warn, engine: 'js' };
}
/* ---- calcul hors du fil principal : le même code que runJS, exécuté dans un Worker pour les pipelines sans plugin ni réseau de neurones ---- */
var PW = { w: null, busy: null, queue: Promise.resolve(), seq: 0, off: false, key: null, min: 250000, runs: 0 };
var PURE = { channel: 1, background: 1, blur: 1, filter: 1, deconv: 1, bc: 1, invert: 1, threshold: 1, morph: 1, fill: 1, watershed: 1, analyze: 1, stain: 1, pixelclf: 1 };
function pwOk(img, pl) { return !PW.off && typeof Worker !== 'undefined' && img.w * img.h >= PW.min && pl.steps.every(function (s) { return s.on === false || PURE[s.op]; }); }
function pwSource() {
  var core = document.getElementById('lxcore'); if (!core) return null;
  return 'var window=self;' + core.textContent + '\nvar C=LumenCore,P={scale:null};\n' + [mlSigmas, mlGray, mlFeatures, runPixelClf, runStain, runJS].map(String).join('\n') +
    '\nvar IMG=null;self.onmessage=async function(e){var m=e.data;try{if(m.img)IMG=m.img;IMG.regions=m.regions;IMG.scale=m.scale;var r=await runJS(IMG,{steps:m.steps});var tr=[],seen=[];[r.gray,r.mask,r.particles&&r.particles.labels].forEach(function(a){if(a&&a.buffer&&seen.indexOf(a.buffer)<0){seen.push(a.buffer);tr.push(a.buffer);}});self.postMessage({id:m.id,r:r},tr);}catch(err){self.postMessage({id:m.id,err:String(err&&err.message||err)});}};';
}
function pwKill(reason) { var b = PW.busy; PW.busy = null; PW.key = null; if (PW.w) { try { PW.w.terminate(); } catch (e) { /* déjà arrêté */ } PW.w = null; } if (b) b.reject(reason); }
function pwStart(img, pl, tag) {
  return new Promise(function (resolve, reject) {
    try {
      if (!PW.w) { var src = pwSource(); if (!src) throw new Error('code du moteur introuvable'); PW.w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); PW.key = null;
        PW.w.onmessage = function (e) { var b = PW.busy; if (!b || e.data.id !== b.id) return; PW.busy = null; if (e.data.err) b.reject(new Error(e.data.err)); else { PW.runs++; b.resolve(e.data.r); } };
        PW.w.onerror = function () { PW.off = true; pwKill(new Error('worker indisponible')); }; }
      var src0 = img.raw || img.rgba, send = PW.key !== src0, id = ++PW.seq; PW.busy = { id: id, tag: tag, resolve: resolve, reject: reject };
      PW.w.postMessage({ id: id, img: send ? { name: img.name, w: img.w, h: img.h, rgba: img.rgba, raw: img.raw, maxv: img.maxv, minv: img.minv, kint: img.kint, bits: img.bits } : null, regions: img.regions || [], scale: 'scale' in img ? img.scale : P.scale, steps: pl.steps });
      PW.key = src0;
    } catch (e) { PW.off = true; PW.busy = null; reject(e); }
  });
}
/* un réglage qui change pendant un calcul en direct interrompt ce calcul : l'interface ne reste jamais bloquée sur un résultat périmé */
function pwRun(img, pl, tag) {
  if (tag === 'live' && PW.busy && PW.busy.tag === 'live') pwKill({ cancelled: true });
  var run = function () { return pwStart(img, pl, tag); }, p = PW.queue.then(run, run); PW.queue = p.catch(function () {}); return p;
}
async function execute(img, pl, tag) {
  var needJS = pl.steps.some(function (s) { return s.on !== false && (s.op === 'plugin' || s.op === 'onnx' || s.op === 'stardist' || s.op === 'cellpose' || s.op === 'script' || s.op === 'pixelclf' || s.op === 'stain' || s.op === 'deconv' || s.op === 'filter' || s.impl === 'ij' || s.conv === 'ij' || s.mode === 'ij' || s.method === 'ij' || /^ij_/.test(s.method || '')); });
  if (E.mode === 'py' && E.ready && !needJS) {
    try { await new Promise(function (r) { setTimeout(r, 0); }); return E.run(img, pl.steps); }
    catch (e) { setEngine('js'); toast('Python indisponible (' + String(e.message || e).slice(0, 60) + ') : retour au moteur JS'); }
  }
  var rj = null;
  if (pwOk(img, pl)) { try { rj = await pwRun(img, pl, tag || 'job'); } catch (ew) { if (ew && ew.cancelled) throw ew; rj = null; } }
  if (!rj) rj = await runJS(img, pl);
  if (needJS && E.mode === 'py') rj.warn.push('Plugins et modèles ONNX exécutés par le moteur JavaScript (les étapes de code Python sont alors ignorées)');
  return rj;
}

/* ================= calibration & tableaux ================= */
var COLS = [['id', 'ID', '', 0], ['x', 'X', 'l', 2], ['y', 'Y', 'l', 2], ['area', 'Aire', 'a', 3], ['perim', 'Périmètre', 'l', 3], ['circ', 'Circularité', '', 3],
  ['major', 'Grand axe', 'l', 3], ['minor', 'Petit axe', 'l', 3], ['ar', 'Rapport', '', 3], ['angle', 'Angle (°)', '', 1], ['mean', 'Intensité moy.', '', 2],
  ['intden', 'IntDen', '', 2], ['raw', 'RawIntDen', '', 0], ['ed', 'Diamètre éq.', 'l', 3],
  ['solidity', 'Solidité', '', 3], ['ecc', 'Excentricité', '', 3], ['feret', 'Feret max', 'l', 3], ['minFeret', 'Feret min', 'l', 3], ['round', 'Rondeur', '', 3]];
function unit(sc) { sc = sc === undefined ? P.scale : sc; return sc ? sc.unit : 'px'; }
function calRow(r, kint, minv, sc) {
  sc = sc === undefined ? P.scale : sc; var k = sc ? 1 / sc.ppu : 1, a = r.area * k * k, ki = kint || 1, m = r.mean * ki + (minv || 0);
  var o = { id: r.id, x: r.x * k, y: r.y * k, area: a, perim: r.perim * k, circ: r.circ, major: r.major * k, minor: r.minor * k, ar: r.ar, angle: r.angle, mean: m, intden: a * m, raw: r.rawInt * ki + r.area * (minv || 0), ed: r.ed * k };
  if (r.solidity !== undefined) { o.solidity = r.solidity; o.ecc = r.ecc; o.feret = r.feret * k; } if (r.minFeret !== undefined) { o.minFeret = r.minFeret * k; o.round = r.round; }
  return o;
}
function colsFor(rows) { var py = rows && rows.length && rows[0].solidity !== undefined; return COLS.filter(function (c) { return (c[0] === 'minFeret' || c[0] === 'round') ? (rows && rows.length && rows[0].minFeret !== undefined) : (py || ['solidity', 'ecc', 'feret'].indexOf(c[0]) < 0); }); }
function colLabel(c, sc) { var nm = TR(c[1]); return nm + (c[2] === 'l' ? ' (' + unit(sc) + ')' : c[2] === 'a' ? ' (' + unit(sc) + '²)' : ''); }
function itScale(it) { return it && 'scale' in it ? it.scale : P.scale; }
function scaleKey(sc) { return sc ? (+sc.ppu.toPrecision(9)) + ' ' + sc.unit : 'px'; }
function toTable(list, sep) {
  var sc0 = itScale(list[0]), mixed = list.some(function (it) { return scaleKey(itScale(it)) !== scaleKey(sc0); });
  /* objets rattachés à une région ou classés : deux colonnes de plus, seulement dans ce cas */
  var xReg = list.some(function (it) { return it.rows.some(function (r) { return r.region !== undefined; }); }), xCls = list.some(function (it) { return it.rows.some(function (r) { return r.cls !== undefined; }); });
  /* échelles différentes dans le lot : les unités de chaque ligne sont écrites dans deux colonnes de plus */
  var cols = colsFor(list.length && list[0].rows), lines = [[TR('Image')].concat(cols.map(function (c) { return mixed ? TR(c[1]) : colLabel(c, sc0); })).concat(mixed ? [TR('Unité'), TR('Pixels par unité')] : []).concat(xReg ? [TR('Région')] : []).concat(xCls ? [TR('Classe')] : []).join(sep)];
  list.forEach(function (it) {
    var sc = itScale(it);
    it.rows.forEach(function (r) {
      var c = calRow(r, it.kint, it.minv, sc);
      lines.push([it.name].concat(cols.map(function (col) { return col[3] === 0 ? String(Math.round(c[col[0]])) : c[col[0]].toFixed(col[3]); })).concat(mixed ? [unit(sc), sc ? String(+sc.ppu.toPrecision(9)) : '1'] : []).concat(xReg ? [r.region || ''] : []).concat(xCls ? [r.cls === undefined ? '' : TR(MLS.ocls[r.cls].n)] : []).join(sep));
    });
  });
  return lines.join('\n');
}
function pipeId() {
  /* empreinte du pipeline seul : l'échelle appartient à chaque image et figure dans la traçabilité des exports */
  var s = JSON.stringify({ st: P.steps.filter(function (x) { return x.on !== false; }) }), hsh = 2166136261;
  for (var i = 0; i < s.length; i++) { hsh ^= s.charCodeAt(i); hsh = Math.imul(hsh, 16777619); }
  return ((hsh >>> 0).toString(16) + '00000000').slice(0, 8);
}
function pipeJSON() { return JSON.stringify({ lumen: C.VERSION, id: pipeId(), version: 1, scale: P.scale, steps: P.steps }, null, 1); }
function sanitize(o) {
  if (!o || !Array.isArray(o.steps)) throw new Error('JSON de pipeline invalide');
  var steps = o.steps.map(function (s) {
    if (!OPS[s.op]) throw new Error('Opération inconnue : ' + s.op);
    var out = S(s.op);
    OPS[s.op].ui.forEach(function (u) {
      var v = s[u.k]; if (v === undefined) return;
      if (u.t === 'rng' || u.t === 'num') { v = Number(v); if (!isFinite(v)) return; if (u.min !== undefined) v = Math.max(u.min, v); if (u.t === 'rng' && u.max !== undefined) v = Math.min(u.max, v); }
      else if (u.t === 'sel') { if (!u.o.some(function (x) { return x[0] === v; })) return; }
      else if (u.t === 'chk') v = !!v;
      out[u.k] = v;
    });
    (OPS[s.op].fields || []).forEach(function (f) {
      var v = s[f.k]; if (v === undefined) return;
      if (f.t === 'str') out[f.k] = String(v).slice(0, f.max);
      else if (f.t === 'obj' && v && typeof v === 'object') { var po = {}; Object.keys(v).slice(0, 40).forEach(function (kk) { var vv = v[kk]; if (typeof vv === 'number' || typeof vv === 'string' || typeof vv === 'boolean') po[kk] = vv; }); out[f.k] = po; }
    });
    out.on = s.on !== false; return out;
  });
  var scale = null; if (o.scale && o.scale.ppu > 0) scale = { ppu: +o.scale.ppu, unit: String(o.scale.unit || 'px').slice(0, 4) };
  return { scale: scale, steps: steps, hasCode: steps.some(function (s) { return OPS[s.op].code; }) };
}

/* ================= rendu : calque d'affichage ================= */
function buildDisplay() {
  var img = cur(); if (!img || !res) return;
  var w = img.w, ht = img.h, n = w * ht, i;
  if (!dispCanvas) dispCanvas = document.createElement('canvas');
  dispCanvas.width = w; dispCanvas.height = ht;
  var ctx = dispCanvas.getContext('2d'), id = ctx.createImageData(w, ht), d = id.data, v = state.view;
  if (v === 'orig') d.set(img.rgba);
  else if (v === 'proc') { for (i = 0; i < n; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = res.gray[i]; d[i * 4 + 3] = 255; } }
  else if (v === 'mask') {
    var src = res.mask;
    for (i = 0; i < n; i++) { var m = src ? (src[i] ? 235 : 12) : res.gray[i]; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = m; d[i * 4 + 3] = 255; }
  } else {
    d.set(img.rgba);
    var L = res.particles ? res.particles.labels : null, M = res.mask, x, y, l;
    if (L) {
      var Eg = new Uint8Array(n);
      for (y = 0; y < ht; y++) for (x = 0; x < w; x++) {
        i = y * w + x; l = L[i]; if (!l) continue;
        Eg[i] = ((x === 0 || L[i - 1] !== l) || (x === w - 1 || L[i + 1] !== l) || (y === 0 || L[i - w] !== l) || (y === ht - 1 || L[i + w] !== l)) ? 1 : 0;
      }
      for (y = 0; y < ht; y++) for (x = 0; x < w; x++) {
        i = y * w + x; l = L[i]; if (!l) continue;
        var thick = Eg[i] || (x > 0 && Eg[i - 1] && L[i - 1] === l) || (x < w - 1 && Eg[i + 1] && L[i + 1] === l) || (y > 0 && Eg[i - w] && L[i - w] === l) || (y < ht - 1 && Eg[i + w] && L[i + w] === l);
        if (thick) { d[i * 4] = 255; d[i * 4 + 1] = 43; d[i * 4 + 2] = 214; }
        else { d[i * 4] = d[i * 4] * 0.72 + 34 * 0.28; d[i * 4 + 1] = d[i * 4 + 1] * 0.72 + 211 * 0.28; d[i * 4 + 2] = d[i * 4 + 2] * 0.72 + 238 * 0.28; }
      }
    } else if (M) {
      for (i = 0; i < n; i++) if (M[i]) { d[i * 4] = d[i * 4] * 0.6 + 34 * 0.4; d[i * 4 + 1] = d[i * 4 + 1] * 0.6 + 211 * 0.4; d[i * 4 + 2] = d[i * 4 + 2] * 0.6 + 238 * 0.4; }
    }
  }
  ctx.putImageData(id, 0, 0);
}

/* ================= rendu : canvas principal ================= */
var cv = $('#cv'), cx = cv.getContext('2d');
function niceLen(target) { var p = Math.pow(10, Math.floor(Math.log10(target))), f = target / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }
function vpBg() { return getComputedStyle(document.documentElement).getPropertyValue('--vp').trim() || '#05080c'; }
function draw() {
  var dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.fillStyle = vpBg(); cx.fillRect(0, 0, W, H);
  var img = cur(); $('#empty').style.display = img ? 'none' : 'flex'; document.body.classList.toggle('noimg', !img);
  if (!img || !dispCanvas) return;
  cx.imageSmoothingEnabled = V.s < 1; cx.drawImage(dispCanvas, V.ox, V.oy, img.w * V.s, img.h * V.s);
  cx.strokeStyle = '#3a4a5e'; cx.lineWidth = 1; cx.strokeRect(V.ox + 0.5, V.oy + 0.5, img.w * V.s, img.h * V.s);
  var Xf = function (x) { return V.ox + x * V.s; }, Yf = function (y) { return V.oy + y * V.s; };
  if (state.view === 'overlay' && state.numbers && res && res.particles && res.particles.rows.length <= 700 && V.s >= 0.55) {
    cx.font = '700 ' + Math.min(14, 9 + V.s * 2) + 'px ui-monospace,monospace'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    res.particles.rows.forEach(function (r) {
      var t = String(r.id), px = Xf(r.x), py = Yf(r.y);
      if (px < -20 || py < -20 || px > W + 20 || py > H + 20) return;
      cx.lineWidth = 3; cx.strokeStyle = 'rgba(0,0,0,.75)'; cx.strokeText(t, px, py); cx.fillStyle = '#fff'; cx.fillText(t, px, py);
    });
  }
  if (state.sel && res && res.particles) {
    var r = res.particles.rows[state.sel - 1];
    if (r) { cx.strokeStyle = '#fbbf24'; cx.lineWidth = 2; cx.strokeRect(Xf(r.bx) - 3, Yf(r.by) - 3, r.bw * V.s + 6, r.bh * V.s + 6); }
  }
  // clics de comptage manuel + erreurs
  if (img.clicks && img.clicks.length) {
    var mt = state.errors ? matchClicks(img) : null;
    if (mt) {
      cx.strokeStyle = '#f87171'; cx.lineWidth = 2;
      mt.fpRows.forEach(function (rw) { cx.strokeRect(Xf(rw.bx) - 2, Yf(rw.by) - 2, rw.bw * V.s + 4, rw.bh * V.s + 4); });
    }
    img.clicks.forEach(function (c, i) {
      var px = Xf(c.x), py = Yf(c.y), miss = mt && mt.fnIdx.indexOf(i) >= 0;
      cx.beginPath(); cx.arc(px, py, miss ? 9 : 4, 0, 6.3);
      if (miss) { cx.strokeStyle = '#fff'; cx.lineWidth = 3; cx.stroke(); cx.strokeStyle = '#f87171'; cx.lineWidth = 1.5; cx.stroke(); }
      else { cx.fillStyle = '#fbbf24'; cx.fill(); cx.strokeStyle = '#000'; cx.lineWidth = 1; cx.stroke(); }
    });
  }
  function seg(m, col, dash) {
    cx.setLineDash(dash || []); cx.strokeStyle = col; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(Xf(m.x1), Yf(m.y1)); cx.lineTo(Xf(m.x2), Yf(m.y2)); cx.stroke(); cx.setLineDash([]);
    [[m.x1, m.y1], [m.x2, m.y2]].forEach(function (p) { cx.beginPath(); cx.arc(Xf(p[0]), Yf(p[1]), 3.5, 0, 6.3); cx.fillStyle = col; cx.fill(); });
  }
  (img.meas || []).forEach(function (m, i) {
    seg(m, '#34d399');
    var len = Math.hypot(m.x2 - m.x1, m.y2 - m.y1) / (P.scale ? P.scale.ppu : 1), t = 'L' + (i + 1) + ' ' + len.toFixed(2) + ' ' + unit();
    cx.font = '700 12px ui-monospace,monospace'; cx.textAlign = 'left'; cx.textBaseline = 'bottom'; var mx = Xf((m.x1 + m.x2) / 2) + 6, my = Yf((m.y1 + m.y2) / 2) - 4;
    cx.lineWidth = 3; cx.strokeStyle = 'rgba(0,0,0,.8)'; cx.strokeText(t, mx, my); cx.fillStyle = '#34d399'; cx.fillText(t, mx, my);
  });
  if (state.calLine) seg(state.calLine, '#fbbf24', [6, 4]);
  if (state.live) seg(state.live, state.tool === 'calib' ? '#fbbf24' : '#34d399', [4, 3]);
  LXT.draw(cx, V, img);
  if (P.scale) {
    var real = niceLen(130 / (V.s * P.scale.ppu)), px2 = real * P.scale.ppu * V.s, bx = 18, by = H - 26;
    cx.fillStyle = '#fff'; cx.shadowColor = '#000'; cx.shadowBlur = 4; cx.fillRect(bx, by, px2, 4);
    cx.font = '700 12px ui-monospace,monospace'; cx.textAlign = 'left'; cx.textBaseline = 'bottom'; cx.fillText(real + ' ' + P.scale.unit, bx, by - 4); cx.shadowBlur = 0;
  }
  $('#stZoom').textContent = Math.round(V.s * 100) + ' %';
}
function fit() {
  var img = cur(); if (!img) return; var W = cv.clientWidth, H = cv.clientHeight, s = Math.min(W / img.w, H / img.h) * 0.96; V.fit = true;
  V.s = s; V.ox = (W - img.w * s) / 2; V.oy = (H - img.h * s) / 2; draw();
}
function zoomAt(px, py, f) {
  var s2 = Math.max(0.05, Math.min(64, V.s * f)); f = s2 / V.s; V.fit = false;
  V.ox = px - (px - V.ox) * f; V.oy = py - (py - V.oy) * f; V.s = s2; draw();
}

/* ================= comptage manuel : appariement clics / objets ================= */
function matchClicks(img) {
  if (!res || !res.particles || !img.clicks) return null;
  var rows = res.particles.rows, L = res.particles.labels, w = img.w, used = {}, tp = 0, fnIdx = [];
  img.clicks.forEach(function (c, i) {
    var x = Math.floor(c.x), y = Math.floor(c.y), lab = (x >= 0 && y >= 0 && x < w && y < img.h) ? L[y * w + x] : 0, hit = 0;
    if (lab && !used[lab]) hit = lab;
    else {
      var best = 1e9;
      rows.forEach(function (r) { if (used[r.id]) return; var d = Math.hypot(r.x - c.x, r.y - c.y); if (d < Math.max(6, r.ed * 0.6) && d < best) { best = d; hit = r.id; } });
    }
    if (hit) { used[hit] = 1; tp++; } else fnIdx.push(i);
  });
  var fp = rows.length - tp, fn = fnIdx.length, prec = rows.length ? tp / rows.length : 0, rec = img.clicks.length ? tp / img.clicks.length : 0;
  return { tp: tp, fp: fp, fn: fn, prec: prec, rec: rec, f1: (prec + rec) ? 2 * prec * rec / (prec + rec) : 0, fnIdx: fnIdx, fpRows: rows.filter(function (r) { return !used[r.id]; }), n: img.clicks.length };
}

/* ================= panneaux : résultats ================= */
function renderStats() {
  var box = $('#stat'); box.innerHTML = '';
  var s = res && res.particles ? res.particles.summary : null;
  $('#warn').textContent = res && res.warn.length ? res.warn[0] : '';
  if (!s) { box.append(h('div', { class: 'big' }, h('b', {}, '-'), h('span', {}, 'Ajoutez un seuillage puis une analyse de particules'))); return; }
  var k = P.scale ? 1 / P.scale.ppu : 1, u = unit() + '²', bigB = h('b', {}, '0');
  box.append(
    h('div', { class: 'big' }, bigB, h('span', {}, 'particules détectées · moteur ' + (res.engine === 'py' ? 'Python' : 'JS'))),
    h('div', {}, h('b', {}, fmt(s.mean * k * k, 2)), h('span', {}, 'aire moyenne (' + u + ')')),
    h('div', {}, h('b', {}, '±' + fmt(s.sd * k * k, 2)), h('span', {}, 'écart-type')),
    h('div', {}, h('b', {}, fmt(s.median * k * k, 2)), h('span', {}, 'aire médiane (' + u + ')')),
    h('div', {}, h('b', {}, fmt(s.fraction, 1) + ' %'), h('span', {}, 'fraction de surface')));
  X.countTo(bigB, s.count, 0);
}
function drawBars(canvas, vals, opts) {
  var g = canvas.getContext('2d'), W = canvas.width, H = canvas.height; g.clearRect(0, 0, W, H);
  var mx = Math.max.apply(null, vals.concat([1])), bw = W / vals.length, i;
  if (opts.zone) { g.fillStyle = 'rgba(255,43,214,.16)'; g.fillRect(opts.zone[0] * bw, 0, (opts.zone[1] - opts.zone[0]) * bw, H); }
  g.fillStyle = opts.color || '#3b87a6';
  for (i = 0; i < vals.length; i++) { var hh = vals[i] / mx * (H - 8); g.fillRect(i * bw + 0.5, H - hh, Math.max(1, bw - 1), hh); }
}
function renderHist() {
  var c = $('#hist'), g = c.getContext('2d'), W = c.width, H = c.height; g.clearRect(0, 0, W, H);
  if (!res) { $('#histTip').textContent = ''; return; }
  var hs = res.hist, vals = [], i; for (i = 0; i < 256; i++) vals.push(Math.sqrt(hs[i]));
  var zone = null, t = res.thr && res.thr.t !== null && res.thr.t !== undefined ? res.thr.t : null;
  if (t !== null) zone = res.thr.objects === 'bright' ? [t + 1, 256] : [0, t + 1];
  drawBars(c, vals, { zone: zone });
  var bw = W / 256;
  if (t !== null) {
    g.strokeStyle = '#ff2bd6'; g.lineWidth = 3; g.beginPath(); g.moveTo((t + 0.5) * bw, 0); g.lineTo((t + 0.5) * bw, H); g.stroke();
    g.fillStyle = '#22d3ee'; g.beginPath(); var ox = (res.thr.otsu + 0.5) * bw; g.moveTo(ox - 7, 0); g.lineTo(ox + 7, 0); g.lineTo(ox, 12); g.fill();
    $('#histTip').textContent = 'Seuil T = ' + t + ' (Otsu = ' + res.thr.otsu + '). Zone magenta : pixels retenus comme objets.';
  } else if (res.thr && res.thr.src) $('#histTip').textContent = (res.thr.src === 'script' ? 'Objets trouvés par le script' : res.thr.src === 'clf' ? 'Objets trouvés par le classifieur' : 'Objets trouvés par le modèle') + ' : pas de seuil unique. Histogramme de l\'image avant cette étape (Otsu de référence = ' + res.thr.otsu + ').';
  else if (res.thr) $('#histTip').textContent = 'Seuillage local : le seuil varie dans l\'image. Otsu global de référence = ' + res.thr.otsu + '.';
  else $('#histTip').textContent = 'Échelle racine carrée. Ajoutez un seuillage pour voir le seuil.';
}
function areaStats() {
  if (!res || !res.particles || res.particles.rows.length < 3) return null;
  var a = res.particles.rows.map(function (r) { return r.area; }), s = res.particles.summary, med = s.median, big = a.filter(function (v) { return v > 1.8 * med; }).length;
  return { a: a, med: med, cv: s.mean ? s.sd / s.mean : 0, big: big };
}
function renderAreaHist() {
  var c = $('#areaHist'), as = areaStats(), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  if (!as) { $('#areaTip').textContent = 'Disponible après une analyse (au moins 3 particules).'; return; }
  var mn = Math.min.apply(null, as.a), mx = Math.max.apply(null, as.a), nb = 24, bins = new Array(nb).fill(0), k = mx > mn ? (nb - 1e-9) / (mx - mn) : 0;
  as.a.forEach(function (v) { bins[Math.floor((v - mn) * k)]++; });
  drawBars(c, bins, { color: '#a78bfa' });
  var kk = P.scale ? 1 / P.scale.ppu : 1;
  $('#areaTip').textContent = 'Médiane ' + fmt(as.med * kk * kk, 1) + ' ' + unit() + '², CV ' + fmt(as.cv * 100, 0) + ' %. ' + (as.big ? as.big + ' objet(s) > 1,8 × médiane : amas possibles non séparés.' : 'Distribution homogène : pas d\'amas évident.');
}
function renderTable() {
  var head = $('#tbl thead'), body = $('#tbl tbody'); head.innerHTML = ''; body.innerHTML = '';
  var show = [0, 3, 5, 10, 13];
  head.append(h('tr', {}, show.map(function (i) { return h('th', {}, colLabel(COLS[i])); })));
  if (!res || !res.particles) { $('#tblTip').textContent = 'Aucune analyse. Le TSV se colle directement dans Excel ou Google Sheets.'; return; }
  var rows = res.particles.rows, kint = cur().kint;
  rows.slice(0, 400).forEach(function (r) {
    var c = calRow(r, kint, cur().minv);
    body.append(h('tr', { class: state.sel === r.id ? 'sel' : '', 'data-id': r.id, onclick: function () { state.sel = state.sel === r.id ? 0 : r.id; $$('#tbl tbody tr').forEach(function (t) { t.classList.toggle('sel', +t.getAttribute('data-id') === state.sel); }); draw(); } },
      show.map(function (i) { var col = COLS[i]; return h('td', {}, col[3] === 0 ? Math.round(c[col[0]]) : c[col[0]].toFixed(col[3])); })));
  });
  $('#tblTip').textContent = (rows.length > 400 ? '400 premières lignes affichées sur ' + rows.length + '. ' : '') + 'Le TSV copié contient les ' + colsFor(rows).length + ' mesures de toutes les particules.';
}
function renderMeas() {
  var img = cur(), box = $('#meas'); box.innerHTML = '';
  if (!img || !img.meas.length) { box.append(h('span', { class: 'mute' }, 'Outil 📏 Mesurer : tracez un segment sur l\'image.')); return; }
  img.meas.forEach(function (m, i) {
    var len = Math.hypot(m.x2 - m.x1, m.y2 - m.y1) / (P.scale ? P.scale.ppu : 1), ang = -Math.atan2(m.y2 - m.y1, m.x2 - m.x1) * 180 / Math.PI; if (ang < 0) ang += 180;
    box.append(h('div', { class: 'row', style: 'justify-content:space-between;padding:2px 0' }, h('span', {}, 'L' + (i + 1) + '  ' + len.toFixed(3) + ' ' + unit() + '  ' + ang.toFixed(1) + '°'),
      h('button', { class: 'sm ghost', title: 'Supprimer cette mesure', onclick: function () { annot(img, 'meas', 'mesure supprimée', function () { img.meas.splice(i, 1); }); renderMeas(); draw(); } }, '✕')));
  });
}

/* ================= Méthodes ================= */
var DESC = {
  channel: function (s, L, inf, img) { if (s.conv === 'ij') return L('conversion en 8 bits selon la règle d\'ImageJ (plage min à max de l\'image)', 'conversion to 8-bit following the ImageJ rule (image min to max range)'); return img && img.raw ? L('image ' + img.bits + ' bits natives, traitée en virgule flottante 32 bits sans réduction à 8 bits (échelle linéaire sur la plage observée ' + +img.minv.toPrecision(5) + ' à ' + +img.maxv.toPrecision(5) + ')', img.bits + '-bit native image processed in 32-bit floating point without 8-bit reduction (linear scale over the observed range ' + +img.minv.toPrecision(5) + ' to ' + +img.maxv.toPrecision(5) + ')') : s.ch === 'gray' ? L('conversion en niveaux de gris', 'conversion to grayscale') : L('extraction du canal ' + { r: 'rouge', g: 'vert', b: 'bleu' }[s.ch], 'extraction of the ' + { r: 'red', g: 'green', b: 'blue' }[s.ch] + ' channel'); },
  background: function (s, L) { if (s.method === 'ij') return L('soustraction du fond par rolling ball (algorithme d\'ImageJ « Subtract Background », Sternberg 1983 ; rayon ' + s.radius + ' px' + (s.bg === 'light' ? ', fond clair' : '') + ')', 'rolling-ball background subtraction (ImageJ "Subtract Background" algorithm, Sternberg 1983; radius ' + s.radius + ' px' + (s.bg === 'light' ? ', light background' : '') + ')'); return L('soustraction de l\'illumination de fond (flou gaussien, σ = ' + s.radius + ' px)', 'background illumination subtraction (Gaussian blur, σ = ' + s.radius + ' px)'); },
  blur: function (s, L) { return L('lissage gaussien (σ = ' + s.sigma + ' px)', 'Gaussian smoothing (σ = ' + s.sigma + ' px)'); },
  bc: function (s, L) { return L('ajustement de luminosité (' + s.b + ') et de contraste (×' + s.c + ')', 'brightness (' + s.b + ') and contrast (×' + s.c + ') adjustment'); },
  invert: function (s, L) { return L('inversion des intensités', 'intensity inversion'); },
  threshold: function (s, L, inf) {
    var ob = s.objects === 'bright' ? L('objets clairs', 'bright objects') : L('objets sombres', 'dark objects'), T = inf && inf.T !== undefined ? inf.T : s.value;
    if (s.method === 'adaptive') return L('seuillage local adaptatif (voisinage gaussien σ = ' + s.radius + ' px, décalage ' + s.offset + ', ' + ob + ')', 'adaptive local thresholding (Gaussian neighbourhood σ = ' + s.radius + ' px, offset ' + s.offset + ', ' + ob + ')');
    var nm = { otsu: 'Otsu', li: 'Li', triangle: L('triangle', 'triangle'), isodata: 'IsoData' }[s.method]; if (/^ij_/.test(s.method)) nm = s.method.slice(3) + L(' (implémentation d\'ImageJ)', ' (ImageJ implementation)');
    return s.method === 'manual' ? L('seuillage manuel (T = ' + T + ', ' + ob + ')', 'manual thresholding (T = ' + T + ', ' + ob + ')') : L('seuillage ' + nm + ' (T = ' + T + ', ' + ob + ')', nm + ' thresholding (T = ' + T + ', ' + ob + ')');
  },
  morph: function (s, L) { var m = { open: ['ouverture', 'opening'], close: ['fermeture', 'closing'], erode: ['érosion', 'erosion'], dilate: ['dilatation', 'dilation'] }[s.mode]; return L(m[0] + ' morphologique (' + s.n + ' itération(s), voisinage 3×3)', 'morphological ' + m[1] + ' (' + s.n + ' iteration(s), 3×3 neighbourhood)'); },
  fill: function (s, L) { return L('remplissage des trous', 'hole filling'); },
  filter: function (s, L) { return s.kind === 'unsharp' ? L('renforcement de la netteté (Unsharp Mask d\'ImageJ, sigma ' + s.radius + ' px, poids ' + s.weight + ')', 'sharpening (ImageJ Unsharp Mask, sigma ' + s.radius + ' px, weight ' + s.weight + ')') : L('filtre ' + (s.kind === 'mean' ? 'moyen' : 'médian') + ' (implémentation d\'ImageJ, rayon ' + s.radius + ' px)', (s.kind === 'mean' ? 'mean' : 'median') + ' filter (ImageJ implementation, radius ' + s.radius + ' px)'); },
  deconv: function (s, L, inf) { return L('déconvolution de Richardson-Lucy (' + s.iter + ' itérations, PSF gaussienne, ' + (inf && inf.text ? inf.text.split(',')[0] : 'sigma ' + s.sigma + ' px') + ', bords prolongés par réflexion)', 'Richardson-Lucy deconvolution (' + s.iter + ' iterations, Gaussian PSF, ' + (inf && inf.text ? inf.text.split(',')[0] : 'sigma ' + s.sigma + ' px') + ', reflected borders)'); },
  pixelclf: function (s, L) { var m = null; try { m = JSON.parse(s.model); } catch (e) {} return L('classification de pixels par forêt aléatoire (' + (m ? m.trees.length : 40) + ' arbres) entraînée sur des annotations manuelles, à partir de caractéristiques multi-échelles (lissage gaussien, gradient, laplacien, valeurs propres de la hessienne, sigma ' + (m ? m.sig.join(', ') : '1 à 8') + ' px) ; modèle consigné dans le JSON du pipeline', 'random-forest pixel classification (' + (m ? m.trees.length : 40) + ' trees) trained on manual annotations using multi-scale features (Gaussian smoothing, gradient, Laplacian, Hessian eigenvalues, sigma ' + (m ? m.sig.join(', ') : '1 to 8') + ' px); model stored in the pipeline JSON'); },
  stain: function (s, L) { return L('séparation des colorants ' + s.stains + ' par déconvolution de couleur (Ruifrok et Johnston 2001), composante ' + MLX.STAIN_NAMES[s.stains][+s.out], s.stains + ' stain separation by colour deconvolution (Ruifrok and Johnston 2001), component ' + (+s.out + 1)); },
  script: function (s, L) { var n = { ijm: 'macro ImageJ (IJM)', groovy: 'script Groovy', jython: 'script Jython' }[s.lang] || 'script'; return L(n + ' exécuté par le moteur de scripts de LUMEN (code consigné dans le JSON du pipeline)', n + ' run by the LUMEN script engine (code recorded in the pipeline JSON)'); },
  watershed: function (s, L) { if (s.mode === 'ij') return L('séparation des objets contigus par le watershed binaire d\'ImageJ (carte de distance euclidienne, tolérance 0,5)', 'splitting of touching objects with the ImageJ binary watershed (Euclidean distance map, tolerance 0.5)'); return L('séparation des objets contigus par watershed sur carte de distance (distance minimale entre centres ' + s.sep + ' px, tolérance de fusion ' + s.tol + ' px)', 'splitting of touching objects by distance-map watershed (minimum centre distance ' + s.sep + ' px, merge tolerance ' + s.tol + ' px)'); },
  plugin: function (s, L) { return L('plugin JavaScript « ' + s.pid + ' » (empreinte du code ' + s.hash + ', paramètres ' + JSON.stringify(s.params) + ')', 'JavaScript plugin "' + s.pid + '" (code fingerprint ' + s.hash + ', parameters ' + JSON.stringify(s.params) + ')'); },
  cellpose: function (s, L) { return L('segmentation des cellules par Cellpose (Stringer et al., Nat. Methods 2021 ; modèle ' + s.model + ', empreinte ' + s.sha + ', exécuté par ONNX Runtime Web ; diamètre ' + s.diam + ' px, seuil de probabilité ' + s.cellprob + ', tolérance sur les flux ' + s.flow + ' ; reconstruction des masques à partir des flux réimplémentée en JavaScript)', 'cell segmentation with Cellpose (Stringer et al., Nat. Methods 2021; model ' + s.model + ', fingerprint ' + s.sha + ', run with ONNX Runtime Web; diameter ' + s.diam + ' px, cell probability threshold ' + s.cellprob + ', flow threshold ' + s.flow + '; mask reconstruction from flows reimplemented in JavaScript)'); },
  stardist: function (s, L) { var nm = s.kind === 'he' ? '2D_versatile_he' : '2D_versatile_fluo', pt = s.prob > 0 ? s.prob : (s.kind === 'he' ? 0.692 : 0.479); return L('segmentation des noyaux par StarDist (Schmidt et al., MICCAI 2018 ; modèle pré-entraîné ' + nm + ' converti en ONNX, exécuté par ONNX Runtime Web ; normalisation aux percentiles 1 et 99,8 ; seuil de probabilité ' + pt + ', recouvrement toléré ' + s.nms + ')', 'nuclei segmentation with StarDist (Schmidt et al., MICCAI 2018; pretrained model ' + nm + ' converted to ONNX, run with ONNX Runtime Web; 1 to 99.8 percentile normalization; probability threshold ' + pt + ', NMS threshold ' + s.nms + ')'); },
  onnx: function (s, L) { return L('segmentation par réseau de neurones (ONNX Runtime Web, modèle ' + s.model + ', empreinte ' + s.sha + ', normalisation ' + s.norm + ', seuil de probabilité ' + s.prob + ')', 'neural-network segmentation (ONNX Runtime Web, model ' + s.model + ', fingerprint ' + s.sha + ', ' + s.norm + ' normalisation, probability threshold ' + s.prob + ')'); },
  pycode: function (s, L) { return L('étape Python personnalisée (code consigné dans le JSON du pipeline)', 'custom Python step (code recorded in the pipeline JSON)'); },
  analyze: function (s, L) {
    var a = L('analyse de particules (aire minimale ' + s.minArea + ' px²', 'particle analysis (minimum area ' + s.minArea + ' px²');
    if (s.maxArea) a += L(', maximale ' + s.maxArea + ' px²', ', maximum ' + s.maxArea + ' px²');
    if (s.minCirc) a += L(', circularité minimale ' + s.minCirc, ', minimum circularity ' + s.minCirc);
    if (s.edges) a += L(' ; objets touchant le bord exclus', '; objects touching the border excluded');
    return a + L(' ; intensités mesurées sur le canal avant traitement', '; intensities measured on the unprocessed channel') + ')';
  }
};
function engineName(lang) {
  if (res && res.engine === 'py' && E.versions) return lang === 'fr' ? 'moteur Python (' + E.versions + ')' : 'Python engine (' + E.versions + ')';
  return lang === 'fr' ? 'moteur JavaScript intégré' : 'built-in JavaScript engine';
}
function methodsText(lang) {
  var L = function (fr, en) { return lang === 'fr' ? fr : en; }, act = P.steps.map(function (s, i) { return [s, i]; }).filter(function (o) { return o[0].on !== false; });
  if (!act.length) return L('Aucun traitement défini.', 'No processing defined.');
  var img = cur(), parts = act.map(function (o) { return DESC[o[0].op](o[0], L, res && res.info[o[1]], img); });
  var dec = function (v) { var t = String(+v.toFixed(4)); return lang === 'fr' ? t.replace('.', ',') : t; };
  var sc = P.scale ? L('Échelle spatiale : ' + dec(P.scale.ppu) + ' px/' + P.scale.unit + '.', 'Spatial scale: ' + dec(P.scale.ppu) + ' px/' + P.scale.unit + '.') : L('Aucune calibration spatiale (résultats en pixels).', 'No spatial calibration (results in pixels).');
  var s = res && res.particles ? res.particles.summary : null, a2 = s ? L(' Sur cette image : ' + s.count + ' objets détectés.', ' On this image: ' + s.count + ' objects detected.') : '';
  var mt = img ? matchClicks(img) : null, val = mt && mt.n >= 5 ? L(' Validation contre un comptage manuel de ' + mt.n + ' objets : précision ' + mt.prec.toFixed(2) + ', rappel ' + mt.rec.toFixed(2) + ', F1 = ' + mt.f1.toFixed(2) + '.', ' Validation against a manual count of ' + mt.n + ' objects: precision ' + mt.prec.toFixed(2) + ', recall ' + mt.rec.toFixed(2) + ', F1 = ' + mt.f1.toFixed(2) + '.') : '';
  var rb = state.sweep ? L(' Robustesse au seuil (T ± ' + state.sweep.span + ') : variation du comptage de ' + state.sweep.var.toFixed(0) + ' %.', ' Threshold robustness (T ± ' + state.sweep.span + '): count variation of ' + state.sweep.var.toFixed(0) + ' %.') : '';
  var bl = state.blind ? L(' Analyse réalisée en aveugle (noms de fichiers masqués).', ' Analysis performed blind (file names masked).') : '';
  return L('Les images ont été analysées avec LUMEN v' + C.VERSION + ' (Faraday Lab, ' + engineName('fr') + '), pipeline n° ' + pipeId() + ' : ', 'Images were analysed with LUMEN v' + C.VERSION + ' (Faraday Lab, ' + engineName('en') + '), pipeline no. ' + pipeId() + ': ') + parts.join(L(' ; ', '; ')) + '. ' + sc + a2 + val + rb + bl + L(' Le pipeline complet (JSON) permet de reproduire l\'analyse à l\'identique.', ' The full pipeline (JSON) allows the analysis to be reproduced exactly.');
}
function renderMethods() {
  $('#methods').textContent = methodsText(state.lang); $('#pid').textContent = '#' + pipeId();
  $('#scaleInfo').textContent = P.scale ? '1 px = ' + (1 / P.scale.ppu).toPrecision(4) + ' ' + P.scale.unit : 'échelle : pixels';
}
function renderNotes() { P.steps.forEach(function (s, i) { var n = $('#note' + i); if (n) n.textContent = res && res.info[i] ? res.info[i].text : ''; }); }

/* ================= qualité : alertes, 10 bonnes pratiques ================= */
function alerts() {
  var img = cur(), out = []; if (!img) return out;
  if (img.jpeg) out.push(['bad', 'Image JPEG : la compression avec perte déforme les intensités. Utilisez TIFF ou PNG pour toute mesure quantitative.']);
  if (img.satFrac > 0.001 && img.satFrac < 0.4) out.push(['warn', fmt(img.satFrac * 100, 2) + ' % des pixels sont à la valeur maximale : saturation probable, les intensités mesurées sont tronquées.']);
  else if (img.satFrac >= 0.4) out.push(['warn', fmt(img.satFrac * 100, 0) + ' % des pixels au maximum : fond blanc (champ clair) ou forte saturation. Ignorez ce message si c\'est du champ clair.']);
  if (!P.scale) out.push(['warn', 'Aucune échelle spatiale : les résultats sont en pixels. Calibrez avec 🎯 pour des µm.']);
  var as = areaStats(); if (as && as.big && !P.steps.some(function (s) { return s.op === 'watershed' && s.on !== false; })) out.push(['warn', as.big + ' objet(s) très grands par rapport à la médiane : ajoutez « Séparer les objets » si ce sont des amas.']);
  if (img.raw) out.push(['ok', 'Image ' + img.bits + ' bits : pleine dynamique conservée dans les mesures.']);
  if (res && res.particles && res.particles.rows.length < 30) out.push(['warn', 'Moins de 30 objets : statistiques fragiles, comptez plus de champs.']);
  if (!out.length) out.push(['ok', 'Aucune alerte sur cette image.']);
  return out;
}
function checklist() {
  var img = cur(), b = state.batch, q = img ? matchClicks(img) : null, hasP = res && res.particles;
  var sw = state.sweep;
  return [
    { t: 'Original intact, traitement non destructif', st: img ? 'ok' : 'todo', why: 'LUMEN calcule sur une copie. Le fichier d\'origine n\'est jamais modifié, et les ajustements portent sur l\'image entière.' },
    { t: 'Format sans perte', st: !img ? 'todo' : img.jpeg ? 'bad' : 'ok', why: 'Le JPEG altère les intensités. TIFF et PNG conservent les valeurs mesurées.' },
    { t: 'Pas de saturation', st: !img ? 'todo' : (img.satFrac > 0.001 && img.satFrac < 0.4) ? 'warn' : 'ok', why: 'Des pixels à la valeur maximale faussent toute mesure d\'intensité.' },
    { t: 'Échelle spatiale calibrée', st: P.scale ? 'ok' : 'todo', why: 'Sans calibration, les surfaces et longueurs ne sont pas comparables entre microscopes.' },
    { t: 'Même pipeline sur toutes les images', st: b && b.length >= 2 ? 'ok' : 'todo', why: 'Appliquez des paramètres identiques à toutes les conditions. Lancez le lot pour le vérifier (au moins 2 images).' },
    { t: 'Seuil justifié et robuste', st: !sw ? 'todo' : sw.verdict === 'stable' ? 'ok' : 'warn', why: 'Un résultat qui change beaucoup quand le seuil bouge un peu n\'est pas fiable. Utilisez « Tester la robustesse ».' },
    { t: 'Validé contre un comptage manuel', st: !q || q.n < 5 ? 'todo' : q.f1 >= 0.9 ? 'ok' : 'warn', why: 'Comptez à la main au moins 5 objets (idéalement 30+) pour obtenir précision, rappel et F1.' },
    { t: 'Analyse en aveugle', st: state.blind ? 'ok' : 'todo', why: 'Masquer les noms de fichiers évite d\'ajuster les paramètres selon le résultat attendu.' },
    { t: 'Pipeline consigné et rejouable', st: P.steps.length && hasP ? 'ok' : 'todo', why: 'Le JSON du pipeline porte une empreinte et suffit à refaire l\'analyse à l\'identique.' },
    { t: 'Méthodes rédigées avec les paramètres', st: state.methodsDone ? 'ok' : 'todo', why: 'Copiez le paragraphe Méthodes ou générez le rapport : tous les réglages y figurent.' }
  ];
}
function renderQC() {
  var items = checklist(), n = items.filter(function (i) { return i.st === 'ok'; }).length, ring = $('#ring'); ring.innerHTML = '';
  var C0 = 2 * Math.PI * 30, col = n >= 8 ? 'var(--ok)' : n >= 5 ? 'var(--warn)' : 'var(--acc)';
  ring.innerHTML = '<svg viewBox="0 0 74 74"><circle cx="37" cy="37" r="30" fill="none" stroke="var(--panel3)" stroke-width="8"/><circle cx="37" cy="37" r="30" fill="none" stroke="' + col + '" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + C0.toFixed(1) + '" stroke-dashoffset="' + (C0 * (1 - n / 10)).toFixed(1) + '" style="transition:stroke-dashoffset .7s"/></svg><b>' + n + '</b>';
  $('#rigorN').textContent = n + '/10';
  $('#rigorMsg').textContent = n >= 9 ? 'Analyse exemplaire 🏆' : n >= 6 ? 'Solide, quelques points à fermer' : n >= 3 ? 'Bon début, continuez' : 'Chaque point validé renforce votre article';
  var box = $('#rigorList'); box.innerHTML = '';
  items.forEach(function (it, i) {
    box.append(h('details', { class: 'bp' }, h('summary', {}, h('span', { class: 'st ' + it.st }, it.st === 'ok' ? '✓' : it.st === 'bad' ? '✕' : it.st === 'warn' ? '!' : (i + 1)), h('span', {}, it.t)), h('div', { class: 'body' }, it.why)));
  });
  var ab = $('#alerts'); ab.innerHTML = '';
  alerts().forEach(function (a) { ab.append(h('div', { class: 'alert ' + a[0] }, h('span', {}, a[0] === 'ok' ? '✅' : a[0] === 'bad' ? '⛔' : '⚠️'), h('span', {}, a[1]))); });
  var img = cur(), q = img ? matchClicks(img) : null, qs = $('#qcStats'); qs.innerHTML = '';
  if (!img || !img.clicks.length) qs.append(h('div', { class: 'tip', style: 'margin:0' }, 'Aucun clic pour l\'instant. Choisissez l\'outil 🖱️ Compter puis cliquez sur chaque objet.'));
  else if (!q) qs.append(h('div', { class: 'tip', style: 'margin:0' }, img.clicks.length + ' clics. Lancez une analyse de particules pour comparer.'));
  else qs.append(h('div', { class: 'stat' },
    h('div', { class: 'big' }, h('b', {}, q.f1.toFixed(2)), h('span', {}, 'F1 · ' + q.n + ' clics, ' + res.particles.rows.length + ' objets détectés')),
    h('div', {}, h('b', {}, q.prec.toFixed(2)), h('span', {}, 'précision (faux positifs : ' + q.fp + ')')),
    h('div', {}, h('b', {}, q.rec.toFixed(2)), h('span', {}, 'rappel (manqués : ' + q.fn + ')'))));
  $('#chkBlind').checked = state.blind;
  drawSweep();
}

/* ================= robustesse du seuil ================= */
function drawSweep() {
  var c = $('#sweepCanvas'), g = c.getContext('2d'), W = c.width, H = c.height; g.clearRect(0, 0, W, H);
  var sw = state.sweep; if (!sw) { $('#sweepTip').textContent = 'Pas encore testé. Ceci rejoue le pipeline avec 21 seuils autour du vôtre (moteur JS).'; return; }
  var mx = Math.max.apply(null, sw.counts), mn = Math.min.apply(null, sw.counts), pad = 14, xs = function (i) { return pad + i / (sw.counts.length - 1) * (W - 2 * pad); }, ys = function (v) { return H - pad - (mx > mn ? (v - mn) / (mx - mn) : 0.5) * (H - 2 * pad); };
  var c0 = sw.ts.indexOf(sw.base), i0 = sw.ts.findIndex(function (t) { return t >= sw.base - sw.span; }), i1 = sw.ts.length - 1 - sw.ts.slice().reverse().findIndex(function (t) { return t <= sw.base + sw.span; });
  g.fillStyle = 'rgba(52,211,153,.14)'; g.fillRect(xs(i0), 0, xs(i1) - xs(i0), H);
  g.strokeStyle = '#22d3ee'; g.lineWidth = 3; g.beginPath(); sw.counts.forEach(function (v, i) { if (i) g.lineTo(xs(i), ys(v)); else g.moveTo(xs(i), ys(v)); }); g.stroke();
  if (c0 >= 0) { g.fillStyle = '#ff2bd6'; g.beginPath(); g.arc(xs(c0), ys(sw.counts[c0]), 7, 0, 6.3); g.fill(); }
  g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--mute'); g.font = '18px ui-monospace,monospace'; g.fillText(mx, 4, 16); g.fillText(mn, 4, H - 4);
  var msg = sw.verdict === 'stable' ? '✅ Stable' : sw.verdict === 'sensible' ? '🟡 Sensible' : '❌ Fragile';
  $('#sweepTip').textContent = msg + ' : le comptage varie de ' + sw.var.toFixed(1) + ' % pour T ± ' + sw.span + ' (' + sw.counts[i0] + ' à ' + sw.counts[i1] + ' objets dans la zone verte). Seuil testé : ' + sw.base + '.';
}
async function runSweep() {
  var img = cur(); if (!img) { toast('Chargez une image'); return; }
  var ti = -1; P.steps.forEach(function (s, i) { if (s.op === 'threshold' && s.on !== false && ti < 0) ti = i; });
  if (ti < 0 || !P.steps.some(function (s) { return s.op === 'analyze' && s.on !== false; })) { toast('Il faut un seuillage et une analyse de particules'); return; }
  var st0 = P.steps[ti]; if (st0.method === 'adaptive') { toast('Le test porte sur un seuil global (pas le mode local)'); return; }
  var T = res && res.thr && res.thr.t !== null ? res.thr.t : null; if (T === null) { toast('Seuil introuvable'); return; }
  var btn = $('#bSweep'); btn.disabled = true; var ts = [], counts = [], span = 10, k;
  for (k = -40; k <= 40; k += 4) {
    var t = Math.max(0, Math.min(254, T + k)); ts.push(t);
    var steps = JSON.parse(JSON.stringify(P.steps)); steps[ti].method = 'manual'; steps[ti].value = t;
    var r = await runJS(img, { steps: steps }); counts.push(r.particles ? r.particles.rows.length : 0);
    btn.textContent = 'Test ' + (ts.length) + ' / 21'; await new Promise(function (rs) { setTimeout(rs, 0); });
  }
  var inside = counts.filter(function (v, i) { return ts[i] >= T - span && ts[i] <= T + span; }), med = inside.slice().sort(function (a, b) { return a - b; })[Math.floor(inside.length / 2)] || 1;
  var vr = (Math.max.apply(null, inside) - Math.min.apply(null, inside)) / med * 100;
  state.sweep = { ts: ts, counts: counts, base: T, span: span, var: vr, verdict: vr <= 10 ? 'stable' : vr <= 25 ? 'sensible' : 'fragile', imgName: img.name };
  btn.disabled = false; btn.textContent = 'Tester la robustesse'; X.missions.award('robust'); renderQC(); renderMethods();
}

/* ================= étapes du pipeline (UI) ================= */
function renderSteps() {
  var box = $('#steps'); box.innerHTML = '';
  P.steps.forEach(function (st, i) {
    var def = OPS[st.op], card = h('div', { class: 'step' + (st.on === false ? ' off' : ''), 'data-cat': def.cat });
    card.append(h('div', { class: 'sh' },
      h('input', { type: 'checkbox', checked: st.on !== false, title: 'Activer / désactiver cette étape', onchange: function () { st.on = this.checked; renderSteps(); schedule(); } }),
      h('span', { class: 'sn' }, (i + 1) + '. ' + TR(def.name)), h('span', { class: 'sp' }),
      h('button', { class: 'ghost', title: 'Monter', onclick: function () { if (i > 0) { P.steps.splice(i - 1, 0, P.steps.splice(i, 1)[0]); renderSteps(); schedule(); } } }, '▲'),
      h('button', { class: 'ghost', title: 'Descendre', onclick: function () { if (i < P.steps.length - 1) { P.steps.splice(i + 1, 0, P.steps.splice(i, 1)[0]); renderSteps(); schedule(); } } }, '▼'),
      h('button', { class: 'ghost', title: 'Supprimer', onclick: function () { P.steps.splice(i, 1); renderSteps(); schedule(); } }, '✕')));
    card.append(h('div', { class: 'note', id: 'note' + i }));
    var ctl = h('div', { class: 'ctl' });
    def.ui.forEach(function (u) {
      if (u.show && !u.show(st)) return;
      ctl.append(h('label', {}, u.l));
      if (u.t === 'sel') ctl.append(h('select', { style: 'min-width:0;max-width:100%;width:100%', onchange: function () { st[u.k] = this.value; if (u.rebuild) renderSteps(); schedule(); } }, u.o.map(function (o) { return h('option', { value: o[0], selected: st[u.k] === o[0] }, o[1]); })));
      else if (u.t === 'rng') {
        var val = h('span', { class: 'v' }, st[u.k] + (u.u || ''));
        ctl.append(h('div', { class: 'rg' }, h('input', { type: 'range', min: u.min, max: u.max, step: u.step, value: st[u.k], oninput: function () { st[u.k] = parseFloat(this.value); val.textContent = st[u.k] + (u.u || ''); schedule(); } }), val));
      } else if (u.t === 'num') ctl.append(h('input', { type: 'number', min: u.min, step: 1, value: st[u.k], oninput: function () { st[u.k] = Math.max(0, parseFloat(this.value) || 0); schedule(); } }));
      else if (u.t === 'chk') ctl.append(h('input', { type: 'checkbox', checked: !!st[u.k], onchange: function () { st[u.k] = this.checked; schedule(); } }));
    });
    if (def.custom) def.custom(st, card, i);
    if (def.ui.length) card.append(ctl);
    box.append(card);
  });
  if (!P.steps.length) box.append(h('div', { class: 'tip' }, 'Pipeline vide. Ajoutez des étapes ci-dessous ou chargez un modèle.'));
  renderNotes(); syncPreset();
}
/* le sélecteur de préréglage reflète toujours le pipeline affiché */
function presetOf() { var s = JSON.stringify(P.steps), k = null; Object.keys(PRESETS).forEach(function (q) { if (!k && JSON.stringify(PRESETS[q]()) === s) k = q; }); return k; }
function syncPreset() { var sel = $('#preset'), k = presetOf(); if (!sel) return; var o = sel.querySelector('option[value=custom]'); if (!o) { o = h('option', { value: 'custom' }, 'Pipeline personnalisé (modifié)'); o.hidden = true; sel.append(o); } sel.value = k && sel.querySelector('option[value="' + k + '"]') ? k : 'custom'; var b = $('#bPreset'); if (b) b.textContent = k ? 'Recharger' : 'Charger'; }
$('#addop').append.apply($('#addop'), Object.keys(OPS).map(function (k) { return h('option', { value: k }, OPS[k].name); }));
$('#bAdd').onclick = function () { P.steps.push(S($('#addop').value)); renderSteps(); schedule(); };
function loadPreset(k) { P.steps = PRESETS[k](); renderSteps(); schedule(); }
$('#bPreset').onclick = function () { var v = $('#preset').value; if (v === 'custom') { toast('Choisissez un modèle dans la liste'); return; } loadPreset(v); };
$('#preset').onchange = function () { if (this.value !== 'custom') loadPreset(this.value); };
$('#bPipeCopy').onclick = function () { X.copy(pipeJSON(), 'Pipeline JSON'); };
function importPipe() { X.textModal('Importer un pipeline (JSON)', '', function (t) { var o = sanitize(JSON.parse(t)); var go = function () { P.steps = o.steps; if (o.scale) P.scale = o.scale; renderSteps(); schedule(); toast('Pipeline importé ✓'); }; if (o.hasCode) X.modal({ title: '⚠️ Ce pipeline contient du code', body: h('p', {}, 'Il embarque du code (plugin JavaScript ou étape Python) qui sera exécuté localement. Ne continuez que si vous faites confiance à sa source.'), actions: [{ label: 'Importer et exécuter', primary: true, fn: go }, { label: 'Annuler' }] }); else go(); }, 'Importer'); }
$('#bPipeLoad').onclick = importPipe;
/* ================= lecteur de macros ImageJ (.ijm) : commandes courantes vers étapes LUMEN modifiables ================= */
var IJM = (function () {
  var CTRL = /\b(for|while|if|else|function|macro|do)\b/;
  function stripComments(t) { return t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:"'])\/\/.*$/gm, '$1'); }
  function splitTop(s, sep) {
    var out = [], cur = '', q = null, d = 0, i, c;
    for (i = 0; i < s.length; i++) {
      c = s[i];
      if (q) { cur += c; if (c === '\\') { cur += s[++i] || ''; } else if (c === q) q = null; continue; }
      if (c === '"' || c === "'") { q = c; cur += c; continue; }
      if (c === '(' || c === '[') d++; if (c === ')' || c === ']') d--;
      if (c === sep && d === 0) { out.push(cur); cur = ''; continue; }
      cur += c;
    }
    if (cur.trim()) out.push(cur); return out;
  }
  function lit(a) {
    a = a.trim(); var parts = splitTop(a, '+'), s = '', k, p, m;
    for (k = 0; k < parts.length; k++) {
      p = parts[k].trim();
      if ((m = /^"((?:[^"\\]|\\.)*)"$/.exec(p)) || (m = /^'((?:[^'\\]|\\.)*)'$/.exec(p))) s += m[1].replace(/\\(.)/g, '$1');
      else if (/^-?\d+(\.\d+)?$/.test(p)) s += p;
      else return null;
    }
    return s;
  }
  function opt(o, key) { var m = new RegExp('(?:^|\\s)' + key + '=(\\[[^\\]]*\\]|\\S+)', 'i').exec(o || ''); return m ? m[1].replace(/^\[|\]$/g, '') : null; }
  function flag(o, key) { return new RegExp('(?:^|\\s)' + key + '(?:\\s|$)', 'i').test(o || ''); }
  function num(v) { if (v === null || v === undefined) return null; if (/^infinity$/i.test(v)) return Infinity; var n = parseFloat(v); return isFinite(n) ? n : null; }
  function parse(text) {
    var steps = [], rep = [], scale = null, pend = null, ctrl = false, sawAnalyze = false, sawThr = false, iters = 1;
    var T = stripComments(String(text || ''));
    if (CTRL.test(T.replace(/"(?:[^"\\]|\\.)*"/g, '""'))) ctrl = true;
    var stm = splitTop(T.replace(/[{}]/g, ';'), ';');
    var note = function (cmd, st, msg) { rep.push({ cmd: cmd, status: st, note: msg || '' }); };
    var push = function (s) { steps.push(s); };
    var flushThr = function () { if (pend) { push(pend); pend = null; } };
    push(S('channel', { conv: 'ij' }));
    stm.forEach(function (raw) {
      var s = raw.replace(/\s+/g, ' ').trim(); if (!s) return;
      s = s.replace(/^(?:var\s+)?\w+\s*=\s*(?=\w+\s*\()/, '');
      var m = /^(\w+)\s*\((.*)\)$/.exec(s); if (!m) return;
      var fn = m[1], args = splitTop(m[2], ',').map(lit), a0 = args[0], a1 = args[1], dyn = args.some(function (x) { return x === null; });
      if (fn === 'run') {
        if (a0 === null || a0 === undefined) { note('run(...)', 'ignored', 'nom de commande calculé, non interprété'); return; }
        var c = a0, o = a1 || '', k, v;
        if (dyn && args.length > 1 && a1 === null) { note(c, 'ignored', 'options calculées (variables), non interprétées'); return; }
        switch (c) {
          case '8-bit': note(c, 'ok', 'conversion 8 bits ImageJ'); return;
          case 'Subtract Background...': v = num(opt(o, 'rolling')); if (v === null) { note(c, 'ignored', 'rayon absent'); return; }
            push(S('background', { method: 'ij', radius: v, bg: flag(o, 'light') ? 'light' : 'dark' }));
            note(c, flag(o, 'sliding') || flag(o, 'disable') || flag(o, 'create') ? 'approx' : 'ok', flag(o, 'sliding') || flag(o, 'disable') || flag(o, 'create') ? 'options sliding / disable / create non reproduites' : 'rolling ball ImageJ, rayon ' + v); return;
          case 'Gaussian Blur...': v = num(opt(o, 'sigma')); if (v === null) v = num(opt(o, 'radius')); if (v === null) { note(c, 'ignored', 'sigma absent'); return; }
            push(S('blur', { sigma: v, mode: 'ij' })); note(c, 'ok', 'Gaussian Blur ImageJ, sigma ' + v + ' px'); return;
          case 'Median...': case 'Mean...': v = num(opt(o, 'radius')); if (v === null) { note(c, 'ignored', 'rayon absent'); return; }
            push(S('filter', { kind: c === 'Median...' ? 'median' : 'mean', radius: v })); note(c, 'ok', 'filtre ImageJ, rayon ' + v + ' px'); return;
          case 'Unsharp Mask...': v = num(opt(o, 'radius')); k = num(opt(o, 'mask')); if (v === null) { note(c, 'ignored', 'rayon absent'); return; }
            push(S('filter', { kind: 'unsharp', radius: v, weight: k === null ? 0.6 : k })); note(c, 'ok', 'Unsharp Mask ImageJ'); return;
          case 'Invert': push(S('invert')); note(c, 'ok'); return;
          case 'Fill Holes': flushThr(); push(S('fill')); note(c, 'ok'); return;
          case 'Watershed': flushThr(); push(S('watershed', { mode: 'ij' })); note(c, 'ok', 'Watershed ImageJ'); return;
          case 'Erode': case 'Dilate': case 'Open': case 'Close-': case 'Close':
            flushThr(); k = { Erode: 'erode', Dilate: 'dilate', Open: 'open', 'Close-': 'close', Close: 'close' }[c];
            push(S('morph', { mode: k, n: Math.min(10, iters), impl: 'ij' })); note(c, 'ok', 'morphologie binaire ImageJ' + (iters > 1 ? ', ' + iters + ' itérations' : '')); return;
          case 'Options...': v = num(opt(o, 'iterations')); if (v !== null) iters = Math.max(1, Math.round(v)); k = num(opt(o, 'count'));
            note(c, k !== null && k !== 1 ? 'approx' : 'ok', k !== null && k !== 1 ? 'count=' + k + ' non reproduit (count=1 utilisé)' : 'itérations = ' + iters); return;
          case 'Set Scale...': var dist = num(opt(o, 'distance')), known = num(opt(o, 'known')), unit = opt(o, 'unit') || 'px';
            if (!(dist > 0) || !(known > 0)) { scale = null; note(c, 'ok', 'échelle retirée'); return; }
            scale = { ppu: dist / known, unit: /^(um|µm|micron)/i.test(unit) ? 'µm' : unit.slice(0, 4) }; note(c, 'ok', dist + ' px = ' + known + ' ' + scale.unit); return;
          case 'Convert to Mask': case 'Make Binary':
            if (!pend) { pend = S('threshold', { method: 'ij_Default', objects: 'bright' }); note(c, 'approx', 'aucun seuil défini avant : seuil ImageJ par défaut'); }
            else note(c, 'ok', 'masque binaire'); flushThr(); sawThr = true; return;
          case 'Auto Local Threshold': var meth = opt(o, 'method') || 'Mean';
            push(S('threshold', { method: 'adaptive', radius: num(opt(o, 'radius')) || 15, offset: Math.abs(num(opt(o, 'parameter_1')) || 0), objects: flag(o, 'white') ? 'bright' : 'dark' })); sawThr = true;
            note(c, 'approx', /^mean$/i.test(meth) ? 'seuil local LUMEN (équivalent Mean), à comparer' : 'méthode ' + meth + ' remplacée par un seuil local Mean'); return;
          case 'Analyze Particles...': flushThr(); sawAnalyze = true;
            var sz = opt(o, 'size') || '0-Infinity', ps = sz.split('-'), mn = num(ps[0]) || 0, mx = ps.length > 1 ? num(ps[1]) : null, cir = (opt(o, 'circularity') || '0-1').split('-');
            var px = flag(o, 'pixel'), f = (!px && scale) ? scale.ppu * scale.ppu : 1;
            push(S('analyze', { mode: 'ij', minArea: Math.round(mn * f), maxArea: (mx === null || mx === Infinity) ? 0 : Math.round(mx * f), minCirc: num(cir[0]) || 0, edges: flag(o, 'exclude') }));
            note(c, 'ok', 'Particules ImageJ' + (!px && scale ? ' (aires converties vers px²)' : '')); return;
          case 'Duplicate...': case 'Select None': case 'Select All': case 'Close All': case 'Collect Garbage': case 'Clear Results': case 'Set Measurements...': case 'Misc...': case 'Tile': case 'Select Bounding Box (guess background color)':
            note(c, 'ok', 'sans effet sur le pipeline'); return;
          case 'Enhance Contrast...': case 'Enhance Contrast': case 'Brightness/Contrast...': note(c, 'approx', 'affichage seulement, ignoré (n\'altère pas les pixels sans « normalize »)'); return;
          case 'Top Hat...': case 'Find Edges': case 'Variance...': case 'Minimum...': case 'Maximum...': case 'Despeckle': case 'Remove Outliers...': case 'Find Maxima...': case 'Skeletonize': case 'Outline': case 'Distance Map': case 'Ultimate Points': case 'Voronoi':
            note(c, 'ignored', 'commande non disponible dans LUMEN, étape non reproduite'); return;
          default: note(c, 'ignored', 'commande inconnue de LUMEN, étape non reproduite');
        }
        return;
      }
      if (fn === 'setAutoThreshold') {
        var spec = (a0 || 'Default').trim(), tk = spec.split(/\s+/), name = tk[0], dark = /\bdark\b/i.test(spec);
        var nm = IJT.METHODS.filter(function (x) { return x.toLowerCase() === name.toLowerCase(); })[0];
        if (!nm) { note('setAutoThreshold', 'ignored', 'méthode « ' + name + ' » inconnue, seuil Default utilisé'); nm = 'Default'; }
        else note('setAutoThreshold', 'ok', nm + (dark ? ' (objets clairs)' : ' (objets sombres)'));
        pend = S('threshold', { method: 'ij_' + nm, objects: dark ? 'bright' : 'dark' }); return;
      }
      if (fn === 'setThreshold') {
        var lo = num(a0), hi = num(a1); if (lo === null || hi === null) { note('setThreshold', 'ignored', 'bornes calculées'); return; }
        if (lo <= 0) pend = S('threshold', { method: 'manual', value: hi, objects: 'dark' }); else pend = S('threshold', { method: 'manual', value: lo - 1, objects: 'bright' });
        note('setThreshold', 'ok', lo + ' à ' + hi); return;
      }
      if (fn === 'roiManager' || fn === 'saveAs' || fn === 'exit') { note(fn, 'ok', 'sans effet sur le pipeline (sorties gérées par LUMEN)'); return; }
      if (fn === 'setMinAndMax') { note(fn, 'approx', 'affichage seulement, ignoré'); return; }
    });
    flushThr();
    if (ctrl) rep.push({ cmd: 'boucles / conditions', status: 'approx', note: 'for, if, while, function ne se traduisent pas en étapes : pour les exécuter telles quelles, utilisez « Exécuter comme script »' });
    if (!sawAnalyze) rep.push({ cmd: 'Analyze Particles...', status: 'approx', note: 'absent de la macro : ajoutez une étape d\'analyse' });
    var bad = rep.filter(function (r) { return r.status === 'ignored'; }).length, ap = rep.filter(function (r) { return r.status === 'approx'; }).length;
    return { steps: steps, scale: scale, report: rep, ignored: bad, approx: ap, exact: bad === 0 && ap === 0 };
  }
  return { parse: parse };
})();
function importIjm() {
  X.textModal('Importer une macro ImageJ (.ijm) en étapes modifiables', '', function (t) {
    var r = IJM.parse(t); if (r.steps.length < 2) throw new Error('Aucune commande ImageJ reconnue');
    P.steps = r.steps; if (r.scale) P.scale = r.scale; renderSteps(); schedule();
    var ico = { ok: '✅', approx: '🟡', ignored: '❌' };
    setTimeout(function () { X.modal({ title: r.exact ? '✅ Macro importée à l\'identique' : (r.ignored ? '⚠️ Macro importée avec des commandes ignorées' : '🟡 Macro importée, avec approximations'), body: h('div', {}, h('p', { class: 'tip' }, r.report.length + ' commandes lues, ' + r.ignored + ' ignorée(s), ' + r.approx + ' approximative(s).'), h('div', { class: 'tw' }, h('table', {}, h('tbody', {}, r.report.map(function (q) { return h('tr', {}, h('td', {}, ico[q.status]), h('td', { style: 'text-align:left' }, q.cmd), h('td', { style: 'text-align:left;white-space:normal' }, q.note)); }))))), actions: r.exact ? [{ label: 'OK', primary: true }] : [{ label: '📜 Exécuter comme script', primary: true, fn: function () { loadScript('macro.ijm', t); } }, { label: 'Garder les étapes' }] }); }, 60);
  }, 'Importer');
}


/* ================= historique annuler / rétablir ================= */
/* une seule pile pour tout : pipeline, mesures, clics, pinceau, régions, classes, échelle */
var HS = { u: [], r: [] }, lastSnap = null;
function snap() { return JSON.stringify({ steps: P.steps }); }
function hPush(e) { HS.u.push(e); if (HS.u.length > 80) HS.u.shift(); HS.r = []; updUndo(); setTimeout(tutoCheck, 0); }
function setPipe(s) { applying = true; lastSnap = s; P.steps = JSON.parse(s).steps; renderSteps(); schedule(); }
function commit() {
  if (applying) return; var s = snap(); if (lastSnap === null) { lastSnap = s; updUndo(); return; } if (s === lastSnap) return;
  var a = lastSnap; lastSnap = s; hPush({ label: 'pipeline', undo: function () { setPipe(a); }, redo: function () { setPipe(s); } });
}
function updUndo() { var u = !HS.u.length, r = !HS.r.length; $('#bUndo').disabled = u; $('#bRedo').disabled = r; $('#bUndo').style.opacity = u ? 0.35 : 1; $('#bRedo').style.opacity = r ? 0.35 : 1; $('#bUndo').title = TR('Annuler') + (u ? '' : ' : ' + TR(HS.u[HS.u.length - 1].label)) + ' (Ctrl+Z)'; $('#bRedo').title = TR('Rétablir') + (r ? '' : ' : ' + TR(HS.r[HS.r.length - 1].label)) + ' (Ctrl+Y)'; }
function goHist(d) { var from = d < 0 ? HS.u : HS.r, to = d < 0 ? HS.r : HS.u, e = from.pop(); if (!e) return; to.push(e); (d < 0 ? e.undo : e.redo)(); updUndo(); toast((d < 0 ? TR('Annulé') : TR('Rétabli')) + ' : ' + TR(e.label)); }
/* annotations d'une image : copie avant / après, pour annuler et rétablir */
function rle(a) { if (!a) return null; var o = [], i = 0, n = a.length; while (i < n) { var v = a[i], j = i + 1; while (j < n && a[j] === v) j++; o.push(v, j - i); i = j; } return { n: n, d: o }; }
function unrle(r) { if (!r) return null; var a = new Uint8Array(r.n), p = 0; for (var i = 0; i < r.d.length; i += 2) { if (r.d[i]) a.fill(r.d[i], p, p + r.d[i + 1]); p += r.d[i + 1]; } return a; }
function annSnap(img, key) { if (key === 'train') return rle(img.train && img.train.length === img.w * img.h ? img.train : null); if (key === 'regions') return JSON.stringify([img.regions || [], img.regInfo || []]); if (key === 'scale') return JSON.stringify(img.scale || null); return JSON.stringify(img[key] || []); }
function annSet(img, key, v) {
  var i = state.images.indexOf(img); if (i < 0) return;
  if (key === 'train') img.train = unrle(v); else if (key === 'regions') { var o = JSON.parse(v); img.regions = o[0]; img.regInfo = o[1]; } else if (key === 'scale') img.scale = JSON.parse(v); else img[key] = JSON.parse(v);
  if (i !== state.cur) { selectImage(i); return; }
  if (key === 'meas') { renderMeas(); draw(); } else if (key === 'clicks') { renderQC(); renderMethods(); draw(); } else if (key === 'train') { MLS.ovFor = null; MLS.prob = null; MLS.probFor = null; if (img.train) mlTrain(true); else { MLS.model = null; mlPanel(); } draw(); } else { schedule(); renderBatch(); mlPanel(); }
}
function annBegin(img, key) { return { img: img, key: key, b: annSnap(img, key) }; }
function annEnd(t, label) { if (!t) return; var a = annSnap(t.img, t.key), b = t.b; if (JSON.stringify(a) === JSON.stringify(b)) return; hPush({ label: label, undo: function () { annSet(t.img, t.key, b); }, redo: function () { annSet(t.img, t.key, a); } }); autosaveSoon(); }
function annot(img, key, label, fn) { var t = annBegin(img, key); fn(); annEnd(t, label); }
$('#bUndo').onclick = function () { goHist(-1); }; $('#bRedo').onclick = function () { goHist(1); };

/* ================= rafraîchissement ================= */
var tmr = null, runTok = 0;
function schedule() { clearTimeout(tmr); $('#busy').style.display = 'block'; tmr = setTimeout(function () { refresh(); }, E.mode === 'py' ? 150 : 30); }
async function refresh() {
  var tok = ++runTok, img = cur();
  if (!img) { res = null; dispCanvas = null; applying = false; renderAll(); $('#busy').style.display = 'none'; return; }
  $('#busy').style.display = 'block';
  var r; try { r = await execute(img, { steps: P.steps, cancel: function () { return tok !== runTok; } }, 'live'); } catch (ex) { if (tok !== runTok || (ex && ex.cancelled)) return; $('#busy').style.display = 'none'; applying = false; X.errorBox(ex, 'pipeline'); return; }
  if (tok !== runTok) return;
  res = r; if (state.sel && (!res.particles || state.sel > res.particles.rows.length)) state.sel = 0;
  LXT.afterRun(img, res); buildDisplay(); applying = false; commit(); renderAll(); $('#busy').style.display = 'none'; announce(); autosaveSoon(); tutoCheck();
  if (res.particles && res.particles.rows.length) X.missions.award('count');
  if (res.particles && res.info.some(function (x, i) { return x && /germes/.test(x.text) && P.steps[i] && P.steps[i].op === 'watershed'; })) X.missions.award('split');
}
function renderAll() { renderStats(); renderHist(); renderAreaHist(); renderTable(); renderRegions(); renderMethods(); renderNotes(); renderMeas(); renderQC(); draw(); }

/* ================= chargement des images ================= */
async function decodeBitmap(f) {
  var bmp = await createImageBitmap(f), c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  var g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0);
  return { w: c.width, h: c.height, rgba: g.getImageData(0, 0, c.width, c.height).data };
}
/*EXT*/
var IMG_UID = 0;
function addImage(name, w, ht, rgba, opt) {
  opt = opt || {};
  var sc = opt.scale || pendScale || null; pendScale = null;
  if (w * ht > 60e6) throw new Error('image trop grande pour être ouverte en entier (' + Math.round(w * ht / 1e6) + ' millions de pixels) : utilisez Fichier > Ouvrir une lame entière, ou réduisez-la');
  var data = new Uint8ClampedArray(rgba); for (var i = 3; i < data.length; i += 4) data[i] = 255;
  var c = document.createElement('canvas'); c.width = w; c.height = ht; c.getContext('2d').putImageData(new ImageData(data, w, ht), 0, 0);
  var sat = 0, n = w * ht;
  if (opt.raw && opt.bits === 32) { sat = 0; }
  else if (opt.raw) { var sv = opt.satv || opt.maxv; for (i = 0; i < n; i++) if (opt.raw[i] >= sv) sat++; }
  else { for (i = 0; i < n; i++) if (data[i * 4] === 255 || data[i * 4 + 1] === 255 || data[i * 4 + 2] === 255) sat++; }
  state.images.push({ name: name, w: w, h: ht, rgba: data, canvas: c, scale: sc, uid: ++IMG_UID, meas: [], clicks: [], raw: opt.raw || null, maxv: opt.maxv || 255, satv: opt.satv || 0, bits: opt.bits || 8, kint: opt.raw ? (opt.maxv - (opt.minv || 0)) / 255 : 1, minv: opt.minv || 0, stack: opt.stack || null, plane: opt.stack ? { z: 0, t: 0, c: 0, proj: 'none' } : null, jpeg: !!opt.jpeg, satFrac: sat / n });
  document.body.classList.remove('noimg'); $('#empty').style.display = 'none';
  imgSha(state.images[state.images.length - 1]);
  X.missions.award('open'); selectImage(state.images.length - 1);
}
function selectImage(i) {
  var prev = cur(); state.cur = i; state.sel = 0; var img = cur();
  renderImages(); renderStack(); refresh().then(function () { if (!prev || prev.w !== img.w || prev.h !== img.h) fit(); });
}
function renderImages() {
  var box = $('#imglist'); box.innerHTML = ''; $('#imgCount').textContent = state.images.length ? state.images.length : '';
  state.images.forEach(function (im, i) {
    var th = h('canvas', { width: 72, height: 72 }), g = th.getContext('2d'), s = Math.max(72 / im.w, 72 / im.h);
    g.drawImage(im.canvas, (72 - im.w * s) / 2, (72 - im.h * s) / 2, im.w * s, im.h * s);
    box.append(h('div', { class: 'im' + (i === state.cur ? ' cur' : ''), onclick: function () { selectImage(i); } }, th,
      h('div', { class: 'nm' }, dname(i), h('div', { class: 'mute mono', style: 'font-size:10.5px' }, im.w + '×' + im.h + ' · ' + im.bits + ' bits' + (im.jpeg ? ' · JPEG ⚠️' : ''))),
      h('button', { class: 'sm ghost', title: 'Retirer cette image', onclick: function (e) { e.stopPropagation(); state.images.splice(i, 1); if (i < state.cur) state.cur--; state.cur = Math.min(state.cur, state.images.length - 1); state.batch = null; renderBatch(); renderImages(); renderStack(); refresh(); autosaveSoon(); } }, '✕')));
  });
}

/* ================= images de démonstration ================= */
function makeDemo(seed0, nCells, nPairs) {
  var w = 960, ht = 700, seed = seed0, f = new Float32Array(w * ht), i, k;
  var rnd = function () { seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (var y = 0; y < ht; y++) for (var x = 0; x < w; x++) f[y * w + x] = 16 + 34 * (x / w) + 16 * (y / ht);
  function cell(px, py, r, pk) {
    var R = Math.ceil(r + 9), x0 = Math.max(0, Math.floor(px - R)), x1 = Math.min(w - 1, Math.ceil(px + R)), y0 = Math.max(0, Math.floor(py - R)), y1 = Math.min(ht - 1, Math.ceil(py + R));
    for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) { var d = Math.hypot(xx - px, yy - py); f[yy * w + xx] += pk / (1 + Math.exp((d - r) / 1.3)); }
  }
  for (k = 0; k < nCells; k++) cell(30 + rnd() * (w - 60), 30 + rnd() * (ht - 60), 8 + rnd() * 7, 105 + rnd() * 110);
  for (k = 0; k < nPairs; k++) { var r = 9 + rnd() * 5, px = 70 + rnd() * (w - 140), py = 70 + rnd() * (ht - 140), a = rnd() * 6.28, dd = r * 1.55; cell(px, py, r, 150 + rnd() * 70); cell(px + Math.cos(a) * dd, py + Math.sin(a) * dd, r * (0.85 + rnd() * 0.3), 150 + rnd() * 70); }
  for (k = 0; k < 4; k++) cell(rnd() < 0.5 ? 2 : w - 2, 40 + rnd() * (ht - 80), 12, 150);
  for (k = 0; k < 28; k++) cell(rnd() * w, rnd() * ht, 1 + rnd() * 1.4, 60 + rnd() * 80);
  var rgba = new Uint8ClampedArray(w * ht * 4);
  for (i = 0; i < w * ht; i++) { var v = f[i] + (rnd() + rnd() + rnd() - 1.5) * 13; rgba[i * 4] = v * 0.12; rgba[i * 4 + 1] = v; rgba[i * 4 + 2] = v * 0.28; rgba[i * 4 + 3] = 255; }
  return { w: w, h: ht, rgba: rgba };
}
function loadDemo() {
  var d = makeDemo(20260815, 58, 14); pendScale = { ppu: 2, unit: 'µm' }; P.steps = PRESETS.nuclei(); renderSteps();
  addImage('demo_noyaux.png', d.w, d.h, d.rgba); toast('Image de démo : 1 px = 0,5 µm');
}
function loadRealDemo() {
  var bin = Uint8Array.from(atob(REAL16), function (c) { return c.charCodeAt(0); });
  pendScale = { ppu: 1.55, unit: 'µm' }; P.steps = PRESETS.nuclei(); renderSteps();
  return addFiles([new File([bin], 'reel_noyaux_DAPI_16bits.tif', { type: 'image/tiff' })]).then(function () { toast('Image réelle 16 bits (cœur de souris, DAPI, 20x). Intensités en unités d\'origine'); });
}
function loadSet() {
  P.steps = PRESETS.nuclei(); renderSteps();
  [['controle_1.png', 11, 40, 8], ['controle_2.png', 12, 44, 9], ['traite_1.png', 13, 70, 14], ['traite_2.png', 14, 76, 12]].forEach(function (s) { var d = makeDemo(s[1] * 7919, s[2], s[3]); addImage(s[0], d.w, d.h, d.rgba, { scale: { ppu: 2, unit: 'µm' } }); });
  selectImage(0); toast('4 images d\'exemple chargées (2 contrôles, 2 traités) : lancez le lot');
}

/* ================= lot ================= */
async function runBatch() {
  if (!state.images.length) { toast('Chargez d\'abord des images'); return; }
  if (!P.steps.some(function (s) { return s.op === 'analyze' && s.on !== false; })) { toast('Ajoutez une étape d\'analyse de particules'); return; }
  var out = [], tip = $('#batchTip');
  for (var i = 0; i < state.images.length; i++) {
    tip.textContent = 'Analyse ' + (i + 1) + ' / ' + state.images.length + ' : ' + dname(i);
    await new Promise(function (r) { setTimeout(r, 15); });
    var im = state.images[i], r = await execute(im, P);
    out.push({ name: dname(i), w: im.w, h: im.h, kint: im.kint, minv: im.minv, scale: im.scale || null, rows: r.particles ? r.particles.rows : [], summary: r.particles ? r.particles.summary : null });
  }
  setTimeout(tutoCheck, 0); state.batch = out; tip.textContent = out.length + ' images analysées avec le pipeline #' + pipeId() + '.' + (out.some(function (it) { return scaleKey(it.scale) !== scaleKey(out[0].scale); }) ? ' ⚠️ Les images n\'ont pas toutes la même échelle : chaque ligne garde la sienne.' : ''); renderBatch(); renderQC();
  toast('Lot terminé ✓'); if (out.length >= 2) X.missions.award('batch'); showTab('res');
}
$('#bBatch').onclick = runBatch;
function renderBatch() {
  var card = $('#batchCard'), b = state.batch; if (!b) { card.style.display = 'none'; return; }
  card.style.display = 'block'; var head = $('#btbl thead'), body = $('#btbl tbody'), mixed = b.some(function (it) { return scaleKey(itScale(it)) !== scaleKey(itScale(b[0])); });
  head.innerHTML = ''; body.innerHTML = '';
  head.append(h('tr', {}, ['Image', 'N', mixed ? 'Aire moy.' : 'Aire moy. (' + unit(itScale(b[0])) + '²)', 'Surface %'].map(function (t) { return h('th', {}, t); })));
  b.forEach(function (it) { var s = it.summary, sc = itScale(it), k = sc ? 1 / sc.ppu : 1; body.append(h('tr', {}, h('td', {}, it.name), h('td', {}, s ? s.count : '-'), h('td', {}, s ? fmt(s.mean * k * k, 2) + (mixed ? ' ' + unit(sc) + '²' : '') : '-'), h('td', {}, s ? fmt(s.fraction, 1) : '-'))); });
}
$('#bBatchTsv').onclick = function () { if (state.batch) X.copy(toTable(state.batch, '\t'), 'Résultats du lot'); };

/* ================= rapport reproductible ================= */
function reportMD() {
  var L = [], img = cur(), q = img ? matchClicks(img) : null, items = checklist(), sc = items.filter(function (i) { return i.st === 'ok'; }).length;
  L.push('# Rapport d\'analyse LUMEN', '', 'Généré avec LUMEN v' + C.VERSION + ' (Faraday Lab) le ' + new Date().toISOString().slice(0, 10) + '. ' + engineName('fr') + '.', '');
  L.push('## Images', '');
  state.images.forEach(function (im, i) { L.push('- ' + dname(i) + ' : ' + im.w + '×' + im.h + ' px, ' + im.bits + ' bits' + (im.jpeg ? ', JPEG (perte)' : '') + ', pixels au maximum : ' + (im.satFrac * 100).toFixed(2) + ' %'); });
  L.push('', '## Pipeline n° ' + pipeId(), '', '```json', pipeJSON(), '```', '');
  L.push('## Méthodes', '', methodsText('fr'), '', methodsText('en'), '');
  if (state.batch) { L.push('## Résultats du lot', '', '| Image | N | Aire moy. (' + unit() + '²) | Surface % |', '|---|---|---|---|'); var k = P.scale ? 1 / P.scale.ppu : 1; state.batch.forEach(function (it) { var s = it.summary; L.push('| ' + it.name + ' | ' + (s ? s.count : '-') + ' | ' + (s ? (s.mean * k * k).toFixed(2) : '-') + ' | ' + (s ? s.fraction.toFixed(1) : '-') + ' |'); }); L.push(''); }
  else if (res && res.particles) { var s = res.particles.summary; L.push('## Résultats (image courante : ' + dname(state.cur) + ')', '', '- Objets : ' + s.count, '- Aire moyenne : ' + (s.mean * Math.pow(P.scale ? 1 / P.scale.ppu : 1, 2)).toFixed(2) + ' ' + unit() + '²', '- Fraction de surface : ' + s.fraction.toFixed(1) + ' %', ''); }
  L.push('## Contrôles qualité', '');
  alerts().forEach(function (a) { L.push('- ' + (a[0] === 'ok' ? '[ok] ' : '[attention] ') + a[1]); });
  if (q && q.n >= 1) L.push('- Comptage manuel : ' + q.n + ' clics, précision ' + q.prec.toFixed(2) + ', rappel ' + q.rec.toFixed(2) + ', F1 ' + q.f1.toFixed(2));
  if (state.sweep) L.push('- Robustesse du seuil : ' + state.sweep.verdict + ' (variation ' + state.sweep.var.toFixed(1) + ' % pour T ± ' + state.sweep.span + ')');
  var pv = prov(img); L.push('', '## Traçabilité', '', '- LUMEN ' + pv.version + ', pipeline n° ' + pv.pipeline_id + ', ' + engineName('fr'), '- Date : ' + pv.date); if (img) L.push('- Image : ' + dname(state.cur) + ', ' + img.w + '×' + img.h + ' px, ' + img.bits + ' bits' + (img.sha ? ', empreinte SHA-256 des pixels ' + img.sha : ''), '- Échelle : ' + (img.scale ? (+img.scale.ppu.toPrecision(9)) + ' px/' + img.scale.unit : 'aucune (pixels)'));
  L.push('', '## Score de rigueur : ' + sc + '/10', ''); items.forEach(function (i) { L.push('- [' + (i.st === 'ok' ? 'x' : ' ') + '] ' + i.t); });
  if (X.lang === 'en') L = L.map(function (x) { var m = /^(\s*(?:#+ |- (?:\[[ x]\] |\[ok\] |\[attention\] )?)?)([\s\S]*)$/.exec(x); return m[1].replace('[attention]', '[warning]') + TR(m[2]); });
  L.push('', TR('Les 10 points s\'appuient sur les recommandations de la littérature (intégrité des images, calibration, reproductibilité des pipelines, validation et analyse en aveugle). Le fichier JSON du pipeline permet de rejouer cette analyse à l\'identique.'));
  return L.join('\n');
}

/* ================= comparatifs ================= */
var Y = '✅', N = '❌', M = '🟡';
var CMP = {
  cols: ['Fiji / ImageJ', 'ImageJ.JS', 'CellProfiler', 'QuPath', 'napari', 'ilastik', 'LUMEN'],
  rows: [
    ['g', 'Accès et confort'],
    ['Sans installation (dans le navigateur)', [N, Y, N, N, N, N, Y]],
    ['Données 100 % locales', [Y, Y, Y, Y, Y, Y, Y]],
    ['Tutoriels écrits intégrés, avec image d\'exemple, et missions', [N, N, M, M, M, M, Y]],
    ['Interface en français et en anglais', [N, N, N, N, M, N, Y]],
    ['Mode TP pour l\'enseignement (consigne, parcours guidé, compte rendu)', [N, N, N, N, N, N, Y]],
    ['Enregistrement automatique de la session et reprise', [N, N, M, M, N, M, Y]],
    ['Annuler / rétablir sur tous les outils (pinceau, régions, classes, mesures)', [M, M, N, M, M, M, Y]],
    ['Menus modernes, thème clair / sombre', [N, N, M, M, Y, M, Y]],
    ['g', 'Reproductibilité'],
    ['Pipeline sans code', [M, M, Y, M, N, Y, Y]],
    ['Pipeline partageable en un fichier', [M, M, Y, M, N, Y, Y]],
    ['Texte « Méthodes » généré automatiquement', [N, N, N, N, N, N, Y]],
    ['Rapport reproductible en un clic', [N, N, M, N, N, N, Y]],
    ['Projet multi-images dans un seul fichier', [N, N, Y, Y, N, Y, Y]],
    ['Traçabilité dans chaque export (version, paramètres, empreinte de l\'image)', [N, N, M, M, N, M, Y]],
    ['g', 'Rigueur scientifique'],
    ['Alertes saturation / JPEG / échelle', [N, N, N, N, N, N, Y]],
    ['Validation contre un comptage manuel (F1)', [N, N, N, N, N, N, Y]],
    ['Test de robustesse du seuil', [N, N, N, N, N, N, Y]],
    ['Mode aveugle', [N, N, N, N, N, N, Y]],
    ['Score de rigueur (10 bonnes pratiques)', [N, N, N, N, N, N, Y]],
    ['g', 'Puissance de calcul'],
    ['Python scientifique dans le navigateur', [N, N, N, N, N, N, Y]],
    ['Traitement par lot', [Y, M, Y, Y, M, Y, Y]],
    ['Images 16 bits natives (plage et unités d\'origine)', [Y, Y, Y, Y, Y, Y, Y]],
    ['Images 32 bits en virgule flottante', [Y, Y, Y, Y, Y, Y, Y]],
    ['Algorithmes ImageJ de référence, résultats identiques (17 seuils, rolling ball, watershed, Analyze Particles)', [Y, Y, N, M, N, N, Y]],
    ['Classification de pixels par apprentissage interactif (pinceau)', [M, N, M, Y, M, Y, Y]],
    ['Classification d\'objets interactive, régions, séparation des colorants (IHC)', [M, N, M, Y, N, M, Y]],
    ['Régions nommées, classées et hiérarchiques, mesures par région', [M, M, N, Y, M, N, Y]],
    ['Macros ImageJ (IJM) et scripts Groovy / Jython pilotés par IJ.run', [Y, Y, N, M, N, N, Y]],
    ['Déconvolution (Richardson-Lucy 2D et 3D)', [M, M, N, N, M, N, Y]],
    ['Analyse FRAP intégrée (courbe, fraction mobile, t½)', [M, M, N, N, N, N, Y]],
    ['Validé sur de vraies images de microscopie', [Y, M, Y, Y, Y, Y, Y]],
    ['g', 'Formats et échelle'],
    ['Zeiss CZI, Leica LIF, Nikon ND2 natifs', [Y, M, Y, Y, M, M, Y]],
    ['OME-Zarr v2 et v3 (Blosc, zstd, sharding)', [M, M, M, Y, Y, M, Y]],
    ['Lames entières (SVS, TIFF pyramidal, OME-Zarr)', [M, N, N, Y, M, N, Y]],
    ['MRC, DM3/DM4, DeltaVision, DICOM, NIfTI, FITS, NRRD, STK, SPE, NPY, import brut', [Y, M, M, M, M, M, Y]],
    ['DICOM compressé, MetaImage, MGH, VTK (LUMEN : module ITK-Wasm chargé à la demande)', [Y, M, N, M, M, M, Y]],
    ['Plus de 150 formats (Bio-Formats complet)', [Y, M, Y, Y, M, M, N]],
    ['g', 'Écosystème'],
    ['Écosystème de plugins', [Y, M, M, Y, Y, M, M]],
    ['StarDist intégré (noyaux, modèles pré-entraînés)', [M, N, M, M, M, N, Y]],
    ['Cellpose (LUMEN : moteur intégré, modèle à fournir)', [M, N, M, M, M, N, M]],
    ['Aller-retour QuPath (import et export GeoJSON avec classes)', [M, N, N, Y, M, N, Y]],
    ['Export OME-TIFF (image et étiquettes, taille physique des pixels)', [Y, M, M, Y, M, M, Y]],
    ['Vos propres modèles (ONNX)', [M, N, M, M, Y, N, Y]],
    ['Piles Z/T/C, objets 3D séparés, suivi temporel', [Y, M, Y, N, Y, Y, Y]],
    ['Rendu 3D volumétrique', [Y, M, N, N, Y, M, Y]],
    ['Lignages cellulaires (divisions)', [Y, M, M, N, Y, M, M]]
  ]
};
function cmpTable() {
  var t = h('table', { class: 'cmp' }), hr = h('tr', {}, h('th', {}, 'Fonction'));
  CMP.cols.forEach(function (c, i) { hr.append(h('th', { class: i === 6 ? 'me' : '' }, c)); });
  t.append(h('thead', {}, hr)); var tb = h('tbody', {});
  CMP.rows.forEach(function (r) {
    if (r[0] === 'g') { tb.append(h('tr', { class: 'g' }, h('td', { colSpan: 8 }, r[1]))); return; }
    var tr = h('tr', {}, h('td', {}, r[0]));
    r[1].forEach(function (v, i) { tr.append(h('td', { class: i === 6 ? 'me' : '' }, h('span', { class: v === Y ? 'y' : v === N ? 'n' : 'p' }, v))); });
    tb.append(tr);
  });
  t.append(tb);
  var wrap = h('div', {}, t, h('div', { class: 'tip', style: 'margin-top:10px' }, '✅ oui · 🟡 partiel ou via extension · ❌ non. Évaluation établie à partir de la documentation publique de chaque outil. Pour LUMEN : CZI (non compressé et zstd ; JPEG-XR via conversion), LIF, ND2 v3 et lames JPEG/LZW/deflate/zstd sont lus nativement et vérifiés contre les lecteurs de référence (aicspylibczi, readlif, nd2, OpenSlide). Les exports ROI et GeoJSON redonnent les mêmes aires et intensités 16 bits dans ImageJ et QuPath réels. StarDist (modèles officiels 2D_versatile_fluo et 2D_versatile_he) donne les mêmes objets que la bibliothèque Python de référence ; le suivi temporel donne les mêmes liens que LapTrack sur un time-lapse HeLa réel. Pour les autres outils, 🟡 = via un plugin ou une extension à installer. Cellpose : le réseau (ONNX) et la reconstruction des cellules tournent dans LUMEN, avec les mêmes masques que le code Cellpose d\'origine à flux identiques ; les poids pré-entraînés, sous licence non commerciale, ne sont pas fournis. 3D : rendu volumétrique par lancer de rayons (WebGL2) ; divisions détectées par une règle simple, sans arbre de lignage complet.'));
  return wrap;
}
function showCompare() { X.modal({ title: 'LUMEN face à l\'existant', body: cmpTable(), wide: true, actions: [{ label: 'Fermer', primary: true }] }); }

/* ================= moteur ================= */
function setEngine(m) {
  E.mode = m; var b = $('#engBadge');
  b.textContent = m === 'py' ? '🐍 Python · scikit-image' : '⚡ Moteur JS'; b.style.borderColor = m === 'py' ? 'var(--ok)' : '';
}
async function useEngine(m) {
  if (m === 'js') { setEngine('js'); toast('Moteur JavaScript actif'); schedule(); return; }
  try { await E.load(); setEngine('py'); X.missions.award('python'); toast('Moteur Python actif · ' + E.versions); schedule(); }
  catch (e) { setEngine('js'); toast(e.message === 'annulé' ? 'Chargement annulé, moteur JS conservé' : 'Python indisponible : ' + e.message + '. Moteur JS conservé.'); }
}
function engineModal() {
  var body = h('div', {},
    h('p', {}, 'LUMEN embarque deux moteurs de calcul. Même pipeline, mêmes paramètres.'),
    h('div', { class: 'alert ok' }, h('span', {}, '⚡'), h('span', {}, h('b', {}, 'JavaScript (défaut) : '), 'instantané, aucun téléchargement. Algorithmes écrits pour LUMEN.')),
    h('div', { class: 'alert ok' }, h('span', {}, '🐍'), h('span', {}, h('b', {}, 'Python (scikit-image, SciPy, NumPy) : '), 'les bibliothèques de référence des labos, compilées en WebAssembly. Environ 8 secondes au premier chargement (quelques dizaines de Mo, ensuite en cache), puis tout tourne localement. Ajoute solidité, excentricité et diamètre de Feret.')),
    h('p', { class: 'tip' }, 'Astuce : analysez avec les deux moteurs. Un résultat identique est un excellent argument de robustesse.'));
  X.modal({ title: 'Moteur de calcul', body: body, actions: [{ label: '🐍 Charger Python', primary: true, fn: function () { useEngine('py'); } }, { label: '⚡ Utiliser JS', fn: function () { useEngine('js'); } }, { label: 'Fermer' }] });
}
$('#engBadge').onclick = engineModal;

/* ================= onglets, interactions ================= */
function showTab(t) { setTimeout(tutoCheck, 0); $$('#tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); }); $$('.pane').forEach(function (p) { p.classList.toggle('on', p.id === 'tab-' + t); }); }
$$('#tabs button').forEach(function (b) { b.onclick = function () { showTab(b.getAttribute('data-tab')); }; });
function openFiles() { var inp = $('#file'); if (!inp) { inp = h('input', { type: 'file', id: 'file', multiple: true, accept: 'image/*,.tif,.tiff,.czi,.lif,.nd2,.svs,.ndpi,.scn,.qptiff,.onnx,.js,.geojson,.stk,.mrc,.mrcs,.rec,.map,.dv,.nrrd,.fits,.fit,.nii,.gz,.dm3,.dm4,.dcm,.spe,.npy,.pgm,.ppm,.ijm,.groovy,.py,.mha,.mgh,.mgz,.vtk,.lumen,.json', style: 'display:none', onchange: function () { var fl = Array.prototype.slice.call(this.files); this.value = ''; addFiles(fl); } }); document.body.append(inp); } inp.click(); }
$('#drop').onclick = openFiles; $('#heroDrop').onclick = openFiles; $('#heroDrop').onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') openFiles(); }; $('#bHeroOpen').onclick = openFiles; $('#bHero3D').onclick = function () { loadDemo3D(); }; $('#b3D').onclick = function () { view3D(); }; $('#bHeroDemo').onclick = loadDemo; $('#bHeroCmp').onclick = showCompare;
['dragover', 'dragenter'].forEach(function (ev) { window.addEventListener(ev, function (e) { e.preventDefault(); $('#drop').classList.add('over'); document.body.classList.add('dragging'); }); });
['dragleave', 'drop'].forEach(function (ev) { window.addEventListener(ev, function (e) { e.preventDefault(); $('#drop').classList.remove('over'); document.body.classList.remove('dragging'); if (ev === 'drop' && e.dataTransfer && e.dataTransfer.files.length) addFiles(Array.prototype.slice.call(e.dataTransfer.files)); }); });
function copyParticles(sep, ttl) { var img = cur(); if (res && res.particles) X.copy(toTable([{ name: dname(state.cur), rows: res.particles.rows, kint: img.kint, minv: img.minv }], sep), ttl); else toast('Aucune particule à copier'); }
$('#bTsv').onclick = function () { copyParticles('\t', 'Particules (TSV)'); }; $('#bCsv').onclick = function () { copyParticles(',', 'Particules (CSV)'); };
function copyMethods() { state.methodsDone = true; X.copy(methodsText(state.lang), 'Méthodes'); X.missions.award('methods'); renderQC(); }
$('#bMethCopy').onclick = copyMethods;
$$('#langseg button').forEach(function (b) { b.onclick = function () { state.lang = b.getAttribute('data-lang'); $$('#langseg button').forEach(function (x) { x.classList.toggle('on', x === b); }); renderMethods(); }; });
$('#bReport').onclick = function () { state.methodsDone = true; var md = reportMD(); renderQC(); X.modal({ title: 'Rapport reproductible', body: (function () { var ta = h('textarea', { spellcheck: false }); ta.value = md; return ta; })(), wide: true, actions: [{ label: 'Copier', primary: true, fn: function () { X.copy(md, 'Rapport'); return false; } }, { label: 'Fermer' }] }); X.missions.award('methods'); };
$('#bMeasClear').onclick = function () { var img = cur(); if (img) { annot(img, 'meas', 'mesures effacées', function () { img.meas = []; }); renderMeas(); draw(); } };
$('#bMeasCopy').onclick = function () {
  var img = cur(); if (!img || !img.meas.length) { toast('Aucune mesure'); return; }
  var rows = ['Image\tMesure\tLongueur (' + unit() + ')\tAngle (°)'];
  img.meas.forEach(function (m, i) { var len = Math.hypot(m.x2 - m.x1, m.y2 - m.y1) / (P.scale ? P.scale.ppu : 1), ang = -Math.atan2(m.y2 - m.y1, m.x2 - m.x1) * 180 / Math.PI; if (ang < 0) ang += 180; rows.push(dname(state.cur) + '\tL' + (i + 1) + '\t' + len.toFixed(4) + '\t' + ang.toFixed(2)); });
  X.copy(rows.join('\n'), 'Mesures');
};
var TOOL_HINT = {
  pan: ['✋ Main', 'glissez pour déplacer l\'image, molette pour zoomer. C\'est l\'outil par défaut.'],
  measure: ['📏 Mesurer', 'tracez un trait sur l\'image : sa longueur s\'affiche (en µm si l\'échelle est connue) et s\'ajoute à la liste des mesures.'],
  calib: ['🎯 Calibrer', 'tracez un trait sur une longueur connue (la barre d\'échelle de votre image, par exemple), puis tapez sa vraie valeur : toutes les mesures passent de pixels en µm.'],
  train: ['🖌️ Entraîner', 'peignez quelques traits par classe (fond, objet) : LUMEN apprend à reconnaître le reste de l\'image, comme ilastik ou le classifieur de pixels de QuPath.'],
  class: ['🏷️ Classer', 'cliquez quelques objets détectés en leur donnant une classe (positif, négatif) : LUMEN classe tous les autres et donne les pourcentages.'],
  region: ['🔲 Région', 'entourez une zone à main levée : seuls les objets à l\'intérieur sont comptés, avec la densité par mm² si l\'échelle est connue.'],
  count: ['🖱️ Compter', 'cliquez sur chaque objet que VOUS voyez (Maj + clic pour retirer). LUMEN compare votre comptage au sien et affiche sa fiabilité (onglet Qualité).']
};
function toolHint() { var e = $('#toolHint'), t = TOOL_HINT[state.tool] || TOOL_HINT.pan; if (e) { e.innerHTML = ''; e.append(h('b', {}, TR(t[0]) + L2(' : ', ': ')), t[1]); } }
function welcome(force) {
  if (!force && (X.store.get('welcomed', false) || navigator.webdriver)) return;
  X.store.set('welcomed', true);
  var card = function (ti, tx) { return h('div', {}, h('b', {}, ti), h('span', {}, tx)); };
  X.modal({ title: '👋 Bienvenue dans LUMEN', wide: true, body: h('div', {},
    h('p', {}, 'LUMEN compte et mesure les objets de vos images de microscopie (cellules, noyaux, particules), sans rien installer et sans envoyer vos images. Trois gestes suffisent :'),
    h('div', { class: 'wel' }, card('1. Ouvrez une image', 'Glissez-la sur la page. TIFF, CZI, LIF, ND2, lames, PNG, JPG.'), card('2. Choisissez un pipeline', 'À gauche : une recette toute prête (noyaux, StarDist…). Chaque réglage se voit en direct sur l\'image.'), card('3. Lisez les résultats', 'À droite : comptage, tailles, intensités, texte « Méthodes » et rapport prêts à copier.')),
    h('p', { style: 'margin-top:12px' }, h('b', {}, 'Les quatre outils au-dessus de l\'image')),
    h('div', { class: 'wel' }, card(TOOL_HINT.pan[0], 'Se déplacer et zoomer dans l\'image.'), card(TOOL_HINT.measure[0], 'Tracer un trait pour mesurer une distance.'), card(TOOL_HINT.calib[0], 'Dire à LUMEN combien de µm vaut un pixel, à partir d\'une longueur connue.'), card(TOOL_HINT.count[0], 'Compter vous-même à la main pour vérifier que la machine compte juste.')),
    h('p', { class: 'tip' }, 'Pour apprendre pas à pas : Aide > Tutoriels (dix cas d\'usage, chacun avec son image d\'exemple). Ce rappel reste disponible dans Aide > Bienvenue. Votre session est enregistrée automatiquement dans ce navigateur.')),
    actions: [{ label: '✨ Visite guidée (2 min)', primary: true, fn: function () { setTimeout(startTour, 50); } }, { label: '📚 Tutoriels', fn: function () { setTimeout(tutoList, 50); } }, { label: '🔬 Essayer sur une image réelle', fn: function () { loadRealDemo(); } }, { label: 'Commencer' }] });
}
function setTool(t) { state.tool = t; setTimeout(toolHint, 0); setTimeout(tutoCheck, 0); $$('#tools button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tool') === t); }); cv.style.cursor = t === 'pan' ? 'grab' : 'crosshair'; if (t !== 'calib') hideCalib(); LXT.tool(); draw(); }
function setView(v) { if (['orig', 'proc', 'mask', 'overlay'].indexOf(v) < 0) v = 'overlay'; setTimeout(tutoCheck, 0); state.view = v; $$('#views button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-view') === v); }); if (cur() && res) { buildDisplay(); draw(); } }
$$('#tools button').forEach(function (b) { b.onclick = function () { setTool(b.getAttribute('data-tool')); }; });
$$('#views button').forEach(function (b) { b.onclick = function () { setView(b.getAttribute('data-view')); }; });
$('#bFit').onclick = fit;
function zoom100() { var img = cur(); if (!img) return; var W = cv.clientWidth, H = cv.clientHeight; V.s = 1; V.fit = false; V.ox = (W - img.w) / 2; V.oy = (H - img.h) / 2; draw(); }
$('#bZ1').onclick = zoom100;
function showCalib() { $('#calPx').textContent = Math.hypot(state.calLine.x2 - state.calLine.x1, state.calLine.y2 - state.calLine.y1).toFixed(1); $('#calib').style.display = 'flex'; $('#calVal').focus(); }
function hideCalib() { $('#calib').style.display = 'none'; state.calLine = null; draw(); }
$('#calX').onclick = hideCalib;
$('#calOk').onclick = function () {
  var d = parseFloat($('#calVal').value), L = state.calLine; if (!L || !(d > 0)) { toast('Entrez une distance réelle > 0'); return; }
  var sc = { ppu: Math.hypot(L.x2 - L.x1, L.y2 - L.y1) / d, unit: $('#calUnit').value }, all = $('#calAll') && $('#calAll').checked, img = cur();
  annot(img, 'scale', 'échelle', function () { img.scale = sc; }); if (all) state.images.forEach(function (im) { if (im !== img) im.scale = { ppu: sc.ppu, unit: sc.unit }; });
  hideCalib(); toast(all && state.images.length > 1 ? 'Échelle appliquée aux ' + state.images.length + ' images ✓' : 'Échelle appliquée à cette image ✓'); X.missions.award('calib'); schedule(); renderBatch();
};
$('#calClear').onclick = function () { var img = cur(); if (img) annot(img, 'scale', 'échelle retirée', function () { img.scale = null; }); hideCalib(); schedule(); renderBatch(); };
$('#bSweep').onclick = runSweep;
$('#chkBlind').onchange = function () { state.blind = this.checked; if (state.blind) X.missions.award('blind'); renderImages(); renderAll(); toast(state.blind ? 'Mode aveugle : noms masqués (S01, S02…)' : 'Noms rétablis'); };
$('#bQcToggle').onclick = function () { state.errors = !state.errors; this.classList.toggle('on', state.errors); this.textContent = state.errors ? 'Masquer les erreurs' : 'Afficher les erreurs'; draw(); };
$('#bQcClear').onclick = function () { var img = cur(); if (img) { annot(img, 'clicks', 'clics effacés', function () { img.clicks = []; }); renderQC(); draw(); } };
$('#bBP').onclick = function () {
  var items = checklist(), box = h('div', {}, h('p', {}, 'Les dix points ci-dessous sont recoupés dans la littérature sur la rigueur de l\'analyse d\'images en microscopie.'));
  items.forEach(function (it, i) { box.append(h('div', { class: 'alert ' + (it.st === 'ok' ? 'ok' : it.st === 'bad' ? 'bad' : 'warn') }, h('span', {}, it.st === 'ok' ? '✅' : it.st === 'bad' ? '⛔' : '⬜'), h('span', {}, h('b', {}, (i + 1) + '. ' + TR(it.t) + L2(' : ', ': ')), it.why))); });
  box.append(h('div', { class: 'tip' }, 'Sources consultées : politique d\'intégrité des images de Nature ; listes de contrôle de Nature Methods (2023) ; Aaron & Chew, Journal of Cell Science (analyse d\'images quantitative) ; Miura & Nørrelykke, EMBO Journal 2021 (reproductibilité) ; Cimini et al., arXiv 2403.04520 ; Journal of Cell Biology 2019 (expérience de microscopie rigoureuse) ; Focal Plane 2024 (FAIR).'));
  X.modal({ title: 'Les 10 bonnes pratiques intégrées', body: box, wide: true, actions: [{ label: 'Fermer', primary: true }] });
};

/* ================= souris et clavier sur l'image ================= */
var drag = null;
function imgPt(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - V.ox) / V.s, y: (e.clientY - r.top - V.oy) / V.s }; }
cv.addEventListener('pointerdown', function (e) {
  var img = cur(); if (!img) return; cv.setPointerCapture(e.pointerId);
  var pan = state.tool === 'pan' || e.button === 1, p = imgPt(e);
  if (LXT.down(e, p, img)) { drag = null; return; }
  if (state.tool === 'count' && !pan) {
    var tk = annBegin(img, 'clicks');
    if (e.shiftKey) { var bi = -1, bd = 12 / V.s; img.clicks.forEach(function (c, i) { var d = Math.hypot(c.x - p.x, c.y - p.y); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) img.clicks.splice(bi, 1); }
    else img.clicks.push({ x: p.x, y: p.y });
    annEnd(tk, 'clic de comptage');
    if (img.clicks.length >= 5 && res && res.particles) X.missions.award('manual');
    renderQC(); renderMethods(); draw(); drag = null; return;
  }
  pan = pan || e.shiftKey; drag = { pan: pan, sx: e.clientX, sy: e.clientY, ox: V.ox, oy: V.oy };
  if (pan) cv.style.cursor = 'grabbing'; else state.live = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
});
cv.addEventListener('pointermove', function (e) {
  var img = cur(); if (!img) return; var p = imgPt(e), x = Math.floor(p.x), y = Math.floor(p.y);
  if (x >= 0 && y >= 0 && x < img.w && y < img.h) {
    var i = y * img.w + x, k = P.scale ? 1 / P.scale.ppu : 1;
    $('#stPos').textContent = 'X ' + x + '  Y ' + y + (P.scale ? '  (' + (p.x * k).toFixed(2) + ', ' + (p.y * k).toFixed(2) + ' ' + P.scale.unit + ')' : '');
    var lab = res && res.particles ? res.particles.labels[i] : 0, rv = img.raw ? 'brut ' + img.raw[i] : 'RGB ' + img.rgba[i * 4] + ' ' + img.rgba[i * 4 + 1] + ' ' + img.rgba[i * 4 + 2];
    $('#stPix').textContent = rv + '  gris traité ' + (res ? res.gray[i].toFixed(0) : '-') + (lab ? '  particule #' + lab : '');
  }
  if (LXT.move(e, p, img)) return;
  if (!drag) return;
  if (drag.pan) { V.ox = drag.ox + e.clientX - drag.sx; V.oy = drag.oy + e.clientY - drag.sy; V.fit = false; draw(); }
  else if (state.live) { state.live.x2 = p.x; state.live.y2 = p.y; draw(); }
});
function endDrag() {
  if (LXT.up()) { drag = null; return; }
  if (drag && !drag.pan && state.live) {
    var L = state.live, len = Math.hypot(L.x2 - L.x1, L.y2 - L.y1) * V.s; state.live = null;
    if (len >= 4) { if (state.tool === 'measure') { annot(cur(), 'meas', 'mesure', function () { cur().meas.push(L); }); renderMeas(); X.missions.award('measure'); } else if (state.tool === 'calib') { state.calLine = L; showCalib(); } }
    draw();
  }
  drag = null; cv.style.cursor = state.tool === 'pan' ? 'grab' : 'crosshair';
}
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
cv.addEventListener('wheel', function (e) { if (!cur()) return; if (window.innerWidth <= 1100 && !e.ctrlKey && !e.metaKey) return; /* fenêtre étroite : la molette fait défiler la page, Ctrl ou Cmd + molette pour zoomer */ e.preventDefault(); var r = cv.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0016)); }, { passive: false });
window.addEventListener('keydown', function (e) {
  var t = e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
  var k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); goHist(e.shiftKey ? 1 : -1); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); goHist(1); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (k === 'h') setTool('pan'); else if (k === 'm') setTool('measure'); else if (k === 'c') setTool('calib'); else if (k === 'n') setTool('count'); else if (k === 'f') fit(); else if (k === '0') zoom100();
  else if (k >= '1' && k <= '4') setView(['orig', 'proc', 'mask', 'overlay'][+k - 1]);
});
/* une image ajustée à la fenêtre le reste quand la zone change de taille (bandeau d'outil, fenêtre redimensionnée) */
new ResizeObserver(function () { if (V.fit && cur()) fit(); else draw(); }).observe($('#vp'));

/* ================= visite guidée ================= */
function startTour() {
  var steps = [
    { title: 'Bienvenue dans LUMEN 👋', text: 'Je suis Lumi. En deux minutes, vous saurez compter des cellules, mesurer, et produire un texte « Méthodes » prêt pour votre article. Tout reste sur votre ordinateur.' },
    { sel: '#secImages', title: '1. Vos images', text: 'Glissez ici vos fichiers PNG, JPG ou TIFF (8 et 16 bits). Chaque image reste locale. Je vous charge une image de démonstration pour la suite.', before: function () { if (!cur()) loadDemo(); } },
    { sel: '#menubar', title: '2. Les menus', text: 'Fichier, Édition, Image, Traiter, Analyser, Pipeline, Affichage, Moteur et Aide : tout est là, avec les raccourcis clavier.' },
    { sel: '#secPipe', title: '3. Le pipeline', text: 'Chaque étape (fond, flou, seuil, séparation, analyse) est une carte réglable. Déplacez un curseur : le résultat se met à jour en direct. Le code de couleur indique le type d\'étape.' },
    { sel: '#tools', title: '4. Les outils', text: '✋ Main : déplacer et zoomer. 📏 Mesurer : tracer un trait pour connaître une distance. 🎯 Calibrer : tracer un trait sur une longueur connue pour passer des pixels aux µm. 🖱️ Compter : cliquer vous-même sur les objets pour vérifier le comptage automatique. La ligne juste en dessous rappelle le rôle de l\'outil actif.' },
    { sel: '#views', title: '5. Les vues', text: 'Alternez entre originale, traitée, masque et analyse (contours magenta et numéros). Touches 1 à 4.' },
    { sel: '#stat', title: '6. Les résultats', text: 'Le comptage s\'anime à chaque changement. Cliquez une ligne du tableau pour retrouver la particule sur l\'image. Copiez en TSV pour Excel.', before: function () { showTab('res'); } },
    { sel: '#tabs', title: '7. Qualité', text: 'L\'onglet 🛡️ vérifie dix bonnes pratiques issues de la littérature : saturation, JPEG, échelle, validation manuelle, robustesse du seuil, mode aveugle…', before: function () { showTab('qc'); } },
    { sel: '#ring', title: '8. Votre score de rigueur', text: 'Chaque bonne pratique validée remplit l\'anneau. Cliquez un point pour comprendre pourquoi il compte.', before: function () { showTab('qc'); } },
    { sel: '#methods', title: '9. Méthodes automatiques', text: 'LUMEN rédige le paragraphe Méthodes avec tous vos paramètres, en français et en anglais. Plus d\'oubli de réglage.', before: function () { showTab('meth'); } },
    { sel: '#engBadge', title: '10. Moteur Python', text: 'Besoin de la puissance de scikit-image ? Un clic charge Python en WebAssembly, avec une animation, et tout reste local.' },
    { sel: '#tabbtn-mis', title: '11. Missions', text: 'Douze missions et cinq niveaux, de Stagiaire curieux à Prix Nobel (en rêve). Terminez la visite pour gagner votre premier badge 🎓.', before: function () { showTab('mis'); } }
  ];
  X.tour.start(steps, function () { X.missions.award('tour'); showTab('res'); });
}
$('#bTour').onclick = startTour; $('#bHeroTour').onclick = startTour;

/* ================= menus ================= */
function shortcuts() {
  var rows = [['H', 'Main (déplacer)'], ['M', 'Mesurer'], ['C', 'Calibrer'], ['N', 'Compter à la main'], ['1 à 4', 'Vues : originale, traitée, masque, analyse'], ['F', 'Ajuster à la fenêtre'], ['0', 'Zoom 100 %'], ['Ctrl+Z / Ctrl+Y', 'Annuler / rétablir'], ['Maj + clic (Compter)', 'Retirer un clic'], ['Molette', 'Zoom']];
  var t = h('table', {}); rows.forEach(function (r) { t.append(h('tr', {}, h('td', {}, h('span', { class: 'kbd' }, r[0])), h('td', { style: 'text-align:left' }, r[1]))); });
  X.modal({ title: 'Raccourcis clavier', body: t, actions: [{ label: 'Fermer', primary: true }] });
}
function about() { X.modal({ title: 'À propos de LUMEN', body: h('div', {}, h('p', {}, 'LUMEN v' + C.VERSION + ' · William Elong, Faraday Lab. Analyse d\'images de microscopie dans le navigateur : comptage, mesures, pipelines reproductibles.'), h('p', {}, 'Les étapes en mode ImageJ (seuils, rolling ball, flou gaussien, filtres, morphologie, watershed, Analyze Particles) et le moteur de macros reprennent les algorithmes d\'ImageJ 1.x (domaine public, W. Rasband et contributeurs) et donnent les mêmes résultats, vérifiés contre ImageJ.'), h('p', {}, 'Tout est local. Aucune image n\'est envoyée. Le moteur Python optionnel charge ses bibliothèques depuis un CDN public, puis calcule sur votre machine.'), h('p', { class: 'tip' }, 'Image réelle 16 bits : Mahbod et al., Diagnostics 2021, 11(6):967 (jeu BitDepth_NucSeg, licence Apache 2.0), recadrage 320 x 320 px. Validation de rigueur : 6 images DAPI de 4 grossissements comparées à l\'annotation manuelle. Pile 3D de démo : image d\'essai de StarDist (BSD-3). Décodeurs zstd : fzstd (MIT). StarDist : Schmidt, Weigert et al., MICCAI 2018 (BSD-3), modèles pré-entraînés officiels convertis en ONNX ; ONNX Runtime Web (MIT). Cellpose : Stringer et al., Nat. Methods 2021 (code BSD-3 ; poids non fournis).'), h('p', { class: 'tip' }, 'Formats supplémentaires (DICOM compressé, MetaImage, MGH, VTK) : ITK-Wasm, Insight Software Consortium (Apache 2.0), chargé à la demande. Pile DeltaVision de test : projet mrc de S. Haase et T. Lambert (BSD-3). Audit d\'accessibilité : axe-core, utilisé pour les tests seulement.'), h('p', { class: 'tip' }, 'Version en développement : validez toujours vos résultats sur vos propres données.')), actions: [{ label: 'Fermer', primary: true }] }); }
X.menus([
  { label: 'Fichier', items: function () { return [
    { label: '📂 Ouvrir des images…', fn: openFiles }, { label: '💾 Enregistrer le projet (.lumen)…', fn: projectSave }, { label: '📁 Ouvrir un projet…', fn: projectPick }, { label: '⏪ Reprendre la dernière session', fn: function () { sesRestore().then(function (r) { if (!r) toast('Aucune session enregistrée dans ce navigateur'); }); }, disabled: function () { return !SES.ok; } }, { sep: 1 }, { label: '🧫 Image de démo', fn: loadDemo }, { label: '🔬 Image réelle 16 bits (DAPI)', fn: loadRealDemo }, { label: '🧊 Pile 3D de démo (rendu volumétrique)', fn: function () { loadDemo3D(); } }, { label: '📉 Série FRAP de démo (simulée)', fn: loadDemoFrap }, { label: '🧪 Jeu d\'exemple (4 images pour le lot)', fn: loadSet }, { sep: 1 },
    { label: 'Copier les particules (TSV)', fn: function () { copyParticles('\t', 'TSV'); } }, { label: 'Copier les particules (CSV)', fn: function () { copyParticles(',', 'CSV'); } },
    { label: 'Copier les résultats du lot', fn: function () { if (state.batch) X.copy(toTable(state.batch, '\t')); else toast('Lancez d\'abord le lot'); } }, { sep: 1 },
    { label: '🌐 Ouvrir une URL (image, OME-Zarr)…', fn: openUrlModal }, { label: '📦 Exporter le pack d\'interopérabilité (ZIP)…', fn: exportPack }, { label: '🧾 Exporter en OME-TIFF (étiquettes, sinon image)', fn: exportOme }, { label: STANDALONE ? '↗ Rejouer dans ImageJ.JS (macro)' : '📋 Copier la macro ImageJ', fn: openInImageJS }, { label: '🔗 Copier le lien de partage du pipeline', fn: copyShare, disabled: function () { return !STANDALONE; } }, { label: '🔌 Interopérabilité…', fn: interopModal }, { label: '🗺️ Ouvrir une lame entière…', fn: openSlideFile }, { label: '📥 Importer des objets QuPath (GeoJSON)…', fn: pickGeoJSON }, { label: '🧱 Importer un fichier brut (RAW)…', fn: rawImport }, { label: '📜 Ouvrir un script (IJM, Groovy, Jython)…', fn: openScriptFile }, { label: '🔄 Autres formats (Bio-Formats)…', fn: function () { bioFormats(); } }, { sep: 1 },
    { label: '📄 Rapport reproductible…', fn: function () { $('#bReport').click(); } }] ; } },
  { label: 'Édition', items: function () { return [
    { label: '↶ Annuler', key: 'Ctrl+Z', fn: function () { goHist(-1); }, disabled: function () { return !HS.u.length; } }, { label: '↷ Rétablir', key: 'Ctrl+Y', fn: function () { goHist(1); }, disabled: function () { return !HS.r.length; } }, { sep: 1 },
    { label: 'Effacer les mesures', fn: function () { $('#bMeasClear').click(); } }, { label: 'Effacer mes clics de comptage', fn: function () { $('#bQcClear').click(); } }]; } },
  { label: 'Image', items: function () { return [
    { head: 'Vue' }, { label: 'Originale', key: '1', fn: function () { setView('orig'); }, check: function () { return state.view === 'orig'; } }, { label: 'Traitée', key: '2', fn: function () { setView('proc'); }, check: function () { return state.view === 'proc'; } },
    { label: 'Masque', key: '3', fn: function () { setView('mask'); }, check: function () { return state.view === 'mask'; } }, { label: 'Analyse', key: '4', fn: function () { setView('overlay'); }, check: function () { return state.view === 'overlay'; } }, { sep: 1 },
    { label: 'Ajuster à la fenêtre', key: 'F', fn: fit }, { label: 'Zoom 100 %', key: '0', fn: zoom100 }, { sep: 1 },
    { label: '🎯 Calibrer l\'échelle', key: 'C', fn: function () { setTool('calib'); toast('Tracez un trait sur une longueur connue'); } }]; } },
  { label: 'Traiter', items: function () { var it = [{ head: 'Ajouter une étape' }]; Object.keys(OPS).forEach(function (k) { it.push({ label: OPS[k].name, fn: function () { P.steps.push(S(k)); renderSteps(); schedule(); } }); }); return it; } },
  { label: 'Analyser', items: function () { return [
    { label: '🏭 Lancer le lot', fn: runBatch }, { label: '🔢 Compter chaque plan de la pile', fn: stackCounts }, { label: '🛰️ Suivre les objets dans le temps', fn: trackObjects }, { label: '🧊 Analyse 3D de la pile', fn: analyze3D }, { label: '🖌️ Entraîner un classifieur de pixels', fn: function () { setTool('train'); } }, { label: '🏷️ Classer les objets (positif / négatif)', fn: function () { setTool('class'); } }, { label: '🔲 Tracer une région d\'intérêt', fn: function () { setTool('region'); } }, { label: '📉 Analyse FRAP (série temporelle)', fn: frapOpen }, { label: '🔬 Déconvolution 3D de la pile', fn: deconv3D }, { label: '📜 Nouveau script (IJM, Groovy, Jython)', fn: newScript }, { label: '🧩 Ajouter un plugin JavaScript…', fn: pluginModal }, { label: '🧠 StarDist (noyaux, modèle fourni)', fn: function () { loadPreset('stardist'); } }, { label: '🧠 Cellpose (votre modèle ONNX)', fn: function () { P.steps = [S('channel'), S('cellpose'), S('analyze', { minArea: 15 })]; renderSteps(); schedule(); cellposeHelp(); } }, { label: '🧠 Charger un autre modèle ONNX…', fn: pickOnnx }, { label: '🧊 Vue 3D de la pile', fn: view3D }, { label: '🧐 Tester la robustesse du seuil', fn: function () { showTab('qc'); runSweep(); } }, { sep: 1 },
    { label: '🖱️ Compter à la main', key: 'N', fn: function () { setTool('count'); showTab('qc'); } }, { label: '🕶️ Mode aveugle', fn: function () { $('#chkBlind').checked = !state.blind; $('#chkBlind').onchange.call($('#chkBlind')); }, check: function () { return state.blind; } }, { sep: 1 },
    { label: '📏 Mesurer une distance', key: 'M', fn: function () { setTool('measure'); } }]; } },
  { label: 'Pipeline', items: function () { return [
    { head: 'Modèles' }, { label: 'Noyaux / cellules claires', fn: function () { loadPreset('nuclei'); } }, { label: '🔬 Compatibilité Fiji (identique à ImageJ)', fn: function () { loadPreset('fiji'); } }, { label: '🧫 Noyaux sur lame IHC (H-DAB), puis 🏷️ Classer', fn: function () { loadPreset('ihc'); } }, { label: '🧠 StarDist : noyaux en fluorescence', fn: function () { loadPreset('stardist'); } }, { label: '🧠 StarDist : noyaux H&E', fn: function () { loadPreset('stardist_he'); } }, { label: 'Particules sombres', fn: function () { loadPreset('dark'); } }, { label: 'Fond très inégal (local)', fn: function () { loadPreset('uneven'); } }, { label: 'Pipeline vide', fn: function () { loadPreset('empty'); } }, { sep: 1 },
    { label: 'Copier le pipeline (JSON)', fn: function () { X.copy(pipeJSON(), 'Pipeline'); } }, { label: 'Importer un pipeline…', fn: importPipe }, { label: '📥 Importer une macro ImageJ en étapes…', fn: importIjm }]; } },
  { label: 'Affichage', items: function () { return [
    { label: '🌐 English interface', fn: function () { X.setLang('en'); }, check: function () { return X.lang === 'en'; } }, { label: '🌐 Interface en français', fn: function () { X.setLang('fr'); }, check: function () { return X.lang === 'fr'; } }, { sep: 1 },
    { label: '🔎 Texte plus grand', fn: function () { X.setTextScale((X.textScale || 1) + 0.1); } }, { label: '🔎 Texte plus petit', fn: function () { X.setTextScale((X.textScale || 1) - 0.1); } }, { label: 'Taille du texte normale', fn: function () { X.setTextScale(1); } }, { sep: 1 },
    { label: '◐ Thème clair / sombre', fn: function () { X.toggleTheme(); } }, { label: 'Numéros des particules', fn: function () { state.numbers = !state.numbers; draw(); }, check: function () { return state.numbers; } }]; } },
  { label: 'Moteur', items: function () { return [
    { label: '⚡ JavaScript (instantané)', fn: function () { useEngine('js'); }, check: function () { return E.mode === 'js'; } }, { label: '🐍 Python (scikit-image)', fn: function () { useEngine('py'); }, check: function () { return E.mode === 'py'; } }, { sep: 1 }, { label: 'À propos des moteurs…', fn: engineModal }]; } },
  { label: 'Aide', items: function () { return [
    { label: '👋 Bienvenue (les bases en 30 secondes)', fn: function () { welcome(true); } }, { label: '📚 Tutoriels pas à pas (avec image d\'exemple)', fn: tutoList }, { sep: 1 }, { head: 'Enseignement' }, { label: '🎓 Créer un TP (enseignant)…', fn: function () { tpEditor(GD.tp); } }, { label: '🎓 Ouvrir un TP (élèves)…', fn: tpOpen }, { label: '📄 Compte rendu de la séance', fn: tpReport }, { sep: 1 }, { label: '✨ Visite guidée', fn: startTour }, { label: '📊 Comparatif avec Fiji, CellProfiler…', fn: showCompare }, { label: '⌨️ Raccourcis clavier', fn: shortcuts }, { label: '🏆 Missions', fn: function () { showTab('mis'); } }, { sep: 1 }, { label: '🧰 Journal technique', fn: errorLog }, { label: 'À propos', fn: about }]; } }
]);
$('#bTheme').onclick = function () { X.toggleTheme(); };
X.onTheme = function () { renderHist(); renderAreaHist(); drawSweep(); draw(); };

/* ================= démarrage ================= */
X.setTheme(X.store.get('theme', 'dark')); X.missions.render(); $('#tabbtn-mis').textContent = '🏆 ' + X.missions.count() + '/' + X.missions.total;
setTool('pan'); setEngine('js'); renderSteps(); renderImages(); commit(); refresh();
toolHint(); a11yInit(); X.setLang(X.lang);
var _copy = X.copy; X.copy = function (t, ti) { GD.f.copied = 1; setTimeout(tutoCheck, 0); return _copy(t, ti); };
$('#bHeroTuto').onclick = tutoList; $('#bHeroTP').onclick = tpOpen;
sesInit().then(function () { var q = new URLSearchParams(location.search), tpq = q.get('tp'); if (tpq) { try { tpStart(JSON.parse(LZ.decompressFromEncodedURIComponent(tpq))); } catch (e) { X.errorBox(new Error('lien de TP illisible : demandez à votre enseignant de le renvoyer'), 'tp'); } } else if (!SES.pending) setTimeout(function () { if (!q.toString()) welcome(false); }, 300); });
window.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') sesSave(); });
window.MLX = MLX; window.LUMEN = { itk: ITKX, session: { save: sesSave, restore: sesRestore, forget: sesForget, state: SES }, project: { save: projectSave, open: projectOpen }, guide: GD, tutos: TUTOS, tutoStart: tutoStart, tutoCheck: tutoCheck, tpStart: tpStart, tpEditor: tpEditor, tpDefault: tpDefault, reportHTML: reportHTML, regionStats: regionStats, regionCSV: regionCSV, regionsGeoJSON: regionsGeoJSON, prov: prov, imgSha: imgSha, omeImage: omeImage, omeLabels: omeLabels, worker: PW, history: HS, undo: function () { goHist(-1); }, redo: function () { goHist(1); }, setTool: setTool, setView: setView, annot: annot, selectImage: selectImage, addImage: addImage, demoIHC: demoIHC, parseIjm: IJM.parse, presets: PRESETS, ijm: function (st) { return IO.ijmPipeline(st, 'test', null); }, welcome: welcome, state: state, runJS: runJS, execute: execute, P: function () { return P; }, res: function () { return res; }, loadDemo: loadDemo, loadRealDemo: loadRealDemo, loadSet: loadSet, pipeId: pipeId, toTable: toTable, pipeJSON: pipeJSON, sanitize: sanitize, useEngine: useEngine, runSweep: runSweep, runBatch: runBatch, matchClicks: matchClicks, checklist: checklist, reportMD: reportMD, startTour: startTour, showCompare: showCompare, addFiles: addFiles, refresh: refresh, cur: cur, makeDemo: makeDemo };
})();
