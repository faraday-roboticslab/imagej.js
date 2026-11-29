/* ---------------- lames entières : lecture paresseuse TIFF pyramidal (SVS, OME-TIFF, TIFF tuilé) et OME-Zarr multiéchelle ---------------- */
(function (root) {
'use strict';
var IO = root.LumenIO || (typeof module !== 'undefined' && module.exports ? require('./io.js') : {});
var W = {};
var TT = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8, 17: 8, 18: 8 };
/* source « blob » : File, Blob ou objet {size, slice(a,b) -> Promise<ArrayBuffer>} */
function reader(src) {
  if (src.read) return src;
  return { size: src.size, read: function (a, b) { return src.slice(a, b).arrayBuffer(); } };
}
W.openTiff = async function (src) {
  var R = reader(src), hd = new DataView(await R.read(0, 16)), le = hd.getUint16(0) === 0x4949, ver = hd.getUint16(2, le), big = ver === 43;
  if (ver !== 42 && !big) throw new Error('Pas un TIFF');
  var u64 = function (dv, o) { return dv.getUint32(o, le) + dv.getUint32(o + 4, le) * 4294967296; }, first = big ? u64(hd, 8) : hd.getUint32(4, le);
  var readIFD = async function (off) {
    var h0 = new DataView(await R.read(off, off + 8)), n = big ? u64(h0, 0) : h0.getUint16(0, le), es = big ? 20 : 12, hs = big ? 8 : 2;
    var dv = new DataView(await R.read(off, off + hs + n * es + (big ? 8 : 4))), tags = {}, pend = [];
    for (var i = 0; i < n; i++) {
      var e = hs + i * es, tag = dv.getUint16(e, le), typ = dv.getUint16(e + 2, le), cnt = big ? u64(dv, e + 4) : dv.getUint32(e + 4, le), sz = (TT[typ] || 1) * cnt, inl = sz <= (big ? 8 : 4), vo = e + (big ? 12 : 8);
      var parse = function (d, o, typ, cnt) {
        if (typ === 2) { var s = ''; for (var k = 0; k < cnt; k++) { var c = d.getUint8(o + k); if (!c) break; s += String.fromCharCode(c); } return s; }
        if (typ === 7 || typ === 1 || typ === 6) { return new Uint8Array(d.buffer, d.byteOffset + o, cnt).slice(); }
        var out = []; for (var k2 = 0; k2 < cnt; k2++) { var p = o + k2 * (TT[typ] || 1); out.push(typ === 3 ? d.getUint16(p, le) : typ === 4 || typ === 13 ? d.getUint32(p, le) : typ === 16 || typ === 18 ? u64(d, p) : typ === 5 ? d.getUint32(p, le) / Math.max(1, d.getUint32(p + 4, le)) : typ === 11 ? d.getFloat32(p, le) : typ === 12 ? d.getFloat64(p, le) : typ === 8 ? d.getInt16(p, le) : typ === 9 ? d.getInt32(p, le) : d.getUint32(p, le)); } return out;
      };
      if (inl) tags[tag] = parse(dv, vo, typ, cnt);
      else pend.push({ tag: tag, typ: typ, cnt: cnt, off: big ? u64(dv, vo) : dv.getUint32(vo, le), sz: sz });
    }
    for (var j = 0; j < pend.length; j++) { var q = pend[j]; if (q.sz > 64e6) continue; tags[q.tag] = parse(new DataView(await R.read(q.off, q.off + q.sz)), 0, q.typ, q.cnt); }
    var next = big ? u64(dv, hs + n * es) : dv.getUint32(hs + n * es, le);
    return { tags: tags, next: next };
  };
  var ifds = [], off = first, guard = 0;
  while (off && guard++ < 512) { var r = await readIFD(off); ifds.push(r.tags); off = r.next; }
  var subs = []; for (var s = 0; s < ifds.length; s++) if (ifds[s][330]) { for (var k = 0; k < ifds[s][330].length; k++) { var sr = await readIFD(ifds[s][330][k]); sr.tags._parent = s; subs.push(sr.tags); } }
  var g = function (t, k, d) { return t[k] ? (typeof t[k] === 'string' ? t[k] : t[k][0]) : d; };
  var mk = function (t) {
    var tiled = !!t[322], o = { w: g(t, 256), h: g(t, 257), tw: tiled ? g(t, 322) : g(t, 256), th: tiled ? g(t, 323) : Math.min(g(t, 278, g(t, 257)), g(t, 257)), offs: tiled ? t[324] : t[273], cnts: tiled ? t[325] : t[279],
      comp: g(t, 259, 1), photo: g(t, 262, 1), spp: g(t, 277, 1), bps: g(t, 258, 8), planar: g(t, 284, 1), pred: g(t, 317, 1), fmt: g(t, 339, 1), jt: t[347] || null, desc: typeof t[270] === 'string' ? t[270] : '', nsf: g(t, 254, 0), tiled: tiled };
    o.nx = Math.ceil(o.w / o.tw); o.ny = Math.ceil(o.h / o.th); return o;
  };
  var all = ifds.map(mk), base = all[0], levels;
  if (subs.length) levels = [base].concat(subs.filter(function (t) { return t._parent === 0; }).map(mk));
  else { var ar = base.w / base.h; levels = all.filter(function (l, i) { return i === 0 || (l.tiled && Math.abs(l.w / l.h - ar) / ar < 0.02 && l.w < base.w); }); }
  levels.sort(function (a, b) { return b.w - a.w; });
  var info = { kind: 'tiff', le: le, R: R, levels: levels, w: base.w, h: base.h, desc: base.desc, pages: all.length, mpp: null, rgb: base.spp >= 3, bits: base.bps };
  var m = /MPP\s*=\s*([\d.]+)/.exec(base.desc); if (m) info.mpp = parseFloat(m[1]);
  var ox = /PhysicalSizeX="([\d.eE+-]+)"/.exec(base.desc), oxu = /PhysicalSizeXUnit="([^"]+)"/.exec(base.desc); if (!info.mpp && ox) info.mpp = parseFloat(ox[1]) * (oxu && oxu[1] === 'nm' ? 1e-3 : oxu && oxu[1] === 'mm' ? 1e3 : 1);
  if (!info.mpp && ifds[0][282] && ifds[0][296]) { var ru = g(ifds[0], 296, 2), xr = g(ifds[0], 282); if (xr > 0 && ru === 3) info.mpp = 1e4 / xr; }
  var mag = /AppMag\s*=\s*([\d.]+)/.exec(base.desc); if (mag) info.mag = parseFloat(mag[1]);
  if (base.comp === 33003 || base.comp === 33005 || base.comp === 34712) throw new Error('Lame compressée en JPEG 2000 : non décodable dans le navigateur (convertissez avec « vips » ou QuPath en TIFF pyramidal JPEG)');
  if ([1, 5, 7, 8, 32946, 50000, 6].indexOf(base.comp) < 0) throw new Error('Compression TIFF ' + base.comp + ' non prise en charge pour les lames');
  return info;
};
/* JPEG : tables partagées + ajout d'un marqueur Adobe si les pixels sont en RVB (cas Aperio) */
W.jpegBytes = function (L, data) {
  var parts = [];
  if (L.jt && L.jt.length > 4) { parts.push(L.jt.subarray(0, L.jt.length - 2)); data = data.subarray(2); } else { parts.push(data.subarray(0, 2)); data = data.subarray(2); }
  if (L.photo === 2) parts.push(new Uint8Array([0xFF, 0xEE, 0, 14, 0x41, 0x64, 0x6F, 0x62, 0x65, 0, 100, 0, 0, 0, 0, 0]));
  parts.push(data); var n = 0; parts.forEach(function (p) { n += p.length; }); var o = new Uint8Array(n), q = 0; parts.forEach(function (p) { o.set(p, q); q += p.length; }); return o;
};
W.decodeJpeg = async function (bytes) {
  if (typeof createImageBitmap === 'undefined') throw new Error('Décodage JPEG indisponible ici');
  var bm = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' })), cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(bm.width, bm.height) : Object.assign(document.createElement('canvas'), { width: bm.width, height: bm.height });
  var cx = cv.getContext('2d'); cx.drawImage(bm, 0, 0); var d = cx.getImageData(0, 0, bm.width, bm.height); bm.close && bm.close(); return { w: d.width, h: d.height, rgba: d.data };
};
/* tuile -> {rgba (affichage), raw (Float32, si une seule composante), w, h} ; tuiles de bord pleine taille */
W.tile = async function (S, li, tx, ty) {
  if (S.kind === 'zarr') return W.zarrTile(S, li, tx, ty);
  var L = S.levels[li], idx = ty * L.nx + tx; if (!L.offs || idx >= L.offs.length) return null;
  var o = L.offs[idx], c = L.cnts[idx], tw = L.tw, th = L.th, n = tw * th; if (!c) return null;
  var data = new Uint8Array(await S.R.read(o, o + c));
  if (L.comp === 7 || L.comp === 6) { var d = await W.decodeJpeg(W.jpegBytes(L, data)); return { w: d.w, h: d.h, rgba: d.rgba, raw: null }; }
  var bpsB = L.bps / 8, spp = L.planar === 2 ? 1 : L.spp, need = n * spp * bpsB, u;
  if (L.comp === 1) u = data;
  else if (L.comp === 8 || L.comp === 32946) u = root.pako.inflate(data);
  else if (L.comp === 50000) u = root.Z.zstd(data);
  else if (L.comp === 5) u = root.Z.lzw(data, need);
  if (L.pred === 2) { var rowB = tw * spp * bpsB; for (var y = 0; y < th; y++) { var r0 = y * rowB; if (bpsB === 1) { for (var x = spp; x < tw * spp; x++) u[r0 + x] = (u[r0 + x] + u[r0 + x - spp]) & 255; } else if (bpsB === 2) { var dv2 = new DataView(u.buffer, u.byteOffset); for (var x2 = spp; x2 < tw * spp; x2++) { var p = r0 + x2 * 2; dv2.setUint16(p, (dv2.getUint16(p, S.le) + dv2.getUint16(p - spp * 2, S.le)) & 65535, S.le); } } } }
  var dv = new DataView(u.buffer, u.byteOffset, u.byteLength), rgba = new Uint8ClampedArray(n * 4), raw = null, i;
  var rd = function (k) { var p = k * bpsB; return bpsB === 1 ? u[p] : bpsB === 2 ? dv.getUint16(p, S.le) : L.fmt === 3 ? dv.getFloat32(p, S.le) : dv.getUint32(p, S.le); };
  if (spp === 1) { raw = new Float32Array(n); for (i = 0; i < n; i++) raw[i] = rd(i); var dm0 = bpsB === 1 ? 0 : (S.dmin || 0), k8 = bpsB === 1 ? 1 : 255 / Math.max(1, (S.dmax || 4095) - dm0); for (i = 0; i < n; i++) { var g = (raw[i] - dm0) * k8; rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = g; rgba[i * 4 + 3] = 255; } if (L.photo === 0) for (i = 0; i < n * 4; i += 4) { rgba[i] = rgba[i + 1] = rgba[i + 2] = 255 - rgba[i]; } }
  else { var k = bpsB === 1 ? 1 : 1 / 257; for (i = 0; i < n; i++) { rgba[i * 4] = rd(i * spp) * k; rgba[i * 4 + 1] = rd(i * spp + 1) * k; rgba[i * 4 + 2] = rd(i * spp + 2) * k; rgba[i * 4 + 3] = 255; } }
  return { w: tw, h: th, rgba: rgba, raw: raw };
};
/* OME-Zarr multiéchelle vu comme une lame (plan t=c=z=0 ou choisi) */
W.openZarr = async function (url, opt) {
  var Z0 = await IO.zarrOpen(url, opt || {}), ax = Z0.axes, yi = ax.indexOf('y'), xi = ax.indexOf('x');
  var levels = Z0.levels.map(function (A) { var ch = A.inner || A.chunks, tw = Math.max(ch[xi], 256), th = Math.max(ch[yi], 256); return { w: A.shape[xi], h: A.shape[yi], tw: tw, th: th, nx: Math.ceil(A.shape[xi] / tw), ny: Math.ceil(A.shape[yi] / th) }; });
  var S = { kind: 'zarr', Z0: Z0, levels: levels, w: levels[0].w, h: levels[0].h, pos: ax.map(function () { return 0; }), mpp: null, rgb: false, bits: Z0.levels[0].dt.n * 8 };
  var sc = Z0.levels[0].scale; if (sc) S.mpp = sc.scale[xi];
  return S;
};
W.zarrTile = async function (S, li, tx, ty) {
  var L = S.levels[li], x0 = tx * L.tw, y0 = ty * L.th, w = Math.min(L.tw, L.w - x0), h = Math.min(L.th, L.h - y0);
  var raw = await IO.zarrRegion(S.Z0, li, S.pos, x0, y0, w, h), rgba = new Uint8ClampedArray(w * h * 4), k = 255 / Math.max(1, (S.dmax || 4095) - (S.dmin || 0));
  for (var i = 0; i < w * h; i++) { var g = (raw[i] - (S.dmin || 0)) * k; rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = g; rgba[i * 4 + 3] = 255; }
  return { w: w, h: h, rgba: rgba, raw: raw };
};
/* lecture d'une région quelconque d'un niveau, assemblée à partir des tuiles */
W.region = async function (S, li, x0, y0, w, h, cache) {
  var L = S.levels[li], rgba = new Uint8ClampedArray(w * h * 4), raw = null, tx0 = Math.floor(x0 / L.tw), ty0 = Math.floor(y0 / L.th), tx1 = Math.floor((x0 + w - 1) / L.tw), ty1 = Math.floor((y0 + h - 1) / L.th);
  for (var ty = Math.max(0, ty0); ty <= Math.min(L.ny - 1, ty1); ty++) for (var tx = Math.max(0, tx0); tx <= Math.min(L.nx - 1, tx1); tx++) {
    var key = li + '/' + tx + '/' + ty, T = cache && cache.get(key); if (!T) { T = await W.tile(S, li, tx, ty); if (cache) cache.set(key, T); }
    if (!T) continue; if (T.raw && !raw) raw = new Float32Array(w * h);
    var bx = tx * L.tw, by = ty * L.th, ya = Math.max(y0, by), yb = Math.min(y0 + h, by + T.h, L.h), xa = Math.max(x0, bx), xb = Math.min(x0 + w, bx + T.w, L.w);
    for (var y = ya; y < yb; y++) for (var x = xa; x < xb; x++) { var s = (y - by) * T.w + (x - bx), d = (y - y0) * w + (x - x0); rgba[d * 4] = T.rgba[s * 4]; rgba[d * 4 + 1] = T.rgba[s * 4 + 1]; rgba[d * 4 + 2] = T.rgba[s * 4 + 2]; rgba[d * 4 + 3] = 255; if (raw && T.raw) raw[d] = T.raw[s]; }
  }
  return { w: w, h: h, rgba: rgba, raw: raw };
};
/* petit cache LRU */
W.lru = function (max) { var m = new Map(); return { get: function (k) { if (!m.has(k)) return null; var v = m.get(k); m.delete(k); m.set(k, v); return v; }, set: function (k, v) { m.set(k, v); if (m.size > max) m.delete(m.keys().next().value); }, clear: function () { m.clear(); } }; };
/* plage d'intensité estimée sur le plus petit niveau (affichage des 16 bits) */
W.estimateRange = async function (S) {
  if (S.rgb || (S.bits <= 8 && S.kind !== 'zarr')) { S.dmin = 0; S.dmax = 255; return; }
  var li = S.levels.length - 1, L = S.levels[li], r = await W.region(S, li, 0, 0, Math.min(L.w, 2048), Math.min(L.h, 2048));
  if (!r.raw) { S.dmin = 0; S.dmax = 255; return; } var a = Array.from(r.raw).sort(function (p, q) { return p - q; }); S.dmin = a[Math.floor(a.length * 0.001)]; S.dmax = Math.max(S.dmin + 1, a[Math.floor(a.length * 0.999)]);
};
IO.wsi = W;
if (typeof module !== 'undefined' && module.exports) module.exports = W;
})(typeof self !== 'undefined' ? self : global);
