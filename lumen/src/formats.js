/* ---------------- formats propriétaires natifs : Zeiss CZI, Leica LIF, Nikon ND2 ---------------- */
(function (root) {
'use strict';
var IO = root.LumenIO || (typeof module !== 'undefined' && module.exports ? require('./io.js') : {}), Z = root.Z;
var F = {};
/* mini analyseur XML : {tag, a:{attributs}, k:[enfants], t:texte} */
F.xml = function (s) {
  var rootN = { tag: '#', a: {}, k: [], t: '' }, st = [rootN], re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s\/>]+)((?:\s+[^\s=\/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g, m;
  var ent = function (x) { return x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (q, n) { return String.fromCharCode(+n); }).replace(/&amp;/g, '&'); };
  while ((m = re.exec(s))) {
    var top = st[st.length - 1];
    if (m[1] != null) top.t += m[1];
    else if (m[2]) { if (st.length > 1) st.pop(); }
    else if (m[3]) {
      var n = { tag: m[3], a: {}, k: [], t: '' }, ar = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g, q;
      while ((q = ar.exec(m[4] || ''))) n.a[q[1]] = ent(q[3] != null ? q[3] : q[4]);
      top.k.push(n); if (!m[5]) st.push(n);
    } else if (m[6] && m[6].trim()) top.t += ent(m[6]);
  }
  return rootN;
};
F.find = function (n, tag, all) { var out = []; (function rec(x) { x.k.forEach(function (c) { if (c.tag === tag) out.push(c); rec(c); }); })(n); return all ? out : out[0]; };
F.child = function (n, tag) { return n && n.k.filter(function (c) { return c.tag === tag; })[0]; };
F.text = function (n, path) { var x = n; path.split('/').forEach(function (p) { x = x && F.child(x, p); }); return x ? x.t.trim() : null; };
function u16le(u8, off, nChars) { var s = ''; for (var i = 0; i < nChars; i++) s += String.fromCharCode(u8[off + 2 * i] | (u8[off + 2 * i + 1] << 8)); return s; }
function utf8(u8) { return typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8').decode(u8) : Buffer.from(u8).toString('utf8'); }
/* assemble l'info finale (même forme qu'IO.readTiff) ; frames dans l'ordre z, puis c, puis t */
F.finish = function (w, h, frames, meta, sigBits) {
  var gmin = Infinity, gmax = -Infinity, isF = false, maxBits = 8;
  frames.forEach(function (f) { if (!f.raw) return; if (f.raw instanceof Float32Array) isF = true; if (f.bits > maxBits) maxBits = f.bits; for (var i = 0; i < f.raw.length; i++) { var v = f.raw[i]; if (v > gmax) gmax = v; if (v < gmin) gmin = v; } });
  var info = { w: w, h: h, frames: frames, meta: meta, bits: 8 };
  if (gmax > -Infinity) {
    if (isF) { info.bits = 32; }
    else { info.bits = maxBits <= 8 ? 8 : sigBits && sigBits < 16 ? sigBits : gmax <= 255 ? 8 : gmax <= 4095 ? 12 : 16; info.satv = Math.pow(2, info.bits) - 1; }
    info.minv = gmin; info.maxv = gmax > gmin ? gmax : gmin + 1; info.dmin = gmin; info.dmax = info.maxv;
  }
  return info;
};
function checkSize(n, w, h, opt) { if (n * w * h > ((opt && opt.maxPixels) || 80e6)) throw new Error('Fichier trop volumineux pour une ouverture complète (' + n + ' plans de ' + w + '×' + h + ') : utilisez le mode « lame entière » ou réduisez la sélection'); }

/* ================= Zeiss CZI (ZISRAW) ================= */
var CZI_PT = { 0: [1, 1, 'u'], 1: [2, 1, 'u'], 2: [4, 1, 'f'], 3: [1, 3, 'u'], 4: [2, 3, 'u'], 8: [4, 3, 'f'], 9: [1, 4, 'u'], 12: [4, 1, 'i'] };
F.readCZI = function (buf, opt) {
  opt = opt || {}; var u8 = new Uint8Array(buf), dv = new DataView(buf), seg = function (o) { var s = ''; for (var i = 0; i < 16 && u8[o + i]; i++) s += String.fromCharCode(u8[o + i]); return s; };
  if (seg(0) !== 'ZISRAWFILE') throw new Error('Pas un fichier CZI');
  var dirPos = Number(dv.getBigInt64(84, true)), metaPos = Number(dv.getBigInt64(92, true));
  if (seg(dirPos) !== 'ZISRAWDIRECTORY') throw new Error('Répertoire CZI introuvable (fichier tronqué ?)');
  var cnt = dv.getInt32(dirPos + 32, true), o = dirPos + 32 + 128, ents = [];
  for (var k = 0; k < cnt; k++) {
    var e = { pt: dv.getInt32(o + 2, true), pos: Number(dv.getBigInt64(o + 6, true)), comp: dv.getInt32(o + 18, true), pyr: u8[o + 22], d: {} }, nd = dv.getInt32(o + 28, true);
    for (var j = 0; j < nd; j++) { var q = o + 32 + 20 * j, nm = String.fromCharCode(u8[q]); e.d[nm] = { start: dv.getInt32(q + 4, true), size: dv.getInt32(q + 8, true), stored: dv.getInt32(q + 16, true) }; }
    o += 32 + 20 * nd; ents.push(e);
  }
  ents = ents.filter(function (e) { return e.d.X && e.d.Y && e.d.X.stored === e.d.X.size && e.d.Y.stored === e.d.Y.size; });
  if (!ents.length) throw new Error('Aucun sous-bloc pleine résolution');
  var dimVals = function (n) { var s = {}; ents.forEach(function (e) { s[e.d[n] ? e.d[n].start : 0] = 1; }); return Object.keys(s).map(Number).sort(function (a, b) { return a - b; }); };
  var scenes = dimVals('S'), scene = opt.scene != null ? opt.scene : scenes[0];
  ents = ents.filter(function (e) { return (e.d.S ? e.d.S.start : 0) === scene; });
  var Zs = dimVals('Z'), Cs = dimVals('C'), Ts = dimVals('T');
  var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  ents.forEach(function (e) { x0 = Math.min(x0, e.d.X.start); y0 = Math.min(y0, e.d.Y.start); x1 = Math.max(x1, e.d.X.start + e.d.X.size); y1 = Math.max(y1, e.d.Y.start + e.d.Y.size); });
  var W = x1 - x0, H = y1 - y0, pt = CZI_PT[ents[0].pt]; if (!pt) throw new Error('Type de pixel CZI non pris en charge (' + ents[0].pt + ')');
  var rgb = pt[1] >= 3; checkSize(Zs.length * Cs.length * Ts.length, W, H, opt);
  var frames = [], index = {};
  Ts.forEach(function (t, ti) { Cs.forEach(function (c, ci) { Zs.forEach(function (z, zi) { var f = { bits: pt[0] * 8 }; if (rgb) { f.rgba = new Uint8ClampedArray(W * H * 4); f.bits = 8; } else f.raw = pt[2] === 'f' ? new Float32Array(W * H) : pt[0] === 2 ? new Uint16Array(W * H) : pt[0] === 4 ? new Float32Array(W * H) : new Uint8Array(W * H); index[t + '/' + c + '/' + z] = frames.length; frames.push(f); }); }); });
  ents.sort(function (a, b) { return (a.d.M ? a.d.M.start : 0) - (b.d.M ? b.d.M.start : 0); }).forEach(function (e) {
    var p = e.pos; if (seg(p) !== 'ZISRAWSUBBLOCK') throw new Error('Sous-bloc CZI invalide');
    var mSize = dv.getInt32(p + 32, true), dSize = Number(dv.getBigInt64(p + 40, true)), nd = dv.getInt32(p + 32 + 16 + 28, true), deSize = 32 + 20 * nd;
    var start = p + 32 + Math.max(256, 16 + deSize) + mSize, data = u8.subarray(start, start + dSize);
    if (e.comp === 5 || e.comp === 6) { var d0 = data; if (e.comp === 6) { var hs = d0[0], pack = hs >= 3 && d0[1] === 1 && d0[2] === 1; d0 = d0.subarray(hs); data = Z.zstd(d0); if (pack) { var n2 = data.length / 2, un = new Uint8Array(data.length); for (var b = 0; b < n2; b++) { un[2 * b] = data[b]; un[2 * b + 1] = data[n2 + b]; } data = un; } } else data = Z.zstd(d0); }
    else if (e.comp === 1) throw new Error('CZI compressé en JPEG : ouverture via la conversion Bio-Formats');
    else if (e.comp === 4) throw new Error('CZI compressé en JPEG-XR : non décodable dans le navigateur, utilisez la conversion Bio-Formats (bfconvert)');
    else if (e.comp !== 0) throw new Error('Compression CZI non prise en charge (' + e.comp + ')');
    var f = frames[index[(e.d.T ? e.d.T.start : 0) + '/' + (e.d.C ? e.d.C.start : 0) + '/' + (e.d.Z ? e.d.Z.start : 0)]]; if (!f) return;
    var tw = e.d.X.size, th = e.d.Y.size, ox = e.d.X.start - x0, oy = e.d.Y.start - y0, bpp = pt[0] * pt[1], ddv = new DataView(data.buffer, data.byteOffset, data.byteLength), x, y;
    for (y = 0; y < th; y++) for (x = 0; x < tw; x++) {
      var s = (y * tw + x) * bpp, di = (oy + y) * W + ox + x;
      if (rgb) { var a = pt[0] === 2 ? 1 / 257 : 1; f.rgba[di * 4] = (pt[0] === 2 ? ddv.getUint16(s + 4, true) : data[s + 2]) * a; f.rgba[di * 4 + 1] = (pt[0] === 2 ? ddv.getUint16(s + 2, true) : data[s + 1]) * a; f.rgba[di * 4 + 2] = (pt[0] === 2 ? ddv.getUint16(s, true) : data[s]) * a; f.rgba[di * 4 + 3] = 255; }
      else f.raw[di] = pt[2] === 'f' ? ddv.getFloat32(s, true) : pt[0] === 2 ? ddv.getUint16(s, true) : pt[0] === 4 ? ddv.getInt32(s, true) : data[s];
    }
  });
  var meta = { nz: Zs.length, nc: Cs.length, nt: Ts.length, order: 'XYZCT', pixel: null, zstep: null, source: 'czi', scenes: scenes.length, scene: scene };
  try {
    if (metaPos > 0 && seg(metaPos) === 'ZISRAWMETADATA') {
      var xl = dv.getInt32(metaPos + 32, true), X = F.xml(utf8(u8.subarray(metaPos + 32 + 256, metaPos + 32 + 256 + xl)));
      F.find(X, 'Distance', true).forEach(function (d) { var v = parseFloat(F.text(d, 'Value')); if (!(v > 0)) return; if (d.a.Id === 'X') meta.pixel = { ppu: 1 / (v * 1e6), unit: 'µm' }; if (d.a.Id === 'Z') meta.zstep = v * 1e6; });
      var chs = F.find(X, 'Channels', true).map(function (c) { return F.find(c, 'Channel', true); }).filter(function (a) { return a.length; })[0];
      if (chs) meta.channels = chs.map(function (c) { return c.a.Name || c.a.Id; });
      var sig = parseInt(F.text(F.find(X, 'Image') || X, 'ComponentBitCount'), 10); if (sig > 0) meta.sigBits = sig;
    }
  } catch (err) { /* métadonnées facultatives */ }
  return F.finish(W, H, frames, meta, meta.sigBits);
};

/* ================= Leica LIF ================= */
F.lifImages = function (buf) {
  var u8 = new Uint8Array(buf), dv = new DataView(buf);
  if (dv.getInt32(0, true) !== 0x70 || u8[8] !== 0x2A) throw new Error('Pas un fichier LIF');
  var nch = dv.getInt32(9, true), X = F.xml(u16le(u8, 13, nch)), p = 13 + nch * 2, ver = parseInt((F.find(X, 'LMSDataContainerHeader') || { a: {} }).a.Version || '2', 10), blocks = {};
  while (p + 9 < u8.length) {
    if (dv.getInt32(p, true) !== 0x70) break; p += 8; if (u8[p] !== 0x2A) break; p += 1;
    var size = ver >= 2 ? Number(dv.getBigInt64(p, true)) : dv.getInt32(p, true); p += ver >= 2 ? 8 : 4;
    if (u8[p] !== 0x2A) break; p += 1; var nl = dv.getInt32(p, true); p += 4; var id = u16le(u8, p, nl); p += nl * 2;
    blocks[id] = { off: p, size: size }; p += size;
  }
  var out = [];
  F.find(X, 'Element', true).forEach(function (e) {
    var data = F.child(e, 'Data'), img = data && F.child(data, 'Image'), mem = F.child(e, 'Memory');
    if (!img || !mem || !(+mem.a.Size > 0)) return;
    var desc = F.child(img, 'ImageDescription'), chs = F.find(F.child(desc, 'Channels'), 'ChannelDescription', true), dims = F.find(F.child(desc, 'Dimensions'), 'DimensionDescription', true);
    out.push({ name: e.a.Name, channels: chs.map(function (c) { return { res: +c.a.Resolution, inc: +c.a.BytesInc, type: +c.a.DataType, lut: c.a.LUTName }; }), dims: dims.map(function (d) { return { id: +d.a.DimID, n: +d.a.NumberOfElements, inc: +d.a.BytesInc, len: parseFloat(d.a.Length), unit: d.a.Unit }; }), block: blocks[mem.a.MemoryBlockID] });
  });
  return out;
};
F.readLIF = function (buf, opt) {
  opt = opt || {}; var imgs = F.lifImages(buf); if (!imgs.length) throw new Error('Aucune image dans ce LIF');
  var im = imgs[Math.min(opt.series || 0, imgs.length - 1)], u8 = new Uint8Array(buf), dv = new DataView(buf), D = {};
  im.dims.forEach(function (d) { D[d.id] = d; }); if (!im.block) throw new Error('Bloc mémoire introuvable');
  var dX = D[1], dY = im.dims[1] && im.dims[1].id !== 1 ? im.dims[1] : { n: 1, inc: 0, id: 0 }, dZ = [2, 3].filter(function (k) { return D[k] && D[k] !== dY; }).map(function (k) { return D[k]; })[0] || { n: 1, inc: 0 };
  var extras = im.dims.filter(function (d) { return d !== dX && d !== dY && d !== dZ; });
  var W = dX.n, H = dY.n, nz = dZ.n, nt = extras.reduce(function (a, d) { return a * d.n; }, 1), nc = im.channels.length;
  checkSize(nz * nt * nc, W, H, opt);
  var bpc = im.channels[0].res > 8 ? 2 : 1, frames = [], base = im.block.off, t, c, z, x, y;
  for (t = 0; t < nt; t++) for (c = 0; c < nc; c++) for (z = 0; z < nz; z++) {
    var raw = bpc === 2 ? new Uint16Array(W * H) : new Uint8Array(W * H), rem = t, eo = 0;
    extras.forEach(function (d) { eo += (rem % d.n) * d.inc; rem = Math.floor(rem / d.n); });
    var off0 = base + im.channels[c].inc + z * dZ.inc + eo;
    for (y = 0; y < H; y++) { var ro = off0 + y * dY.inc; for (x = 0; x < W; x++) { var o = ro + x * dX.inc; raw[y * W + x] = bpc === 2 ? dv.getUint16(o, true) : u8[o]; } }
    frames.push({ raw: raw, bits: bpc * 8 });
  }
  var um = function (d) { if (!d || !(d.n > 1) || !(d.len > 0)) return 0; var k = d.unit === 'm' || !d.unit ? 1e6 : d.unit === 'mm' ? 1e3 : 1; return d.len * k / (d.n - 1); };
  var meta = { nz: nz, nc: nc, nt: nt, order: 'XYZCT', pixel: null, zstep: um(dZ) || null, source: 'lif', extraDims: extras.map(function (d) { return ({ 4: 'T', 5: 'λém', 9: 'λex', 10: 'mosaïque' })[d.id] || ('dim' + d.id); }), series: imgs.map(function (i) { return i.name; }), seriesIndex: Math.min(opt.series || 0, imgs.length - 1) };
  var px = um(dX); if (px > 0) meta.pixel = { ppu: 1 / px, unit: 'µm' };
  return F.finish(W, H, frames, meta, im.channels[0].res);
};

/* ================= Nikon ND2 (v3, format à carte de blocs) ================= */
F.lite = function (u8, cnt) { /* CLxLiteVariant -> objet */
  var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), p = 0, out = {};
  var put = function (o, k, v) { if (k in o) { if (!Array.isArray(o[k]) || !o[k].__multi) { o[k] = [o[k]]; o[k].__multi = true; } o[k].push(v); } else o[k] = v; };
  while (p < u8.length && (cnt == null || cnt-- > 0)) {
    var start = p, type = u8[p], nl = u8[p + 1]; p += 2;
    if (type === 76) { /* bloc compressé */ var inner = root.pako.inflate(u8.subarray(p + 10)); return Object.assign(out, F.lite(inner)); }
    var name = u16le(u8, p, nl).replace(/\0$/, ''); p += nl * 2; var v;
    switch (type) {
      case 1: v = !!u8[p]; p += 1; break;
      case 2: v = dv.getInt32(p, true); p += 4; break;
      case 3: v = dv.getUint32(p, true); p += 4; break;
      case 4: v = Number(dv.getBigInt64(p, true)); p += 8; break;
      case 5: v = Number(dv.getBigUint64(p, true)); p += 8; break;
      case 6: v = dv.getFloat64(p, true); p += 8; break;
      case 7: v = Number(dv.getBigUint64(p, true)); p += 8; break;
      case 8: { var s = ''; while (p + 1 < u8.length) { var ch = u8[p] | (u8[p + 1] << 8); p += 2; if (!ch) break; s += String.fromCharCode(ch); } v = s; break; }
      case 9: { var n = Number(dv.getBigUint64(p, true)); p += 8; v = u8.subarray(p, p + n); p += n; break; }
      case 11: { var ic = dv.getUint32(p, true), len = Number(dv.getBigUint64(p + 4, true)); p += 12; var end = start + len; v = ic ? F.lite(u8.subarray(p, end), ic) : {}; p = end + ic * 8; break; }
      default: throw new Error('ND2 : type de métadonnée inconnu ' + type);
    }
    put(out, name, v);
  }
  return out;
};
F.nd2Chunks = function (buf) {
  var u8 = new Uint8Array(buf), dv = new DataView(buf), L = u8.length, sig = '';
  if (dv.getUint32(0, true) !== 0x0ABECEDA) throw new Error('ND2 ancien (JPEG 2000) ou fichier invalide : utilisez la conversion Bio-Formats');
  for (var i = 0; i < 32; i++) sig += String.fromCharCode(u8[L - 40 + i]);
  if (sig !== 'ND2 CHUNK MAP SIGNATURE 0000001!') throw new Error('Carte de blocs ND2 introuvable (fichier tronqué ?)');
  var mpos = Number(dv.getBigUint64(L - 8, true)), nlen = dv.getUint32(mpos + 4, true), p = mpos + 16 + nlen, map = {};
  while (p < L - 40) {
    var e = p; while (u8[e] !== 33 && e < L) e++; var name = ''; for (var k = p; k <= e; k++) name += String.fromCharCode(u8[k]); p = e + 1;
    if (name === 'ND2 CHUNK MAP SIGNATURE 0000001!') break;
    map[name] = { off: Number(dv.getBigUint64(p, true)), size: Number(dv.getBigUint64(p + 8, true)) }; p += 16;
  }
  var get = function (name) { var m = map[name]; if (!m) return null; var nl = dv.getUint32(m.off + 4, true); return u8.subarray(m.off + 16 + nl, m.off + 16 + nl + m.size); };
  return { map: map, get: get };
};
F.readND2 = function (buf, opt) {
  opt = opt || {}; var C = F.nd2Chunks(buf), A = F.lite(C.get('ImageAttributesLV!')); A = A.SLxImageAttributes || A;
  var W = A.uiWidth, H = A.uiHeight, nComp = A.uiComp || 1, bpc = A.uiBpcInMemory, sig = A.uiBpcSignificant, nSeq = A.uiSequenceCount, wBytes = A.uiWidthBytes, comp = A.eCompression;
  if (A.uiTileWidth && A.uiTileWidth !== W) throw new Error('ND2 en tuiles : non pris en charge, utilisez la conversion');
  if (comp === 1) throw new Error('ND2 à compression avec perte : utilisez la conversion Bio-Formats');
  var loops = [], md = null; try { md = F.lite(C.get('ImageMetadataLV!')); } catch (e) { }
  var ex = md && (md.SLxExperiment || md);
  while (ex && typeof ex === 'object' && (ex.eType != null || ex.uiLoopType != null)) {
    var lt = ex.eType != null ? ex.eType : ex.uiLoopType, n = ex.uLoopPars && ex.uLoopPars.uiCount != null ? ex.uLoopPars.uiCount : ex.uiCount, ax = lt === 1 || lt === 8 ? 'T' : lt === 4 ? 'Z' : lt === 2 ? 'P' : 'L';
    if (n > 1) loops.push({ ax: ax, n: n, pars: ex.uLoopPars });
    var nx = ex.ppNextLevelEx; ex = nx && (nx[''] || nx.i0000000000 || nx[Object.keys(nx)[0]]); if (Array.isArray(ex)) ex = ex[0];
  }
  var prod = loops.reduce(function (a, l) { return a * l.n; }, 1); if (prod !== nSeq) loops = [{ ax: 'T', n: nSeq }];
  var sizeOf = function (a) { return loops.filter(function (l) { return l.ax === a; }).reduce(function (q, l) { return q * l.n; }, 1); };
  var nz = sizeOf('Z'), nt = nSeq / nz, nc = nComp, isRGB = nComp === 3 && (A.ePixelType === 0 && false);
  checkSize(nz * nt * nc, W, H, opt);
  /* index de séquence pour (t, z) : boucles de l'extérieur vers l'intérieur, Z au rang de sa boucle */
  var seqOf = function (t, z) { var idx = 0, tRem = t, mulT = nt; loops.forEach(function (l) { var v; if (l.ax === 'Z') v = z; else { mulT /= l.n; v = Math.floor(tRem / mulT); tRem -= v * mulT; } idx = idx * l.n + v; }); return idx; };
  var frames = [], bytes = bpc > 16 ? 4 : bpc > 8 ? 2 : 1, isF = A.ePixelType === 3 || bpc === 32;
  for (var t = 0; t < nt; t++) for (var c = 0; c < nc; c++) for (var z = 0; z < nz; z++) {
    var d = C.get('ImageDataSeq|' + seqOf(t, z) + '!'); if (!d) throw new Error('Plan ND2 manquant');
    var px = comp === 0 ? root.pako.inflate(d.subarray(8)) : d.subarray(8), dvp = new DataView(px.buffer, px.byteOffset, px.byteLength);
    var raw = isF ? new Float32Array(W * H) : bytes === 2 ? new Uint16Array(W * H) : bytes === 4 ? new Float32Array(W * H) : new Uint8Array(W * H);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var o = y * wBytes + (x * nComp + c) * bytes; raw[y * W + x] = isF ? dvp.getFloat32(o, true) : bytes === 2 ? dvp.getUint16(o, true) : bytes === 4 ? dvp.getUint32(o, true) : px[o]; }
    frames.push({ raw: raw, bits: isF ? 32 : bytes * 8 });
  }
  var meta = { nz: nz, nc: nc, nt: nt, order: 'XYZCT', pixel: null, zstep: null, source: 'nd2', loops: loops.map(function (l) { return l.ax + l.n; }).join(' ') };
  try { var cal = F.lite(C.get('ImageCalibrationLV|0!')); cal = cal.SLxCalibration || cal; if (cal.dCalibration > 0) meta.pixel = { ppu: 1 / cal.dCalibration, unit: 'µm' }; } catch (e) { }
  loops.forEach(function (l) { if (l.ax === 'Z' && l.pars && l.pars.dZStep > 0) meta.zstep = l.pars.dZStep; });
  return F.finish(W, H, frames, meta, sig);
};
F.sniff = function (buf, name) {
  var u8 = new Uint8Array(buf, 0, Math.min(16, buf.byteLength)), s = String.fromCharCode.apply(null, u8);
  if (s.indexOf('ZISRAWFILE') === 0) return 'czi';
  if (u8[0] === 0x70 && u8[1] === 0 && u8[8] === 0x2A) return 'lif';
  if (u8[0] === 0xDA && u8[1] === 0xCE && u8[2] === 0xBE && u8[3] === 0x0A) return 'nd2';
  if (/\.nd2$/i.test(name || '')) return 'nd2-old';
  return null;
};
F.read = function (buf, name, opt) { var k = F.sniff(buf, name); if (k === 'czi') return F.readCZI(buf, opt); if (k === 'lif') return F.readLIF(buf, opt); if (k === 'nd2') return F.readND2(buf, opt); if (k === 'nd2-old') throw new Error('ND2 ancien format (JPEG 2000) : utilisez la conversion Bio-Formats'); throw new Error('Format non reconnu'); };
IO.formats = F;
if (typeof module !== 'undefined' && module.exports) module.exports = F;
})(typeof self !== 'undefined' ? self : global);
