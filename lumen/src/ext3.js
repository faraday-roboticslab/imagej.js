
/* ================= v0.5 : formats natifs CZI / LIF / ND2, lames entières ================= */
var FMT = IO.formats, WSI = IO.wsi;
(function () {
  var css = '.wsi{position:fixed;inset:0;z-index:60;background:var(--vp);display:flex;flex-direction:column}' +
    '.wsi .bar{display:flex;gap:6px;align-items:center;padding:8px 10px;background:var(--panel);border-bottom:1px solid var(--line);flex-wrap:wrap}' +
    '.wsi .bar .t{font-weight:600;margin-right:8px;max-width:30vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wsi .bar .sp{flex:1}' +
    '.wsi .bar .m{font:12px var(--mono);color:var(--mute)}.wsi canvas.view{flex:1;width:100%;min-height:0;cursor:grab;touch-action:none;display:block}' +
    '.wsi .prog{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);background:var(--panel2);border:1px solid var(--line);border-radius:10px;padding:10px 14px;box-shadow:var(--shadow);display:none;gap:10px;align-items:center}' +
    '.wsi .mini{position:absolute;right:14px;bottom:48px;border:1px solid var(--line);background:#000;box-shadow:var(--shadow)}';
  var st = document.createElement('style'); st.textContent = css; document.head.append(st);
})();

/* ---- formats propriétaires : lecture native ---- */
async function openNative(f) {
  var buf = await f.arrayBuffer(), kind = FMT.sniff(buf, f.name);
  if (kind === 'lif') {
    var list = FMT.lifImages(buf), n = 0;
    for (var s = 0; s < Math.min(list.length, 16); s++) { try { var r = FMT.readLIF(buf, { series: s }); addFromTiff(f.name + ' · ' + list[s].name, r); n++; } catch (e) { toast('Série « ' + list[s].name + ' » ignorée : ' + e.message); } }
    if (list.length > 16) toast(list.length + ' séries : les 16 premières sont ouvertes');
    return n;
  }
  if (kind === 'czi') {
    var r0 = FMT.readCZI(buf, {}), sc = r0.meta.scenes || 1; addFromTiff(f.name + (sc > 1 ? ' · scène 1' : ''), r0);
    for (var k = 1; k < Math.min(sc, 16); k++) { try { addFromTiff(f.name + ' · scène ' + (k + 1), FMT.readCZI(buf, { scene: k })); } catch (e) { toast('Scène ' + (k + 1) + ' ignorée : ' + e.message); } }
    return sc;
  }
  addFromTiff(f.name, FMT.read(buf, f.name, {})); return 1;
}
function isSlideName(n) { return /\.(svs|ndpi|scn|bif|qptiff)$/i.test(n); }
async function maybeSlide(f) {
  try {
    var S = await WSI.openTiff(f), px = S.w * S.h;
    if (isSlideName(f.name) || px > 40e6 || (S.levels.length > 1 && px > 16e6) || f.size > 400e6) { await openSlide(S, f.name); return true; }
  } catch (e) { if (isSlideName(f.name)) throw e; }
  return false;
}

