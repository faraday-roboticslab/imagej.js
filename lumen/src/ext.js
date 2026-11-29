/* ================= v0.3 : 32 bits, piles Z/T/C, analyse 3D, plugins, ONNX, interopérabilité ================= */
var IO = window.LumenIO, PL = X.plugins, ONX = X.onnx, $u = function (s) { return s; };

/* ---- enregistrement de fichiers (capacité « downloads » de la plateforme, repli : lien classique) ---- */
X.save = async function (filename, data) {
  var dl = null;
  try { dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null; } catch (e) { dl = null; }
  try {
    if (dl) { await dl.save({ filename: filename, data: data }); toast('Fichier proposé : ' + filename); return true; }
    var blob = new Blob([data]), a = h('a', { href: URL.createObjectURL(blob), download: filename }); document.body.append(a); a.click(); a.remove(); toast('Fichier téléchargé : ' + filename); return true;
  } catch (e) { toast(e && e.code === 'declined' ? 'Enregistrement annulé' : 'Enregistrement impossible : ' + ((e && e.message) || e)); return false; }
};

/* ---- images à partir d'un TIFF lu par IO.readTiff ---- */
function frameRGBA(r, fr) { return fr.rgba ? fr.rgba : IO.rgbaFromRaw(fr.raw, r.w, r.h, r.dmin, r.dmax); }
function addFromTiff(name, r) {
  var f0 = r.frames[0], multi = r.frames.length > 1;
  /* chaque image garde l'échelle écrite dans son propre fichier */
  if (r.meta.pixel && !pendScale) { pendScale = { ppu: r.meta.pixel.ppu, unit: r.meta.pixel.unit }; toast('Échelle lue dans le fichier : 1 px = ' + (1 / r.meta.pixel.ppu).toPrecision(4) + ' ' + r.meta.pixel.unit); }
  addImage(name, r.w, r.h, frameRGBA(r, f0), { raw: f0.raw || null, maxv: r.maxv, minv: r.minv, satv: r.satv, bits: r.bits, stack: multi ? { frames: r.frames, meta: r.meta, r: r } : null });
  if (multi) { toast('Pile de ' + r.frames.length + ' plans : Z ' + r.meta.nz + ' · T ' + r.meta.nt + ' · C ' + r.meta.nc + ' (panneau « Pile »)'); }
}
function planeIndex(M, z, t, c) {
  var dims = M.order.slice(2).split(''), size = { Z: M.nz, C: M.nc, T: M.nt }, k = 0, mul = 1;
  dims.forEach(function (d) { k += (d === 'Z' ? z : d === 'T' ? t : c) * mul; mul *= size[d]; }); return k;
}
/* projection d'un ensemble de plans (même t, c) */
function project(st, idxs, mode) {
  var r = st.r, n = r.w * r.h, fr0 = st.frames[idxs[0]], i, j;
  if (fr0.raw) {
    var out = new Float32Array(n); if (mode === 'max') out.fill(-Infinity);
    for (j = 0; j < idxs.length; j++) { var a = st.frames[idxs[j]].raw; for (i = 0; i < n; i++) out[i] = mode === 'max' ? (a[i] > out[i] ? a[i] : out[i]) : out[i] + a[i]; }
    if (mode !== 'max') for (i = 0; i < n; i++) out[i] /= idxs.length;
    return { raw: out };
  }
  var o = new Uint8ClampedArray(n * 4), acc = new Float32Array(n * 3);
  for (j = 0; j < idxs.length; j++) { var b = st.frames[idxs[j]].rgba; for (i = 0; i < n; i++) for (var c = 0; c < 3; c++) acc[i * 3 + c] = mode === 'max' ? Math.max(acc[i * 3 + c], b[i * 4 + c]) : acc[i * 3 + c] + b[i * 4 + c]; }
  for (i = 0; i < n; i++) { for (var c2 = 0; c2 < 3; c2++) o[i * 4 + c2] = mode === 'max' ? acc[i * 3 + c2] : acc[i * 3 + c2] / idxs.length; o[i * 4 + 3] = 255; }
  return { rgba: o };
}
/* plan courant -> {raw, rgba} (projection éventuelle sur Z) */
function planeData(img, z, t, c, proj) {
  var st = img.stack, M = st.meta, r = st.r, fr;
  if (proj && proj !== 'none' && M.nz > 1) { var idx = []; for (var q = 0; q < M.nz; q++) idx.push(planeIndex(M, q, t, c)); fr = project(st, idx, proj); }
  else fr = st.frames[planeIndex(M, z, t, c)];
  return { raw: fr.raw || null, rgba: frameRGBA(r, fr) };
}
function setPlane(img, z, t, c, proj) {
  var d = planeData(img, z, t, c, proj), comp = !!(img.plane && img.plane.comp) && img.stack.meta.nc > 1, cr = null;
  /* vue composite : tous les canaux en couleurs à l'écran, l'analyse reste faite sur le canal choisi */
  if (comp) { var pls = []; for (var cc = 0; cc < img.stack.meta.nc; cc++) { var dd = planeData(img, z, t, cc, proj); if (!dd.raw) { pls = null; break; } pls.push(dd.raw); } if (pls) cr = IO.composite(pls, img.w, img.h); }
  img.raw = d.raw; img.rgba = cr || new Uint8ClampedArray(d.rgba); img.plane = { z: z, t: t, c: c, proj: proj || 'none', comp: comp };
  img.canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.w, img.h), 0, 0);
  renderImages(); refresh();
}
function tmpImg(img, k) {
  var fr = img.stack.frames[k], r = img.stack.r;
  return Object.assign({}, img, { raw: fr.raw || null, rgba: frameRGBA(r, fr) });
}
function renderStack() {
  var img = cur(), sec = $('#secStack'); if (!img || !img.stack) { sec.style.display = 'none'; return; }
  sec.style.display = ''; var M = img.stack.meta, box = $('#stackBox'); box.innerHTML = '';
  var pl = img.plane || { z: 0, t: 0, c: 0, proj: 'none' };
  function slider(lbl, key, max) {
    if (max <= 1) return;
    var val = h('span', { class: 'v' }, (pl[key] + 1) + ' / ' + max);
    box.append(h('label', {}, lbl), h('div', { class: 'rg' }, h('input', { type: 'range', min: 0, max: max - 1, step: 1, value: pl[key], oninput: function () { val.textContent = (+this.value + 1) + ' / ' + max; }, onchange: function () { pl[key] = +this.value; setPlane(img, pl.z, pl.t, pl.c, pl.proj); } }), val));
  }
  slider('Profondeur Z', 'z', M.nz); slider('Temps T', 't', M.nt); slider('Canal C', 'c', M.nc);
  if (M.nc > 1 && img.stack.frames[0].raw) box.append(h('label', {}, 'Composite'), h('label', { class: 'row', style: 'color:var(--text)' }, h('input', { type: 'checkbox', checked: !!pl.comp, 'aria-label': 'Vue composite', onchange: function () { pl.comp = this.checked; img.plane = pl; setPlane(img, pl.z, pl.t, pl.c, pl.proj); } }), M.nc === 2 ? 'canaux en vert et magenta' : 'un canal par couleur'));
  if (M.nz > 1) box.append(h('label', {}, 'Projection sur Z'), h('select', { onchange: function () { pl.proj = this.value; setPlane(img, pl.z, pl.t, pl.c, pl.proj); } }, [['none', 'Aucune (plan seul)'], ['max', 'Intensité maximale'], ['mean', 'Moyenne']].map(function (o) { return h('option', { value: o[0], selected: pl.proj === o[0] }, o[1]); })));
  box.append(h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'sm', onclick: stackCounts }, '🔢 Compter chaque plan'), M.nt > 1 ? h('button', { class: 'sm', onclick: function () { trackObjects(); } }, '🛰️ Suivre dans le temps') : null, M.nz > 1 ? h('button', { class: 'sm', onclick: function () { view3D(); } }, '🧊 Vue 3D') : null, M.nz > 1 ? h('button', { class: 'sm', onclick: analyze3D }, '🧊 Analyse 3D') : null));
  box.append(h('div', { class: 'tip' }, 'Origine des dimensions : ' + (M.source === 'ome' ? 'OME-TIFF' : M.source === 'imagej' ? 'ImageJ' : M.source === 'czi' ? 'Zeiss CZI' + (M.channels ? ' (canaux : ' + M.channels.join(', ') + ')' : '') : M.source === 'lif' ? 'Leica LIF' + (M.extraDims && M.extraDims.length ? ' (axe T = ' + M.extraDims.join(' × ') + ')' : '') : M.source === 'nd2' ? 'Nikon ND2 (boucles ' + (M.loops || '–') + ')' : /zarr/.test(M.source) ? 'OME-Zarr' : 'à déduire du fichier (toutes les pages traitées comme des plans Z)') + (M.pixel ? ' · 1 px = ' + (1 / M.pixel.ppu).toPrecision(4) + ' ' + M.pixel.unit : '') + (M.zstep ? ' · pas en Z : ' + M.zstep : '') + '.'));
}
function sparkline(vals, labels) {
  var cv = h('canvas', { width: 560, height: 150, style: 'width:100%;max-width:560px' }), g = cv.getContext('2d'), W = 560, H = 150, mx = Math.max.apply(null, vals.concat([1])), L = 36, B = 22;
  var css = getComputedStyle(document.documentElement); g.fillStyle = css.getPropertyValue('--mute').trim() || '#888'; g.strokeStyle = css.getPropertyValue('--acc').trim() || '#2ff'; g.font = '11px sans-serif';
  g.fillText(String(mx), 2, 12); g.fillText('0', 18, H - B); g.lineWidth = 2; g.beginPath();
  vals.forEach(function (v, i) { var x = L + (vals.length > 1 ? i / (vals.length - 1) : 0.5) * (W - L - 10), y = H - B - v / mx * (H - B - 14); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
  vals.forEach(function (v, i) { var x = L + (vals.length > 1 ? i / (vals.length - 1) : 0.5) * (W - L - 10), y = H - B - v / mx * (H - B - 14); g.beginPath(); g.arc(x, y, 3, 0, 6.3); g.fill(); if (vals.length <= 24 || i % Math.ceil(vals.length / 12) === 0) g.fillText(labels[i], x - 6, H - 6); });
  return cv;
}
async function stackCounts() {
  var img = cur(); if (!img || !img.stack) return;
  if (!P.steps.some(function (s) { return s.op === 'analyze' && s.on !== false; })) { toast('Ajoutez une étape d\'analyse de particules'); return; }
  var st = img.stack, M = st.meta, rows = [], tip = $('#batchTip');
  for (var k = 0; k < st.frames.length; k++) {
    tip.textContent = 'Plan ' + (k + 1) + ' / ' + st.frames.length; await new Promise(function (r) { setTimeout(r, 5); });
    var co = IO.coords(k, M), r = await execute(tmpImg(img, k), P), s = r.particles ? r.particles.summary : null;
    rows.push({ k: k, z: co.z + 1, t: co.t + 1, c: co.c + 1, n: r.particles ? r.particles.rows.length : 0, frac: s ? s.fraction : 0 });
  }
  tip.textContent = st.frames.length + ' plans analysés avec le pipeline #' + pipeId() + '.';
  var pl = img.plane || { z: 0, t: 0, c: 0 }, curve = [], labs = [];
  if (M.nt > 1) { for (var t = 0; t < M.nt; t++) { curve.push(rows[planeIndex(M, pl.z, t, pl.c)].n); labs.push(String(t + 1)); } }
  else { for (var z = 0; z < M.nz; z++) { curve.push(rows[planeIndex(M, z, pl.t, pl.c)].n); labs.push(String(z + 1)); } }
  var csv = 'plan;z;t;c;objets;surface_pct\n' + rows.map(function (r) { return [r.k + 1, r.z, r.t, r.c, r.n, r.frac.toFixed(3)].join(';'); }).join('\n');
  var tb = h('table', {}, h('thead', {}, h('tr', {}, ['Plan', 'Z', 'T', 'C', 'Objets', 'Surface %'].map(function (x) { return h('th', {}, x); }))));
  var body = h('tbody', {}); rows.slice(0, 400).forEach(function (r) { body.append(h('tr', {}, [r.k + 1, r.z, r.t, r.c, r.n, r.frac.toFixed(2)].map(function (x) { return h('td', {}, String(x)); }))); }); tb.append(body);
  X.modal({ title: 'Comptage par plan', wide: true, body: h('div', {}, h('p', {}, 'Total tous plans : ' + rows.reduce(function (a, r) { return a + r.n; }, 0) + ' détections 2D. Un même objet 3D est compté dans chaque plan où il apparaît : pour des objets uniques, utilisez l\'analyse 3D.'),
    h('div', { class: 'tip' }, M.nt > 1 ? 'Courbe : objets par instant T (Z ' + (pl.z + 1) + ', canal ' + (pl.c + 1) + ')' : 'Courbe : objets par profondeur Z'), sparkline(curve, labs), h('div', { style: 'max-height:260px;overflow:auto;margin-top:8px' }, tb)),
    actions: [{ label: 'Copier en CSV', primary: true, fn: function () { X.copy(csv, 'Comptage par plan'); return false; } }, { label: 'Fermer' }] });
}
async function analyze3D() {
  var img = cur(); if (!img || !img.stack || img.stack.meta.nz < 2) return;
  var st = img.stack, M = st.meta, pl = img.plane || { z: 0, t: 0, c: 0 }, steps = P.steps.filter(function (s) { return s.op !== 'watershed' && s.op !== 'analyze'; });
  if (!steps.some(function (s) { return s.op === 'threshold' && s.on !== false; }) && !steps.some(function (s) { return (s.op === 'onnx' || s.op === 'plugin' || s.op === 'stardist' || s.op === 'cellpose') && s.on !== false; })) { toast('Ajoutez une étape de seuillage (ou de segmentation)'); return; }
  var masks = [], grays = [], tip = $('#batchTip'), z;
  for (z = 0; z < M.nz; z++) {
    tip.textContent = '3D : plan ' + (z + 1) + ' / ' + M.nz; await new Promise(function (r) { setTimeout(r, 5); });
    var ti = tmpImg(img, planeIndex(M, z, pl.t, pl.c)), r = await execute(ti, { scale: P.scale, steps: steps });
    if (!r.mask) { toast('Le pipeline ne produit pas de masque'); return; }
    masks.push(Uint8Array.from(r.mask)); grays.push(ti.raw ? C.fromRaw(ti.raw, ti.maxv, ti.minv || 0) : C.toChannel(ti.rgba, img.w, img.h, 'gray'));
  }
  var zr = M.zstep && P.scale ? Math.max(0.2, M.zstep * P.scale.ppu) : 1;
  function run(full, minVox, split, sep) { var L = split ? C.watershed3d(masks, img.w, img.h, zr, sep || 4) : C.label3d(masks, img.w, img.h, full), A = C.analyze3d(L, img.w, img.h, M.nz, function (zz) { return grays[zz]; }, { minVox: minVox, excludeEdges: false }); return { L: L, A: A, full: full, split: !!split, sep: sep || 4, zr: zr }; }
  var minVox = Math.max(8, Math.round(((P.steps.filter(function (s) { return s.op === 'analyze'; })[0] || {}).minArea || 30) / 2));
  var out = run(true, minVox); state.stack3d = { out: out, w: img.w, h: img.h, nz: M.nz, name: img.name, t: pl.t, c: pl.c };
  state.stack3d.rerun = function (split, sep) { var o2 = run(true, minVox, split, sep); state.stack3d.out = o2; tip.textContent = o2.A.rows.length + ' objets 3D (pipeline #' + pipeId() + ').'; show3D(img, M, o2, minVox); };
  tip.textContent = out.A.rows.length + ' objets 3D (pipeline #' + pipeId() + ').';
  show3D(img, M, out, minVox);
}
function show3D(img, M, out, minVox) {
  var px = P.scale ? 1 / P.scale.ppu : 1, u = P.scale ? P.scale.unit : 'px', zs = M.zstep && P.scale && true ? M.zstep : null, rows = out.A.rows, ki = img.kint || 1, mn = img.minv || 0;
  var vol = function (r) { return zs ? r.vox * px * px * zs : r.vox; }, vu = zs ? u + '³' : 'voxels';
  var csv = ['id', 'x_' + u, 'y_' + u, 'z_plan', 'voxels', 'volume_' + vu, 'etendue_z_plans', 'diam_eq_vox', 'intensite_moy'].join(';') + '\n' + rows.map(function (r) { return [r.id, (r.x * px).toFixed(3), (r.y * px).toFixed(3), (r.z + 1).toFixed(2), r.vox, vol(r).toFixed(3), r.dz, r.ed.toFixed(2), (r.mean * ki + mn).toFixed(2)].join(';'); }).join('\n');
  var tb = h('table', {}, h('thead', {}, h('tr', {}, ['ID', 'X (' + u + ')', 'Y (' + u + ')', 'Z (plan)', 'Voxels', 'Volume (' + vu + ')', 'Étendue Z'].map(function (x) { return h('th', {}, x); }))));
  var body = h('tbody', {}); rows.slice(0, 300).forEach(function (r) { body.append(h('tr', {}, [r.id, (r.x * px).toFixed(1), (r.y * px).toFixed(1), (r.z + 1).toFixed(1), r.vox, vol(r).toFixed(1), r.dz].map(function (x) { return h('td', {}, String(x)); }))); }); tb.append(body);
  X.modal({ title: 'Analyse 3D · ' + rows.length + ' objets', wide: true, body: h('div', {}, h('p', {}, (out.split ? 'Objets collés séparés par watershed 3D sur carte de distance (distance minimale entre centres : ' + out.sep + ' px, rapport Z / XY : ' + out.zr.toFixed(2) + ')' : 'Composantes connexes en 3D (' + (out.full ? '26' : '6') + ' voisins)') + ', objets de moins de ' + minVox + ' voxels ignorés, pipeline 2D appliqué plan par plan sans watershed 2D.' + (zs ? '' : ' Pas en Z inconnu : volumes exprimés en voxels.')),
    (function () { var sv = h('span', { class: 'v' }, String(out.sep)), rg = h('input', { type: 'range', min: 2, max: 12, step: 1, value: out.sep, oninput: function () { sv.textContent = this.value; } }); return h('div', { class: 'row', style: 'margin:6px 0 10px;align-items:center;gap:10px' }, h('button', { class: 'sm' + (out.split ? '' : ' pri'), onclick: function () { state.stack3d.rerun(!out.split || +rg.value !== out.sep, +rg.value); } }, out.split ? '↻ Recalculer / annuler la séparation' : '✂️ Séparer les objets collés (3D)'), h('span', {}, 'Distance min. entre centres'), rg, sv, h('span', {}, 'px')); })(), h('div', { style: 'max-height:300px;overflow:auto' }, tb)),
    actions: [{ label: 'Copier en CSV', primary: true, fn: function () { X.copy(csv, 'Objets 3D'); return false; } }, { label: 'Fermer' }] });
}

/* ---- lecture de fichiers : TIFF avancé puis repli ---- */
async function addFiles(files) {
  var n = 0;
  for (var i = 0; i < files.length; i++) {
    var f = files[i];
    try {
      var tiff = /\.tiff?$/i.test(f.name) || /\.ome\.tiff?$/i.test(f.name) || f.type === 'image/tiff';
      if (/\.onnx$/i.test(f.name)) { await loadOnnx(f); continue; }
      if (/\.lumen$/i.test(f.name)) { await projectOpen(await f.arrayBuffer(), f.name); continue; }
      if (/\.json$/i.test(f.name)) { var jo = JSON.parse(await f.text()); if (jo && jo.lumenTP) tpStart(jo); else if (jo && Array.isArray(jo.steps)) { var js = sanitize(jo); if (js.hasCode) throw new Error('ce pipeline contient du code : importez-le par Pipeline > Importer un pipeline pour le vérifier d\'abord'); P.steps = js.steps; if (js.scale) P.scale = js.scale; renderSteps(); schedule(); toast('Pipeline importé ✓'); } else throw new Error('fichier JSON non reconnu : LUMEN attend un pipeline ou un TP'); continue; }
      if (/\.geojson$/i.test(f.name)) { await importGeoJSON(f); continue; }
      if (/\.(czi|lif|nd2)$/i.test(f.name)) { n += await openNative(f); continue; }
      if (/\.(svs|ndpi|scn|bif|qptiff)$/i.test(f.name) || (tiff && (f.size > 60e6))) { if (await maybeSlide(f)) continue; }
      if (/\.(oib|oif|lsm|vsi|mrxs|ims|lei|zvi)$/i.test(f.name)) { bioFormats(f.name); continue; }
      if (ITKX.EXT.test(f.name)) { await itkOpen(f); n++; continue; }
      if (/\.(ijm|groovy|py|jy)$/i.test(f.name)) { loadScript(f.name, await f.text()); continue; }
      if (new RegExp('\\.(' + IO.formats.EXT2.join('|').replace(/\./g, '\\.') + ')$', 'i').test(f.name)) { try { addFromTiff(f.name, IO.formats.read2(await f.arrayBuffer(), f.name)); } catch (e2) { /* DICOM compressé (JPEG, JPEG 2000, JPEG-LS, RLE) : décodé par ITK-Wasm */ if (/DICOM compressé/.test(e2.message)) await itkOpen(f); else throw e2; } n++; continue; }
      if (/\.js$/i.test(f.name)) { var src = await f.text(); await addPlugin(src, true); continue; }
      if (tiff) addFromTiff(f.name, IO.readTiff(await f.arrayBuffer(), {}));
      else { var im; try { im = await decodeBitmap(f); } catch (eb) { var bb = await f.arrayBuffer(); if (IO.formats.sniff2(bb, f.name)) { addFromTiff(f.name, IO.formats.read2(bb, f.name)); n++; continue; } throw new Error('format non reconnu ; pour un fichier sans en-tête : menu Fichier > Importer un fichier brut'); } addImage(f.name, im.w, im.h, im.rgba, { jpeg: /\.jpe?g$/i.test(f.name) || f.type === 'image/jpeg' }); }
      n++;
    } catch (e) { X.errors.push({ t: new Date().toISOString(), ctx: f.name, raw: String(e && e.stack || e) }); toast('Lecture impossible : ' + f.name + '. ' + X.friendly(e, 'fichier')); }
  }
  if (n) toast(n + ' image(s) chargée(s)');
}

/* ---- passerelle Bio-Formats ---- */
function bioFormats(name) {
  var cmd = 'bfconvert -compression Uncompressed "' + (name || 'mon_fichier.czi') + '" "converti.ome.tiff"';
  X.modal({ title: 'Autres formats propriétaires (OIB, LSM, VSI, MRXS…)', body: h('div', {},
    h('p', {}, 'LUMEN lit nativement TIFF, OME-TIFF, OME-Zarr, Zeiss CZI (non compressé et zstd), Leica LIF, Nikon ND2 (v3) et les lames SVS / TIFF pyramidal. Pour les autres formats fermés, ou un CZI compressé en JPEG-XR, convertissez d\'abord avec Bio-Formats, puis déposez le résultat ici :'),
    h('div', { class: 'alert ok' }, h('span', {}, '1️⃣'), h('span', {}, h('b', {}, 'Fiji : '), 'Fichier > Ouvrir (Bio-Formats), puis Fichier > Enregistrer sous > OME-TIFF.')),
    h('div', { class: 'alert ok' }, h('span', {}, '2️⃣'), h('span', {}, h('b', {}, 'Ligne de commande (outils Bio-Formats) : '), h('code', {}, cmd))),
    h('p', { class: 'tip' }, 'Les lames entières SVS et TIFF pyramidal s\'ouvrent directement (Fichier > Ouvrir une lame entière). MRXS et VSI : convertissez-les en TIFF pyramidal avec QuPath ou vips.')),
    actions: [{ label: 'Copier la commande', primary: true, fn: function () { X.copy(cmd, 'Commande bfconvert'); return false; } }, { label: 'Fermer' }] });
}

/* ---- plugins JavaScript ---- */
async function addPlugin(src, addStep) {
  var def = await PL.add(src); toast('Plugin « ' + def.name + ' » chargé');
  if (addStep) { var s = S('plugin', { pid: def.id, src: src, hash: PL.fnv(src), params: defParams(def) }); P.steps.push(s); renderSteps(); schedule(); }
  return def;
}
function defParams(def) { var o = {}; def.params.forEach(function (p) { o[p.k] = p.def !== undefined ? p.def : (p.min !== undefined ? p.min : 0); }); return o; }
function pluginModal() {
  var ta = h('textarea', { spellcheck: false, style: 'height:290px' }); ta.value = PL.EXAMPLES.median;
  X.modal({ title: '🧩 Plugin JavaScript', body: h('div', {}, h('p', {}, 'Un plugin est un fichier JavaScript qui appelle ', h('code', {}, 'LumenPlugin({...})'), '. Il s\'exécute dans un Worker isolé (sans accès à la page), avec le tableau de pixels en entrée. Ne chargez que du code que vous avez lu.'), ta,
    h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'sm', onclick: function () { ta.value = PL.EXAMPLES.median; } }, 'Exemple : filtre médian'), h('button', { class: 'sm', onclick: function () { ta.value = PL.EXAMPLES.sigma; } }, 'Exemple : seuil k·σ'))),
    actions: [{ label: 'Ajouter au pipeline', primary: true, fn: function () { addPlugin(ta.value, true).catch(function (e) { toast('Plugin refusé : ' + e.message); }); } }, { label: 'Annuler' }] });
}
function pluginUI(st, card) {
  var box = h('div', { class: 'ctl' }), def = PL.defs[st.pid] && PL.defs[st.pid].def;
  if (!def) { box.append(h('div', { class: 'tip warn' }, 'Plugin « ' + (st.pid || '?') + ' » non chargé.'), h('button', { class: 'sm', onclick: function () { if (st.src) addPlugin(st.src, false).then(function () { renderSteps(); schedule(); }, function (e) { toast(e.message); }); else pluginModal(); } }, st.src ? 'Recharger depuis le pipeline' : 'Ajouter un plugin')); card.append(box); return; }
  box.append(h('label', {}, def.name + ' · ' + (def.kind === 'gray' ? 'image → image' : def.kind === 'mask' ? 'masque → masque' : 'image → masque')));
  def.params.forEach(function (p) {
    if (p.t === 'sel' && p.o) { box.append(h('label', {}, p.l), h('select', { onchange: function () { st.params[p.k] = this.value; schedule(); } }, p.o.map(function (o) { return h('option', { value: o[0], selected: String(st.params[p.k]) === String(o[0]) }, o[1]); }))); return; }
    var val = h('span', { class: 'v' }, st.params[p.k] + (p.u || ''));
    box.append(h('label', {}, p.l), h('div', { class: 'rg' }, h('input', { type: 'range', min: p.min, max: p.max, step: p.step || 1, value: st.params[p.k], oninput: function () { st.params[p.k] = parseFloat(this.value); val.textContent = st.params[p.k] + (p.u || ''); schedule(); } }), val));
  });
  box.append(h('div', { class: 'tip' }, 'Empreinte du code : ' + st.hash)); card.append(box);
}

