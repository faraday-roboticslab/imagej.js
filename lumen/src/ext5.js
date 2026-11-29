/* ================= v1.0 : scripts (IJM, Groovy, Jython), FRAP, déconvolution 3D, import brut ================= */
var SCRIPT_OUT = {}, SCRIPT_RAN = new WeakMap();
var SCRIPT_EX = {
  ijm: '// Macro ImageJ : elle travaille sur l\'image ouverte dans LUMEN\nrun("8-bit");\nrun("Gaussian Blur...", "sigma=1.5");\nrun("Subtract Background...", "rolling=40");\nsetAutoThreshold("Otsu dark");\nrun("Convert to Mask");\nrun("Fill Holes");\nrun("Watershed");\nrun("Set Measurements...", "area mean centroid perimeter shape feret\'s redirect=None decimal=3");\nrun("Analyze Particles...", "size=20-Infinity pixel display clear exclude");\ntotal = 0;\nfor (i = 0; i < nResults; i++) total += getResult("Area", i);\nprint("objets : " + nResults);\nprint("aire moyenne : " + d2s(total / nResults, 2) + " px");\n',
  groovy: '// Script Groovy (style Fiji) : il travaille sur l\'image ouverte dans LUMEN\nimport ij.IJ\nimport ij.measure.ResultsTable\n\ndef imp = IJ.getImage()\nIJ.run(imp, "8-bit", "")\nIJ.run(imp, "Median...", "radius=2")\nIJ.setAutoThreshold(imp, "Otsu dark")\nIJ.run(imp, "Convert to Mask", "")\nIJ.run(imp, "Watershed", "")\nIJ.run("Set Measurements...", "area mean centroid shape redirect=None decimal=3")\nIJ.run(imp, "Analyze Particles...", "size=20-Infinity pixel display clear exclude")\ndef rt = ResultsTable.getResultsTable()\ndef aires = rt.getColumn("Area")\ndef grandes = aires.findAll { it > 150 }\nIJ.log("objets : ${rt.size()}, dont ${grandes.size()} de plus de 150 px")\n',
  jython: '# Script Jython (style Fiji) : il travaille sur l\'image ouverte dans LUMEN\nfrom ij import IJ\nfrom ij.measure import ResultsTable\n\nimp = IJ.getImage()\nIJ.run(imp, "8-bit", "")\nIJ.run(imp, "Gaussian Blur...", "sigma=1.5")\nIJ.setAutoThreshold(imp, "Otsu dark")\nIJ.run(imp, "Convert to Mask", "")\nIJ.run(imp, "Watershed", "")\nIJ.run("Set Measurements...", "area mean centroid shape redirect=None decimal=3")\nIJ.run(imp, "Analyze Particles...", "size=20-Infinity pixel display clear exclude")\nrt = ResultsTable.getResultsTable()\naires = rt.getColumn("Area")\nIJ.log("objets : %d, aire moyenne : %.2f px" % (rt.size(), sum(aires) / max(1, len(aires))))\n'
};
async function runJython(c, code) {
  await E.load(); var py = E.py;
  if (!py.__lumenShim) { py.runPython(SCR.PY_SHIM + '\ndef _lumen_run(api, code):\n    _lumen_install(api)\n    def _p(*a): api.print(" ".join(str(x) for x in a))\n    exec(compile(code, "<script>", "exec"), {"__name__": "__main__", "print": _p})\n'); py.__lumenShim = 1; }
  var B = SCR.builtins(c), api = Object.assign({}, B, { nResults: function () { return c.results.length; }, headings: function () { return c.cols.slice(); } }), run = py.globals.get('_lumen_run');
  try { run(api, SCR.jythonPrep(code)); } catch (e) { var L = String(e.message || e).trim().split('\n'); throw new Error('Erreur du script (Jython) : ' + L[L.length - 1].replace(/^\w*(Error|Exception):\s*/, '').replace(/^Error:\s*/, '')); }
}
async function runScriptStep(st, i, img, gray, w, ht, pristine) {
  SCRIPT_RAN.set(st, st.code || '');
  if (!st.code || !st.code.trim()) return { error: 'script vide' };
  var px, bits = 8, n = w * ht;
  if (pristine && img.raw) { px = img.raw; bits = img.raw instanceof Uint16Array ? 16 : img.raw instanceof Uint8Array ? 8 : 32; } else px = pristine ? IJ8.fromRGBA(img.rgba, n, 'gray') : IJ8.ints(gray);
  var c = SCR.newCtx(px, w, ht, bits, img.name);
  try { if (st.lang === 'jython') await runJython(c, st.code); else if (st.lang === 'groovy') SCR.runGroovy(c, st.code); else SCR.runIJM(c, st.code); }
  catch (e) { SCRIPT_OUT[i] = { log: c.log.concat(['⚠️ ' + e.message]), files: [], csv: '' }; scriptShow(i); return { error: e.message }; }
  var r = SCR.result(c); if (r.w !== w || r.h !== ht) return { error: 'le script a changé la taille de l\'image' };
  var g = new Float32Array(n), q, mask = null;
  if (r.bits === 8) g.set(r.px); else { var mn = Infinity, mx = -Infinity; for (q = 0; q < n; q++) { if (r.px[q] < mn) mn = r.px[q]; if (r.px[q] > mx) mx = r.px[q]; } var k = 255 / Math.max(1e-30, mx - mn); for (q = 0; q < n; q++) g[q] = (r.px[q] - mn) * k; }
  if (r.binary) { mask = new Uint8Array(n); for (q = 0; q < n; q++) mask[q] = r.px[q] === 255 ? 1 : 0; } else if (r.thr) { mask = new Uint8Array(n); for (q = 0; q < n; q++) mask[q] = r.px[q] >= r.thr[0] && r.px[q] <= r.thr[1] ? 1 : 0; }
  var part = null;
  if (r.particles) { var native = r.particles.bits !== 8 && img.raw, ki = img.kint || 1, mv = img.minv || 0; part = { labels: r.particles.labels, rows: r.particles.rows.map(function (p) { var o = Object.assign({}, p); delete o.poly; if (native) { o.mean = (p.mean - mv) / ki; o.rawInt = (p.rawInt - p.area * mv) / ki; } return o; }) };
    /* mesure faite sur le masque (255 partout) : le tableau de LUMEN affiche l'intensité de l'image d'origine, la table du script reste celle d'ImageJ */
    if (part.rows.length && part.rows.every(function (p) { return p.min === 255 && p.max === 255; })) { var sums = new Float64Array(part.rows.length + 1), nat = img.raw && bits !== 8; for (q = 0; q < n; q++) { var lb = part.labels[q]; if (lb) sums[lb] += nat ? (px[q] - mv) / ki : px[q]; } part.rows.forEach(function (p) { p.rawInt = sums[p.id]; p.mean = sums[p.id] / p.area; }); } }
  SCRIPT_OUT[i] = { log: r.log, files: r.files, csv: r.results.length ? SCR.csv(c) : '', n: r.results.length }; scriptShow(i);
  return { gray: g, mask: mask, particles: part, text: ({ ijm: 'IJM', groovy: 'Groovy', jython: 'Jython' }[st.lang] || 'script') + ' : ' + r.results.length + ' ligne(s) de résultats' + (r.log.length ? ', ' + r.log.length + ' message(s)' : '') };
}
function scriptShow(i) { var o = SCRIPT_OUT[i], el = document.getElementById('scrlog' + i), bt = document.getElementById('scrdl' + i); if (el) { el.textContent = o && o.log.length ? o.log.slice(-200).join('\n') : 'Journal vide'; el.scrollTop = el.scrollHeight; } if (bt) bt.style.display = o && o.csv ? '' : 'none'; }
function scriptUI(st, card) {
  var i = P.steps.indexOf(st), t2 = null, ta = h('textarea', { spellcheck: false, style: 'width:100%;height:190px;font:12px var(--mono);white-space:pre;overflow:auto' }); ta.value = st.code || '';
  /* le script ne se relance plus pendant la frappe : bouton Exécuter ou Ctrl + Entrée */
  var stEl = h('span', { class: 'tip', style: 'margin:0' }), mark = function () { var d = SCRIPT_RAN.get(st) !== undefined && SCRIPT_RAN.get(st) !== ta.value; stEl.textContent = d ? '✏️ Modifié : cliquez ▶ Exécuter (Ctrl + Entrée)' : ''; }, runNow = function () { st.code = ta.value; schedule(); setTimeout(mark, 0); };
  ta.oninput = function () { st.code = ta.value; mark(); };
  ta.onkeydown = function (e) { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runNow(); } };
  ta.setAttribute('aria-label', 'Code du script');
  var sel = h('select', { style: 'min-width:0;flex:1', onchange: function () { st.lang = this.value; schedule(); } }, [['ijm', 'Macro ImageJ (IJM)'], ['groovy', 'Groovy'], ['jython', 'Jython (Python)']].map(function (o) { return h('option', { value: o[0], selected: st.lang === o[0] }, o[1]); }));
  var pick = function () { var inp = h('input', { type: 'file', accept: '.ijm,.txt,.groovy,.py,.jy', style: 'display:none', onchange: async function () { var f = inp.files[0]; inp.remove(); if (!f) return; var tx = await f.text(); st.code = ta.value = tx; st.lang = sel.value = SCR.detect(f.name, tx); schedule(); } }); document.body.append(inp); inp.click(); };
  card.append(h('div', { style: 'padding:2px 0 4px' }, h('div', { class: 'row', style: 'margin-bottom:6px;gap:6px' }, sel, h('button', { class: 'sm', onclick: pick }, '📂 Fichier')), ta,
    h('div', { class: 'row', style: 'margin-top:6px;gap:6px;flex-wrap:wrap' }, h('button', { class: 'sm pri', title: 'Exécuter le script (Ctrl + Entrée)', onclick: runNow }, '▶ Exécuter'), h('button', { class: 'sm', onclick: function () { st.code = ta.value = SCRIPT_EX[st.lang] || SCRIPT_EX.ijm; schedule(); } }, 'Exemple'), h('button', { class: 'sm', onclick: scriptHelp }, 'Commandes'),
      h('button', { class: 'sm', id: 'scrdl' + i, style: 'display:none', onclick: function () { var o = SCRIPT_OUT[P.steps.indexOf(st)]; if (o && o.csv) X.save((o.files[0] && o.files[0].name) || 'resultats_script.csv', IO.utf8(o.csv)); } }, '⬇️ Résultats (CSV)')),
    h('pre', { id: 'scrlog' + i, style: 'margin:6px 0 0;max-height:120px;overflow:auto;font:11px var(--mono);background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:6px;white-space:pre-wrap' }, 'Journal vide'),
    h('div', { class: 'tip' }, 'Le script s\'exécute dans LUMEN, sur l\'image ouverte : pas de Java, pas d\'installation. Les commandes run("…") donnent les mêmes résultats qu\'ImageJ.')));
  card.append(stEl); setTimeout(function () { scriptShow(i); mark(); }, 0);
}
function scriptHelp() {
  var cmds = SCR.commands().map(function (c) { return c.replace(/(^|\s)\w/g, function (m) { return m.toUpperCase(); }); }).sort();
  X.modal({ title: 'Scripts dans LUMEN', wide: true, body: h('div', {},
    h('p', {}, 'LUMEN exécute directement les macros ImageJ (.ijm), ainsi que les scripts Groovy et Jython qui pilotent l\'analyse avec IJ.run. Variables, boucles, conditions, fonctions, tableaux, table de résultats et journal sont pris en charge.'),
    h('div', { class: 'alert ok' }, h('span', {}, '✅'), h('span', {}, 'Validé contre le vrai ImageJ : 5 macros (boucles, fonctions, tableaux, 8 et 16 bits) donnent le même journal et la même table de résultats sur 5 images réelles.')),
    h('div', { class: 'alert warn' }, h('span', {}, '🟡'), h('span', {}, 'Limites : le script travaille sur l\'image ouverte (pas d\'accès aux dossiers, utilisez le lot de LUMEN pour une série). Groovy et Jython : scripts pilotés par IJ.run, pas l\'API Java complète d\'ImageJ. Une commande absente de la liste arrête le script avec un message clair.')),
    h('p', { style: 'margin:8px 0 4px;font-weight:600' }, 'Commandes run("…") prises en charge (' + cmds.length + ')'), h('div', { style: 'font:12px var(--mono);line-height:1.7' }, cmds.join(' · ')),
    h('p', { style: 'margin:8px 0 4px;font-weight:600' }, 'Fonctions de macro'), h('div', { style: 'font:12px var(--mono);line-height:1.7' }, 'setAutoThreshold · setThreshold · getThreshold · getStatistics · getValue · getPixel · setPixel · nResults · getResult · setResult · print · d2s · newArray · Array.* · String.* · Math.* · imageCalculator · selectImage · getTitle · rename · close · roiManager("count") · saveAs("Results") · Dialog.* (valeurs par défaut)')),
    actions: [{ label: 'Fermer' }] });
}
function loadScript(name, text) { var lang = SCR.detect(name, text); P.steps = [S('script', { lang: lang, code: text })]; renderSteps(); schedule(); toast('Script ' + ({ ijm: 'IJM', groovy: 'Groovy', jython: 'Jython' }[lang]) + ' chargé : il s\'exécute sur l\'image ouverte'); }
function openScriptFile() { var inp = h('input', { type: 'file', accept: '.ijm,.txt,.groovy,.py,.jy', style: 'display:none', onchange: async function () { var f = inp.files[0]; inp.remove(); if (f) loadScript(f.name, await f.text()); } }); document.body.append(inp); inp.click(); }
function newScript() { P.steps = [S('script', { lang: 'ijm', code: SCRIPT_EX.ijm })]; renderSteps(); schedule(); }

