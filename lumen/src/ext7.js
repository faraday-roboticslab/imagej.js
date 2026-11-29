/* ================= v1.2 : traçabilité, régions nommées, session et projet, exports OME-TIFF et GeoJSON avec classes, accessibilité ================= */
var TYPED = { Uint8Array: Uint8Array, Uint8ClampedArray: Uint8ClampedArray, Uint16Array: Uint16Array, Int16Array: Int16Array, Uint32Array: Uint32Array, Int32Array: Int32Array, Float32Array: Float32Array, Float64Array: Float64Array };
function typeName(a) { for (var k in TYPED) if (a instanceof TYPED[k] && a.constructor === TYPED[k]) return k; return 'Uint8Array'; }
function hex(buf) { var u = new Uint8Array(buf), s = ''; for (var i = 0; i < u.length; i++) s += (u[i] < 16 ? '0' : '') + u[i].toString(16); return s; }

/* ---- empreinte SHA-256 des pixels décodés de chaque image ---- */
async function imgSha(img) {
  var a = img.raw || img.rgba, key = a; if (img._shaFor === key && img.sha) return img.sha;
  try { var d = await crypto.subtle.digest('SHA-256', new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); img.sha = hex(d); }
  catch (e) { var u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), hsh = 2166136261; for (var i = 0; i < u.length; i++) { hsh ^= u[i]; hsh = Math.imul(hsh, 16777619); } img.sha = 'fnv1a-' + (hsh >>> 0).toString(16); }
  img._shaFor = key; return img.sha;
}
/* ---- traçabilité : tout ce qu'il faut pour refaire le calcul, joint à chaque export ---- */
function prov(img) {
  img = img || cur(); var o = { software: 'LUMEN', version: C.VERSION, vendor: 'Faraday Lab', date: new Date().toISOString(), pipeline_id: pipeId(), engine: res && res.engine === 'py' ? 'python (' + (E.versions || '') + ')' : 'javascript', steps: P.steps.filter(function (s) { return s.on !== false; }).map(function (s) { var c = JSON.parse(JSON.stringify(s)); if (c.model && c.model.length > 200) c.model = '[' + c.model.length + ' caractères, voir pipeline.json]'; return c; }) };
  if (img) { o.image = { name: img.name, width: img.w, height: img.h, bit_depth: img.bits, pixels_sha256: img.sha || null, pixels_per_unit: img.scale ? img.scale.ppu : null, unit: img.scale ? img.scale.unit : 'px' }; if (img.plane) o.image.plane = img.plane; if (img.regions && img.regions.length) o.image.regions = img.regions.length; }
  return o;
}
function provLine(img) { img = img || cur(); return '# LUMEN ' + C.VERSION + ' · pipeline #' + pipeId() + (img ? ' · ' + img.name + (img.sha ? ' · sha256 ' + img.sha.slice(0, 16) : '') + ' · ' + (img.scale ? (+img.scale.ppu.toPrecision(9)) + ' px/' + img.scale.unit : 'px') : '') + ' · ' + new Date().toISOString(); }

/* ---- annonces pour les lecteurs d'écran, erreurs lisibles ---- */
var LIVE_LAST = '';
function announce() { var e = document.getElementById('live'); if (!e || !res) return; var n = res.particles ? res.particles.rows.length : null, t = n === null ? '' : n + ' particules détectées'; if (res.warn && res.warn.length) t += (t ? '. ' : '') + res.warn[0]; if (t !== LIVE_LAST) { LIVE_LAST = t; e.textContent = t; } cv.setAttribute('aria-label', (cur() ? 'Image ' + cur().name + '. ' : '') + t); }
X.errors = [];
X.errorBox = function (e, ctx) { var msg = X.friendly(e, ctx); X.errors.push({ t: new Date().toISOString(), ctx: ctx || '', raw: String(e && e.stack || e) }); if (X.errors.length > 30) X.errors.shift(); toast('⚠️ ' + msg); };
var ERR_T = 0;
window.addEventListener('error', function (ev) { if (!ev.error) return; var now = Date.now(); X.errors.push({ t: new Date().toISOString(), ctx: 'page', raw: String(ev.error.stack || ev.error) }); if (now - ERR_T > 3000) { ERR_T = now; toast('⚠️ ' + X.friendly(ev.error, 'page')); } });
window.addEventListener('unhandledrejection', function (ev) { var r = ev.reason; if (r && r.cancelled) { ev.preventDefault(); return; } var now = Date.now(); X.errors.push({ t: new Date().toISOString(), ctx: 'tâche', raw: String(r && r.stack || r) }); if (now - ERR_T > 3000) { ERR_T = now; toast('⚠️ ' + X.friendly(r, 'tâche')); } });
function errorLog() { var ta = h('textarea', { spellcheck: false, readOnly: true }); ta.value = X.errors.length ? X.errors.map(function (e) { return e.t + ' [' + e.ctx + '] ' + e.raw; }).join('\n\n') : L2('Aucune erreur enregistrée dans cette session.', 'No error recorded in this session.'); X.modal({ title: 'Journal technique', body: h('div', {}, h('p', { class: 'tip' }, 'À joindre si vous signalez un problème. Rien n\'est envoyé automatiquement.'), ta), wide: true, actions: [{ label: 'Copier', primary: true, fn: function () { X.copy(ta.value, 'Journal technique'); return false; } }, { label: 'Fermer' }] }); }

