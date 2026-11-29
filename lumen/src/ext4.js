
/* ================= v0.7 : aller-retour QuPath (GeoJSON), vue 3D, Cellpose (modèle fourni par l'utilisateur) ================= */
async function importGeoJSON(file) {
  var img = cur(); if (!img) { toast('Ouvrez d\'abord l\'image correspondante'); return; }
  var objs; try { objs = C.parseGeoJSON(await file.text()); } catch (e) { toast('GeoJSON illisible : ' + e.message); return; }
  if (!objs.length) { toast('Aucun objet dans ce fichier'); return; }
  var np = objs.filter(function (o) { return o.kind === 'polygon'; }).length, npt = objs.length - np, out = objs.filter(function (o) { return o.x < 0 || o.y < 0 || o.x > img.w || o.y > img.h; }).length;
  var cls = {}; objs.forEach(function (o) { var k = o.cls || o.type || 'sans classe'; cls[k] = (cls[k] || 0) + 1; });
  state.imported = { name: file.name, objs: objs, image: img.name };
  X.modal({ title: '📥 ' + objs.length + ' objets importés', body: h('div', {},
    h('p', {}, h('b', {}, file.name), ' : ' + np + ' polygone(s), ' + npt + ' point(s). Classes : ' + Object.keys(cls).map(function (k) { return k + ' (' + cls[k] + ')'; }).join(', ') + '.'),
    out ? h('div', { class: 'alert warn' }, h('span', {}, '⚠️'), h('span', {}, out + ' objet(s) hors de l\'image « ' + img.name + ' » (' + img.w + '×' + img.h + ' px) : vérifiez que c\'est la bonne image. Les coordonnées GeoJSON de QuPath sont en pixels de la pleine résolution.')) : null,
    h('p', { class: 'tip' }, 'Référence : les centres des objets deviennent le comptage de référence, et l\'onglet Qualité donne précision, rappel et F1 de votre pipeline. Mesurer : LUMEN mesure aire et intensité à l\'intérieur des contours importés.')),
    actions: [{ label: '✅ Utiliser comme référence (F1)', primary: true, fn: function () { geoAsReference(); } }, { label: '📏 Mesurer ces objets', fn: function () { geoMeasure(); return false; } }, { label: 'Fermer' }] });
}
function geoAsReference() {
  var img = cur(), I = state.imported; if (!img || !I) return;
  img.clicks = I.objs.filter(function (o) { return o.x >= 0 && o.y >= 0 && o.x <= img.w && o.y <= img.h; }).map(function (o) { return { x: o.x, y: o.y }; });
  refresh().then(function () { showTab('qc'); var q = matchClicks(img); toast(img.clicks.length + ' objets de référence' + (q ? ' · F1 = ' + q.f1.toFixed(2) : '')); });
}
function geoLabels(img, objs) { var lab = new Int32Array(img.w * img.h), n = 0; objs.forEach(function (o) { if (o.kind !== 'polygon') return; n++; C.fillRings(lab, img.w, img.h, o.rings, n); }); return { labels: lab, n: n }; }
function geoMeasure() {
  var img = cur(), I = state.imported; if (!img || !I) return null; var G = geoLabels(img, I.objs); if (!G.n) { toast('Aucun polygone à mesurer (points seulement)'); return null; }
  var gray = img.raw ? C.fromRaw(img.raw, img.maxv, img.minv || 0) : C.toChannel(img.rgba, img.w, img.h, 'gray'), k = P.scale ? 1 / P.scale.ppu : 1, u = P.scale ? P.scale.unit : 'px';
  var A = new Float64Array(G.n + 1), S = new Float64Array(G.n + 1), i; for (i = 0; i < G.labels.length; i++) { var L = G.labels[i]; if (L) { A[L]++; S[L] += gray[i]; } }
  var polys = I.objs.filter(function (o) { return o.kind === 'polygon'; }), rows = polys.map(function (o, j) { var a = A[j + 1]; return { id: j + 1, name: o.name, cls: o.cls, x: o.x * k, y: o.y * k, areaPx: a, area: a * k * k, mean: a ? S[j + 1] / a * (img.kint || 1) + (img.minv || 0) : 0 }; });
  var csv = 'id;nom;classe;x_' + u + ';y_' + u + ';aire_px;aire_' + u + '2;intensite_moyenne\n' + rows.map(function (r) { return [r.id, r.name, r.cls, r.x.toFixed(2), r.y.toFixed(2), r.areaPx, r.area.toFixed(3), r.mean.toFixed(3)].join(';'); }).join('\n');
  var tb = h('table', {}, h('thead', {}, h('tr', {}, ['ID', 'Nom', 'Classe', 'Aire (' + u + '²)', 'Intensité moy.'].map(function (x) { return h('th', {}, x); })))), body = h('tbody', {});
  rows.slice(0, 400).forEach(function (r) { body.append(h('tr', {}, [r.id, r.name, r.cls, r.area.toFixed(2), r.mean.toFixed(2)].map(function (x) { return h('td', {}, String(x)); }))); }); tb.append(body);
  X.modal({ title: '📏 ' + rows.length + ' objets importés mesurés', wide: true, body: h('div', {}, h('p', { class: 'tip' }, 'Aire et intensité moyenne mesurées par LUMEN à l\'intérieur des contours de « ' + I.name + ' », dans les unités d\'origine de l\'image.'), h('div', { style: 'max-height:340px;overflow:auto' }, tb)),
    actions: [{ label: 'Copier en CSV', primary: true, fn: function () { X.copy(csv, 'Objets importés'); return false; } }, { label: 'Fermer' }] });
  state.imported.rows = rows; return rows;
}
function pickGeoJSON() { var inp = h('input', { type: 'file', accept: '.geojson,.json', style: 'display:none', onchange: function () { if (inp.files[0]) importGeoJSON(inp.files[0]); inp.remove(); } }); document.body.append(inp); inp.click(); }