/* ---- modèles ONNX (apprentissage profond local) ---- */
async function loadOnnx(file) {
  toast('Chargement du modèle ' + file.name + '…'); var m = await ONX.addModel(file); toast('Modèle chargé : ' + m.name + ' (' + (m.size / 1048576).toFixed(1) + ' Mo)');
  var step = P.steps.filter(function (s) { return s.op === 'onnx' && !s.model; })[0] || S('onnx'); step.model = m.name; step.sha = m.sha; if (P.steps.indexOf(step) < 0) P.steps.push(step); renderSteps(); schedule();
}
function pickOnnx() { var inp = h('input', { type: 'file', accept: '.onnx', style: 'display:none', onchange: function () { if (inp.files[0]) loadOnnx(inp.files[0]).catch(function (e) { toast('Modèle refusé : ' + e.message); }); inp.remove(); } }); document.body.append(inp); inp.click(); }
function onnxUI(st, card) {
  var box = h('div', { class: 'ctl' }), names = Object.keys(ONX.models);
  box.append(h('label', {}, 'Modèle'));
  if (names.length) box.append(h('select', { onchange: function () { st.model = this.value; st.sha = ONX.models[this.value].sha; schedule(); } }, [h('option', { value: '' }, '(choisir)')].concat(names.map(function (n) { return h('option', { value: n, selected: st.model === n }, n); }))));
  else box.append(h('div', { class: 'tip warn' }, st.model ? 'Modèle « ' + st.model + ' » à recharger (empreinte ' + st.sha + ').' : 'Aucun modèle chargé.'));
  box.append(h('button', { class: 'sm', onclick: pickOnnx }, '📂 Charger un modèle .onnx'));
  card.append(box);
}