/* ---- import brut ---- */
function rawImport() { var inp = h('input', { type: 'file', style: 'display:none', onchange: async function () { var f = inp.files[0]; inp.remove(); if (!f) return; rawDialog(f.name, await f.arrayBuffer()); } }); document.body.append(inp); inp.click(); }
function rawDialog(name, buf) {
  var g = IO.formats.guessRaw(buf.byteLength)[0] || { type: 'u16', w: 512, h: 512 }, o = { w: g.w, h: g.h, type: g.type, le: true, offset: 0, n: 0 }, info = h('div', { class: 'tip' });
  var fld = function (lbl, key, min) { return h('label', { style: 'display:flex;flex-direction:column;gap:3px;font-size:12px' }, lbl, h('input', { type: 'number', min: min, value: o[key], style: 'width:110px', oninput: function () { o[key] = Math.max(min, parseInt(this.value, 10) || 0); upd(); } })); };
  var upd = function () { var b = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, i32: 4, f32: 4, f64: 8 }[o.type], need = o.offset + o.w * o.h * b, np = Math.floor((buf.byteLength - o.offset) / (o.w * o.h * b || 1)); info.textContent = 'Fichier : ' + buf.byteLength.toLocaleString('fr-FR') + ' octets. Un plan = ' + (o.w * o.h * b).toLocaleString('fr-FR') + ' octets. ' + (need > buf.byteLength ? '⚠️ Trop grand pour ce fichier.' : np + ' plan(s) possible(s).'); };
  var ty = h('select', { onchange: function () { o.type = this.value; upd(); } }, [['u8', '8 bits non signé'], ['u16', '16 bits non signé'], ['i16', '16 bits signé'], ['u32', '32 bits non signé'], ['i32', '32 bits signé'], ['f32', '32 bits flottant'], ['f64', '64 bits flottant']].map(function (t) { return h('option', { value: t[0], selected: o.type === t[0] }, t[1]); }));
  var en = h('select', { onchange: function () { o.le = this.value === 'le'; } }, h('option', { value: 'le' }, 'Petit-boutiste (Intel)'), h('option', { value: 'be' }, 'Grand-boutiste'));
  upd();
  X.modal({ title: 'Importer un fichier brut : ' + name, body: h('div', {}, h('p', {}, 'Ce fichier n\'a pas d\'en-tête reconnu. Indiquez comment lire ses données.'),
    h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;margin:8px 0' }, fld('Largeur (px)', 'w', 1), fld('Hauteur (px)', 'h', 1), fld('Décalage (octets)', 'offset', 0), fld('Plans (0 = tous)', 'n', 0)),
    h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;margin:8px 0' }, h('label', { style: 'display:flex;flex-direction:column;gap:3px;font-size:12px' }, 'Type', ty), h('label', { style: 'display:flex;flex-direction:column;gap:3px;font-size:12px' }, 'Ordre des octets', en)), info),
    actions: [{ label: 'Ouvrir', primary: true, fn: function () { try { addFromTiff(name, IO.formats.readRaw(buf, o)); toast('Fichier brut ouvert'); } catch (e) { toast(e.message); return false; } } }, { label: 'Annuler' }] });
}

