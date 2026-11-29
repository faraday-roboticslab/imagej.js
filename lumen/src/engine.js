/* LUMEN engine : pont vers Pyodide (NumPy, SciPy, scikit-image) avec écran de chargement animé */
(function () {
'use strict';
var X = window.LX, $ = X.$;
var PYV = '0.27.7', IDX = 'https://cdn.jsdelivr.net/pyodide/v' + PYV + '/full/';
var E = X.engine = { mode: 'js', ready: false, loading: null, fn: null, versions: null };
var FUN = [
  'Le téléchargement n\'a lieu qu\'une fois : le navigateur garde ensuite tout en cache.',
  'Vos images ne quittent jamais votre machine, même avec Python.',
  'scikit-image est la bibliothèque utilisée par de nombreux pipelines Python de laboratoire.',
  'Python tourne ici en WebAssembly, directement dans cet onglet.',
  'Même pipeline, deux moteurs : comparez les résultats pour vérifier votre analyse.'
];
var cancelled = false, funT = null, rejectCancel = null;
function phase(p, t) { $('#lpb').style.width = p + '%'; $('#lph').textContent = t; }
function loadScript(src) {
  return new Promise(function (res, rej) {
    var s = document.createElement('script'); s.src = src; s.onload = res;
    s.onerror = function () { rej(new Error('Téléchargement impossible (réseau ou accès bloqué)')); };
    document.head.append(s);
  });
}
function overlay(on) {
  $('#loader').style.display = on ? 'flex' : 'none';
  clearInterval(funT);
  if (on) { var i = 0; $('#lfun').textContent = FUN[0]; funT = setInterval(function () { i = (i + 1) % FUN.length; $('#lfun').textContent = FUN[i]; }, 3800); }
}
$('#lcancel').onclick = function () { cancelled = true; if (rejectCancel) rejectCancel(new Error('annulé')); };

E.load = function () {
  if (E.ready) return Promise.resolve();
  if (E.loading) return E.loading;
  cancelled = false; overlay(true); phase(3, 'Connexion au serveur de paquets…');
  var work = (async function () {
    var t0 = performance.now();
    if (typeof loadPyodide === 'undefined') { phase(8, 'Téléchargement de l\'interpréteur Python (WebAssembly)…'); await loadScript(IDX + 'pyodide.js'); }
    phase(22, 'Démarrage de Python…');
    var py = await loadPyodide({ indexURL: IDX });
    var pk = [['numpy', 'NumPy : tableaux et calcul vectoriel', 42], ['scipy', 'SciPy : morphologie et distances', 62], ['scikit-image', 'scikit-image : segmentation et mesures', 88]];
    for (var i = 0; i < pk.length; i++) { phase(pk[i][2] - 12, pk[i][1] + '…'); await py.loadPackage(pk[i][0]); }
    phase(94, 'Compilation du moteur LUMEN…');
    py.runPython(window.LX_PYSRC);
    E.versions = py.runPython('import numpy, scipy, skimage\n"NumPy " + numpy.__version__ + ", SciPy " + scipy.__version__ + ", scikit-image " + skimage.__version__');
    E.fn = py.globals.get('run_pipeline_js'); E.py = py; E.ready = true; E.loadSec = (performance.now() - t0) / 1000;
    phase(100, 'Prêt ! ' + E.versions);
    await new Promise(function (r) { setTimeout(r, 650); });
  })();
  var cancel = new Promise(function (_, rej) { rejectCancel = rej; });
  E.loading = Promise.race([work, cancel]).then(function () { overlay(false); E.loading = null; }, function (e) { overlay(false); E.loading = null; throw e; });
  return E.loading;
};

/* exécute le pipeline avec Python ; renvoie la même structure que le moteur JS */
E.run = function (img, steps) {
  var rgba = img.rgba ? new Uint8Array(img.rgba.buffer, img.rgba.byteOffset, img.rgba.length) : new Uint8Array(4);
  var out = E.fn(rgba, img.raw || null, img.w, img.h, img.maxv || 255, JSON.stringify(steps), img.minv || 0, img.raw instanceof Float32Array ? 'f32' : 'u16');
  var meta = JSON.parse(out[0]), labels = out[1], mask = out[2], gray = out[3];
  var info = []; Object.keys(meta.info).forEach(function (k) { info[+k] = { text: meta.info[k] }; });
  var res = { gray: gray, mask: meta.thr ? mask : null, hist: Uint32Array.from(meta.hist), thr: meta.thr, info: info, warn: meta.warn, particles: null, engine: 'py' };
  if (meta.thr && meta.thr.t === null) res.thr = { t: null, otsu: meta.thr.otsu, objects: meta.thr.objects };
  if (meta.particles) res.particles = { rows: meta.rows, labels: labels, summary: window.LumenCore.summary(meta.rows, img.w, img.h) };
  return res;
};
})();