/* ---- étape Python personnalisée ---- */
function pyUI(st, card) {
  var ta = h('textarea', { spellcheck: false, style: 'width:100%;height:150px;font:12px var(--mono)' }), t2 = null; ta.value = st.code || '';
  ta.oninput = function () { st.code = ta.value; clearTimeout(t2); t2 = setTimeout(schedule, 700); };
  card.append(h('div', { class: 'ctl' }, ta, h('div', { class: 'row', style: 'margin-top:6px' }, h('button', { class: 'sm', onclick: function () { ta.value = st.code = X.PY_TEMPLATE; schedule(); } }, 'Exemple'), E.ready ? null : h('button', { class: 'sm pri', onclick: function () { useEngine('py'); } }, '🐍 Charger Python')),
    h('div', { class: 'tip' }, 'Fonction process(gray, mask) : np, ndi, filters, measure, morphology, segmentation, feature, restoration sont disponibles. Exécuté seulement avec le moteur Python.')));
}

/* ---- pack d'interopérabilité ---- */
async function exportPack() {
  var img = cur(); if (!img || !res || !res.particles || !res.particles.rows.length) { toast('Lancez d\'abord une analyse de particules'); return; }
  var rows = res.particles.rows, labels = Int32Array.from(res.particles.labels), w = img.w, ht = img.h, base = img.name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_'), k = P.scale ? 1 / P.scale.ppu : 1, files = [], enc = IO.utf8;
  var u16 = new Uint16Array(w * ht), i; for (i = 0; i < u16.length; i++) u16[i] = Math.min(65535, labels[i]);
  var m8 = new Uint8Array(w * ht); if (res.mask) for (i = 0; i < m8.length; i++) m8[i] = res.mask[i] ? 255 : 0;
  var ropt = P.scale ? { resolution: P.scale.ppu, unit: P.scale.unit } : {};
  var rings = C.rings(labels, w, ht);
  files.push({ name: 'LISEZ-MOI.txt', data: enc(readme(base)) });
  files.push({ name: 'particules.csv', data: enc(toTable([{ name: dname(state.cur), rows: rows, kint: img.kint, minv: img.minv }], ',')) });
  files.push({ name: 'cellprofiler_objets.csv', data: enc(IO.cpTable([{ name: dname(state.cur), rows: rows, maxv: img.raw ? img.maxv : 0, minv: img.minv || 0 }])) });
  files.push({ name: 'etiquettes.tif', data: IO.writeTiff([u16], w, ht, ropt) });
  files.push({ name: 'masque.tif', data: IO.writeTiff([m8], w, ht, ropt) });
  files.push({ name: 'qupath_objets.geojson', data: enc(IO.geojson(rings, rows, base, P.scale ? P.scale.ppu : 0, P.scale ? P.scale.unit : 'px', img.kint, img.minv)) });
  files.push({ name: 'qupath_annotations.geojson', data: enc(IO.geojson(rings, rows, base, P.scale ? P.scale.ppu : 0, P.scale ? P.scale.unit : 'px', img.kint, img.minv, 'annotation')) });
  files.push({ name: 'fiji_rois.ijm', data: enc(IO.ijmRois(rings, rows, img.name)) });
  files.push({ name: 'fiji_pipeline.ijm', data: enc(IO.ijmPipeline(P.steps, pipeId(), P.scale)) });
  files.push({ name: 'lumen_pipeline.py', data: enc(IO.pyScript(P.steps, pipeId(), P.scale, window.LX_PYSRC)) });
  files.push({ name: 'pipeline.json', data: enc(pipeJSON()) });
  files.push({ name: 'rapport.md', data: enc(reportMD()) });
  var s3 = state.stack3d; if (s3 && s3.name === img.name) {
    var n = s3.w * s3.h, planes = [], z; for (z = 0; z < s3.nz; z++) { var pz = new Uint16Array(n), L = s3.out.A.labels; for (i = 0; i < n; i++) pz[i] = Math.min(65535, L[z * n + i]); planes.push(pz); }
    files.push({ name: 'etiquettes_3d.tif', data: IO.writeTiff(planes, s3.w, s3.h, Object.assign({}, ropt, { zstep: img.stack && img.stack.meta.zstep })) });
  }
  rows.forEach(function (r) { if (r.cls !== undefined) { r.clsName = TR(MLS.ocls[r.cls].n); r.clsColor = MLS.ocls[r.cls].c; } else { delete r.clsName; delete r.clsColor; } });
  if (res.ocOk) { files = files.filter(function (f) { return !/^qupath_/.test(f.name); }); files.push({ name: 'qupath_objets.geojson', data: enc(IO.geojson(rings, rows, base, P.scale ? P.scale.ppu : 0, P.scale ? P.scale.unit : 'px', img.kint, img.minv)) }, { name: 'qupath_annotations.geojson', data: enc(IO.geojson(rings, rows, base, P.scale ? P.scale.ppu : 0, P.scale ? P.scale.unit : 'px', img.kint, img.minv, 'annotation')) }); }
  (await packExtras(img, rows, labels)).forEach(function (f) { files.push(f); });
  var zip = IO.zip(files); if (await X.save('lumen_pack_' + base + '.zip', zip)) X.missions.award('report');
}
function readme(base) {
  return ['PACK D\'INTEROPÉRABILITÉ LUMEN (Faraday Lab)', 'Image : ' + base + ' · pipeline n° ' + pipeId(), '',
    'particules.csv : mesures (séparateur virgule).',
    'cellprofiler_objets.csv : mêmes objets avec les noms de colonnes de CellProfiler (AreaShape_*, Intensity_*) pour fusion dans vos tableaux.',
    'etiquettes.tif : image d\'étiquettes 16 bits, un identifiant par objet. S\'ouvre dans Fiji, napari (couche Labels), QuPath et scikit-image.',
    'masque.tif : masque binaire 0/255.',
    'qupath_objets.geojson : contours exacts des objets au format GeoJSON, importables dans QuPath (glisser le fichier sur l\'image, ou Objets > Import objects).',
    'fiji_rois.ijm : macro ImageJ/Fiji qui recrée les contours (ouvrez l\'image puis Plugins > Macros > Run).',
    'fiji_pipeline.ijm : équivalent APPROXIMATIF du pipeline pour ImageJ/Fiji. Comparez les comptages avant de conclure.',
    'lumen_pipeline.py : script autonome (NumPy, SciPy, scikit-image) qui rejoue le pipeline hors du navigateur : python lumen_pipeline.py image.tif',
    'pipeline.json et rapport.md : pipeline complet et rapport reproductible.',
    'etiquettes_3d.tif (si présent) : étiquettes de l\'analyse 3D, une page par plan Z.',
    'image.ome.tif et etiquettes.ome.tif : image d\'origine et étiquettes au format OME-TIFF (taille physique des pixels et traçabilité dans les métadonnées OME-XML).',
    'provenance.json : version de LUMEN, empreinte du pipeline, paramètres de chaque étape, empreinte SHA-256 des pixels de l\'image, échelle, date.',
    'qupath_regions.geojson et mesures_par_region.csv (si des régions sont tracées) : régions nommées et classées, mesures par région.',
    'classes.csv (si des objets sont classés) : classe et confiance de chaque objet ; les classes figurent aussi dans les GeoJSON.', '',
    'Statut des tests : la lecture/écriture TIFF, le ZIP et le script Python ont été vérifiés contre tifffile, zipfile, NumPy et scikit-image. Les imports dans QuPath et Fiji suivent les formats documentés mais n\'ont pas été testés dans ces logiciels.'].join('\n');
}
function interopModal() {
  X.modal({ title: '🔌 Interopérabilité', body: h('div', {},
    h('p', {}, 'LUMEN s\'insère dans la chaîne d\'outils existante au lieu de la remplacer :'),
    h('div', { class: 'alert ok' }, h('span', {}, '⬇️'), h('span', {}, h('b', {}, 'Entrées : '), 'TIFF 8/16/32 bits, OME-TIFF, piles ImageJ (échelle et pas Z lus dans le fichier), PNG/JPG/WebP, Zeiss CZI, Leica LIF, Nikon ND2 (lecture native), lames entières SVS / TIFF pyramidal / OME-Zarr multiéchelle, OME-Zarr v2 et v3 (Blosc, zstd, sharding), modèles ONNX, plugins JavaScript.')),
    h('div', { class: 'alert ok' }, h('span', {}, '⬆️'), h('span', {}, h('b', {}, 'Sorties (pack ZIP) : '), 'GeoJSON pour QuPath, macros ROI et pipeline pour Fiji, CSV CellProfiler, étiquettes TIFF pour napari, script Python autonome.')),
    h('div', { class: 'alert warn' }, h('span', {}, '⚠️'), h('span', {}, 'Cellpose et StarDist complets exigent leur post-traitement : LUMEN seuille la carte de probabilité d\'un modèle ONNX, sans reconstruire les instances comme ces outils.'))),
    actions: [{ label: '📦 Exporter le pack', primary: true, fn: exportPack }, { label: '🔄 Formats propriétaires', fn: function () { bioFormats(); } }, { label: 'Fermer' }] });
}