/* ---- FRAP ---- */
var FRAP = null;
function frapFrames(img) { var M = img.stack.meta, pl = img.plane || { z: 0, t: 0, c: 0 }, useT = M.nt >= 5, n = useT ? M.nt : M.nz, out = [];
  for (var k = 0; k < n; k++) { var pd = planeData(img, useT ? pl.z : k, useT ? k : pl.t, pl.c, 'none'), f; if (pd.raw) f = Float32Array.from(pd.raw); else { f = new Float32Array(img.w * img.h); for (var i = 0; i < f.length; i++) f[i] = (pd.rgba[i * 4] + pd.rgba[i * 4 + 1] + pd.rgba[i * 4 + 2]) / 3; } out.push(f); } return out; }
function frapOpen() {
  var img = cur(); if (!img || !img.stack || Math.max(img.stack.meta.nt, img.stack.meta.nz) < 5) { toast('Ouvrez une série temporelle FRAP (pile d\'au moins 5 images)'); return; }
  var M = img.stack.meta; FRAP = { img: img, frames: frapFrames(img), dt: M.finterval > 0 ? M.finterval : 1, res: null }; frapCompute(); frapModal();
}
function frapCompute() { var F = FRAP, times = F.frames.map(function (_, i) { return i * F.dt; }); try { F.res = SCI.frap(F.frames, F.img.w, F.img.h, times); F.err = null; } catch (e) { F.res = null; F.err = e.message; } }
function frapDraw(cv, map) {
  var F = FRAP, r = F.res, W = 640, H = 300, dpr = window.devicePixelRatio || 1, g = cv.getContext('2d'), css = getComputedStyle(document.body), ink = css.getPropertyValue('--ink') || '#ddd', mute = css.getPropertyValue('--mute') || '#888';
  cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); if (!r) return;
  var L = 46, R = 12, T = 12, B = 34, tmax = r.times[r.times.length - 1] || 1, ymax = Math.max(1.05, Math.max.apply(null, r.norm) * 1.05), X0 = function (t) { return L + (W - L - R) * t / tmax; }, Y0 = function (v) { return H - B - (H - T - B) * v / ymax; }, i;
  g.strokeStyle = mute; g.fillStyle = mute; g.lineWidth = 1; g.font = '11px system-ui'; g.beginPath(); g.moveTo(L, T); g.lineTo(L, H - B); g.lineTo(W - R, H - B); g.stroke();
  for (i = 0; i <= 5; i++) { var yv = ymax * i / 5; g.fillText(yv.toFixed(2), 8, Y0(yv) + 4); g.globalAlpha = 0.15; g.beginPath(); g.moveTo(L, Y0(yv)); g.lineTo(W - R, Y0(yv)); g.stroke(); g.globalAlpha = 1; }
  for (i = 0; i <= 5; i++) { var tv = tmax * i / 5; g.fillText(tv.toFixed(tmax < 10 ? 1 : 0), X0(tv) - 8, H - B + 14); } g.fillText('temps (s)', W / 2 - 24, H - 6); g.save(); g.translate(12, H / 2); g.rotate(-Math.PI / 2); g.restore();
  g.strokeStyle = '#f59e0b'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(L, Y0(r.plateau)); g.lineTo(W - R, Y0(r.plateau)); g.stroke(); g.setLineDash([]);
  g.strokeStyle = '#22d3ee'; g.lineWidth = 2; g.beginPath(); var st = false; for (i = 0; i < r.fit.length; i++) { if (r.fit[i] === null) continue; if (!st) { g.moveTo(X0(r.times[i]), Y0(r.fit[i])); st = true; } else g.lineTo(X0(r.times[i]), Y0(r.fit[i])); } g.stroke();
  g.fillStyle = ink; for (i = 0; i < r.norm.length; i++) { g.beginPath(); g.arc(X0(r.times[i]), Y0(r.norm[i]), 2.6, 0, 6.3); g.fill(); }
  if (map) { var w = F.img.w, hh = F.img.h, f = F.frames[r.tb], mn = Infinity, mx = -Infinity, id, p; for (p = 0; p < f.length; p++) { if (f[p] < mn) mn = f[p]; if (f[p] > mx) mx = f[p]; } map.width = w; map.height = hh; var g2 = map.getContext('2d'); id = g2.createImageData(w, hh);
    for (p = 0; p < f.length; p++) { var v = (f[p] - mn) * 255 / (mx - mn || 1), x = p % w, y = (p / w) | 0, edge = function (m) { return m[p] && (x === 0 || y === 0 || x === w - 1 || y === hh - 1 || !m[p - 1] || !m[p + 1] || !m[p - w] || !m[p + w]); };
      if (edge(r.rois.roi)) { id.data[p * 4] = 255; id.data[p * 4 + 1] = 60; id.data[p * 4 + 2] = 60; } else if (edge(r.rois.cell)) { id.data[p * 4] = 34; id.data[p * 4 + 1] = 211; id.data[p * 4 + 2] = 238; } else { id.data[p * 4] = id.data[p * 4 + 1] = id.data[p * 4 + 2] = v; } id.data[p * 4 + 3] = 255; } g2.putImageData(id, 0, 0); }
}
function frapCSV() { var r = FRAP.res, L = ['# LUMEN ' + C.VERSION + ' · FRAP · ' + FRAP.img.name, '# image de blanchiment,' + (r.tb + 1), '# fraction mobile,' + r.mobile.toFixed(4), '# fraction immobile,' + r.immobile.toFixed(4), '# t1/2 (s),' + r.thalf.toFixed(4), '# constante k (1/s),' + r.k.toFixed(5), '# R2,' + r.r2.toFixed(4), '# profondeur du blanchiment,' + r.depth.toFixed(4), 'temps_s,zone_blanchie,cellule,fond,normalise,ajustement'];
  r.times.forEach(function (t, i) { L.push([t, r.roi[i].toFixed(3), r.cell[i].toFixed(3), r.bg[i].toFixed(3), r.norm[i].toFixed(5), r.fit[i] === null ? '' : r.fit[i].toFixed(5)].join(',')); }); return L.join('\n'); }