/* ---- visionneuse de lame ---- */
var VW = null;
async function openSlide(S, name) {
  if (VW) closeSlide();
  await WSI.estimateRange(S);
  var root = h('div', { class: 'wsi' }), cv = h('canvas', { class: 'view' }), info = h('span', { class: 'm' }), prog = h('div', { class: 'prog' });
  var mini = h('canvas', { class: 'mini' });
  var bar = h('div', { class: 'bar' },
    h('span', { class: 't', title: name }, '🗺️ ' + name),
    h('span', { class: 'm' }, S.w.toLocaleString('fr-FR') + ' × ' + S.h.toLocaleString('fr-FR') + ' px · ' + S.levels.length + ' niveau' + (S.levels.length > 1 ? 'x' : '') + (S.mpp ? ' · ' + S.mpp.toPrecision(3) + ' µm/px' : '') + (S.mag ? ' · ' + S.mag + 'x' : '')),
    h('span', { class: 'sp' }),
    h('button', { class: 'sm', onclick: function () { zoomBy(1 / 1.6); } }, '−'), h('button', { class: 'sm', onclick: function () { zoomBy(1.6); } }, '+'), h('button', { class: 'sm', onclick: function () { wsiFit(); } }, 'Ajuster'),
    h('button', { class: 'sm pri', onclick: function () { extractView(); } }, '🔍 Analyser la vue'),
    h('button', { class: 'sm', onclick: function () { slideCountModal(); } }, '🧮 Compter toute la lame'),
    h('button', { class: 'sm', id: 'wsiExp', disabled: true, onclick: function () { slideExport(); } }, '📦 Exporter'),
    h('button', { class: 'sm', onclick: closeSlide }, 'Fermer'));
  root.append(bar, cv, h('div', { class: 'bar', style: 'border-top:1px solid var(--line);border-bottom:0' }, info), prog, mini);
  document.body.append(root);
  VW = { S: S, name: name, root: root, cv: cv, info: info, prog: prog, mini: mini, cache: WSI.lru(400), pend: {}, scale: 1, cx: S.w / 2, cy: S.h / 2, dets: null, overview: null };
  if (S.mpp) { P.scale = { ppu: 1 / S.mpp, unit: 'µm' }; }
  var ro = new ResizeObserver(function () { wsiDraw(); }); ro.observe(cv); VW.ro = ro;
  var drag = null;
  cv.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, cx: VW.cx, cy: VW.cy }; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; });
  cv.addEventListener('pointermove', function (e) { if (!drag) return; VW.cx = drag.cx - (e.clientX - drag.x) / VW.scale; VW.cy = drag.cy - (e.clientY - drag.y) / VW.scale; wsiDraw(); });
  cv.addEventListener('pointerup', function () { drag = null; cv.style.cursor = 'grab'; });
  cv.addEventListener('wheel', function (e) { e.preventDefault(); var r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top; zoomBy(Math.pow(1.0015, -e.deltaY), mx, my); }, { passive: false });
  root.tabIndex = 0; root.focus(); root.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSlide(); if (e.key === '+') zoomBy(1.4); if (e.key === '-') zoomBy(1 / 1.4); });
  /* vue d'ensemble : plus petit niveau */
  var li = S.levels.length - 1, L = S.levels[li], ov = await WSI.region(S, li, 0, 0, L.w, L.h, VW.cache), oc = h('canvas', { width: L.w, height: L.h });
  oc.getContext('2d').putImageData(new ImageData(ov.rgba, L.w, L.h), 0, 0); VW.overview = oc;
  var mw = 180, mh = Math.round(180 * S.h / S.w); if (mh > 180) { mh = 180; mw = Math.round(180 * S.w / S.h); } mini.width = mw; mini.height = mh;
  mini.addEventListener('pointerdown', function (e) { var r = mini.getBoundingClientRect(); VW.cx = (e.clientX - r.left) / mw * S.w; VW.cy = (e.clientY - r.top) / mh * S.h; wsiDraw(); });
  wsiFit(); toast('Lame ouverte : molette pour zoomer, glisser pour se déplacer');
}
function closeSlide() { if (!VW) return; VW.stop = true; VW.ro.disconnect(); VW.root.remove(); VW = null; }
function wsiFit() { if (!VW) return; var r = VW.cv.getBoundingClientRect(); VW.scale = Math.min(r.width / VW.S.w, r.height / VW.S.h) * 0.95; VW.cx = VW.S.w / 2; VW.cy = VW.S.h / 2; wsiDraw(); }
function zoomBy(k, mx, my) {
  if (!VW) return;
  var r = VW.cv.getBoundingClientRect(); if (mx == null) { mx = r.width / 2; my = r.height / 2; }
  var wx = VW.cx + (mx - r.width / 2) / VW.scale, wy = VW.cy + (my - r.height / 2) / VW.scale;
  VW.scale = Math.max(0.002, Math.min(VW.scale * k, 8)); VW.cx = wx - (mx - r.width / 2) / VW.scale; VW.cy = wy - (my - r.height / 2) / VW.scale; wsiDraw();
}
function levelFor(scale) { var S = VW.S, best = 0; for (var i = 0; i < S.levels.length; i++) { var d = S.w / S.levels[i].w; if (d <= 1 / scale * 1.01) best = i; } return best; }
function tileCanvas(li, tx, ty) {
  var key = li + '/' + tx + '/' + ty, c = VW.cache.get('c' + key); if (c) return c;
  if (!VW.pend[key]) {
    VW.pend[key] = true; var vw = VW;
    WSI.tile(vw.S, li, tx, ty).then(function (T) {
      delete vw.pend[key]; if (!T) return; vw.cache.set(key, T);
      var cc = document.createElement('canvas'); cc.width = T.w; cc.height = T.h; cc.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(T.rgba), T.w, T.h), 0, 0);
      vw.cache.set('c' + key, cc); if (VW === vw) wsiDraw();
    }, function (e) { delete vw.pend[key]; vw.info.textContent = 'Tuile illisible : ' + e.message; });
  }
  return null;
}
var drawQ = 0;
function wsiDraw() {
  if (!VW || drawQ) return; drawQ = requestAnimationFrame(function () {
    drawQ = 0; if (!VW) return; var S = VW.S, cv = VW.cv, r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = VW.scale < 2;
    g.fillStyle = '#000'; g.fillRect(0, 0, r.width, r.height);
    var ox = r.width / 2 - VW.cx * VW.scale, oy = r.height / 2 - VW.cy * VW.scale;
    if (VW.overview) g.drawImage(VW.overview, ox, oy, S.w * VW.scale, S.h * VW.scale);
    var li = levelFor(VW.scale), L = S.levels[li], d = S.w / L.w;
    var x0 = Math.max(0, (VW.cx - r.width / 2 / VW.scale) / d), y0 = Math.max(0, (VW.cy - r.height / 2 / VW.scale) / d), x1 = Math.min(L.w, (VW.cx + r.width / 2 / VW.scale) / d), y1 = Math.min(L.h, (VW.cy + r.height / 2 / VW.scale) / d);
    if (li < S.levels.length - 1) for (var ty = Math.floor(y0 / L.th); ty <= Math.floor((y1 - 1) / L.th); ty++) for (var tx = Math.floor(x0 / L.tw); tx <= Math.floor((x1 - 1) / L.tw); tx++) {
      if (tx < 0 || ty < 0 || tx >= L.nx || ty >= L.ny) continue; var c = tileCanvas(li, tx, ty); if (!c) continue;
      var sw = Math.min(c.width, L.w - tx * L.tw), sh = Math.min(c.height, L.h - ty * L.th);
      g.drawImage(c, 0, 0, sw, sh, ox + tx * L.tw * d * VW.scale, oy + ty * L.th * d * VW.scale, sw * d * VW.scale, sh * d * VW.scale);
    }
    if (VW.dets) { g.fillStyle = '#ff2bd6'; var rad = Math.max(1.5, Math.min(5, 4 * VW.scale)); VW.dets.forEach(function (p) { var px = ox + p.gx * VW.scale, py = oy + p.gy * VW.scale; if (px < -5 || py < -5 || px > r.width + 5 || py > r.height + 5) return; g.fillRect(px - rad / 2, py - rad / 2, rad, rad); }); }
    /* barre d'échelle */
    if (S.mpp) { var umPerPx = S.mpp / VW.scale, target = umPerPx * 120, pw = Math.pow(10, Math.floor(Math.log10(target))), nice = [1, 2, 5, 10].map(function (k) { return k * pw; }).filter(function (v) { return v <= target; }).pop() || pw, len = nice / umPerPx;
      g.fillStyle = '#fff'; g.fillRect(20, r.height - 28, len, 4); g.font = '12px ui-monospace,monospace'; g.fillText((nice >= 1000 ? nice / 1000 + ' mm' : nice + ' µm'), 20, r.height - 34); }
    VW.info.textContent = 'Niveau ' + li + ' (÷' + d.toFixed(d < 10 ? 2 : 0) + ') · zoom ' + (VW.scale * 100).toPrecision(3) + ' % · centre ' + Math.round(VW.cx) + ', ' + Math.round(VW.cy) + (VW.dets ? ' · ' + VW.dets.length.toLocaleString('fr-FR') + ' objets détectés' : '');
    var m = VW.mini, mg = m.getContext('2d'); if (!VW.overview) return; mg.drawImage(VW.overview, 0, 0, m.width, m.height); mg.strokeStyle = '#22d3ee'; mg.lineWidth = 2;
    var k = m.width / S.w; mg.strokeRect((VW.cx - r.width / 2 / VW.scale) * k, (VW.cy - r.height / 2 / VW.scale) * k, r.width / VW.scale * k, r.height / VW.scale * k);
  });
}
/* image de travail à partir d'une région (raw si une seule composante) */
function slideImg(name, R, S) {
  var img = { name: name, w: R.w, h: R.h, rgba: R.rgba, meas: [], clicks: [], raw: R.raw || null, bits: R.raw ? (S.bits > 8 ? S.bits : 8) : 8 };
  if (R.raw) { img.minv = S.dmin || 0; img.maxv = S.dmax || 255; img.satv = S.bits === 8 ? 255 : S.bits === 16 ? 65535 : 0; img.kint = (img.maxv - img.minv) / 255; } else { img.minv = 0; img.maxv = 255; img.kint = 1; img.satv = 255; }
  return img;
}
async function extractView() {
  var S = VW.S, r = VW.cv.getBoundingClientRect(), li = levelFor(VW.scale), L = S.levels[li], d = S.w / L.w;
  var x0 = Math.max(0, Math.floor((VW.cx - r.width / 2 / VW.scale) / d)), y0 = Math.max(0, Math.floor((VW.cy - r.height / 2 / VW.scale) / d));
  var w = Math.min(L.w - x0, Math.ceil(r.width / VW.scale / d)), hh = Math.min(L.h - y0, Math.ceil(r.height / VW.scale / d));
  if (w * hh > 16e6) { toast('Vue trop grande (' + w + '×' + hh + ' px) : zoomez davantage'); return; }
  var R = await WSI.region(S, li, x0, y0, w, hh, VW.cache), name = VW.name.replace(/\.[^.]+$/, '') + '_x' + Math.round(x0 * d) + '_y' + Math.round(y0 * d) + (li ? '_n' + li : '') + (R.raw ? '.tif' : '.png');
  if (S.mpp) P.scale = { ppu: 1 / (S.mpp * d), unit: 'µm' };
  addImage(name, w, hh, R.rgba, R.raw ? { raw: R.raw, maxv: S.dmax, minv: S.dmin, satv: S.bits === 16 ? 65535 : S.bits === 8 ? 255 : 0, bits: S.bits } : {});
  closeSlide(); toast('Région extraite : ' + w + '×' + hh + ' px (niveau ' + li + ')');
}
function slideCountModal() {
  if (!P.steps.some(function (s) { return s.op === 'analyze' && s.on !== false; })) { toast('Ajoutez d\'abord une étape « Analyse de particules » au pipeline'); return; }
  var S = VW.S, sel = h('select', {}, S.levels.map(function (L, i) { var d = S.w / L.w; return h('option', { value: i }, 'Niveau ' + i + ' : ' + L.w + '×' + L.h + ' px' + (S.mpp ? ' (' + (S.mpp * d).toPrecision(3) + ' µm/px)' : '') + ' · ' + Math.ceil(L.w / 1024) * Math.ceil(L.h / 1024) + ' tuiles'); }));
  var gl = h('input', { type: 'checkbox' });
  X.modal({ title: '🧮 Compter sur toute la lame', body: h('div', {},
    h('p', {}, 'Le pipeline actuel (#' + pipeId() + ') est appliqué tuile par tuile (1024 px, marge de 64 px). Chaque objet n\'est compté qu\'une fois : celui dont le centre tombe dans la zone centrale de sa tuile.'),
    h('label', {}, 'Résolution d\'analyse'), sel,
    h('label', { style: 'display:flex;gap:8px;align-items:center;margin-top:10px' }, gl, 'Seuil commun à toute la lame, calculé sur la vue d\'ensemble (utile si la coloration est homogène et la lame contient beaucoup de fond vide ; sinon le seuil automatique par tuile est plus fiable)'),
    h('p', { class: 'tip' }, 'Les rayons et tailles du pipeline sont en pixels du niveau choisi. Le niveau 0 est la pleine résolution.')),
    actions: [{ label: 'Lancer', primary: true, fn: function () { slideCount(+sel.value, gl.checked); } }, { label: 'Annuler' }] });
}
async function slideCount(li, globalT) {
  var vw = VW, S = vw.S, L = S.levels[li], d = S.w / L.w, T = 1024, O = 64, nx = Math.ceil(L.w / T), ny = Math.ceil(L.h / T), pl = JSON.parse(JSON.stringify(P)), dets = [], t0 = performance.now();
  var prog = vw.prog; prog.style.display = 'flex'; prog.innerHTML = ''; var lab = h('span', {}, 'Préparation…'), stop = h('button', { class: 'sm', onclick: function () { vw.stop = true; } }, 'Arrêter'); prog.append(lab, stop); vw.stop = false;
  var thrStep = pl.steps.filter(function (s) { return s.op === 'threshold' && s.on !== false; })[0], thrInfo = '';
  if (globalT && thrStep && thrStep.method !== 'manual') {
    var oi = S.levels.length - 1; while (oi > 0 && S.levels[oi].w * S.levels[oi].h < 1e6) oi--; var OL = S.levels[oi];
    var big = OL.w * OL.h > 9e6 ? S.levels.length - 1 : oi; OL = S.levels[big];
    var OR = await WSI.region(S, big, 0, 0, OL.w, OL.h, vw.cache), ores = await execute(slideImg('vue', OR, S), pl);
    if (ores.thr && ores.thr.t != null) { thrStep.method = 'manual'; thrStep.value = ores.thr.t; thrInfo = 'seuil commun T = ' + ores.thr.t + ' (' + (P.steps.filter(function (s) { return s.op === 'threshold'; })[0] || {}).method + ' sur la vue d\'ensemble)'; }
  }
  var scale0 = P.scale; if (S.mpp) P.scale = { ppu: 1 / (S.mpp * d), unit: 'µm' };
  try {
    for (var ty = 0; ty < ny && !vw.stop; ty++) for (var tx = 0; tx < nx && !vw.stop; tx++) {
      var cx0 = tx * T, cy0 = ty * T, cw = Math.min(T, L.w - cx0), ch = Math.min(T, L.h - cy0), x0 = Math.max(0, cx0 - O), y0 = Math.max(0, cy0 - O), x1 = Math.min(L.w, cx0 + cw + O), y1 = Math.min(L.h, cy0 + ch + O);
      lab.textContent = 'Tuile ' + (ty * nx + tx + 1) + ' / ' + nx * ny + ' · ' + dets.length.toLocaleString('fr-FR') + ' objets'; await new Promise(function (r) { setTimeout(r, 0); });
      var R = await WSI.region(S, li, x0, y0, x1 - x0, y1 - y0, vw.cache), img = slideImg('tuile', R, S);
      var res = await execute(img, pl); if (!res.particles) continue;
      res.particles.rows.forEach(function (p) {
        var gx = x0 + p.x, gy = y0 + p.y; if (gx < cx0 || gx >= cx0 + cw || gy < cy0 || gy >= cy0 + ch) return;
        var c = calRow(p, img.kint, img.minv); dets.push({ gx: gx * d, gy: gy * d, area: c.area, mean: c.mean, circ: p.circ, level: li });
      });
    }
  } finally { P.scale = scale0; }
  prog.style.display = 'none'; if (VW !== vw) return;
  vw.dets = dets; vw.countInfo = { level: li, d: d, thr: thrInfo, pipe: pipeId(), secs: (performance.now() - t0) / 1000, stopped: vw.stop }; $('#wsiExp').disabled = !dets.length; wsiDraw();
  var areaMm2 = S.mpp ? S.w * S.h * S.mpp * S.mpp / 1e6 : 0;
  X.modal({ title: '🧮 ' + dets.length.toLocaleString('fr-FR') + ' objets sur la lame', body: h('div', {},
    h('p', {}, (vw.stop ? 'Analyse interrompue. ' : '') + nx * ny + ' tuiles au niveau ' + li + ' en ' + vw.countInfo.secs.toFixed(1) + ' s. ' + (thrInfo ? 'Avec ' + thrInfo + '.' : 'Seuil calculé tuile par tuile.')),
    areaMm2 ? h('p', {}, 'Densité moyenne : ', h('b', {}, (dets.length / areaMm2).toFixed(1) + ' objets / mm²'), ' (surface scannée ' + areaMm2.toFixed(2) + ' mm², fond compris).') : null,
    h('p', { class: 'tip' }, 'Les points magenta montrent chaque détection. Exportez le CSV ou le GeoJSON (QuPath) avec « 📦 Exporter ».')),
    actions: [{ label: '📦 Exporter', primary: true, fn: function () { slideExport(); } }, { label: 'Fermer' }] });
}
function slideGeoJSON(dets, name) {
  return JSON.stringify({ type: 'FeatureCollection', features: dets.map(function (p, i) { return { type: 'Feature', id: 'lumen-' + (i + 1), geometry: { type: 'Point', coordinates: [+p.gx.toFixed(2), +p.gy.toFixed(2)] }, properties: { objectType: 'detection', classification: { name: 'LUMEN', color: [255, 43, 214] }, name: 'Objet ' + (i + 1), measurements: { 'Aire': +p.area.toFixed(3), 'Intensité moyenne': +p.mean.toFixed(3) } } }; }) });
}
async function slideExport() {
  if (!VW || !VW.dets) return; var D = VW.dets, base = VW.name.replace(/\.[^.]+$/, ''), u = P.scale ? P.scale.unit : 'px';
  var csv = 'id;x_px_niveau0;y_px_niveau0;aire_' + u + '2;intensite_moyenne;circularite\n' + D.map(function (p, i) { return [i + 1, p.gx.toFixed(1), p.gy.toFixed(1), p.area.toFixed(3), p.mean.toFixed(3), p.circ != null ? (+p.circ).toFixed(3) : ''].join(';'); }).join('\n');
  var info = VW.countInfo || {}, readme = 'LUMEN v' + C.VERSION + ' · comptage sur lame entière\nFichier : ' + VW.name + '\nNiveau analysé : ' + info.level + ' (sous-échantillonnage ' + (info.d || 1).toFixed(2) + ')\nPipeline : #' + info.pipe + '\n' + (info.thr ? 'Seuil : ' + info.thr + '\n' : '') + 'Objets : ' + D.length + '\nCoordonnées en pixels du niveau 0 (pleine résolution), directement utilisables dans QuPath (Fichier > Importer des objets).\n';
  var zip = IO.zip([{ name: 'LISEZ-MOI.txt', data: readme }, { name: base + '_objets.csv', data: csv }, { name: base + '_qupath.geojson', data: slideGeoJSON(D, VW.name) }, { name: 'pipeline.json', data: pipeJSON() }]);
  await X.save(base + '_lame_lumen.zip', zip);
}
/* ---- OME-Zarr volumineux : ouverture en mode lame ---- */
async function openZarrSmart(url, level) {
  var Z0 = await IO.zarrOpen(url, {}), ax = Z0.axes, A = Z0.levels[level || 0], px = A.shape[ax.indexOf('x')] * A.shape[ax.indexOf('y')];
  var planes = ['t', 'c', 'z'].reduce(function (q, a) { var i = ax.indexOf(a); return q * (i < 0 ? 1 : A.shape[i]); }, 1);
  if (px > 24e6 || px * planes > 80e6) { var S = await WSI.openZarr(url, {}); await openSlide(S, url.split('/').filter(Boolean).pop()); return 'slide'; }
  addFromTiff(url.split('/').filter(Boolean).pop(), await IO.readZarr(url, { level: level || 0 })); return 'image';
}
function openSlideFile() { var inp = h('input', { type: 'file', accept: '.svs,.tif,.tiff,.ndpi,.scn,.qptiff,.btf', style: 'display:none', onchange: async function () { var f = this.files[0]; inp.remove(); if (!f) return; try { await openSlide(await WSI.openTiff(f), f.name); } catch (e) { toast('Lame illisible : ' + e.message); } } }); document.body.append(inp); inp.click(); }
window.LX3 = { exportPack: exportPack, openUrl: openUrl, openSlide: openSlide, closeSlide: closeSlide, zoomBy: zoomBy, fit: wsiFit, slideCount: slideCount, extractView: extractView, openZarrSmart: openZarrSmart, slideExport: slideExport, openSlideFile: openSlideFile, WSI: WSI, FMT: FMT, vw: function () { return VW; } };

