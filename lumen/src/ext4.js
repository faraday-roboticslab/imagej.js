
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

/* ---- vue 3D volumétrique : lancer de rayons WebGL2 (composition avant-arrière ou maximum), repli logiciel ---- */
var V3_VS = '#version 300 es\nin vec2 p;out vec2 uv;void main(){uv=p;gl_Position=vec4(p,0.,1.);}';
var V3_FS = '#version 300 es\nprecision highp float;precision highp sampler3D;in vec2 uv;out vec4 o;uniform sampler3D vol;uniform mat3 rot;uniform vec3 half_;uniform float zoom,thr,opac;uniform int mode;\n' +
  'vec3 cmap(float v){return mix(mix(vec3(0.02,0.10,0.22),vec3(0.13,0.83,0.93),smoothstep(0.,0.55,v)),vec3(1.),smoothstep(0.55,1.,v));}\n' +
  'void main(){vec3 d=rot*vec3(0.,0.,1.),ro=rot*vec3(uv*zoom,-2.);vec3 inv=1./d,t0=(-half_-ro)*inv,t1=(half_-ro)*inv,tn=min(t0,t1),tf=max(t0,t1);float a=max(max(tn.x,tn.y),tn.z),b=min(min(tf.x,tf.y),tf.z);\n' +
  'if(a>=b){o=vec4(0.,0.,0.,1.);return;}const int N=320;float dt=(b-a)/float(N);vec3 col=vec3(0.);float al=0.,mx=0.;\n' +
  'for(int i=0;i<N;i++){vec3 q=ro+d*(a+(float(i)+.5)*dt);float v=texture(vol,q/half_*.5+.5).r;if(mode==1){mx=max(mx,v);}else{float s=smoothstep(thr,thr+.18,v)*opac*dt*90.;s=clamp(s,0.,1.);float depth=1.-.45*float(i)/float(N);col+=(1.-al)*s*cmap(v)*depth;al+=(1.-al)*s;if(al>.985)break;}}\n' +
  'if(mode==1){float g=pow(max(0.,(mx-thr*.5)/(1.-thr*.5)),.7);o=vec4(cmap(g)*g*1.3,1.);}else o=vec4(col,1.);}';