/* ---- vue 3D : projection du maximum d'intensité, rotation à la souris ---- */
function view3D() {
  var img = cur(); if (!img || !img.stack || img.stack.meta.nz < 2) { toast('Ouvrez une pile avec plusieurs plans Z'); return; }
  var M = img.stack.meta, pl = img.plane || { z: 0, t: 0, c: 0 }, r = img.stack.r, ds = Math.max(1, Math.ceil(Math.max(img.w, img.h) / 192)), w = Math.floor(img.w / ds), hh = Math.floor(img.h / ds), nz = M.nz;
  var zr = (M.zstep && P.scale ? M.zstep * P.scale.ppu : 1) / ds, vol = new Uint8Array(w * hh * nz), lo = r.dmin != null ? r.dmin : 0, kk = 255 / Math.max(1e-9, (r.dmax != null ? r.dmax : 255) - lo);
  for (var z = 0; z < nz; z++) { var fr = img.stack.frames[planeIndex(M, z, pl.t, pl.c)]; for (var y = 0; y < hh; y++) for (var x = 0; x < w; x++) { var si = (y * ds) * img.w + x * ds, v = fr.raw ? (fr.raw[si] - lo) * kk : fr.rgba[si * 4]; vol[(z * hh + y) * w + x] = v < 0 ? 0 : v > 255 ? 255 : v; } }
  var S = Math.ceil(Math.sqrt(w * w + hh * hh + nz * zr * nz * zr)) + 2, cv = h('canvas', { width: S, height: S, style: 'width:100%;max-width:560px;display:block;margin:0 auto;background:#000;border-radius:8px;cursor:grab;touch-action:none;image-rendering:pixelated' }), ang = { a: 0.5, b: 0.3 }, gamma = 0.7, lut = new Uint8Array(256);
  for (var q = 0; q < 256; q++) lut[q] = Math.round(255 * Math.pow(q / 255, gamma));
  function draw() {
    var g = cv.getContext('2d'), im = g.createImageData(S, S), buf = new Uint8Array(S * S), ca = Math.cos(ang.a), sa = Math.sin(ang.a), cb = Math.cos(ang.b), sb = Math.sin(ang.b), cx = w / 2, cy = hh / 2, cz = nz / 2, c0 = S / 2;
    for (var z = 0; z < nz; z++) { var Z = (z - cz) * zr; for (var y = 0; y < hh; y++) { var Y = y - cy, o = (z * hh + y) * w; for (var x = 0; x < w; x++) { var v = vol[o + x]; if (v < 12) continue; var X1 = x - cx, xr = X1 * ca + Z * sa, zr2 = -X1 * sa + Z * ca, yr = Y * cb - zr2 * sb, sx = (xr + c0) | 0, sy = (yr + c0) | 0, bi = sy * S + sx; if (v > buf[bi]) buf[bi] = v; if (v > buf[bi + 1]) buf[bi + 1] = v; if (v > buf[bi + S]) buf[bi + S] = v; } } }
    for (var i = 0; i < S * S; i++) { var t = lut[buf[i]]; im.data[i * 4] = t * 0.55; im.data[i * 4 + 1] = t; im.data[i * 4 + 2] = t * 0.9; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
  }
  var drag = null, spin = null;
  cv.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, a: ang.a, b: ang.b }; cv.setPointerCapture(e.pointerId); if (spin) { clearInterval(spin); spin = null; } });
  cv.addEventListener('pointermove', function (e) { if (!drag) return; ang.a = drag.a + (e.clientX - drag.x) * 0.01; ang.b = Math.max(-1.5, Math.min(1.5, drag.b + (e.clientY - drag.y) * 0.01)); draw(); });
  cv.addEventListener('pointerup', function () { drag = null; });
  X.modal({ title: '🧊 Vue 3D · ' + img.w + '×' + img.h + '×' + nz, body: h('div', {}, cv, h('p', { class: 'tip', style: 'margin-top:8px' }, 'Projection du maximum d\'intensité (' + w + '×' + hh + '×' + nz + ' voxels affichés, rapport Z / XY ' + (zr * ds).toFixed(2) + '). Glissez pour tourner. Aperçu visuel : pas de mesure sur cette vue.')),
    actions: [{ label: '⟳ Rotation automatique', fn: function () { if (spin) { clearInterval(spin); spin = null; } else spin = setInterval(function () { if (!document.body.contains(cv) || cv.offsetParent === null) { clearInterval(spin); spin = null; return; } ang.a += 0.03; draw(); }, 40); return false; } }, { label: 'Fermer', primary: true }], onClose: function () { if (spin) clearInterval(spin); } });
  draw(); state.view3d = { ang: ang, draw: draw, canvas: cv, dims: [w, hh, nz], zr: zr * ds };
}