/* ================= suivi d'objets dans le temps ================= */
var TRK = null;
async function trackObjects() {
  var img = cur(); if (!img || !img.stack || img.stack.meta.nt < 2) { toast('Ouvrez une série temporelle (pile avec T > 1)'); return; }
  if (!P.steps.some(function (s) { return s.op === 'analyze' && s.on !== false; })) { toast('Ajoutez une étape d\'analyse de particules'); return; }
  var M = img.stack.meta, pl = img.plane || { z: 0, t: 0, c: 0, proj: 'none' }, frames = [], tip = $('#batchTip'), eds = [];
  for (var t = 0; t < M.nt; t++) {
    tip.textContent = 'Suivi : détection image ' + (t + 1) + ' / ' + M.nt; await new Promise(function (r) { setTimeout(r, 5); });
    var pd = planeData(img, pl.z, t, pl.c, pl.proj), ti = Object.assign({}, img, { raw: pd.raw, rgba: pd.rgba }), r = await execute(ti, P);
    frames.push(r.particles ? r.particles.rows.map(function (p) { var c = calRow(p, img.kint, img.minv); eds.push(p.ed); return { x: p.x, y: p.y, area: c.area, mean: c.mean }; }) : []);
  }
  eds.sort(function (a, b) { return a - b; }); var med = eds.length ? eds[eds.length >> 1] : 10;
  TRK = { img: img, M: M, pl: pl, frames: frames, maxDist: Math.max(5, Math.round(med)), maxGap: 1, minLen: 3, dt: 1, tcur: pl.t || 0, pipe: pipeId() };
  tip.textContent = frames.reduce(function (a, f) { return a + f.length; }, 0) + ' détections sur ' + M.nt + ' images (pipeline #' + TRK.pipe + ').';
  trackCompute(); trackModal();
}
function trackCompute() {
  var k = P.scale ? 1 / P.scale.ppu : 1, R = C.track(TRK.frames, { maxDist: TRK.maxDist, maxGap: TRK.maxGap });
  TRK.ndiv = TRK.div === false ? 0 : C.trackDivisions(R.tracks, TRK.frames, { maxDist: TRK.maxDist });
  if (TRK.div === false) R.tracks.forEach(function (tr) { tr.parent = 0; });
  TRK.all = R.tracks; TRK.tracks = R.tracks.filter(function (tr) { return tr.pts.length >= TRK.minLen; }); TRK.stats = TRK.tracks.map(function (tr) { var s = C.trackStats(tr, k, TRK.dt); s.parent = tr.parent || 0; return s; });
}
function trackColor(id) { return 'hsl(' + (id * 47) % 360 + ',95%,62%)'; }
function trackDraw(cv) {
  var T = TRK, img = T.img, pd = planeData(img, T.pl.z, T.tcur, T.pl.c, T.pl.proj), g = cv.getContext('2d'); cv.width = img.w; cv.height = img.h;
  g.putImageData(new ImageData(new Uint8ClampedArray(pd.rgba), img.w, img.h), 0, 0); g.lineWidth = Math.max(1.5, img.w / 500); g.lineJoin = 'round';
  T.tracks.forEach(function (tr) {
    var pts = tr.pts.filter(function (p) { return p.t <= T.tcur; }); if (!pts.length || tr.pts[tr.pts.length - 1].t < T.tcur - 0) { if (!pts.length || pts[pts.length - 1].t < T.tcur - T.maxGap) return; }
    g.strokeStyle = g.fillStyle = trackColor(tr.id); g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); }); g.stroke();
    if (tr.parent && tr.tdiv <= T.tcur) { var mo = T.all[tr.parent - 1], mp = mo && mo.pts.filter(function (p) { return p.t === tr.tdiv - 1; })[0]; if (mp) { g.save(); g.setLineDash([4, 3]); g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(mp.x, mp.y); g.lineTo(tr.pts[0].x, tr.pts[0].y); g.stroke(); g.restore(); } }
    var l = pts[pts.length - 1]; g.beginPath(); g.arc(l.x, l.y, Math.max(2.5, img.w / 300), 0, 6.3); g.fill();
  });
}
function trackModal() {
  var T = TRK, u = P.scale ? P.scale.unit : 'px', cv = h('canvas', { style: 'width:100%;border:1px solid var(--line);border-radius:8px;background:#000' }), sum = h('div', {}), tbWrap = h('div', { style: 'max-height:220px;overflow:auto;margin-top:8px' });
  var tl = h('span', { class: 'v' }, (T.tcur + 1) + ' / ' + T.M.nt), ts = h('input', { type: 'range', min: 0, max: T.M.nt - 1, step: 1, value: T.tcur, style: 'flex:1', oninput: function () { T.tcur = +this.value; tl.textContent = (T.tcur + 1) + ' / ' + T.M.nt; trackDraw(cv); } });
  function num(lbl, key, min, max, step) { var i = h('input', { type: 'number', min: min, max: max, step: step, value: T[key], style: 'width:80px', onchange: function () { T[key] = Math.max(min, Math.min(max, parseFloat(this.value) || min)); this.value = T[key]; trackCompute(); refreshT(); } }); return h('label', { style: 'display:flex;flex-direction:column;gap:3px;font-size:12px' }, lbl, i); }
  function refreshT() {
    var S = T.stats, n = S.length, full = S.filter(function (s) { return s.n === T.M.nt; }).length, ms = n ? S.reduce(function (a, s) { return a + s.speed; }, 0) / n : 0, md = n ? S.reduce(function (a, s) { return a + s.straight; }, 0) / n : 0;
    sum.innerHTML = ''; sum.append(h('p', {}, h('b', {}, n + ' trajectoires'), ' d\'au moins ' + T.minLen + ' images (' + T.all.length + ' au total, ' + full + ' présentes du début à la fin, ' + (T.ndiv || 0) + ' division(s) détectée(s)). Vitesse moyenne ' + ms.toFixed(2) + ' ' + u + ' par ' + (T.dt === 1 ? 'image' : 'unité de temps') + ', rectitude moyenne ' + md.toFixed(2) + '.'));
    var tb = h('table', {}, h('thead', {}, h('tr', {}, ['Piste', 'Mère', 'Images', 'Début', 'Fin', 'Chemin (' + u + ')', 'Déplacement net (' + u + ')', 'Vitesse', 'Rectitude'].map(function (x) { return h('th', {}, x); })))), body = h('tbody', {});
    S.slice(0, 400).forEach(function (s) { body.append(h('tr', {}, [s.id, s.parent || '', s.n, s.t0 + 1, s.t1 + 1, s.path.toFixed(1), s.net.toFixed(1), s.speed.toFixed(2), s.straight.toFixed(2)].map(function (x, i) { return h('td', i === 0 ? { style: 'color:' + trackColor(s.id) + ';font-weight:700' } : {}, String(x)); }))); });
    tb.append(body); tbWrap.innerHTML = ''; tbWrap.append(tb); trackDraw(cv);
  }
  X.modal({ title: '🛰️ Suivi d\'objets · ' + T.M.nt + ' images', wide: true, body: h('div', {},
    h('p', { class: 'tip' }, 'Chaque image est segmentée par le pipeline #' + T.pipe + ', puis les objets sont reliés d\'une image à la suivante par affectation optimale (plus petite somme des carrés des distances, comme LapTrack / TrackMate LAP). Une piste qui naît à côté d\'une piste qui continue, avec deux filles plus petites que la mère, est notée comme division (trait blanc pointillé). Fusions non gérées.'),
    h('div', { class: 'row', style: 'gap:14px;align-items:flex-end;flex-wrap:wrap;margin-bottom:8px' }, h('label', { style: 'display:flex;gap:6px;align-items:center;font-size:12px' }, h('input', { type: 'checkbox', checked: T.div !== false, onchange: function () { T.div = this.checked; trackCompute(); refreshT(); } }), 'Divisions'), num('Déplacement max. (px)', 'maxDist', 1, 500, 1), num('Images manquantes tolérées', 'maxGap', 0, 5, 1), num('Longueur min. (images)', 'minLen', 1, 1000, 1), num('Intervalle entre images', 'dt', 0.001, 1e6, 0.001)),
    cv, h('div', { class: 'row', style: 'gap:10px;align-items:center;margin-top:6px' }, h('span', {}, 'Image'), ts, tl), sum, tbWrap),
    actions: [{ label: '📦 Exporter (ZIP)', primary: true, fn: function () { trackExport(); return false; } }, { label: 'Fermer' }] });
  refreshT();
}
function trackTables() {
  var T = TRK, k = P.scale ? 1 / P.scale.ppu : 1, u = P.scale ? P.scale.unit : 'px';
  var spots = 'piste;image;x_px;y_px;x_' + u + ';y_' + u + ';aire;intensite_moyenne\n' + T.tracks.map(function (tr) { return tr.pts.map(function (p) { var d = T.frames[p.t][p.i]; return [tr.id, p.t + 1, p.x.toFixed(2), p.y.toFixed(2), (p.x * k).toFixed(3), (p.y * k).toFixed(3), d.area.toFixed(3), d.mean.toFixed(3)].join(';'); }).join('\n'); }).join('\n');
  var tracks = 'piste;mere;images;debut;fin;duree;chemin_' + u + ';deplacement_net_' + u + ';vitesse;rectitude\n' + T.stats.map(function (s) { return [s.id, s.parent || '', s.n, s.t0 + 1, s.t1 + 1, s.duration, s.path.toFixed(3), s.net.toFixed(3), s.speed.toFixed(4), s.straight.toFixed(4)].join(';'); }).join('\n');
  var napari = 'track_id,t,y,x\n' + T.tracks.map(function (tr) { return tr.pts.map(function (p) { return [tr.id, p.t, p.y.toFixed(2), p.x.toFixed(2)].join(','); }).join('\n'); }).join('\n');
  var lin = 'fille;mere;image_de_division\n' + T.tracks.filter(function (tr) { return tr.parent; }).map(function (tr) { return [tr.id, tr.parent, tr.tdiv + 1].join(';'); }).join('\n');
  return { spots: spots, tracks: tracks, napari: napari, lineage: lin };
}
async function trackExport() {
  var T = TRK, tb = trackTables(), base = T.img.name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_');
  var readme = 'LUMEN v' + C.VERSION + ' · suivi d\'objets\nImage : ' + T.img.name + ' (' + T.M.nt + ' images)\nPipeline de détection : #' + T.pipe + '\nLiaison : affectation optimale image par image, déplacement max. ' + T.maxDist + ' px, ' + T.maxGap + ' image(s) manquante(s) tolérée(s), longueur min. ' + T.minLen + '\nDivisions : ' + (T.ndiv || 0) + ' (lignage.csv : fille, mère, image) ; fusions non gérées.\n\npistes_points.csv : une ligne par objet et par image\npistes_resume.csv : une ligne par trajectoire\nnapari_tracks.csv : colonnes track_id,t,y,x (viewer.add_tracks(numpy.loadtxt("napari_tracks.csv", delimiter=",", skiprows=1)))\n';
  await X.save(base + '_suivi_lumen.zip', IO.zip([{ name: 'LISEZ-MOI.txt', data: readme }, { name: 'pistes_points.csv', data: tb.spots }, { name: 'pistes_resume.csv', data: tb.tracks }, { name: 'napari_tracks.csv', data: tb.napari }, { name: 'lignage.csv', data: tb.lineage }, { name: 'pipeline.json', data: pipeJSON() }]));
}
window.LX3.trackObjects = trackObjects; window.LX3.trk = function () { return TRK; }; window.LX3.trackTables = trackTables; window.LX3.analyze3D = analyze3D;