function view3D() {
  var img = cur();
  if (!img || !img.stack || img.stack.meta.nz < 2) {
    X.modal({ title: '🧊 Rendu 3D', body: h('div', {}, h('p', {}, 'Le rendu 3D a besoin d\'une pile : une image à plusieurs plans Z (TIFF multi-plans, OME-TIFF, CZI, LIF, ND2).' + (img ? ' L\'image ouverte, « ' + img.name + ' », n\'a qu\'un seul plan.' : '')), h('p', { class: 'tip' }, 'Pour essayer tout de suite, chargez la pile de démonstration : de vrais noyaux en 3D (31 plans).')),
      actions: [{ label: '🧊 Charger la pile 3D de démo', primary: true, fn: function () { loadDemo3D(); } }, { label: 'Fermer' }] });
    return;
  }
  var M = img.stack.meta, pl = img.plane || { z: 0, t: 0, c: 0 }, r = img.stack.r, ds = Math.max(1, Math.ceil(Math.max(img.w, img.h) / 256)), w = Math.floor(img.w / ds), hh = Math.floor(img.h / ds), zs = Math.max(1, Math.ceil(M.nz / 256)), nz = Math.floor(M.nz / zs);
  var zr = (M.zstep && P.scale ? M.zstep * P.scale.ppu : 1) * zs / ds, vol = new Uint8Array(w * hh * nz), lo = r.dmin != null ? r.dmin : 0, kk = 255 / Math.max(1e-9, (r.dmax != null ? r.dmax : 255) - lo);
  for (var z = 0; z < nz; z++) { var fr = img.stack.frames[planeIndex(M, z * zs, pl.t, pl.c)]; for (var y = 0; y < hh; y++) for (var x = 0; x < w; x++) { var si = (y * ds) * img.w + x * ds, v = fr.raw ? (fr.raw[si] - lo) * kk : fr.rgba[si * 4]; vol[(z * hh + y) * w + x] = v < 0 ? 0 : v > 255 ? 255 : v; } }
  var SZ = 640, cv = h('canvas', { width: SZ, height: SZ, style: 'width:min(100%,600px,50vh);aspect-ratio:1;display:block;margin:0 auto;background:#000;border-radius:10px;cursor:grab;touch-action:none' });
  var hsV = new Uint32Array(256); for (var qi = 0; qi < vol.length; qi += 3) hsV[vol[qi]]++;
  var st = { a: 0.6, b: 0.35, zoom: 1, mode: 0, thr: Math.max(0.05, Math.min(0.8, C.otsu(hsV) / 255 * 0.9)), opac: 0.6 }, gl = null, prog, U = {};
  try { gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false }); } catch (e) { gl = null; }
  var phys = [w, hh, nz * zr], mxd = Math.max(phys[0], phys[1], phys[2]), half = [phys[0] / mxd * 0.62, phys[1] / mxd * 0.62, phys[2] / mxd * 0.62];
  if (gl) {
    var sh = function (t, src) { var s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    try {
      prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, V3_VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, V3_FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)); gl.useProgram(prog);
      var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); var loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      var tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, w, hh, nz, 0, gl.RED, gl.UNSIGNED_BYTE, vol);
      [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_3D, f, gl.LINEAR); }); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R].forEach(function (f) { gl.texParameteri(gl.TEXTURE_3D, f, gl.CLAMP_TO_EDGE); });
      ['rot', 'half_', 'zoom', 'thr', 'opac', 'mode', 'vol'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
    } catch (e2) { gl = null; }
  }
  var cv2 = null; if (!gl) { cv2 = h('canvas', { width: 256, height: 256, style: cv.getAttribute('style') + ';image-rendering:pixelated' }); cv = cv2; }
  function draw() {
    var ca = Math.cos(st.a), sa = Math.sin(st.a), cb = Math.cos(st.b), sb = Math.sin(st.b);
    if (gl) {
      /* rot = Ry(a) * Rx(b), colonnes */
      gl.viewport(0, 0, SZ, SZ); gl.uniformMatrix3fv(U.rot, false, new Float32Array([ca, 0, -sa, sa * sb, cb, ca * sb, sa * cb, -sb, ca * cb]));
      gl.uniform3f(U.half_, half[0], half[1], half[2]); gl.uniform1f(U.zoom, 1 / st.zoom); gl.uniform1f(U.thr, st.thr); gl.uniform1f(U.opac, st.opac); gl.uniform1i(U.mode, st.mode); gl.uniform1i(U.vol, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else { /* repli logiciel : maximum d'intensité */
      var S = 256, g = cv.getContext('2d'), im = g.createImageData(S, S), bf = new Uint8Array(S * S), sc = 0.62 * S / mxd * st.zoom * 1.6, c0 = S / 2;
      for (var z = 0; z < nz; z++) { var Z = (z - nz / 2) * zr; for (var y = 0; y < hh; y++) { var Y = y - hh / 2, o = (z * hh + y) * w; for (var x = 0; x < w; x++) { var v = vol[o + x]; if (v < st.thr * 255) continue; var X1 = x - w / 2, xr = X1 * ca + Z * sa, z2 = -X1 * sa + Z * ca, yr = Y * cb - z2 * sb, sx = (xr * sc + c0) | 0, sy = (yr * sc + c0) | 0; if (sx < 0 || sy < 0 || sx >= S || sy >= S) continue; var bi = sy * S + sx; if (v > bf[bi]) bf[bi] = v; } } }
      for (var i = 0; i < S * S; i++) { var t = bf[i]; im.data[i * 4] = t * 0.5; im.data[i * 4 + 1] = t; im.data[i * 4 + 2] = t * 0.95; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0);
    }
  }
  var drag = null, spin = null;
  cv.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, a: st.a, b: st.b }; cv.setPointerCapture(e.pointerId); if (spin) { clearInterval(spin); spin = null; } });
  cv.addEventListener('pointermove', function (e) { if (!drag) return; st.a = drag.a + (e.clientX - drag.x) * 0.01; st.b = Math.max(-1.55, Math.min(1.55, drag.b + (e.clientY - drag.y) * 0.01)); draw(); });
  cv.addEventListener('pointerup', function () { drag = null; });
  cv.addEventListener('wheel', function (e) { e.preventDefault(); st.zoom = Math.max(0.4, Math.min(6, st.zoom * Math.exp(-e.deltaY * 0.0015))); draw(); }, { passive: false });
  function sl(lbl, key, min, max, step) { var vv = h('span', { class: 'v' }, st[key].toFixed(2)); return h('label', { style: 'display:flex;gap:8px;align-items:center;font-size:12px;flex:1;min-width:190px' }, lbl, h('input', { type: 'range', min: min, max: max, step: step, value: st[key], style: 'flex:1', oninput: function () { st[key] = +this.value; vv.textContent = st[key].toFixed(2); draw(); } }), vv); }
  var bMode = h('button', { class: 'sm pri', onclick: function () { st.mode = st.mode ? 0 : 1; bMode.textContent = st.mode ? '☀️ Maximum d\'intensité' : '🌫️ Volumétrique'; draw(); } }, '🌫️ Volumétrique');
  X.modal({ title: '🧊 Rendu 3D · ' + img.w + '×' + img.h + '×' + M.nz, wide: true, body: h('div', {}, cv,
    h('div', { class: 'row', style: 'gap:12px;margin-top:10px;flex-wrap:wrap;align-items:center' }, gl ? bMode : null, sl('Seuil', 'thr', 0, 0.9, 0.01), gl ? sl('Opacité', 'opac', 0.05, 2, 0.05) : null),
    h('p', { class: 'tip', style: 'margin-top:8px' }, (gl ? 'Rendu volumétrique par lancer de rayons sur la carte graphique (WebGL2, 320 pas par rayon) : chaque voxel absorbe et émet selon son intensité.' : 'WebGL2 indisponible : projection du maximum calculée par le processeur.') + ' Volume affiché ' + w + '×' + hh + '×' + nz + ' voxels, rapport Z / XY ' + (zr * ds / zs).toFixed(2) + '. Glissez pour tourner, molette pour zoomer. Aperçu visuel : pas de mesure sur cette vue.')),
    actions: [{ label: '⟳ Rotation', fn: function () { if (spin) { clearInterval(spin); spin = null; } else spin = setInterval(function () { if (!document.body.contains(cv) || cv.offsetParent === null) { clearInterval(spin); spin = null; return; } st.a += 0.025; draw(); }, 33); return false; } },
      { label: '🖼️ Enregistrer en PNG', fn: function () { draw(); cv.toBlob(function (b) { b.arrayBuffer().then(function (ab) { X.save(img.name.replace(/\.[^.]+$/, '') + '_3d.png', new Uint8Array(ab)); }); }, 'image/png'); return false; } }, { label: 'Fermer', primary: true }], onClose: function () { if (spin) clearInterval(spin); } });
  draw(); state.view3d = { ang: st, st: st, draw: draw, canvas: cv, dims: [w, hh, nz], zr: zr, gl: !!gl };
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
function loadDemo3D() {
  var bin = Uint8Array.from(atob(REAL3D), function (c) { return c.charCodeAt(0); });
  P.steps = [S('channel'), S('threshold'), S('analyze')]; renderSteps();
  return addFiles([new File([bin], 'demo_noyaux_3D.tif', { type: 'image/tiff' })]).then(function () { toast('Pile 3D réelle : 31 plans de noyaux'); setTimeout(view3D, 300); });
}
window.LX3.loadDemo3D = loadDemo3D;