/* ================= régions nommées, classées, hiérarchiques ================= */
var REG_PAL = [[253, 224, 71], [239, 68, 68], [34, 197, 94], [96, 165, 250], [244, 114, 182], [251, 146, 60], [167, 139, 250], [45, 212, 191]];
function regColor(inf) { if (!inf || !inf.cls) return REG_PAL[0]; var s = 0; for (var i = 0; i < inf.cls.length; i++) s = (s * 31 + inf.cls.charCodeAt(i)) >>> 0; return REG_PAL[1 + s % (REG_PAL.length - 1)]; }
function regInfoOf(img) { var R = img.regions || [], I = img.regInfo || []; while (I.length < R.length) I.push({ name: L2('Région ', 'Region ') + (I.length + 1), cls: '' }); I.length = R.length; img.regInfo = I; return I; }
function shapePts(shape, a, b) {
  if (shape === 'rect') return [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]];
  var cx0 = (a[0] + b[0]) / 2, cy0 = (a[1] + b[1]) / 2, rx = Math.abs(b[0] - a[0]) / 2, ry = Math.abs(b[1] - a[1]) / 2, o = []; for (var i = 0; i < 64; i++) o.push([cx0 + rx * Math.cos(i * Math.PI / 32), cy0 + ry * Math.sin(i * Math.PI / 32)]); return o;
}
function regSpan(L) { var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; L.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); return Math.min(x1 - x0, y1 - y0); }
function regionAdd(img, pts) { annot(img, 'regions', 'région tracée', function () { regInfoOf(img); img.regions = (img.regions || []).concat([pts]); regInfoOf(img); }); MLS.regSel = img.regions.length - 1; }
function polyArea(pts) { var s = 0; for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]); return Math.abs(s) / 2; }
/* mesures par région : aire (pixels du masque), parent (plus petite région qui contient tous ses sommets), objets dont le centre est dedans */
function regionStats(img, r) {
  var R = img.regions || [], I = regInfoOf(img), sc = img.scale || null, k = sc ? 1 / sc.ppu : 1, out = [], rows = r && r.particles ? r.particles.rows : [], hasCls = rows.some(function (o) { return o.cls !== undefined; }), ki = img.kint || 1, mv = img.minv || 0;
  var areas = R.map(function (p) { var m = MLX.polyMask([p], img.w, img.h), s = 0; for (var i = 0; i < m.length; i++) s += m[i]; return s; });
  var parent = R.map(function (p, i) { var best = -1; R.forEach(function (q, j) { if (j === i || areas[j] <= areas[i]) return; if (p.every(function (v) { return MLX.inPoly(q, v[0], v[1]); }) && (best < 0 || areas[j] < areas[best])) best = j; }); return best; });
  var depth = R.map(function (_, i) { var d = 0, p = parent[i]; while (p >= 0 && d < 20) { d++; p = parent[p]; } return d; });
  rows.forEach(function (o) { var best = -1; R.forEach(function (q, j) { if (MLX.inPoly(q, o.x, o.y) && (best < 0 || areas[j] < areas[best])) best = j; }); o.region = best >= 0 ? I[best].name : ''; o._reg = best; });
  R.forEach(function (p, i) {
    var inside = rows.filter(function (o) { var j = o._reg; while (j >= 0) { if (j === i) return true; j = parent[j]; } return false; }), sa = 0, sm = 0, cls = new Array(MLS.oK).fill(0);
    inside.forEach(function (o) { sa += o.area; sm += o.mean; if (o.cls !== undefined) cls[o.cls]++; });
    var a = areas[i] * k * k, mm2 = sc && /^(µm|um)$/.test(sc.unit) ? a / 1e6 : sc && sc.unit === 'mm' ? a : 0;
    out.push({ i: i, name: I[i].name, cls: I[i].cls || '', parent: parent[i] >= 0 ? I[parent[i]].name : '', depth: depth[i], areaPx: areas[i], area: a, n: inside.length, density: mm2 ? inside.length / mm2 : null, meanArea: inside.length ? sa / inside.length * k * k : null, meanInt: inside.length ? sm / inside.length * ki + mv : null, frac: areas[i] ? sa / areas[i] * 100 : null, clsN: hasCls ? cls : null });
  });
  return { rows: out, unit: sc ? sc.unit : 'px', hasCls: hasCls };
}
function regionCSV(img, r) {
  var S0 = regionStats(img, r), u = S0.unit, f = function (v, d) { return v === null || v === undefined ? '' : v.toFixed(d); }, q = function (s) { return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  var head = [L2('region', 'region'), L2('classe', 'class'), L2('parent', 'parent'), L2('aire_', 'area_') + u + '2', L2('objets', 'objects'), L2('densite_par_mm2', 'density_per_mm2'), L2('aire_moyenne_objets_', 'mean_object_area_') + u + '2', L2('intensite_moyenne', 'mean_intensity'), L2('fraction_surface_pct', 'area_fraction_pct')];
  if (S0.hasCls) MLS.ocls.slice(0, MLS.oK).forEach(function (c) { head.push(TR(c.n)); });
  var L = [provLine(img), head.join(',')];
  S0.rows.forEach(function (x) { var c = [q(x.name), q(x.cls), q(x.parent), f(x.area, 3), x.n, f(x.density, 2), f(x.meanArea, 3), f(x.meanInt, 3), f(x.frac, 2)]; if (S0.hasCls) x.clsN.forEach(function (n) { c.push(n); }); L.push(c.join(',')); });
  return L.join('\n');
}
function regionPanel(p, img, row) {
  var R = img && img.regions ? img.regions : [], S0 = img && R.length ? regionStats(img, res) : null, u = S0 ? S0.unit : 'px';
  var shapes = [['free', '✍️ Main levée'], ['rect', '▭ Rectangle'], ['ellipse', '◯ Ellipse']];
  p.append(h('b', {}, '🔲 Régions d\'intérêt'), h('div', { class: 'tip' }, 'Tracez une ou plusieurs zones : seuls les objets à l\'intérieur sont comptés. Nommez-les et classez-les ; une région tracée dans une autre devient sa sous-région.'),
    row(h('span', {}, 'Forme'), h('span', { class: 'seg' }, shapes.map(function (s) { return h('button', { class: 'sm' + ((MLS.shape || 'free') === s[0] ? ' on' : ''), 'aria-pressed': (MLS.shape || 'free') === s[0] ? 'true' : 'false', onclick: function () { MLS.shape = s[0]; mlPanel(); } }, s[1]); })),
      h('button', { class: 'sm', disabled: !R.length, onclick: function () { X.save(img.name.replace(/\.[^.]+$/, '') + L2('_regions.csv', '_regions.csv'), IO.utf8(regionCSV(img, res))); } }, '⬇️ Mesures par région (CSV)'),
      h('button', { class: 'sm', disabled: !R.length, onclick: function () { annot(img, 'regions', 'régions effacées', function () { img.regions = []; img.regInfo = []; }); MLS.regSel = -1; schedule(); mlPanel(); } }, 'Effacer les régions')));
  if (!S0) { p.append(h('div', { class: 'trow' }, 'Aucune région : toute l\'image est analysée.')); return; }
  var dl = h('datalist', { id: 'regClsList' }, ['Tumeur', 'Stroma', 'Nécrose', 'Contrôle', 'Traité', 'Zone témoin'].map(function (c) { return h('option', { value: TR(c) }); }));
  var tb = h('tbody', {});
  S0.rows.forEach(function (x) {
    var col = regColor({ cls: x.cls }), upd = function (key, el) { var v = el.value.trim().slice(0, 40); if (key === 'name' && !v) { el.value = x.name; return; } if (regInfoOf(img)[x.i][key] === v) return; annot(img, 'regions', key === 'name' ? 'région renommée' : 'classe de région', function () { regInfoOf(img)[x.i][key] = v; }); LXT.afterRun(img, res); draw(); renderRegions(); };
    tb.append(h('tr', { class: MLS.regSel === x.i ? 'sel' : '', onclick: function (e) { if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return; MLS.regSel = MLS.regSel === x.i ? -1 : x.i; mlPanel(); draw(); } },
      h('td', {}, h('span', { style: 'display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px;background:rgb(' + col.join(',') + ')' }), x.depth ? '└ '.repeat(1) : '', h('input', { type: 'text', value: x.name, 'aria-label': 'Nom de la région', style: 'width:' + (118 - x.depth * 10) + 'px;padding:1px 5px', onchange: function () { upd('name', this); } })),
      h('td', {}, h('input', { type: 'text', value: x.cls, placeholder: 'classe', list: 'regClsList', 'aria-label': 'Classe de la région', style: 'width:96px;padding:1px 5px', onchange: function () { upd('cls', this); } })),
      h('td', {}, x.parent || '-'), h('td', {}, x.area.toFixed(img.scale ? 1 : 0)), h('td', {}, String(x.n)), h('td', {}, x.density === null ? '-' : x.density.toFixed(0)),
      h('td', {}, h('button', { class: 'sm ghost', title: 'Supprimer cette région', onclick: function () { annot(img, 'regions', 'région supprimée', function () { regInfoOf(img); img.regions = img.regions.filter(function (_, j) { return j !== x.i; }); img.regInfo = img.regInfo.filter(function (_, j) { return j !== x.i; }); }); MLS.regSel = -1; schedule(); mlPanel(); } }, '✕'))));
  });
  p.append(dl, h('div', { class: 'tw', style: 'flex:1 1 100%;max-height:150px' }, h('table', { class: 'regt' }, h('thead', {}, h('tr', {}, ['Région', 'Classe', 'Dans', 'Aire (' + u + '²)', 'Objets', 'Objets / mm²', ''].map(function (t) { return h('th', {}, t); }))), tb)));
}
/* carte « Régions » de l'onglet Résultats */
function renderRegions() {
  var card = document.getElementById('regCard'); if (!card) return; var img = cur(); if (!img || !img.regions || !img.regions.length) { card.style.display = 'none'; return; }
  var S0 = regionStats(img, res), u = S0.unit, head = $('#rtbl thead'), body = $('#rtbl tbody'); card.style.display = 'block'; head.innerHTML = ''; body.innerHTML = '';
  var cols = ['Région', 'Classe', 'Aire (' + u + '²)', 'Objets', 'Objets / mm²', 'Surface %']; if (S0.hasCls) MLS.ocls.slice(0, MLS.oK).forEach(function (c) { cols.push(c.n); });
  head.append(h('tr', {}, cols.map(function (t) { return h('th', {}, t); })));
  S0.rows.forEach(function (x) { var tds = [h('td', {}, (x.depth ? '└ ' : '') + x.name), h('td', {}, x.cls || '-'), h('td', {}, x.area.toFixed(img.scale ? 1 : 0)), h('td', {}, String(x.n)), h('td', {}, x.density === null ? '-' : x.density.toFixed(0)), h('td', {}, x.frac === null ? '-' : x.frac.toFixed(1))]; if (S0.hasCls) x.clsN.forEach(function (n) { tds.push(h('td', {}, String(n))); }); body.append(h('tr', {}, tds)); });
}

/* ================= exports : OME-TIFF, GeoJSON avec classes, traçabilité ================= */
function xmlEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ' '); }
function uuid4() { var b = new Uint8Array(16); crypto.getRandomValues(b); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; var s = hex(b.buffer); return s.slice(0, 8) + '-' + s.slice(8, 12) + '-' + s.slice(12, 16) + '-' + s.slice(16, 20) + '-' + s.slice(20); }
/* OME-XML minimal (schéma 2016-06) : dimensions, type, taille physique des pixels, description de traçabilité */
IO.omeXml = function (o) {
  var unit = o.unit === 'µm' || o.unit === 'um' ? '\u00b5m' : o.unit, ok = o.ppu > 0 && /^(µm|um|nm|mm|cm|m)$/.test(o.unit || ''), ps = ok ? ' PhysicalSizeX="' + (1 / o.ppu) + '" PhysicalSizeXUnit="' + unit + '" PhysicalSizeY="' + (1 / o.ppu) + '" PhysicalSizeYUnit="' + unit + '"' : '';
  if (ok && o.zstep > 0) ps += ' PhysicalSizeZ="' + o.zstep + '" PhysicalSizeZUnit="' + unit + '"';
  var ch = ''; for (var c = 0; c < o.c; c++) ch += '<Channel ID="Channel:0:' + c + '" SamplesPerPixel="1"' + (o.names && o.names[c] ? ' Name="' + xmlEsc(o.names[c]) + '"' : '') + '/>';
  return '<?xml version="1.0" encoding="UTF-8"?><OME xmlns="http://www.openmicroscopy.org/Schemas/OME/2016-06" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.openmicroscopy.org/Schemas/OME/2016-06 http://www.openmicroscopy.org/Schemas/OME/2016-06/ome.xsd" UUID="urn:uuid:' + uuid4() + '" Creator="LUMEN ' + C.VERSION + '">' +
    '<Image ID="Image:0" Name="' + xmlEsc(o.name || 'image') + '">' + (o.desc ? '<Description>' + xmlEsc(o.desc) + '</Description>' : '') +
    '<Pixels ID="Pixels:0" DimensionOrder="XYCZT" Type="' + o.type + '" SizeX="' + o.w + '" SizeY="' + o.h + '" SizeC="' + o.c + '" SizeZ="' + (o.z || 1) + '" SizeT="' + (o.t || 1) + '" BigEndian="false" Interleaved="false" SignificantBits="' + o.bits + '"' + ps + '>' + ch + '<TiffData IFD="0" PlaneCount="' + (o.c * (o.z || 1) * (o.t || 1)) + '"/></Pixels></Image></OME>';
};
IO.writeOmeTiff = function (planes, w, ht, o) {
  var P0 = planes[0], type = P0 instanceof Float32Array ? 'float' : P0 instanceof Uint16Array ? 'uint16' : P0 instanceof Uint32Array ? 'uint32' : 'uint8';
  var xml = IO.omeXml(Object.assign({ w: w, h: ht, c: 1, z: 1, t: 1, type: type, bits: P0.BYTES_PER_ELEMENT * 8 }, o));
  return IO.writeTiff(planes, w, ht, { description: xml, resolution: o.ppu > 0 && (o.unit === 'cm') ? o.ppu : 0 });
};
function omeImage(img) {
  var sc = img.scale || {}, base = { name: img.name, ppu: sc.ppu, unit: sc.unit, desc: JSON.stringify(prov(img)) };
  if (img.raw) { var raw = img.raw, pl = raw instanceof Float32Array || raw instanceof Uint16Array || raw instanceof Uint8Array ? raw : Float32Array.from(raw); return IO.writeOmeTiff([pl], img.w, img.h, base); }
  var n = img.w * img.h, r = new Uint8Array(n), g = new Uint8Array(n), b = new Uint8Array(n), d = img.rgba, gray = true; for (var i = 0; i < n; i++) { r[i] = d[i * 4]; g[i] = d[i * 4 + 1]; b[i] = d[i * 4 + 2]; if (gray && (r[i] !== g[i] || g[i] !== b[i])) gray = false; }
  return gray ? IO.writeOmeTiff([r], img.w, img.h, base) : IO.writeOmeTiff([r, g, b], img.w, img.h, Object.assign({ c: 3, names: ['R', 'G', 'B'] }, base));
}
function omeLabels(img, labels) { var n = img.w * img.h, mx = 0, i; for (i = 0; i < n; i++) if (labels[i] > mx) mx = labels[i]; var a = mx > 65535 ? new Uint32Array(n) : new Uint16Array(n); for (i = 0; i < n; i++) a[i] = labels[i]; var sc = img.scale || {}; return IO.writeOmeTiff([a], img.w, img.h, { name: img.name.replace(/\.[^.]+$/, '') + '_labels', ppu: sc.ppu, unit: sc.unit, desc: JSON.stringify(prov(img)), names: ['labels'] }); }
/* annotations (régions) au format GeoJSON de QuPath, avec nom et classe */
function regionsGeoJSON(img) {
  var I = regInfoOf(img), S0 = regionStats(img, res), feats = (img.regions || []).map(function (pts, i) { var ring = pts.map(function (p) { return [+p[0].toFixed(2), +p[1].toFixed(2)]; }); ring.push(ring[0].slice()); var pr = { objectType: 'annotation', name: I[i].name, isLocked: false, measurements: [{ name: 'Area ' + S0.unit + '^2', value: +S0.rows[i].area.toFixed(4) }, { name: 'Num detections', value: S0.rows[i].n }] }; if (I[i].cls) pr.classification = { name: I[i].cls, color: regColor(I[i]) }; return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: pr }; });
  return JSON.stringify({ type: 'FeatureCollection', features: feats });
}
/* fichiers ajoutés au pack d'interopérabilité */
async function packExtras(img, rows, labels) {
  await imgSha(img); var out = [], enc = IO.utf8;
  out.push({ name: 'provenance.json', data: enc(JSON.stringify(prov(img), null, 1)) });
  out.push({ name: 'image.ome.tif', data: omeImage(img) });
  out.push({ name: 'etiquettes.ome.tif', data: omeLabels(img, labels) });
  if (img.regions && img.regions.length) { out.push({ name: 'qupath_regions.geojson', data: enc(regionsGeoJSON(img)) }); out.push({ name: 'mesures_par_region.csv', data: enc(regionCSV(img, res)) }); }
  if (res && res.ocOk) out.push({ name: 'classes.csv', data: enc(ocCSV()) });
  return out;
}
function exportOme() { var img = cur(); if (!img) { toast('Chargez d\'abord une image'); return; } imgSha(img).then(function () { var base = img.name.replace(/\.[^.]+$/, ''); if (res && res.particles && res.particles.rows.length) X.save(base + '_etiquettes.ome.tif', omeLabels(img, res.particles.labels)); else X.save(base + '.ome.tif', omeImage(img)); }); }