/* ---- Cellpose : étape de pipeline, modèle ONNX fourni par l'utilisateur ---- */
function cellposeUI(st, card) {
  var box = h('div', { class: 'ctl' }), names = Object.keys(ONX.models);
  box.append(h('label', {}, 'Modèle Cellpose (ONNX)'));
  if (names.length) box.append(h('select', { onchange: function () { st.model = this.value; st.sha = this.value ? ONX.models[this.value].sha : ''; schedule(); } }, [h('option', { value: '' }, '(choisir)')].concat(names.map(function (n) { return h('option', { value: n, selected: st.model === n }, n); }))));
  else box.append(h('div', { class: 'tip warn' }, st.model ? 'Modèle « ' + st.model + ' » à recharger (empreinte ' + st.sha + ').' : 'Aucun modèle chargé.'));
  box.append(h('button', { class: 'sm', onclick: function () { var inp = h('input', { type: 'file', accept: '.onnx', style: 'display:none', onchange: function () { var f = inp.files[0]; inp.remove(); if (!f) return; ONX.addModel(f).then(function (m) { st.model = m.name; st.sha = m.sha; renderSteps(); schedule(); toast('Modèle « ' + m.name + ' » chargé'); }, function (e) { toast('Modèle refusé : ' + e.message); }); } }); document.body.append(inp); inp.click(); } }, '📂 Charger un modèle Cellpose .onnx'),
    h('button', { class: 'sm', onclick: cellposeHelp }, 'Comment l\'obtenir ?'));
  card.append(box);
}
function cellposeHelp() {
  var cmd = 'pip install "cellpose<4" onnx\npython convert_cellpose_onnx.py cyto3      # ou : nuclei, ou le chemin de votre modèle entraîné';
  X.modal({ title: 'Cellpose dans LUMEN', body: h('div', {},
    h('p', {}, 'LUMEN exécute le réseau Cellpose (ONNX) dans le navigateur et reconstruit les cellules à partir des flux, comme le logiciel d\'origine. Le fichier de poids n\'est pas fourni avec LUMEN.'),
    h('div', { class: 'alert warn' }, h('span', {}, '⚖️'), h('span', {}, 'Licence : le code de Cellpose est en BSD-3, mais ses modèles pré-entraînés (cyto, cyto2, cyto3, nuclei, Cellpose-SAM) ont été entraînés sur des données en CC-BY-NC. Leurs auteurs les signalent comme réservés à un usage non commercial. Vérifiez votre cadre d\'usage, ou utilisez un modèle entraîné sur vos propres images.')),
    h('p', {}, 'Conversion (une fois, sur votre poste, script fourni dans le dépôt LUMEN : ', h('code', {}, 'lumen/tests/fixtures/convert_cellpose_onnx.py'), ') :'), h('pre', { style: 'white-space:pre-wrap;font:12px var(--mono);background:var(--panel2);padding:10px;border-radius:8px' }, cmd),
    h('p', { class: 'tip' }, 'Cellpose-SAM (v4) pèse plus d\'un gigaoctet : il n\'est pas adapté au navigateur. Les modèles Cellpose 1 à 3 (environ 26 Mo) le sont.')),
    actions: [{ label: 'Copier les commandes', primary: true, fn: function () { X.copy(cmd, 'Commandes'); return false; } }, { label: 'Fermer' }] });
}
window.LX3.importGeoJSON = importGeoJSON; window.LX3.geoAsReference = geoAsReference; window.LX3.geoMeasure = geoMeasure; window.LX3.view3D = view3D; window.LX3.cellposeHelp = cellposeHelp;