function frapModal() {
  var F = FRAP, cv = h('canvas', { style: 'width:100%;max-width:640px;border:1px solid var(--line);border-radius:8px' }), map = h('canvas', { style: 'width:100%;max-width:260px;border:1px solid var(--line);border-radius:8px;image-rendering:pixelated' }), sum = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:10px 0' });
  var card = function (v, l) { return h('div', { style: 'border:1px solid var(--line);border-radius:10px;padding:8px 10px' }, h('div', { style: 'font:600 18px var(--mono)' }, v), h('div', { style: 'font-size:11px;color:var(--mute)' }, l)); };
  var fill = function () { sum.innerHTML = ''; var r = F.res; if (!r) { sum.append(h('div', { class: 'alert bad' }, h('span', {}, '⚠️'), h('span', {}, F.err || 'Analyse impossible'))); frapDraw(cv, map); return; }
    sum.append(card((r.mobile * 100).toFixed(1) + ' %', 'fraction mobile'), card((r.immobile * 100).toFixed(1) + ' %', 'fraction immobile'), card(r.thalf.toFixed(2) + ' s', 'demi-temps t½'), card(r.r2.toFixed(3), 'qualité de l\'ajustement (R²)'), card('image ' + (r.tb + 1), 'blanchiment détecté'), card((r.depth * 100).toFixed(0) + ' %', 'profondeur du blanchiment'));
    if (r.r2 < 0.9) sum.append(h('div', { class: 'alert warn', style: 'grid-column:1/-1' }, h('span', {}, '🟡'), h('span', {}, 'Ajustement médiocre (R² < 0,9) : la récupération ne suit pas une exponentielle simple, ou la série est trop courte.')));
    if (r.gap > 0.15) sum.append(h('div', { class: 'alert warn', style: 'grid-column:1/-1' }, h('span', {}, '🟡'), h('span', {}, 'La cellule entière a perdu ' + (r.gap * 100).toFixed(0) + ' % de son signal pendant l\'acquisition : la double normalisation le corrige, mais réduisez la puissance du laser si possible.')));
    frapDraw(cv, map); };
  var dt = h('input', { type: 'number', min: 0.001, step: 0.1, value: F.dt, style: 'width:90px', onchange: function () { F.dt = Math.max(0.001, parseFloat(this.value) || 1); frapCompute(); fill(); } });
  X.modal({ title: '📉 Analyse FRAP : ' + F.img.name, wide: true, body: h('div', {},
    h('div', { class: 'row', style: 'gap:10px;align-items:center;flex-wrap:wrap' }, h('label', { style: 'font-size:12px' }, 'Intervalle entre deux images (s) '), dt, h('span', { class: 'tip', style: 'margin:0' }, F.frames.length + ' images. Zone blanchie (rouge), cellule (cyan) et fond détectés automatiquement.')),
    sum, h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start' }, cv, map),
    h('div', { class: 'tip' }, 'Méthode : double normalisation (Phair et Misteli), I(t) = [(zone − fond) / (cellule − fond)] × [pré-blanchiment cellule / pré-blanchiment zone], puis ajustement I(t) = I₀ + A (1 − e^(−k t)). Fraction mobile = A / (1 − I₀), t½ = ln 2 / k.')),
    actions: [{ label: '⬇️ Exporter (CSV)', primary: true, fn: function () { if (FRAP.res) X.save(FRAP.img.name.replace(/\.[^.]+$/, '') + '_frap.csv', IO.utf8(frapCSV())); return false; } }, { label: 'Fermer' }] });
  setTimeout(fill, 30);
}