/* ================= session : enregistrement automatique, reprise, projet dans un fichier ================= */
var SES = { db: null, armed: false, pending: null, t: null, ok: true, restoring: false, stored: {}, last: 0, busy: false, again: false };
function sesDB() { if (SES.db) return Promise.resolve(SES.db); return new Promise(function (ok, ko) { try { var rq = indexedDB.open('lumen-session', 1); rq.onupgradeneeded = function () { rq.result.createObjectStore('kv'); }; rq.onsuccess = function () { SES.db = rq.result; ok(SES.db); }; rq.onerror = function () { ko(rq.error || new Error('stockage indisponible')); }; } catch (e) { ko(e); } }); }
function sesTx(mode, fn) { return sesDB().then(function (db) { return new Promise(function (ok, ko) { var tx = db.transaction('kv', mode), out = fn(tx.objectStore('kv')); tx.oncomplete = function () { ok(out ? out.result : undefined); }; tx.onerror = tx.onabort = function () { ko(tx.error || new Error('écriture refusée')); }; }); }); }
function sesKey(im) { if (!im.skey) im.skey = 'img-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); return im.skey; }
function stackScalars(r) { var o = {}; Object.keys(r).forEach(function (k) { var v = r[k]; if (v === null || typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') o[k] = v; }); return o; }
function imgBytes(im) { var b = im.rgba.byteLength + (im.raw ? im.raw.byteLength : 0); if (im.stack) im.stack.frames.forEach(function (f) { b += (f.raw ? f.raw.byteLength : 0) + (f.rgba ? f.rgba.byteLength : 0); }); return b; }
function sesManifest(keepStack) {
  return { v: 1, lumen: C.VERSION, saved: Date.now(), cur: state.cur, view: state.view, lang: X.lang, steps: P.steps, guide: guideState(),
    images: state.images.map(function (im) { return { key: sesKey(im), name: im.name, w: im.w, h: im.h, bits: im.bits, maxv: im.maxv, minv: im.minv, satv: im.satv, jpeg: im.jpeg, scale: im.scale || null, meas: im.meas || [], clicks: im.clicks || [], picks: im.picks || [], regions: im.regions || [], regInfo: im.regInfo || [], plane: im.plane || null, sha: im.sha || null, train: annSnap(im, 'train'), stack: im.stack ? keepStack(im) : false }; }) };
}
function sesBlob(im, withStack) { var b = { rgba: im.rgba, raw: im.raw || null, stack: null }; if (im.stack && withStack) b.stack = { frames: im.stack.frames.map(function (f) { return f.raw ? { raw: f.raw } : { rgba: f.rgba }; }), meta: JSON.parse(JSON.stringify(im.stack.meta)), r: stackScalars(im.stack.r) }; return b; }
function sesStatus(t) { var e = document.getElementById('stSave'); if (e) e.textContent = t; }
function autosaveSoon() { if (!SES.armed || SES.restoring) return; clearTimeout(SES.t); SES.t = setTimeout(sesSave, 900); }
async function sesSave() {
  if (!SES.armed || SES.restoring || !SES.ok) return; if (SES.busy) { SES.again = true; return; } SES.busy = true;
  try {
    if (!state.images.length) { await sesTx('readwrite', function (st) { st.clear(); }); SES.stored = {}; sesStatus(''); }
    else {
      var budget = 400e6, used = 0, keep = function (im) { var b = imgBytes(im); if (used + b > budget) return false; used += b; return true; }, flags = {}, man = sesManifest(function (im) { return (flags[sesKey(im)] = keep(im)); }), want = {};
      state.images.forEach(function (im) { want[sesKey(im)] = im; });
      var todo = state.images.filter(function (im) { var k = sesKey(im), src = im.raw || im.rgba; return !SES.stored[k] || SES.stored[k] !== src; });
      for (var i = 0; i < todo.length; i++) { var im = todo[i], k = sesKey(im), blob = sesBlob(im, flags[k] !== false); await sesTx('readwrite', function (st) { st.put(blob, k); }); SES.stored[k] = im.raw || im.rgba; }
      var gone = Object.keys(SES.stored).filter(function (k) { return !want[k]; });
      await sesTx('readwrite', function (st) { gone.forEach(function (k) { st.delete(k); }); st.put(man, 'manifest'); }); gone.forEach(function (k) { delete SES.stored[k]; });
      SES.last = man.saved; var d = new Date(man.saved); sesStatus('💾 ' + L2('Session enregistrée à ', 'Session saved at ') + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2));
    }
  } catch (e) { SES.ok = false; sesStatus('💾 ' + L2('Enregistrement automatique indisponible : utilisez Fichier > Enregistrer le projet', 'Autosave unavailable: use File > Save project')); X.errors.push({ t: new Date().toISOString(), ctx: 'session', raw: String(e && e.stack || e) }); }
  SES.busy = false; if (SES.again) { SES.again = false; autosaveSoon(); }
}
/* reconstruit les images, les annotations et le pipeline à partir d'un manifeste */
async function sesApply(man, getBlob) {
  SES.restoring = true; var skipped = 0;
  try {
    state.images = []; state.cur = -1; state.batch = null; state.sweep = null; HS.u = []; HS.r = []; lastSnap = null; res = null;
    P.steps = sanitize({ steps: man.steps || [] }).steps; renderSteps();
    for (var i = 0; i < man.images.length; i++) {
      var m = man.images[i], b = await getBlob(m); if (!b || !b.rgba) { skipped++; continue; }
      var stack = b.stack ? { frames: b.stack.frames, meta: b.stack.meta, r: Object.assign({}, b.stack.r, { frames: b.stack.frames, meta: b.stack.meta }) } : null;
      addImage(m.name, m.w, m.h, b.rgba, { raw: b.raw || null, maxv: m.maxv, minv: m.minv, satv: m.satv, bits: m.bits, jpeg: m.jpeg, scale: m.scale, stack: stack });
      var im = state.images[state.images.length - 1]; im.skey = m.key; im.meas = m.meas || []; im.clicks = m.clicks || []; im.picks = m.picks || []; im.regions = m.regions || []; im.regInfo = m.regInfo || []; im.train = unrle(m.train); im.sha = m.sha || null; if (stack && m.plane) im.plane = m.plane;
      SES.stored[m.key] = im.raw || im.rgba; if (m.stack === false && m.plane) im.stackLost = true;
    }
    if (man.view) setView(man.view);
    guideRestore(man.guide);
    if (state.images.length) selectImage(Math.max(0, Math.min(state.images.length - 1, man.cur | 0))); else refresh();
    renderBatch(); updUndo();
  } finally { SES.restoring = false; SES.armed = true; }
  return { n: state.images.length, skipped: skipped };
}
async function sesRestore() { var man = SES.pending || await sesTx('readonly', function (st) { return st.get('manifest'); }); if (!man) return null; SES.pending = null; var r = await sesApply(man, function (m) { return sesTx('readonly', function (st) { return st.get(m.key); }); }); toast(L2('Session reprise : ', 'Session restored: ') + r.n + ' image(s)' + (r.skipped ? L2(' (' + r.skipped + ' à rouvrir)', ' (' + r.skipped + ' to reopen)') : '')); sesStatus('💾 ' + L2('Session reprise', 'Session restored')); return r; }
async function sesForget() { SES.pending = null; SES.armed = true; SES.stored = {}; try { await sesTx('readwrite', function (st) { st.clear(); }); } catch (e) { /* stockage indisponible */ } sesStatus(''); }
async function sesInit() {
  var man = null; try { man = await sesTx('readonly', function (st) { return st.get('manifest'); }); } catch (e) { SES.ok = false; SES.armed = true; return; }
  if (!man || !man.images || !man.images.length) { SES.armed = true; return; }
  SES.pending = man; if (navigator.webdriver || new URLSearchParams(location.search).toString()) return; /* tests et liens de partage : pas de question, la session reste disponible dans Fichier */
  var d = new Date(man.saved), when = d.toLocaleDateString(X.lang === 'en' ? 'en-GB' : 'fr-FR') + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  X.modal({ title: '💾 Reprendre votre session ?', body: h('div', {}, h('p', {}, L2('Votre dernière session a été enregistrée automatiquement le ' + when + ' : ' + man.images.length + ' image(s), le pipeline, les mesures et les annotations.', 'Your last session was saved automatically on ' + when + ': ' + man.images.length + ' image(s), the pipeline, measurements and annotations.')), h('p', { class: 'tip' }, 'Tout est stocké dans ce navigateur, sur cet appareil. Rien n\'est envoyé.')), actions: [{ label: 'Reprendre', primary: true, fn: function () { sesRestore(); } }, { label: 'Nouvelle session', fn: function () { sesForget(); } }], onClose: function () { if (SES.pending && !SES.restoring) { /* fermée sans choisir : la session est gardée tant qu'aucune image n'est ouverte */ } } });
}
/* ---- projet dans un fichier (.lumen) : archive ZIP avec le manifeste et les pixels ---- */
function unzip(buf) {
  var u = new Uint8Array(buf), dv = new DataView(u.buffer, u.byteOffset, u.byteLength), e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('archive illisible : ce fichier n\'est pas un projet LUMEN');
  var n = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true), out = {}, dec = new TextDecoder();
  for (var i = 0; i < n; i++) { var meth = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true), name = dec.decode(u.subarray(p + 46, p + 46 + nl));
    var ds = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = u.subarray(ds, ds + cs); out[name] = meth === 0 ? data : meth === 8 ? pako.inflateRaw(data) : null; if (out[name] === null) throw new Error('archive compressée avec une méthode non prise en charge'); p += 46 + nl + xl + cl; }
  return out;
}
async function projectSave() {
  if (!state.images.length) { toast('Chargez d\'abord une image'); return; }
  var tot = 0; state.images.forEach(function (im) { tot += imgBytes(im); }); if (tot > 1.6e9) { toast('Projet trop volumineux pour un seul fichier (' + Math.round(tot / 1e6) + ' Mo) : retirez des piles ou enregistrez les images à part'); return; }
  for (var q = 0; q < state.images.length; q++) await imgSha(state.images[q]);
  var man = sesManifest(function () { return true; }), files = [], u8 = function (a) { return new Uint8Array(a.buffer, a.byteOffset, a.byteLength); };
  man.project = true; man.provenance = prov(cur()); man.batch = state.batch ? toTable(state.batch, ',') : null;
  state.images.forEach(function (im, i) { var m = man.images[i], k = m.key; files.push({ name: 'images/' + k + '.rgba', data: u8(im.rgba) }); if (im.raw) { m.rawType = typeName(im.raw); files.push({ name: 'images/' + k + '.raw', data: u8(im.raw) }); }
    if (im.stack) { m.stack = { meta: JSON.parse(JSON.stringify(im.stack.meta)), r: stackScalars(im.stack.r), frames: im.stack.frames.map(function (f, j) { var a = f.raw || f.rgba; files.push({ name: 'images/' + k + '.f' + j, data: u8(a) }); return { raw: !!f.raw, type: typeName(a) }; }) }; } });
  files.unshift({ name: 'projet.json', data: IO.utf8(JSON.stringify(man)) }, { name: 'LISEZ-MOI.txt', data: IO.utf8(L2('Projet LUMEN ' + C.VERSION + ' : images, annotations, pipeline. Ouvrez ce fichier dans LUMEN (Fichier > Ouvrir un projet, ou glissez-le sur la page).', 'LUMEN ' + C.VERSION + ' project: images, annotations, pipeline. Open this file in LUMEN (File > Open project, or drop it on the page).')) });
  var name = (GD.tp && GD.names ? GD.names.replace(/[^\w-]+/g, '_') + '_' : '') + state.images[0].name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_') + '.lumen';
  await X.save(name, IO.zip(files));
}
async function projectOpen(buf, name) {
  var Z = unzip(buf); if (!Z['projet.json']) throw new Error('ce fichier ZIP ne contient pas de projet LUMEN (projet.json absent)');
  var man = JSON.parse(new TextDecoder().decode(Z['projet.json'])), arr = function (u, type) { var T = TYPED[type] || Uint8Array; return new T(u.slice().buffer); };
  var go = async function () { var r = await sesApply(man, function (m) { var rg = Z['images/' + m.key + '.rgba']; if (!rg) return null; var b = { rgba: new Uint8ClampedArray(rg.slice().buffer), raw: m.rawType ? arr(Z['images/' + m.key + '.raw'], m.rawType) : null, stack: null };
      if (m.stack && m.stack.frames) b.stack = { meta: m.stack.meta, r: m.stack.r, frames: m.stack.frames.map(function (f, j) { var a = arr(Z['images/' + m.key + '.f' + j], f.type); return f.raw ? { raw: a } : { rgba: a }; }) }; return b; });
    SES.stored = {}; toast(L2('Projet ouvert : ', 'Project opened: ') + r.n + ' image(s)'); autosaveSoon(); };
  var code = (man.steps || []).some(function (s) { return OPS[s.op] && OPS[s.op].code; });
  if (code) X.modal({ title: '⚠️ Ce projet contient du code', body: h('p', {}, 'Son pipeline embarque du code (script, plugin ou étape Python) qui sera exécuté localement. Ne continuez que si vous faites confiance à sa source.'), actions: [{ label: 'Ouvrir et exécuter', primary: true, fn: function () { go(); } }, { label: 'Annuler' }] }); else await go();
}
function projectPick() { var inp = h('input', { type: 'file', accept: '.lumen,.zip', style: 'display:none', onchange: async function () { var f = inp.files[0]; inp.remove(); if (!f) return; try { await projectOpen(await f.arrayBuffer(), f.name); } catch (e) { X.errorBox(e, 'projet'); } } }); document.body.append(inp); inp.click(); }

/* ================= accessibilité : clavier, rôles, taille du texte, langue ================= */
function a11yInit() {
  cv.setAttribute('tabindex', '0'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Image analysée');
  cv.addEventListener('keydown', function (e) { if (!cur()) return; var st = e.shiftKey ? 120 : 40, k = e.key; if (k === 'ArrowLeft') V.ox += st; else if (k === 'ArrowRight') V.ox -= st; else if (k === 'ArrowUp') V.oy += st; else if (k === 'ArrowDown') V.oy -= st; else if (k === '+' || k === '=') { zoomAt(cv.clientWidth / 2, cv.clientHeight / 2, 1.25); e.preventDefault(); return; } else if (k === '-') { zoomAt(cv.clientWidth / 2, cv.clientHeight / 2, 0.8); e.preventDefault(); return; } else return; e.preventDefault(); draw(); });
  var tabs = $('#tabs'); tabs.setAttribute('role', 'tablist'); $$('#tabs button').forEach(function (b) { b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'tab-' + b.getAttribute('data-tab')); });
  $$('.pane').forEach(function (p) { p.setAttribute('role', 'tabpanel'); });
  tabs.addEventListener('keydown', function (e) { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; var bs = $$('#tabs button').filter(function (b) { return b.style.display !== 'none'; }), i = bs.indexOf(document.activeElement); if (i < 0) return; e.preventDefault(); var nb = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; nb.focus(); nb.click(); });
  var d = $('#drop'); d.setAttribute('role', 'button'); d.setAttribute('tabindex', '0'); d.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFiles(); } });
  /* boutons qui n'affichent qu'un symbole : leur infobulle devient leur nom accessible ; états enfoncés */
  var pend = false, pass = function () { pend = false; $$('button[title]:not([aria-label])').forEach(function (b) { if (!/[A-Za-zÀ-ÿ]{2}/.test(b.textContent)) b.setAttribute('aria-label', b.getAttribute('title')); });
    $$('#tools button,#views button').forEach(function (b) { b.setAttribute('aria-pressed', b.classList.contains('on') ? 'true' : 'false'); });
    $$('#tabs button').forEach(function (b) { var on = b.classList.contains('on'); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.setAttribute('tabindex', on ? '0' : '-1'); });
    $$('#imglist .im .nm:not([tabindex])').forEach(function (el) { el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button'); el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } }); });
    $$('.tw:not([tabindex])').forEach(function (el) { el.setAttribute('tabindex', '0'); el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Tableau défilant'); });
    $$('.ctl > label').forEach(function (lb) { var c = lb.nextElementSibling; if (!c) return; var inp = c.matches('input,select') ? c : c.querySelector('input,select'); if (inp && !inp.getAttribute('aria-label')) inp.setAttribute('aria-label', lb.textContent); });
    $$('.sh > input[type=checkbox]:not([aria-label])').forEach(function (c) { c.setAttribute('aria-label', c.getAttribute('title') || 'Activer'); }); };
  new MutationObserver(function () { if (!pend) { pend = true; requestAnimationFrame(pass); } }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }); pass();
  X.setTextScale(X.store.get('textScale', 1));
  var bl = $('#bLang'); if (bl) { bl.onclick = function () { X.setLang(X.lang === 'en' ? 'fr' : 'en'); }; }
}
X.onLang = function () {
  state.lang = X.lang; $$('#langseg button').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-lang') === X.lang); });
  var bl = $('#bLang'); if (bl) { bl.textContent = X.lang === 'en' ? '🌐 FR' : '🌐 EN'; bl.setAttribute('aria-label', X.lang === 'en' ? 'Passer l\'interface en français' : 'Switch the interface to English'); bl.title = bl.getAttribute('aria-label'); }
  X.missions.render(); $('#tabbtn-mis').textContent = '🏆 ' + X.missions.count() + '/' + X.missions.total; toolHint(); renderSteps(); renderImages(); renderStack(); renderBatch(); renderAll(); mlPanel(); guideRender(); updUndo(); if (SES.last) sesStatus('');
};

/* ================= formats supplémentaires par ITK-Wasm (Apache-2.0), chargé à la demande ================= */
var ITKX = { mod: null, base: null, ver: '1.6.1', EXT: /\.(mha|mgh|mgz|vtk)$/i }; /* seuls les formats vérifiés contre une référence sont branchés */
async function itkLoad() {
  if (ITKX.mod) return ITKX.mod;
  /* d'abord les fichiers servis avec LUMEN (site), sinon le CDN public jsDelivr */
  var bases = [], local = null; try { local = /^https?:/.test(location.protocol) ? new URL('itk/', location.href).href : null; } catch (e) { local = null; }
  if (local) bases.push([local + 'index-worker-embedded.min.js', local + 'pipelines']);
  var cdn = 'https://cdn.jsdelivr.net/npm/@itk-wasm/image-io@' + ITKX.ver + '/dist/'; bases.push([cdn + 'bundle/index-worker-embedded.min.js', cdn + 'pipelines']);
  if (ITKX.force) bases = [bases[bases.length - 1]];
  var last = null;
  for (var i = 0; i < bases.length; i++) { try { var m = await import(bases[i][0]); m.setPipelinesBaseUrl(bases[i][1]); ITKX.mod = m; ITKX.base = bases[i][1]; return m; } catch (e) { last = e; } }
  X.errors.push({ t: new Date().toISOString(), ctx: 'ITK-Wasm', raw: String(last && last.stack || last) });
  throw new Error(itkMsg());
}
/* dans la page hébergée sur claude.ai, les décodeurs (fichiers .wasm.zst) ne peuvent être ni publiés avec la page ni téléchargés depuis le CDN */
function itkMsg() { return window.LX_STANDALONE ? 'ce format est lu par le module ITK-Wasm, téléchargé à la première utilisation : vérifiez la connexion Internet puis réessayez, ou convertissez le fichier en TIFF' : 'ce format est lu par le module ITK-Wasm, que cette page hébergée ne peut pas charger : ouvrez le fichier avec la version du site de LUMEN, ou convertissez-le en TIFF ou en DICOM non compressé'; }
async function itkOpen(f) {
  $('#stPos').textContent = L2('Lecture par ITK-Wasm…', 'Reading with ITK-Wasm…');
  /* décodage sur le fil principal : le Worker intégré au module (URL data:) ne peut pas télécharger les décodeurs depuis un hébergement sans en-têtes CORS */
  try { var m = await itkLoad(), r; try { r = await m.readImage(f, { webWorker: false }); } catch (er) { if (/Network Error|Failed to fetch|ERR_|status code/i.test(String(er && er.message))) { X.errors.push({ t: new Date().toISOString(), ctx: 'ITK-Wasm', raw: String(er && er.stack || er) }); ITKX.mod = null; throw new Error(itkMsg()); } throw er; } var ext = (/\.([a-z0-9]+)(\.gz)?$/i.exec(f.name) || [0, ''])[1].toLowerCase(); if (r.webWorker) r.webWorker.terminate(); addFromTiff(f.name, IO.formats.fromItk(r.image, ext)); }
  finally { $('#stPos').textContent = TR('Prêt'); }
}
