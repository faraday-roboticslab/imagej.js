/* LUMEN io : lecture TIFF (8/16/32 bits, piles, OME-TIFF, ImageJ), écriture TIFF, ZIP, exports vers Fiji, QuPath, napari, CellProfiler, Python */
(function (root) {
'use strict';
var IO = {};

/* ---------------- lecture TIFF ---------------- */
function xmlAttr(s, name) { var m = new RegExp('\\b' + name + '="([^"]*)"').exec(s); return m ? m[1] : null; }
function unitName(u) { u = (u || '').toLowerCase(); if (u === 'micrometer' || u === 'micrometre') u = 'µm'; if (u === 'nanometer') u = 'nm'; if (u === 'millimeter') u = 'mm'; if (u === 'micron' || u === 'µm' || u === 'um' || u === 'μm') return 'µm'; if (u === 'nm' || u === 'mm' || u === 'cm' || u === 'm') return u; return u ? u.slice(0, 4) : ''; }
function parseMeta(desc, xres, nImages) {
  var meta = { nz: nImages, nt: 1, nc: 1, order: 'XYZCT', pixel: null, zstep: null, source: 'tiff' };
  if (!desc) return meta;
  try { desc = decodeURIComponent(escape(desc)); } catch (e) { /* déjà en UTF-16 */ }
  if (/<OME[\s>]/.test(desc)) {
    var px = /<Pixels\b[^>]*>/.exec(desc); px = px ? px[0] : '';
    var sz = +xmlAttr(px, 'SizeZ') || 1, st = +xmlAttr(px, 'SizeT') || 1, sc = +xmlAttr(px, 'SizeC') || 1;
    if (sz * st * sc === nImages) { meta.nz = sz; meta.nt = st; meta.nc = sc; meta.order = xmlAttr(px, 'DimensionOrder') || 'XYZCT'; meta.source = 'ome'; }
    var psx = +xmlAttr(px, 'PhysicalSizeX'), psz = +xmlAttr(px, 'PhysicalSizeZ'), u = unitName(xmlAttr(px, 'PhysicalSizeXUnit') || 'µm'), uz = unitName(xmlAttr(px, 'PhysicalSizeZUnit') || 'µm');
    if (psx > 0) meta.pixel = { ppu: 1 / psx, unit: u };
    if (psz > 0 && uz === u) meta.zstep = psz;
    return meta;
  }
  if (/^ImageJ=/.test(desc)) {
    var g = function (k) { var m = new RegExp('(?:^|\\n)' + k + '=([^\\n]*)').exec(desc); return m ? m[1] : null; };
    var ch = +g('channels') || 1, sl = +g('slices') || 1, fr = +g('frames') || 1, im = +g('images') || nImages;
    if (ch * sl * fr === nImages) { meta.nc = ch; meta.nz = sl; meta.nt = fr; meta.order = 'XYCZT'; meta.source = 'imagej'; }
    else if (im === nImages) { meta.nz = nImages; }
    var un = unitName(g('unit') || ''); if (un && xres > 0) meta.pixel = { ppu: xres, unit: un };
    var sp = +g('spacing'); if (sp > 0) meta.zstep = sp;
  }
  return meta;
}
/* coordonnées (c,z,t) de la page k selon l'ordre des dimensions */
IO.coords = function (k, meta) {
  var dims = meta.order.slice(2).split(''), size = { Z: meta.nz, C: meta.nc, T: meta.nt }, out = {}, r = k;
  dims.forEach(function (d) { out[d] = r % size[d]; r = Math.floor(r / size[d]); });
  return { c: out.C || 0, z: out.Z || 0, t: out.T || 0 };
};
function swap4(u8) { for (var i = 0; i + 3 < u8.length; i += 4) { var a = u8[i], b = u8[i + 1]; u8[i] = u8[i + 3]; u8[i + 1] = u8[i + 2]; u8[i + 2] = b; u8[i + 3] = a; } }
IO.readTiff = function (buf, opt) {
  opt = opt || {}; var UTIF = root.UTIF, ifds = UTIF.decode(buf), pages = ifds.filter(function (o) { var nsf = o.t254 ? o.t254[0] : 0; return !(nsf & 1); });
  if (!pages.length) throw new Error('TIFF vide');
  var big = new Uint8Array(buf, 0, 2); big = big[0] === 0x4D;
  var w = pages[0].t256[0], h = pages[0].t257[0], n = w * h, limit = opt.maxPixels || 80e6;
  if (pages.length * n > limit) throw new Error('Pile trop volumineuse : ' + pages.length + ' plans de ' + w + '×' + h + ' (limite ' + Math.round(limit / 1e6) + ' Mpx)');
  var desc = pages[0].t270 ? String(pages[0].t270[0]) : '', xres = pages[0].t282 ? +pages[0].t282[0] : 0;
  var meta = parseMeta(desc, xres, pages.length), frames = [], kind = null, gmin = Infinity, gmax = -Infinity, bitsSeen = 8, k;
  for (k = 0; k < pages.length; k++) {
    var o = pages[k]; UTIF.decodeImage(buf, o);
    if (o.width !== w || o.height !== h) throw new Error('Plans de tailles différentes');
    var bps = o.t258 ? o.t258[0] : 8, spp = o.t277 ? o.t277[0] : 1, fmt = o.t339 ? o.t339[0] : 1, photo = o.t262 ? o.t262[0] : 1, fr = { w: w, h: h };
    if (spp === 1 && bps === 16 && o.data.length === n * 2) {
      var raw = new Uint16Array(o.data.buffer.slice(o.data.byteOffset, o.data.byteOffset + n * 2)); kind = 'raw';
      if (photo === 0) { var mx0 = 0, mn0 = 65535, q; for (q = 0; q < n; q++) { if (raw[q] > mx0) mx0 = raw[q]; if (raw[q] < mn0) mn0 = raw[q]; } for (q = 0; q < n; q++) raw[q] = mx0 + mn0 - raw[q]; }
      fr.raw = raw; fr.bits = 16;
    } else if (spp === 1 && bps === 32 && o.data.length === n * 4) {
      var b8 = new Uint8Array(o.data.buffer.slice(o.data.byteOffset, o.data.byteOffset + n * 4)); if (big) swap4(b8);
      var f32; if (fmt === 3) f32 = new Float32Array(b8.buffer); else if (fmt === 2) f32 = Float32Array.from(new Int32Array(b8.buffer)); else f32 = Float32Array.from(new Uint32Array(b8.buffer));
      for (var z = 0; z < n; z++) if (!isFinite(f32[z])) f32[z] = 0;
      fr.raw = f32; fr.bits = 32; kind = 'raw';
    } else { fr.rgba = new Uint8ClampedArray(UTIF.toRGBA8(o)); fr.bits = 8; }
    if (fr.raw) { for (var i = 0; i < n; i++) { var v = fr.raw[i]; if (v > gmax) gmax = v; if (v < gmin) gmin = v; } if (fr.bits > bitsSeen) bitsSeen = fr.bits; }
    frames.push(fr);
  }
  var info = { w: w, h: h, frames: frames, meta: meta, bits: 8 };
  if (kind === 'raw') {
    if (bitsSeen === 32) { info.bits = 32; info.minv = gmin; info.maxv = gmax > gmin ? gmax : gmin + 1; }
    else { info.bits = gmax <= 255 ? 8 : gmax <= 4095 ? 12 : 16; info.satv = info.bits === 8 ? 255 : info.bits === 12 ? 4095 : 65535; info.minv = gmin; info.maxv = gmax > gmin ? gmax : gmin + 1; }
    info.dmin = gmin; info.dmax = gmax > gmin ? gmax : gmin + 1;
  }
  return info;
};

/* ---------------- lecture OME-Zarr (v2, v0.4) : compresseurs aucun, zlib, gzip ---------------- */
function zdtype(d) {
  var m = /^([<>|=])([uifb])(\d)$/.exec(d); if (!m) throw new Error('Type Zarr non pris en charge : ' + d);
  var le = m[1] !== '>', k = m[2], n = +m[3]; return { le: le, kind: k, n: n };
}
IO.readZarr = async function (url, opt) {
  opt = opt || {}; url = url.replace(/\/+$/, '');
  var pako = root.pako, J = async function (p) { var r = await fetch(url + '/' + p); if (!r.ok) throw new Error('HTTP ' + r.status + ' pour ' + p); return r.json(); };
  var attrs = await J('.zattrs'), ms = attrs.multiscales && attrs.multiscales[0]; if (!ms) throw new Error('Pas de multiscales : OME-Zarr v0.4 attendu');
  var dsAll = ms.datasets, ds = dsAll[Math.min(opt.level || 0, dsAll.length - 1)], zarr = await J(ds.path + '/.zarray');
  var nd = zarr.shape.length, axes = (ms.axes || []).map(function (a) { return a.name.toLowerCase(); }); if (axes.length !== nd) axes = ['t', 'c', 'z', 'y', 'x'].slice(5 - nd);
  var ax = function (n) { return axes.indexOf(n); }, yi = ax('y'), xi = ax('x'); if (yi < 0 || xi < 0) throw new Error('Axes x et y introuvables');
  var comp = zarr.compressor ? zarr.compressor.id : null; if (comp && comp !== 'zlib' && comp !== 'gzip') throw new Error('Compresseur Zarr « ' + comp + ' » non pris en charge (aucun, zlib et gzip le sont) : réexportez sans Blosc');
  if (zarr.filters && zarr.filters.length) throw new Error('Filtres Zarr non pris en charge');
  var dt = zdtype(zarr.dtype), sep = zarr.dimension_separator || '.', shape = zarr.shape, ch = zarr.chunks, W = shape[xi], H = shape[yi];
  var size = function (n) { var i = ax(n); return i < 0 ? 1 : shape[i]; }, nz = size('z'), nt = size('t'), nc = size('c');
  if (nz * nt * nc * W * H > (opt.maxPixels || 80e6)) throw new Error('Image trop volumineuse (' + nz * nt * nc + ' plans de ' + W + '×' + H + ') : choisissez un niveau de résolution plus bas');
  var bytes = dt.n, chunkCache = {}, fill = zarr.fill_value == null || typeof zarr.fill_value === 'string' ? 0 : zarr.fill_value;
  var getChunk = async function (idx) {
    var key = idx.join(sep); if (chunkCache[key]) return chunkCache[key];
    var p = (async function () {
      var r = await fetch(url + '/' + ds.path + '/' + key); if (r.status === 404 || r.status === 403) return null; if (!r.ok) throw new Error('HTTP ' + r.status + ' (chunk ' + key + ')');
      var u = new Uint8Array(await r.arrayBuffer()); if (comp) u = pako.inflate(u); return u;
    })(); chunkCache[key] = p; return p;
  };
  var read = function (dv, off) { return dt.kind === 'f' ? (bytes === 4 ? dv.getFloat32(off, dt.le) : dv.getFloat64(off, dt.le)) : dt.kind === 'i' ? (bytes === 1 ? dv.getInt8(off) : bytes === 2 ? dv.getInt16(off, dt.le) : dv.getInt32(off, dt.le)) : (bytes === 1 ? dv.getUint8(off) : bytes === 2 ? dv.getUint16(off, dt.le) : dv.getUint32(off, dt.le)); };
  var strides = []; (function () { var s = 1; for (var d = nd - 1; d >= 0; d--) { strides[d] = s; s *= ch[d]; } })();
  var frames = [], gmin = Infinity, gmax = -Infinity, t, c, z, y, x;
  for (t = 0; t < nt; t++) for (c = 0; c < nc; c++) for (z = 0; z < nz; z++) {
    var plane = new Float32Array(W * H), pos = []; for (var d0 = 0; d0 < nd; d0++) pos.push(0);
    if (ax('t') >= 0) pos[ax('t')] = t; if (ax('c') >= 0) pos[ax('c')] = c; if (ax('z') >= 0) pos[ax('z')] = z;
    var cy, cx, cyN = Math.ceil(H / ch[yi]), cxN = Math.ceil(W / ch[xi]);
    for (cy = 0; cy < cyN; cy++) for (cx = 0; cx < cxN; cx++) {
      var idx = []; for (var d = 0; d < nd; d++) idx.push(d === yi ? cy : d === xi ? cx : Math.floor(pos[d] / ch[d]));
      var buf = await getChunk(idx), base = 0; for (d = 0; d < nd; d++) if (d !== yi && d !== xi) base += (pos[d] % ch[d]) * strides[d];
      var dv = buf ? new DataView(buf.buffer, buf.byteOffset, buf.byteLength) : null;
      for (y = cy * ch[yi]; y < Math.min(H, (cy + 1) * ch[yi]); y++) for (x = cx * ch[xi]; x < Math.min(W, (cx + 1) * ch[xi]); x++) {
        var o = (base + (y - cy * ch[yi]) * strides[yi] + (x - cx * ch[xi]) * strides[xi]) * bytes;
        plane[y * W + x] = dv && o + bytes <= buf.length ? read(dv, o) : fill;
      }
    }
    for (var q = 0; q < plane.length; q++) { var v = plane[q]; if (v > gmax) gmax = v; if (v < gmin) gmin = v; }
    frames.push({ raw: plane, bits: dt.kind === 'f' ? 32 : bytes * 8 });
  }
  var isF = dt.kind === 'f' || bytes > 2, bits = isF ? 32 : gmax <= 255 ? 8 : gmax <= 4095 ? 12 : 16;
  var info = { w: W, h: H, frames: frames, bits: bits, dmin: gmin, dmax: gmax > gmin ? gmax : gmin + 1 };
  if (isF) { info.minv = gmin; info.maxv = info.dmax; } else { info.satv = bits === 8 ? 255 : bits === 12 ? 4095 : 65535; info.minv = gmin; info.maxv = info.dmax; }
  var meta = { nz: nz, nt: nt, nc: nc, order: 'XYZCT', pixel: null, zstep: null, source: 'zarr' };
  var sc = ds.coordinateTransformations && ds.coordinateTransformations.filter(function (q) { return q.type === 'scale'; })[0];
  if (sc && ms.axes) { var ux = ms.axes[xi] && ms.axes[xi].unit, sx = sc.scale[xi], sz = ax('z') >= 0 ? sc.scale[ax('z')] : 0; if (sx > 0) meta.pixel = { ppu: 1 / sx, unit: unitName(ux || 'µm') || 'µm' }; if (sz > 0) meta.zstep = sz; }
  info.meta = meta; if (frames.length === 1 && bits === 8) { /* reste en brut : l'affichage s'étire sur dmin..dmax */ }
  return info;
};

/* image affichable (8 bits) à partir des valeurs brutes, étirée sur la plage dmin..dmax */
IO.rgbaFromRaw = function (raw, w, h, dmin, dmax) {
  var n = w * h, o = new Uint8ClampedArray(n * 4), k = 255 / Math.max(1e-30, dmax - dmin);
  for (var i = 0; i < n; i++) { var g = (raw[i] - dmin) * k; o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = g; o[i * 4 + 3] = 255; }
  return o;
};

/* ---------------- écriture TIFF (non compressé, petit-boutiste) ---------------- */
/* planes : tableaux Uint8Array | Uint16Array | Float32Array ; opt : {resolution (px par unité), unit, zstep} */
IO.writeTiff = function (planes, w, h, opt) {
  opt = opt || {}; var P = planes[0], bytes = P.BYTES_PER_ELEMENT, isF = P instanceof Float32Array, np = planes.length, n = w * h;
  var desc = 'ImageJ=1.53t\n' + (np > 1 ? 'images=' + np + '\nslices=' + np + '\n' : '') + (opt.unit ? 'unit=' + (opt.unit === 'µm' ? 'micron' : opt.unit) + '\n' : '') + (opt.zstep ? 'spacing=' + opt.zstep + '\n' : '') + (np > 1 ? 'loop=false\n' : '');
  var descB = []; for (var c = 0; c < desc.length; c++) descB.push(desc.charCodeAt(c) & 127); descB.push(0); if (descB.length % 2) descB.push(0);
  var hasRes = opt.resolution > 0, tagsFirst = 10 + (hasRes ? 3 : 0) + (isF ? 1 : 0) + 1, tagsOther = tagsFirst - 1;
  var dataBytes = n * bytes, headerLen = 8, dataStart = headerLen, afterData = dataStart + dataBytes * np, descOff = afterData, resOff = descOff + descB.length, ifdStart = resOff + (hasRes ? 16 : 0);
  var ifdLen = function (nt) { return 2 + nt * 12 + 4; }, total = ifdStart + ifdLen(tagsFirst) + (np - 1) * ifdLen(tagsOther);
  var out = new Uint8Array(total), dv = new DataView(out.buffer);
  out[0] = 0x49; out[1] = 0x49; dv.setUint16(2, 42, true); dv.setUint32(4, ifdStart, true);
  for (var p = 0; p < np; p++) {
    var src = new Uint8Array(planes[p].buffer, planes[p].byteOffset, dataBytes); out.set(src, dataStart + p * dataBytes);
  }
  out.set(descB, descOff);
  if (hasRes) { var num = Math.round(opt.resolution * 1e6); dv.setUint32(resOff, num, true); dv.setUint32(resOff + 4, 1e6, true); dv.setUint32(resOff + 8, num, true); dv.setUint32(resOff + 12, 1e6, true); }
  var pos = ifdStart;
  for (p = 0; p < np; p++) {
    var first = p === 0, ents = [];
    ents.push([256, 4, 1, w], [257, 4, 1, h], [258, 3, 1, bytes * 8], [259, 3, 1, 1], [262, 3, 1, 1]);
    if (first) ents.push([270, 2, descB.length, descOff]);
    ents.push([273, 4, 1, dataStart + p * dataBytes], [277, 3, 1, 1], [278, 3, 1, h], [279, 4, 1, dataBytes]);
    if (hasRes) ents.push([282, 5, 1, resOff], [283, 5, 1, resOff + 8], [296, 3, 1, 1]);
    if (isF) ents.push([339, 3, 1, 3]);
    dv.setUint16(pos, ents.length, true); var q = pos + 2;
    ents.forEach(function (e) { dv.setUint16(q, e[0], true); dv.setUint16(q + 2, e[1], true); dv.setUint32(q + 4, e[2], true); if (e[1] === 3 && e[2] === 1) dv.setUint16(q + 8, e[3], true); else dv.setUint32(q + 8, e[3], true); q += 12; });
    pos = q; dv.setUint32(pos, p < np - 1 ? pos + 4 : 0, true); pos += 4;
  }
  return out;
};

/* ---------------- ZIP (sans compression) ---------------- */
var CRC = null;
IO.crc32 = function (u8) {
  if (!CRC) { CRC = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
  var crc = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) crc = CRC[(crc ^ u8[i]) & 255] ^ (crc >>> 8); return (crc ^ 0xFFFFFFFF) >>> 0;
};
IO.utf8 = function (s) { return new TextEncoder().encode(s); };
IO.zip = function (files) {
  var parts = [], central = [], off = 0, enc = IO.utf8;
  files.forEach(function (f) {
    var name = enc(f.name), data = typeof f.data === 'string' ? enc(f.data) : f.data, crc = IO.crc32(data);
    var lh = new Uint8Array(30 + name.length), d = new DataView(lh.buffer);
    d.setUint32(0, 0x04034b50, true); d.setUint16(4, 20, true); d.setUint16(6, 0x0800, true); d.setUint16(8, 0, true); d.setUint16(10, 0, true); d.setUint16(12, 0x21, true);
    d.setUint32(14, crc, true); d.setUint32(18, data.length, true); d.setUint32(22, data.length, true); d.setUint16(26, name.length, true); d.setUint16(28, 0, true); lh.set(name, 30);
    var ch = new Uint8Array(46 + name.length), c = new DataView(ch.buffer);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true); ch.set(name, 46);
    parts.push(lh, data); central.push(ch); off += lh.length + data.length;
  });
  var csz = central.reduce(function (s, x) { return s + x.length; }, 0), end = new Uint8Array(22), e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
  var all = parts.concat(central, [end]), tot = all.reduce(function (s, x) { return s + x.length; }, 0), out = new Uint8Array(tot), p = 0;
  all.forEach(function (x) { out.set(x, p); p += x.length; }); return out;
};

/* ---------------- exports : QuPath, Fiji, CellProfiler, Python ---------------- */
IO.geojson = function (rings, rows, name, ppu, unit) {
  var feats = [], k = ppu ? 1 / ppu : 1, u = ppu ? unit : 'px';
  rows.forEach(function (r) {
    var polys = rings[r.id]; if (!polys || !polys.length) return;
    var coords = polys.map(function (pl) { var rs = [pl.outer].concat(pl.holes); return rs.map(function (ring) { var c = ring.map(function (p) { return [p[0], p[1]]; }); c.push([ring[0][0], ring[0][1]]); return c; }); });
    var geom = coords.length === 1 ? { type: 'Polygon', coordinates: coords[0] } : { type: 'MultiPolygon', coordinates: coords };
    var ms = [['Area ' + u + '^2', r.area * k * k], ['Perimeter ' + u, r.perim * k], ['Circularity', r.circ], ['Major axis ' + u, r.major * k], ['Minor axis ' + u, r.minor * k], ['Mean intensity', r.mean]];
    feats.push({ type: 'Feature', geometry: geom, properties: { objectType: 'detection', name: 'LUMEN ' + r.id, classification: { name: 'LUMEN', color: [255, 43, 214] }, measurements: ms.map(function (m) { return { name: m[0], value: +m[1].toFixed(6) }; }), isLocked: false } });
  });
  return JSON.stringify({ type: 'FeatureCollection', features: feats });
};
function dp(pts, eps) {
  if (pts.length < 5) return pts;
  var keep = new Uint8Array(pts.length); keep[0] = 1; keep[pts.length - 1] = 1;
  (function rec(a, b) { var mx = 0, mi = -1, ax = pts[a][0], ay = pts[a][1], bx = pts[b][0], by = pts[b][1], L = Math.hypot(bx - ax, by - ay) || 1;
    for (var i = a + 1; i < b; i++) { var d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L; if (d > mx) { mx = d; mi = i; } }
    if (mx > eps && mi > 0) { keep[mi] = 1; rec(a, mi); rec(mi, b); } })(0, pts.length - 1);
  return pts.filter(function (_, i) { return keep[i]; });
}
IO.ijmRois = function (rings, rows, name) {
  var L = ['// ROIs LUMEN pour ImageJ / Fiji : ouvrez l\'image « ' + name + ' », puis lancez cette macro (Plugins > Macros > Run).', '// Contours extérieurs des objets, coordonnées en pixels. Les trous internes ne sont pas reproduits.', 'setBatchMode(true);', 'roiManager("reset");'];
  rows.forEach(function (r) {
    var polys = rings[r.id]; if (!polys) return;
    polys.forEach(function (pl) { var pts = dp(pl.outer, 0.5), xs = pts.map(function (p) { return p[0]; }).join(','), ys = pts.map(function (p) { return p[1]; }).join(','); L.push('makeSelection("polygon", newArray(' + xs + '), newArray(' + ys + ')); roiManager("Add"); roiManager("Select", roiManager("count")-1); roiManager("Rename", "LUMEN ' + r.id + '");'); });
  });
  L.push('setBatchMode(false);', 'roiManager("Show All with labels");', 'print("' + rows.length + ' objets LUMEN importés dans le gestionnaire de ROI");');
  return L.join('\n');
};
IO.ijmPipeline = function (steps, pid, scale) {
  var L = ['// Équivalent ImageJ / Fiji du pipeline LUMEN ' + pid + '.', '// ATTENTION : correspondance APPROXIMATIVE (algorithmes proches mais non identiques). Comparez les comptages avant de conclure.', '// Les commandes « Auto Local Threshold » exigent le plugin Fiji du même nom.', 'run("8-bit");'];
  if (scale) L.push('run("Set Scale...", "distance=' + scale.ppu + ' known=1 unit=' + (scale.unit === 'µm' ? 'um' : scale.unit) + '");');
  var mm = { otsu: 'Otsu', li: 'Li', triangle: 'Triangle', isodata: 'IsoData' }, thrDone = false, minA = 0, maxA = 'Infinity', circ = 0, edges = false;
  steps.forEach(function (s, i) {
    if (s.on === false) return; L.push('// étape ' + (i + 1) + ' : ' + s.op);
    switch (s.op) {
      case 'channel': if (s.ch !== 'gray') L.push('// canal ' + s.ch + ' : utilisez Image > Color > Split Channels puis sélectionnez le canal'); break;
      case 'background': L.push('run("Subtract Background...", "rolling=' + s.radius + '"); // approximation (LUMEN soustrait un flou gaussien)'); break;
      case 'blur': L.push('run("Gaussian Blur...", "sigma=' + s.sigma + '");'); break;
      case 'bc': L.push('// luminosité ' + s.b + ' / contraste ×' + s.c + ' : à régler via Image > Adjust > Brightness/Contrast'); break;
      case 'invert': L.push('run("Invert");'); break;
      case 'threshold':
        if (s.method === 'adaptive') L.push('run("Auto Local Threshold", "method=Mean radius=' + s.radius + ' parameter_1=' + (s.objects === 'bright' ? -s.offset : s.offset) + ' parameter_2=0 ' + (s.objects === 'bright' ? 'white' : '') + '");');
        else if (s.method === 'manual') L.push('setThreshold(' + (s.objects === 'bright' ? (s.value + 1) + ', 255' : '0, ' + s.value) + ');');
        else L.push('setAutoThreshold("' + mm[s.method] + (s.objects === 'bright' ? ' dark' : '') + '");');
        L.push('setOption("BlackBackground", true); run("Convert to Mask");'); thrDone = true; break;
      case 'morph': { var cmd = { open: 'Open', close: 'Close', erode: 'Erode', dilate: 'Dilate' }[s.mode]; for (var q = 0; q < s.n; q++) L.push('run("' + cmd + '");'); break; }
      case 'fill': L.push('run("Fill Holes");'); break;
      case 'watershed': L.push('run("Watershed"); // approximation (ImageJ : carte de distance EDM, paramètres différents)'); break;
      case 'analyze': minA = s.minArea; maxA = s.maxArea ? s.maxArea : 'Infinity'; circ = s.minCirc; edges = s.edges; break;
    }
  });
  if (!thrDone) L.push('// pas de seuillage dans ce pipeline');
  L.push('run("Analyze Particles...", "size=' + minA + '-' + maxA + ' pixel circularity=' + (+circ).toFixed(2) + '-1.00 show=[Count Masks] display clear ' + (edges ? 'exclude ' : '') + 'summarize add");');
  return L.join('\n');
};
IO.cpTable = function (items) {
  var head = ['ImageNumber', 'Metadata_FileName', 'ObjectNumber', 'AreaShape_Area', 'AreaShape_Perimeter', 'AreaShape_Eccentricity', 'AreaShape_MajorAxisLength', 'AreaShape_MinorAxisLength', 'AreaShape_FormFactor', 'AreaShape_EquivalentDiameter', 'AreaShape_Solidity', 'AreaShape_MaxFeretDiameter', 'Location_Center_X', 'Location_Center_Y', 'Intensity_MeanIntensity', 'Intensity_IntegratedIntensity'];
  var L = [head.join(',')];
  items.forEach(function (it, ii) {
    var denom = it.maxv ? (it.maxv - (it.minv || 0)) : 255, off = it.minv || 0;
    it.rows.forEach(function (r) {
      var ecc = r.ecc !== undefined ? r.ecc : Math.sqrt(Math.max(0, 1 - Math.pow(r.minor / r.major, 2))), mean = it.maxv ? (r.mean * denom / 255) / denom : r.mean / 255, integ = mean * r.area;
      L.push([ii + 1, JSON.stringify(it.name), r.id, r.area, r.perim.toFixed(4), ecc.toFixed(5), r.major.toFixed(4), r.minor.toFixed(4), r.circ.toFixed(5), r.ed.toFixed(4), r.solidity !== undefined ? r.solidity.toFixed(5) : '', r.feret !== undefined ? r.feret.toFixed(4) : '', r.x.toFixed(3), r.y.toFixed(3), mean.toFixed(6), integ.toFixed(5)].join(','));
    });
  });
  return L.join('\n');
};
IO.pyScript = function (steps, pid, scale, pySrc) {
  var head = '#!/usr/bin/env python3\n# Pipeline LUMEN ' + pid + ' exporté en script autonome (NumPy, SciPy, scikit-image).\n# Usage : python lumen_pipeline.py image.tif [prefixe_de_sortie]\n# Sorties : <prefixe>_particules.csv et <prefixe>_labels.tif (utilisable dans Fiji, napari, QuPath, CellProfiler).\n# Dans napari : viewer.add_labels(skimage.io.imread("<prefixe>_labels.tif"))\n';
  var main = '\n\nSTEPS = json.loads(r\'\'\'' + JSON.stringify(steps).replace(/'''/g, '') + '\'\'\')\nSCALE = ' + JSON.stringify(scale || null).replace(/null/, 'None') + '  # px par unité\n\n\ndef _main():\n    import sys, csv\n    from skimage import io\n    path = sys.argv[1]\n    prefix = sys.argv[2] if len(sys.argv) > 2 else path.rsplit(".", 1)[0]\n    img = io.imread(path)\n    rgba = raw = None\n    maxv, minv = 255.0, 0.0\n    if img.ndim == 3 and img.shape[-1] in (3, 4):\n        a = np.asarray(img[..., :3], dtype=np.uint8)\n        rgba = np.dstack([a, np.full(a.shape[:2], 255, np.uint8)]).ravel()\n    elif img.ndim == 2 and img.dtype == np.uint8:\n        rgba = np.dstack([img, img, img, np.full(img.shape, 255, np.uint8)]).ravel()\n    elif img.ndim == 2:\n        if img.dtype == np.uint16:\n            mx = int(img.max()); maxv = 255.0 if mx <= 255 else 4095.0 if mx <= 4095 else 65535.0\n            raw = img\n        else:\n            raw = img.astype(np.float32); minv, maxv = float(raw.min()), float(raw.max())\n            if maxv <= minv: maxv = minv + 1.0\n    else:\n        raise SystemExit("Image 2D attendue (utilisez un plan de la pile).")\n    h, w = img.shape[:2]\n    meta, labels, mask, gray = run_core(rgba, raw, w, h, maxv, STEPS, minv)\n    k = 1.0 / SCALE["ppu"] if SCALE else 1.0\n    unit = SCALE["unit"] if SCALE else "px"\n    with open(prefix + "_particules.csv", "w", newline="") as f:\n        wr = csv.writer(f)\n        wr.writerow(["id", "x_" + unit, "y_" + unit, "aire_" + unit + "2", "perimetre_" + unit, "circularite", "grand_axe_" + unit, "petit_axe_" + unit, "intensite_moyenne"])\n        for r in meta["rows"]:\n            wr.writerow([r["id"], r["x"] * k, r["y"] * k, r["area"] * k * k, r["perim"] * k, r["circ"], r["major"] * k, r["minor"] * k, r["mean"]])\n    io.imsave(prefix + "_labels.tif", labels.astype(np.uint16), check_contrast=False)\n    print(len(meta["rows"]), "objets ->", prefix + "_particules.csv,", prefix + "_labels.tif")\n\n\nif __name__ == "__main__":\n    _main()\n';
  return head + pySrc + main;
};
if (typeof module !== 'undefined' && module.exports) module.exports = IO; else root.LumenIO = IO;
})(typeof self !== 'undefined' ? self : this);
