/* ================= v1.1 : apprentissage interactif (pixels, objets), régions, séparation des colorants ================= */
var MLS = { classes: [{ n: 'Fond', c: [59, 130, 246] }, { n: 'Objet', c: [239, 68, 68] }, { n: 'Classe 3', c: [34, 197, 94] }, { n: 'Classe 4', c: [234, 179, 8] }], K: 2, cur: 1, brush: 5, target: 1, model: null, busy: false, ov: null, ovFor: null,
  ocls: [{ n: 'Négatif', c: [59, 130, 246] }, { n: 'Positif', c: [239, 68, 68] }, { n: 'Autre', c: [34, 197, 94] }], oK: 2, ocur: 1, omodel: null, lasso: null };
function mlSigmas(img, nch) { return img.w * img.h * nch > 1.2e6 ? [1, 2, 4] : [1, 2, 4, 8]; }
function mlGray(img) { return img.raw ? C.fromRaw(img.raw, img.maxv, img.minv || 0) : C.toChannel(img.rgba, img.w, img.h, 'gray'); }
function mlFeatures(img, sig) { var key = sig.join(','); if (img._F && img._Fk === key && img._Fsrc === (img.raw || img.rgba)) return img._F; var ch = MLX.channels(img, function () { return mlGray(img); }); img._F = MLX.pixelFeatures(ch, img.w, img.h, sig); img._Fk = key; img._Fsrc = img.raw || img.rgba; img._nch = ch.length; return img._F; }
function mlLabels(img) { if (!img.train || img.train.length !== img.w * img.h) img.train = new Uint8Array(img.w * img.h); return img.train; }
function mlPaint(img, x0, y0, x1, y1, cls) { var L = mlLabels(img), r = MLS.brush, steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0))), s, dx, dy; for (s = 0; s <= steps; s++) { var cx0 = Math.round(x0 + (x1 - x0) * s / steps), cy0 = Math.round(y0 + (y1 - y0) * s / steps); for (dy = -r; dy <= r; dy++) for (dx = -r; dx <= r; dx++) { if (dx * dx + dy * dy > r * r) continue; var x = cx0 + dx, y = cy0 + dy; if (x >= 0 && y >= 0 && x < img.w && y < img.h) L[y * img.w + x] = cls; } } MLS.ovFor = null; }
function mlCount(img) { var c = [0, 0, 0, 0, 0], L = img.train || []; for (var i = 0; i < L.length; i++) c[L[i]]++; return c; }
async function mlTrain(silent) {
  var img = cur(); if (!img || MLS.busy) return; var cnt = mlCount(img), used = 0, k; for (k = 1; k <= MLS.K; k++) if (cnt[k]) used++; if (used < 2) { if (!silent) toast('Peignez au moins deux classes (par exemple un peu de fond et quelques objets)'); mlPanel(); return; }
  MLS.busy = true; mlPanel(); await new Promise(function (r) { setTimeout(r, 20); });
  try { var nch = MLX.channels(img, function () { return mlGray(img); }).length, sig = mlSigmas(img, nch), F = mlFeatures(img, sig), t0 = performance.now(), model = MLX.pixelTrain(F, img.train, MLS.K, { trees: 40, depth: 14 }); model.sig = sig; model.nch = nch; model.names = MLS.classes.slice(0, MLS.K).map(function (c) { return c.n; }); model.target = Math.min(MLS.target, MLS.K - 1);
    MLS.model = model; MLS.prob = MLX.pixelPredict(model, F, img.w * img.h); MLS.probFor = img; MLS.ms = performance.now() - t0; MLS.ovFor = null; }
  catch (e) { toast(e.message); }
  MLS.busy = false; mlPanel(); draw();
}
function mlOverlay(img) {
  if (MLS.ovFor === img && MLS.ov) return MLS.ov; var c = MLS.ov || document.createElement('canvas'); c.width = img.w; c.height = img.h; var g = c.getContext('2d'), id = g.createImageData(img.w, img.h), L = img.train || [], n = img.w * img.h, K = MLS.model ? MLS.model.K : 0, P2 = MLS.probFor === img ? MLS.prob : null, i, k;
  for (i = 0; i < n; i++) { var col = null, a = 0; if (L[i]) { col = MLS.classes[L[i] - 1].c; a = 255; } else if (P2) { var b = 0; for (k = 1; k < K; k++) if (P2[i * K + k] > P2[i * K + b]) b = k; col = MLS.classes[b].c; a = 85; } if (col) { id.data[i * 4] = col[0]; id.data[i * 4 + 1] = col[1]; id.data[i * 4 + 2] = col[2]; id.data[i * 4 + 3] = a; } }
  g.putImageData(id, 0, 0); MLS.ov = c; MLS.ovFor = img; return c;
}
function mlApply() {
  if (!MLS.model) { toast('Entraînez d\'abord le classifieur'); return; } var st = S('pixelclf', { model: JSON.stringify(MLS.model) }), i = P.steps.findIndex(function (s) { return s.op === 'pixelclf'; });
  if (i >= 0) P.steps[i] = st; else { var keep = P.steps.filter(function (s) { return s.op === 'analyze'; }); P.steps = [st, S('fill'), S('watershed')].concat(keep.length ? keep : [S('analyze')]); }
  renderSteps(); schedule(); setTool('pan'); setView('overlay'); toast('Classifieur ajouté au pipeline : il s\'applique à toutes vos images et au lot');
}
/* ---- classification d'objets ---- */
function ocChannels(img) { var ch = MLX.channels(img, function () { return mlGray(img); }); if (ch.length === 3) { var st = MLX.separate(img.rgba, img.w * img.h, 'H-DAB'); return { ch: ch.concat([st[0], st[1]]), names: ['rouge', 'vert', 'bleu', 'hématoxyline', 'DAB'] }; } return { ch: [], names: [] }; }
function ocRun(img, r) {
  if (!r || !r.particles) return; var rows = r.particles.rows, picks = {}, n = 0; (img.picks || []).forEach(function (p) { var x = Math.floor(p.x), y = Math.floor(p.y); if (x < 0 || y < 0 || x >= img.w || y >= img.h) return; var id = r.particles.labels[y * img.w + x]; if (id) { picks[id] = p.c; n++; } });
  rows.forEach(function (o) { delete o.cls; delete o.clsP; }); r.ocN = n; r.ocPicks = picks; if (!n) return;
  try { var oc = ocChannels(img), of = MLX.objectFeatures(rows, r.particles.labels, oc.ch, oc.names), model = MLX.objectTrain(of.X, picks, MLS.oK), pred = MLX.objectPredict(model, of.X); rows.forEach(function (o, i) { o.cls = picks[o.id] !== undefined ? picks[o.id] : pred[i].cls; o.clsP = picks[o.id] !== undefined ? 1 : pred[i].p; }); r.ocOk = true; }
  catch (e) { r.ocOk = false; r.ocMsg = e.message; }
}
function ocStats(r) { var c = new Array(MLS.oK).fill(0), tot = 0; if (r && r.particles) r.particles.rows.forEach(function (o) { if (o.cls !== undefined) { c[o.cls]++; tot++; } }); return { c: c, tot: tot }; }
function ocCSV() { var img = cur(), k = P.scale ? 1 / P.scale.ppu : 1, L = [provLine(img), L2('id,x,y,aire,intensite_moyenne,classe,confiance', 'id,x,y,area,mean_intensity,class,confidence')]; res.particles.rows.forEach(function (o) { L.push([o.id, (o.x * k).toFixed(3), (o.y * k).toFixed(3), (o.area * k * k).toFixed(3), (o.mean * (img.kint || 1) + (img.minv || 0)).toFixed(2), o.cls === undefined ? '' : MLS.ocls[o.cls].n, o.clsP === undefined ? '' : o.clsP.toFixed(3)].join(',')); }); return L.join('\n'); }
/* ---- régions ---- */
function regArea(img) { var m = MLX.polyMask(img.regions || [], img.w, img.h), s = 0; for (var i = 0; i < m.length; i++) s += m[i]; return s; }
/* ---- panneau flottant ---- */
function mlPanel() {
  /* panneau de l'outil : une bande au-dessus de l'image, qui ne la recouvre jamais */
  var t = state.tool, host = document.getElementById('toolPanel'), p = document.getElementById('mlPanel'); if (t !== 'train' && t !== 'class' && t !== 'region') { if (p) p.remove(); if (host) host.style.display = 'none'; return; }
  if (!p) { p = h('div', { id: 'mlPanel', class: 'tpanel' }); host.append(p); } host.style.display = 'block';
  p.innerHTML = ''; var img = cur(), chip = function (o, on, fn) { return h('button', { class: 'sm', style: 'border-color:rgb(' + o.c.join(',') + ');' + (on ? 'background:rgba(' + o.c.join(',') + ',.35);font-weight:700' : ''), onclick: fn }, h('span', { style: 'display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;background:rgb(' + o.c.join(',') + ')' }), o.n); };
  var row = function () { return h('div', { class: 'trow' }, Array.prototype.slice.call(arguments)); };
  if (t === 'train') {
    var cnt = img ? mlCount(img) : [];
    p.append(h('b', {}, '🖌️ Entraîner un classifieur de pixels'), h('div', { class: 'tip', style: 'margin:4px 0' }, 'Choisissez une classe, peignez quelques traits sur l\'image. LUMEN apprend et colore le reste. Corrigez là où il se trompe.'),
      row.apply(null, MLS.classes.slice(0, MLS.K).map(function (c, i) { return chip({ n: c.n + (cnt[i + 1] ? ' · ' + cnt[i + 1] : ''), c: c.c }, MLS.cur === i + 1, function () { MLS.cur = i + 1; mlPanel(); }); }).concat([chip({ n: 'Gomme', c: [148, 163, 184] }, MLS.cur === 0, function () { MLS.cur = 0; mlPanel(); })])),
      row(h('span', {}, 'Pinceau'), h('input', { type: 'range', min: 1, max: 25, value: MLS.brush, style: 'flex:1', oninput: function () { MLS.brush = +this.value; } }), MLS.K < 4 ? h('button', { class: 'sm', onclick: function () { MLS.K++; mlPanel(); } }, '+ classe') : null),
      row(h('span', {}, 'Classe à mesurer'), h('select', { style: 'flex:1;min-width:0', onchange: function () { MLS.target = +this.value; if (MLS.model) MLS.model.target = MLS.target; } }, MLS.classes.slice(0, MLS.K).map(function (c, i) { return h('option', { value: i, selected: MLS.target === i }, c.n); }))),
      row(h('button', { class: 'sm', onclick: function () { if (cur()) { annot(cur(), 'train', 'annotations au pinceau effacées', function () { cur().train = null; }); MLS.model = null; MLS.prob = null; MLS.ovFor = null; mlPanel(); draw(); } } }, 'Effacer'), h('button', { class: 'sm pri', onclick: mlApply, disabled: !MLS.model }, '✅ Ajouter au pipeline')),
      h('div', { class: 'tip', style: 'margin:2px 0 0' }, MLS.busy ? '⏳ Apprentissage…' : MLS.model && MLS.probFor === img ? 'Appris en ' + (MLS.ms / 1000).toFixed(1) + ' s (forêt aléatoire, 40 arbres, ' + MLS.model.F + ' caractéristiques).' : 'Pas encore de modèle.'));
  } else if (t === 'class') {
    var s = ocStats(res), np = res && res.ocN || 0;
    p.append(h('b', {}, '🏷️ Classer les objets'), h('div', { class: 'tip', style: 'margin:4px 0' }, 'Choisissez une classe et cliquez quelques objets détectés. LUMEN classe tous les autres (forme, intensité, couleur). Maj + clic retire un exemple.'),
      row.apply(null, MLS.ocls.slice(0, MLS.oK).map(function (c, i) { return chip({ n: c.n + (s.tot ? ' · ' + s.c[i] : ''), c: c.c }, MLS.ocur === i, function () { MLS.ocur = i; mlPanel(); }); }).concat(MLS.oK < 3 ? [h('button', { class: 'sm', onclick: function () { MLS.oK = 3; mlPanel(); } }, '+ classe')] : [])),
      h('div', { style: 'margin:6px 0' }, !res || !res.particles ? 'Lancez d\'abord une détection (pipeline avec analyse de particules).' : np === 0 ? 'Aucun exemple pour l\'instant.' : res.ocOk ? MLS.ocls.slice(0, MLS.oK).map(function (c, i) { return c.n + ' : ' + s.c[i] + ' (' + (s.tot ? (s.c[i] * 100 / s.tot).toFixed(1) : '0') + ' %)'; }).join(' · ') + ' · ' + np + ' exemple(s)' : (res.ocMsg || '')),
      row(h('button', { class: 'sm', onclick: function () { if (cur()) { annot(cur(), 'picks', 'exemples de classes effacés', function () { cur().picks = []; }); schedule(); } } }, 'Effacer'), h('button', { class: 'sm', disabled: !(res && res.ocOk), onclick: function () { X.save(cur().name.replace(/\.[^.]+$/, '') + '_classes.csv', IO.utf8(ocCSV())); } }, '⬇️ Classes (CSV)')));
  } else {
    regionPanel(p, img, row);
  }
}
/* ---- crochets appelés par le visualiseur ---- */
var LXT = window.LXT = {
  down: function (e, p, img) { var t = state.tool; if (t !== 'train' && t !== 'class' && t !== 'region') return false; if (e.button === 1 || (e.shiftKey && t !== 'class')) return false;
    if (t === 'train') { MLS.tk = annBegin(img, 'train'); MLS.stroke = { x: p.x, y: p.y }; mlPaint(img, p.x, p.y, p.x, p.y, MLS.cur); draw(); return true; }
    if (t === 'region') { MLS.lasso = [[p.x, p.y]]; MLS.l0 = [p.x, p.y]; return true; }
    if (!res || !res.particles) { toast('Lancez d\'abord une détection'); return true; } img.picks = img.picks || [];
    var x = Math.floor(p.x), y = Math.floor(p.y), id = x >= 0 && y >= 0 && x < img.w && y < img.h ? res.particles.labels[y * img.w + x] : 0; if (!id) { toast('Cliquez sur un objet détecté'); return true; }
    var tkp = annBegin(img, 'picks'); img.picks = img.picks.filter(function (q) { var qx = Math.floor(q.x), qy = Math.floor(q.y); return res.particles.labels[qy * img.w + qx] !== id; }); if (!e.shiftKey) img.picks.push({ x: p.x, y: p.y, c: MLS.ocur }); annEnd(tkp, 'exemple de classe');
    ocRun(img, res); mlPanel(); draw(); return true; },
  move: function (e, p, img) { if (MLS.stroke) { mlPaint(img, MLS.stroke.x, MLS.stroke.y, p.x, p.y, MLS.cur); MLS.stroke = { x: p.x, y: p.y }; draw(); return true; } if (MLS.lasso) { if (MLS.shape && MLS.shape !== 'free') MLS.lasso = shapePts(MLS.shape, MLS.l0, [p.x, p.y]); else MLS.lasso.push([p.x, p.y]); draw(); return true; } return false; },
  up: function () { var img = cur(); if (MLS.stroke) { MLS.stroke = null; annEnd(MLS.tk, 'trait de pinceau'); MLS.tk = null; mlTrain(true); return true; } if (MLS.lasso) { var L = MLS.lasso, free = !MLS.shape || MLS.shape === 'free'; MLS.lasso = null; if (img && (free ? L.length > 8 : regSpan(L) >= 3)) { regionAdd(img, free ? L.filter(function (_, i) { return i % 2 === 0; }) : L); schedule(); } mlPanel(); draw(); return true; } return false; },
  draw: function (g, V2, img) { var t = state.tool, sx = function (x) { return V2.ox + x * V2.s; }, sy = function (y) { return V2.oy + y * V2.s; }, i;
    if (t === 'train' && (img.train || MLS.probFor === img)) { g.imageSmoothingEnabled = false; g.drawImage(mlOverlay(img), V2.ox, V2.oy, img.w * V2.s, img.h * V2.s); }
    var polys = (img.regions || []).concat(MLS.lasso ? [MLS.lasso] : []), nR0 = (img.regions || []).length; polys.forEach(function (pts, ri) { var inf = ri < nR0 && img.regInfo ? img.regInfo[ri] : null, col = regColor(inf); g.beginPath(); pts.forEach(function (q, j) { if (j) g.lineTo(sx(q[0]), sy(q[1])); else g.moveTo(sx(q[0]), sy(q[1])); }); g.closePath(); g.lineWidth = MLS.regSel === ri ? 3.5 : 2; g.strokeStyle = 'rgb(' + col.join(',') + ')'; g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]); g.fillStyle = 'rgba(' + col.join(',') + ',.06)'; g.fill();
      if (inf && pts.length) { var tx0 = sx(pts[0][0]) + 5, ty0 = sy(pts[0][1]) - 5; g.font = '700 12px ui-sans-serif,system-ui,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(inf.name, tx0, ty0); g.fillStyle = 'rgb(' + col.join(',') + ')'; g.fillText(inf.name, tx0, ty0); } });
    if (res && res.particles && res.ocOk) { var rows = res.particles.rows, r = Math.max(2.5, Math.min(7, 3 * V2.s)); for (i = 0; i < rows.length; i++) { var o = rows[i]; if (o.cls === undefined) continue; var c = MLS.ocls[o.cls].c; g.beginPath(); g.arc(sx(o.x), sy(o.y), r, 0, 6.3); g.fillStyle = 'rgb(' + c.join(',') + ')'; g.fill(); g.lineWidth = res.ocPicks[o.id] !== undefined ? 2.5 : 1; g.strokeStyle = res.ocPicks[o.id] !== undefined ? '#fff' : 'rgba(0,0,0,.6)'; g.stroke(); } } },
  afterRun: function (img, r) { ocRun(img, r); if (r && r.particles) { if (img.regions && img.regions.length) regionStats(img, r); else r.particles.rows.forEach(function (o) { delete o.region; }); } mlPanel(); },
  tool: function () { mlPanel(); var img = cur(); if (state.tool === 'train' && img && img.train && MLS.probFor !== img) mlTrain(true); },
  train: mlTrain, apply: mlApply, state: MLS, paint: mlPaint, panel: mlPanel
};
/* ---- étapes de pipeline ---- */
function pixelclfUI(st, card) { var m = null; try { m = JSON.parse(st.model || 'null'); } catch (e) { m = null; }
  card.append(h('div', { style: 'padding:2px 0 4px' }, h('div', { class: 'tip', style: 'margin:0 0 6px' }, m ? 'Modèle entraîné sur vos traits : ' + m.trees.length + ' arbres, classes ' + m.names.join(' / ') + ', classe mesurée : ' + m.names[m.target] + '.' : 'Aucun modèle. Utilisez l\'outil 🖌️ Entraîner.'), h('button', { class: 'sm', onclick: function () { setTool('train'); } }, '🖌️ Reprendre l\'entraînement'))); }
function runPixelClf(st, img, w, ht) { var m; try { m = JSON.parse(st.model); } catch (e) { m = null; } if (!m || !m.trees) return { error: 'aucun modèle entraîné (outil 🖌️ Entraîner)' };
  var ch = MLX.channels(img, function () { return mlGray(img); }); if (ch.length !== m.nch) return { error: 'le modèle a été entraîné sur une image ' + (m.nch === 3 ? 'couleur' : 'en niveaux de gris') + ', celle-ci ne l\'est pas' };
  var F = mlFeatures(img, m.sig), n = w * ht, p = MLX.pixelPredict(m, F, n), K = m.K, mask = new Uint8Array(n), cnt = 0; for (var i = 0; i < n; i++) { var b = 0; for (var k = 1; k < K; k++) if (p[i * K + k] > p[i * K + b]) b = k; if (b === m.target) { mask[i] = 1; cnt++; } }
  return { mask: mask, text: m.names[m.target] + ' : ' + (cnt * 100 / n).toFixed(1) + ' % de l\'image' }; }
function runStain(st, img, w, ht) { if (img.raw || !img.rgba) return { error: 'la séparation des colorants demande une image couleur (RGB)' }; var o = MLX.separate(img.rgba, w * ht, st.stains)[+st.out], g = new Float32Array(w * ht); for (var i = 0; i < g.length; i++) { var v = o[i] * 500; g[i] = v > 255 ? 255 : v; }
  return { gray: g, text: MLX.STAIN_NAMES[st.stains][+st.out] + ' (densité × 500)' }; }