/* série FRAP simulée : cellule, zone blanchie à l'image 7, récupération exponentielle (fraction mobile 0,72, t½ 1,98 s), blanchiment d'acquisition, bruit */
function loadDemoFrap() {
  var W = 96, H = 80, T = 60, dt = 0.5, tb = 6, k = 0.35, mob = 0.72, depth = 0.75, frames = [], seed = 20261129, rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }, gauss = function () { return Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.283185307 * rnd()); };
  for (var t = 0; t < T; t++) { var raw = new Uint16Array(W * H); for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var cell = Math.pow((x - 48) / 36, 2) + Math.pow((y - 40) / 28, 2) < 1, spot = (x - 58) * (x - 58) + (y - 36) * (y - 36) < 64, lvl = cell ? 400 : 0; if (spot && t >= tb) lvl *= (1 - depth) + depth * mob * (1 - Math.exp(-k * (t - tb) * dt)); var v = 20 + lvl * Math.exp(-0.004 * t); raw[y * W + x] = Math.max(0, Math.round(v + Math.sqrt(v) * gauss())); } frames.push({ raw: raw, bits: 16 }); }
  addFromTiff('demo_FRAP_simulee.tif', IO.formats.finish(W, H, frames, { nz: 1, nc: 1, nt: T, order: 'XYZCT', pixel: null, zstep: null, source: 'demo', finterval: dt }));
  toast('Série FRAP simulée chargée (valeurs vraies : fraction mobile 72 %, t½ 1,98 s)'); setTimeout(frapOpen, 500);
}
/* ---- déconvolution 3D d'une pile ---- */
function deconv3D() {
  var img = cur(); if (!img || !img.stack || img.stack.meta.nz < 2) { toast('Ouvrez une pile Z (au moins 2 plans)'); return; }
  var M = img.stack.meta, o = { sxy: 1.2, sz: 1.5, iter: 15 }, msg = h('div', { class: 'tip' }, 'Richardson-Lucy 3D avec une PSF gaussienne. Le résultat s\'ouvre comme une nouvelle pile.');
  if (P.scale && M.zstep && /^(µm|um)$/.test(P.scale.unit)) msg.textContent += ' Astuce : pour un objectif NA 1,4 à 520 nm, sigma XY ≈ ' + SCI.psfSigma(1.4, 520, 1000 / P.scale.ppu).xy.toFixed(2) + ' px.';
  var fld = function (lbl, key, min, max, step) { return h('label', { style: 'display:flex;flex-direction:column;gap:3px;font-size:12px' }, lbl, h('input', { type: 'number', min: min, max: max, step: step, value: o[key], style: 'width:100px', onchange: function () { o[key] = Math.max(min, Math.min(max, parseFloat(this.value) || min)); this.value = o[key]; } })); };
  X.modal({ title: '🔬 Déconvolution 3D : ' + img.name, body: h('div', {}, h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;margin:8px 0' }, fld('Sigma XY (px)', 'sxy', 0.3, 8, 0.1), fld('Sigma Z (plans)', 'sz', 0.3, 8, 0.1), fld('Itérations', 'iter', 1, 100, 1)), msg),
    actions: [{ label: 'Lancer', primary: true, fn: function () { setTimeout(function () { deconv3DRun(img, o); }, 60); } }, { label: 'Annuler' }] });
}
async function deconv3DRun(img, o) {
  var M = img.stack.meta, pl = img.plane || { z: 0, t: 0, c: 0 }, w = img.w, hh = img.h, nz = M.nz, n = w * hh, tip = $('#batchTip');
  if (n * nz > 30e6) { toast('Pile trop volumineuse pour la déconvolution 3D dans le navigateur (' + nz + ' plans de ' + w + '×' + hh + ')'); return; }
  var vol = new Float64Array(n * nz), mn = Infinity, mx = -Infinity, z, i;
  for (z = 0; z < nz; z++) { var pd = planeData(img, z, pl.t, pl.c, 'none'); for (i = 0; i < n; i++) { var v = pd.raw ? pd.raw[i] : pd.rgba[i * 4]; vol[z * n + i] = v; if (v < mn) mn = v; if (v > mx) mx = v; } }
  var k = 1 / ((mx - mn) || 1); for (i = 0; i < vol.length; i++) vol[i] = (vol[i] - mn) * k;
  toast('Déconvolution 3D en cours…'); if (tip) tip.textContent = 'Déconvolution 3D…'; await new Promise(function (r) { setTimeout(r, 40); });
  var t0 = performance.now(), out = SCI.deconvolve(vol, [w, hh, nz], SCI.gaussPSF(o.sxy, o.sz), o.iter), frames = [];
  for (z = 0; z < nz; z++) { var raw = new Float32Array(n); for (i = 0; i < n; i++) raw[i] = out[z * n + i] * (mx - mn) + mn; frames.push({ raw: raw, bits: 32 }); }
  addFromTiff(img.name.replace(/\.[^.]+$/, '') + '_deconv3D.tif', IO.formats.finish(w, hh, frames, { nz: nz, nc: 1, nt: 1, order: 'XYZCT', pixel: null, zstep: M.zstep || null, source: 'deconv' }));
  if (tip) tip.textContent = ''; toast('Déconvolution 3D terminée en ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s : nouvelle pile ouverte');
}
window.LX5 = { loadDemoFrap: loadDemoFrap, runScriptStep: runScriptStep, loadScript: loadScript, frapOpen: frapOpen, frap: function () { return FRAP; }, deconv3DRun: deconv3DRun, scriptOut: function () { return SCRIPT_OUT; }, rawDialog: rawDialog };
