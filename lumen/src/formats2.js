/* LUMEN formats 2 : lecteurs natifs de formats scientifiques supplémentaires (code propre à LUMEN).
   MetaMorph STK, MRC / CCP4 / DeltaVision, NRRD, FITS, NIfTI-1, Gatan DM3 / DM4, DICOM non compressé, Princeton SPE, NumPy NPY, PGM / PPM, import brut. */
(function () {
'use strict';
var root = typeof window !== 'undefined' ? window : global, IO = root.LumenIO, F = IO.formats, Z = root.Z;
function ascii(u8, a, n) { var s = ''; for (var i = a; i < a + n && i < u8.length; i++) s += String.fromCharCode(u8[i]); return s; }
var TB = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, i32: 4, f32: 4, f64: 8, u64: 8, i64: 8 };
/* n valeurs du type donné à partir de l'octet off ; renvoie Uint8Array, Uint16Array ou Float32Array (types que le moteur traite), avec gain et décalage facultatifs */
function typed(u8, off, n, type, le, slope, inter) {
  var b = TB[type]; if (!b) throw new Error('Type de données non pris en charge : ' + type); if (off + n * b > u8.length) throw new Error('Fichier tronqué (données manquantes)');
  var dv = new DataView(u8.buffer, u8.byteOffset + off, n * b), scale = slope !== undefined && !(slope === 1 && (inter || 0) === 0) && slope !== 0, out, i;
  if (type === 'u8' && !scale) return new Uint8Array(u8.buffer.slice(u8.byteOffset + off, u8.byteOffset + off + n));
  if (type === 'u16' && !scale) { out = new Uint16Array(n); for (i = 0; i < n; i++) out[i] = dv.getUint16(i * 2, le); return out; }
  out = new Float32Array(n); var g = { u8: 'getUint8', i8: 'getInt8', u16: 'getUint16', i16: 'getInt16', u32: 'getUint32', i32: 'getInt32', f32: 'getFloat32', f64: 'getFloat64' }[type];
  if (type === 'u64' || type === 'i64') { for (i = 0; i < n; i++) out[i] = Number(type === 'u64' ? dv.getBigUint64(i * 8, le) : dv.getBigInt64(i * 8, le)); }
  else for (i = 0; i < n; i++) out[i] = dv[g](i * b, le);
  if (scale) for (i = 0; i < n; i++) out[i] = out[i] * slope + (inter || 0);
  return out; }
function bitsOf(raw) { return raw instanceof Uint8Array ? 8 : raw instanceof Uint16Array ? 16 : 32; }
function limit(n, w, h) { if (!(w > 0 && h > 0 && n > 0)) throw new Error('Dimensions invalides (' + w + '×' + h + '×' + n + ')'); if (n * w * h > 120e6) throw new Error('Fichier trop volumineux pour une ouverture complète (' + n + ' plans de ' + w + '×' + h + ')'); }
function planes(u8, off, w, h, n, type, le, slope, inter) { limit(n, w, h); var fr = [], sz = w * h * TB[type]; for (var k = 0; k < n; k++) { var raw = typed(u8, off + k * sz, w * h, type, le, slope, inter); fr.push({ raw: raw, bits: bitsOf(raw) }); } return fr; }
function meta(nz, nt, nc, src, pixel, extra) { return Object.assign({ nz: nz, nc: nc, nt: nt, order: 'XYZCT', pixel: pixel || null, zstep: null, source: src }, extra || {}); }
function flipY(fr, w, h) { fr.forEach(function (f) { var a = f.raw, row = a.slice(0, w); for (var y = 0; y < h >> 1; y++) { var t = y * w, b = (h - 1 - y) * w; row.set(a.subarray(t, t + w)); a.copyWithin(t, b, b + w); a.set(row, b); } }); }

/* ---- MetaMorph STK : TIFF dont les plans se suivent après le premier ---- */
F.readSTK = function (buf) { var u8 = new Uint8Array(buf), dv = new DataView(buf), le = u8[0] === 0x49, ifd = dv.getUint32(4, le), n = dv.getUint16(ifd, le), T = {}, i;
  for (i = 0; i < n; i++) { var e = ifd + 2 + i * 12, tag = dv.getUint16(e, le), typ = dv.getUint16(e + 2, le), cnt = dv.getUint32(e + 4, le), sz = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8][typ] || 1, vo = sz * cnt > 4 ? dv.getUint32(e + 8, le) : e + 8, vals = [];
    if (tag < 33000) for (var j = 0; j < Math.min(cnt, 4096); j++) vals.push(typ === 3 ? dv.getUint16(vo + j * 2, le) : typ === 4 ? dv.getUint32(vo + j * 4, le) : dv.getUint8(vo + j)); T[tag] = { v: vals, cnt: cnt }; }
  if (!T[33629] && !T[33628]) throw new Error('Fichier STK invalide (balises UIC absentes)'); var w = T[256].v[0], h = T[257].v[0], bps = T[258] ? T[258].v[0] : 8, comp = T[259] ? T[259].v[0] : 1, np = T[33629] ? T[33629].cnt : 1;
  if (comp !== 1) throw new Error('STK compressé (compression ' + comp + ') : non pris en charge'); if ((T[277] ? T[277].v[0] : 1) !== 1) throw new Error('STK couleur : non pris en charge'); var strips = T[273].v, counts = T[279].v, per = 0; counts.forEach(function (c) { per += c; });
  if (strips.length > 1) for (i = 1; i < strips.length; i++) if (strips[i] !== strips[i - 1] + counts[i - 1]) throw new Error('STK : bandes non contiguës');
  var type = bps === 8 ? 'u8' : bps === 16 ? 'u16' : null; if (!type) throw new Error('STK ' + bps + ' bits : non pris en charge'); var fr = planes(u8, strips[0], w, h, np, type, le);
  return F.finish(w, h, fr, meta(1, np, 1, 'stk')); };

/* ---- images décodées par ITK-Wasm (Apache-2.0) : conversion vers le format interne de LUMEN ---- */
F.fromItk = function (im, ext) {
  var t = im.imageType, dim = t.dimension, comp = t.components || 1, sz = im.size, w = sz[0], h = sz[1], nz = dim > 2 ? sz[2] : 1, nt = dim > 3 ? sz[3] : 1, d = im.data, n = w * h, np = nz * nt, fr = [], k, c, i; limit(np * comp, w, h);
  var conv = function (a) { if (a instanceof Uint8Array || a instanceof Uint16Array || a instanceof Float32Array) return a; var o = new Float32Array(a.length); for (var j = 0; j < a.length; j++) o[j] = Number(a[j]); return o; };
  var rgb = (t.pixelType === 'RGB' || t.pixelType === 'RGBA') && d instanceof Uint8Array && comp >= 3;
  if (rgb) for (k = 0; k < np; k++) { var px4 = new Uint8ClampedArray(n * 4); for (i = 0; i < n; i++) { var q = (k * n + i) * comp; px4[i * 4] = d[q]; px4[i * 4 + 1] = d[q + 1]; px4[i * 4 + 2] = d[q + 2]; px4[i * 4 + 3] = 255; } fr.push({ rgba: px4 }); }
  else for (c = 0; c < comp; c++) for (k = 0; k < np; k++) { var a = new d.constructor(n); if (comp === 1) a.set(d.subarray(k * n, (k + 1) * n)); else for (i = 0; i < n; i++) a[i] = d[(k * n + i) * comp + c]; a = conv(a); fr.push({ raw: a, bits: bitsOf(a) }); }
  /* ITK exprime l'espacement en millimètres */
  var sp = im.spacing || [], px = sp[0] > 0 && sp[0] !== 1 ? { ppu: 1 / sp[0], unit: 'mm' } : null, m = meta(nz, nt, rgb ? 1 : comp, 'itk', px);
  m.order = 'XYZTC'; if (dim > 2 && sp[2] > 0 && sp[2] !== 1) m.zstep = sp[2]; return F.finish(w, h, fr, m);
};

/* ---- MRC / CCP4 (cryo-microscopie électronique) et DeltaVision ---- */
F.readMRC = function (buf) { var u8 = new Uint8Array(buf), dv = new DataView(buf), dvMagicLE = dv.getInt16(96, true), dvMagicBE = dv.getInt16(96, false), isDV = dvMagicLE === -16224 || dvMagicBE === -16224, le;
  if (isDV) le = dvMagicLE === -16224; else { var st = u8[212]; le = st === 0x44 ? true : st === 0x11 ? false : (dv.getInt32(0, true) > 0 && dv.getInt32(0, true) < 65536); }
  var nx = dv.getInt32(0, le), ny = dv.getInt32(4, le), nz = dv.getInt32(8, le), mode = dv.getInt32(12, le), ext = dv.getInt32(92, le), type = { 0: isDV ? 'u8' : 'i8', 1: 'i16', 2: 'f32', 6: 'u16', 7: 'i32' }[mode];
  if (!type) throw new Error((isDV ? 'DeltaVision' : 'MRC') + ' : mode de pixel ' + mode + ' non pris en charge'); if (!isDV && mode === 0 && ascii(u8, 208, 4) !== 'MAP ') type = 'u8';
  var fr = planes(u8, 1024 + ext, nx, ny, nz, type, le), m;
  if (isDV) { var nt = Math.max(1, dv.getInt16(180, le)), seq = dv.getInt16(182, le), nw = Math.max(1, dv.getInt16(196, le)), nzz = Math.max(1, Math.round(nz / (nt * nw))); var ddx = dv.getFloat32(40, le), ddz = dv.getFloat32(48, le); /* DeltaVision : taille du pixel en µm aux octets 40 à 48 */ m = meta(nzz, nt, nw, 'dv', ddx > 0 && ddx < 1e4 ? { ppu: 1 / ddx, unit: 'µm' } : null); if (ddz > 0 && ddz < 1e4) m.zstep = ddz; m.order = seq === 0 ? 'XYZTC' : seq === 1 ? 'XYCZT' : 'XYZCT'; }
  else { var cx = dv.getFloat32(40, le), mx = dv.getInt32(28, le), px = mx > 0 && cx > 0 ? cx / mx / 10 : 0; m = meta(nz, 1, 1, 'mrc', px ? { ppu: 1 / px, unit: 'nm' } : null); }
  return F.finish(nx, ny, fr, m); };

/* ---- NRRD ---- */
F.readNRRD = function (buf) { var u8 = new Uint8Array(buf), end = -1, i; for (i = 0; i < Math.min(u8.length - 1, 1 << 20); i++) if (u8[i] === 10 && (u8[i + 1] === 10 || (u8[i + 1] === 13 && u8[i + 2] === 10))) { end = i; break; }
  if (end < 0) throw new Error('NRRD : en-tête introuvable'); var H = {}, off = end + (u8[end + 1] === 10 ? 2 : 3); ascii(u8, 0, end).split(/\r?\n/).forEach(function (l) { var m = /^([^:#]+):=?\s*(.*)$/.exec(l); if (m) H[m[1].trim().toLowerCase()] = m[2].trim(); });
  if (H['data file'] || H.datafile) throw new Error('NRRD à données détachées (.nhdr + fichier séparé) : non pris en charge'); var sizes = (H.sizes || '').split(/\s+/).map(Number), enc = (H.encoding || 'raw').toLowerCase(), le = (H.endian || 'little') === 'little';
  var type = { 'uchar': 'u8', 'unsigned char': 'u8', 'uint8': 'u8', 'uint8_t': 'u8', 'signed char': 'i8', 'int8': 'i8', 'int8_t': 'i8', 'short': 'i16', 'int16': 'i16', 'int16_t': 'i16', 'short int': 'i16', 'signed short': 'i16', 'ushort': 'u16', 'unsigned short': 'u16', 'uint16': 'u16', 'uint16_t': 'u16', 'int': 'i32', 'int32': 'i32', 'int32_t': 'i32', 'signed int': 'i32', 'uint': 'u32', 'unsigned int': 'u32', 'uint32': 'u32', 'uint32_t': 'u32', 'float': 'f32', 'double': 'f64', 'int64': 'i64', 'uint64': 'u64', 'longlong': 'i64', 'ulonglong': 'u64' }[(H.type || '').toLowerCase()];
  if (!type) throw new Error('NRRD : type « ' + H.type + ' » non pris en charge'); if (sizes.length < 2 || sizes.length > 4) throw new Error('NRRD : ' + sizes.length + ' dimensions non prises en charge');
  var data = u8.subarray(off); if (enc === 'gzip' || enc === 'gz') data = Z.zlib(data); else if (enc !== 'raw') throw new Error('NRRD : encodage « ' + enc + ' » non pris en charge');
  var w = sizes[0], h = sizes[1], nz = sizes[2] || 1, nt = sizes[3] || 1; return F.finish(w, h, planes(data, 0, w, h, nz * nt, type, le), meta(nz, nt, 1, 'nrrd')); };

/* ---- FITS (astronomie, aussi caméras scientifiques) ---- */
F.readFITS = function (buf) { var u8 = new Uint8Array(buf), pos = 0;
  for (var hdu = 0; hdu < 64 && pos < u8.length; hdu++) { var K = {}, done = false; while (!done && pos < u8.length) { for (var c = 0; c < 36; c++) { var card = ascii(u8, pos + c * 80, 80), key = card.slice(0, 8).trim(); if (key === 'END') { done = true; break; } if (card[8] === '=') K[key] = card.slice(10).split('/')[0].trim().replace(/^'|'$/g, '').trim(); } pos += 2880; }
    var bp = +K.BITPIX, na = +K.NAXIS || 0, dims = []; for (var a = 1; a <= na; a++) dims.push(+K['NAXIS' + a]); var count = dims.reduce(function (x, y) { return x * y; }, na ? 1 : 0), bytes = Math.abs(bp) / 8 * count * (+K.GCOUNT || 1) + (+K.PCOUNT || 0);
    if (na >= 2 && count > 0 && (K.XTENSION === undefined || K.XTENSION === 'IMAGE')) { var type = { 8: 'u8', 16: 'i16', 32: 'i32', 64: 'i64', '-32': 'f32', '-64': 'f64' }[bp]; if (!type) throw new Error('FITS : BITPIX ' + bp + ' non pris en charge');
      var w = dims[0], h = dims[1], n = count / (w * h), bz = K.BZERO !== undefined ? +K.BZERO : 0, bs = K.BSCALE !== undefined ? +K.BSCALE : 1, fr;
      if (type === 'i16' && bz === 32768 && bs === 1) { limit(n, w, h); fr = []; var dv = new DataView(buf, pos); for (var k = 0; k < n; k++) { var raw = new Uint16Array(w * h); for (var i = 0; i < w * h; i++) raw[i] = dv.getInt16((k * w * h + i) * 2, false) + 32768; fr.push({ raw: raw, bits: 16 }); } }
      else fr = planes(u8, pos, w, h, n, type, false, bs, bz);
      flipY(fr, w, h); /* FITS : première ligne en bas */ return F.finish(w, h, fr, meta(n, 1, 1, 'fits')); }
    pos += Math.ceil(bytes / 2880) * 2880; }
  throw new Error('FITS : aucune image trouvée'); };

/* ---- NIfTI-1 (.nii, .nii.gz) ---- */
F.readNIfTI = function (buf) { var u8 = new Uint8Array(buf); if (u8[0] === 0x1f && u8[1] === 0x8b) { u8 = Z.zlib(u8); } var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), le = dv.getInt32(0, true) === 348; if (!le && dv.getInt32(0, false) !== 348) throw new Error('NIfTI : en-tête invalide (NIfTI-2 non pris en charge)');
  var magic = ascii(u8, 344, 3); if (magic !== 'n+1') throw new Error(magic === 'ni1' ? 'NIfTI en deux fichiers (.hdr + .img) : non pris en charge' : 'NIfTI : signature invalide');
  var nd = dv.getInt16(40, le), d = []; for (var i = 1; i <= 7; i++) d.push(Math.max(1, dv.getInt16(40 + 2 * i, le))); var dt = dv.getInt16(70, le), type = { 2: 'u8', 4: 'i16', 8: 'i32', 16: 'f32', 64: 'f64', 256: 'i8', 512: 'u16', 768: 'u32', 1024: 'i64', 1280: 'u64' }[dt];
  if (!type) throw new Error('NIfTI : type de données ' + dt + ' non pris en charge'); var off = dv.getFloat32(108, le), slope = dv.getFloat32(112, le), inter = dv.getFloat32(116, le), w = d[0], h = d[1], nz = nd >= 3 ? d[2] : 1, nt = nd >= 4 ? d[3] : 1, pw = dv.getFloat32(80, le), un = dv.getUint8(123) & 7;
  var fr = planes(u8, Math.round(off), w, h, nz * nt, type, le, isFinite(slope) ? slope : 1, isFinite(inter) ? inter : 0), unit = un === 1 ? 'm' : un === 2 ? 'mm' : un === 3 ? 'µm' : null;
  return F.finish(w, h, fr, meta(nz, nt, 1, 'nifti', unit && pw > 0 ? { ppu: 1 / pw, unit: unit } : null)); };

/* ---- Gatan DigitalMicrograph DM3 / DM4 ---- */
F.readDM = function (buf) { var u8 = new Uint8Array(buf), dv = new DataView(buf), ver = dv.getUint32(0, false); if (ver !== 3 && ver !== 4) throw new Error('Fichier DM invalide (version ' + ver + ')');
  var p = ver === 3 ? 12 : 16, le = dv.getUint32(ver === 3 ? 8 : 12, false) === 1, big = ver === 4;
  function len() { var v; if (big) { v = Number(dv.getBigUint64(p, false)); p += 8; } else { v = dv.getUint32(p, false); p += 4; } return v; }
  var ES = { 2: 2, 3: 4, 4: 2, 5: 4, 6: 4, 7: 8, 8: 1, 9: 1, 10: 1, 11: 8, 12: 8 }, ET = { 2: 'i16', 3: 'i32', 4: 'u16', 5: 'u32', 6: 'f32', 7: 'f64', 8: 'u8', 9: 'i8', 10: 'u8', 11: 'i64', 12: 'u64' };
  function scalar(t) { var v; switch (t) { case 2: v = dv.getInt16(p, le); break; case 3: v = dv.getInt32(p, le); break; case 4: v = dv.getUint16(p, le); break; case 5: v = dv.getUint32(p, le); break; case 6: v = dv.getFloat32(p, le); break; case 7: v = dv.getFloat64(p, le); break; case 8: case 10: v = dv.getUint8(p); break; case 9: v = dv.getInt8(p); break; case 11: v = Number(dv.getBigInt64(p, le)); break; case 12: v = Number(dv.getBigUint64(p, le)); break; default: throw new Error('DM : type ' + t + ' inconnu'); } p += ES[t]; return v; }
  function structDef() { len(); var nf = len(), ts = []; for (var i = 0; i < nf; i++) { len(); ts.push(len()); } return ts; }
  function value() { var ni = len(), t = len(), i, v;
    if (t === 15) { var ts = structDef(); v = []; for (i = 0; i < ts.length; i++) v.push(scalar(ts[i])); return v; }
    if (t === 18) { var s = ''; var n0 = len(); for (i = 0; i < n0; i++) { s += String.fromCharCode(dv.getUint16(p, le)); p += 2; } return s; }
    if (t === 20) { var et = len(); if (et === 15) { var ts2 = structDef(), cnt = len(), per = 0; ts2.forEach(function (x) { per += ES[x]; }); var o = { off: p, n: cnt, struct: ts2 }; p += cnt * per; return o; }
      var n = len(); if (et === 4 && n < 4096) { var st = ''; for (i = 0; i < n; i++) { st += String.fromCharCode(dv.getUint16(p, le)); p += 2; } return st; } var r = { off: p, n: n, type: ET[et], et: et }; p += n * ES[et]; return r; }
    return scalar(t); }
  function group() { p += 2; var n = len(), o = {}, idx = 0; for (var i = 0; i < n; i++) { var kind = dv.getUint8(p); p += 1; var nl = dv.getUint16(p, false); p += 2; var name = ascii(u8, p, nl); p += nl; if (big) p += 8; if (!name) name = String(idx++);
      if (kind === 20) o[name] = group(); else if (kind === 21) { if (ascii(u8, p, 4) !== '%%%%') throw new Error('DM : structure de balise invalide'); p += 4; o[name] = value(); } else break; } return o; }
  var root = group(), list = root.ImageList; if (!list) throw new Error('DM : liste d\'images absente'); var best = null;
  /* convention DM : la première entrée est la vignette, l'image est la dernière */ Object.keys(list).sort(function (x, y) { return x - y; }).forEach(function (k) { var im = list[k] && list[k].ImageData; if (im && im.Data && im.Data.n) best = im; }); if (!best) throw new Error('DM : aucune image trouvée');
  var D = best.Dimensions, dims = Object.keys(D).sort(function (a, b) { return a - b; }).map(function (k) { return D[k]; }), w = dims[0], h = dims[1] || 1, nz = dims[2] || 1, type = best.Data.type; if (!type || best.Data.struct) throw new Error('DM : données complexes ou couleur non prises en charge');
  if (best.Data.n !== w * h * nz * (dims[3] || 1)) throw new Error('DM : dimensions incohérentes'); var fr = planes(u8, best.Data.off, w, h, nz * (dims[3] || 1), type, le), cal = best.Calibrations && best.Calibrations.Dimension && best.Calibrations.Dimension['0'], px = null;
  if (cal && cal.Scale > 0 && cal.Units) { var un = cal.Units.replace('µ', 'µ'); if (/^(nm|µm|um|mm|pm)$/.test(un)) px = { ppu: 1 / cal.Scale, unit: un === 'um' ? 'µm' : un }; }
  return F.finish(w, h, fr, meta(nz * (dims[3] || 1), 1, 1, 'dm' + ver, px)); };

/* ---- DICOM non compressé ---- */
F.readDICOM = function (buf) { var u8 = new Uint8Array(buf), dv = new DataView(buf), p = ascii(u8, 128, 4) === 'DICM' ? 132 : 0, explicit = true, le = true, T = {}, ts = '', pix = null, LONG = { OB: 1, OW: 1, OF: 1, SQ: 1, UT: 1, UN: 1, OD: 1, OL: 1, UC: 1, UR: 1 }, metaDone = p === 0;
  if (p === 0) { var vr0 = ascii(u8, 4, 2); explicit = /^[A-Z]{2}$/.test(vr0); }
  function skipSeq(end, undef, xl, xe) { /* séquence : éléments (FFFE,E000) contenant des jeux de données */ while (p < u8.length && (undef || p < end)) { var g = dv.getUint16(p, xl), e = dv.getUint16(p + 2, xl), l = dv.getUint32(p + 4, xl); p += 8; if (g === 0xFFFE && e === 0xE0DD) return; if (g === 0xFFFE && e === 0xE000) { if (l === 0xFFFFFFFF) { for (;;) { var r = elem(xl, xe, true); if (r === 'enditem' || p >= u8.length) break; } } else p += l; } else return; } }
  function elem(xl, xe, inItem) { var g = dv.getUint16(p, xl), e = dv.getUint16(p + 2, xl), vr, l; p += 4; if (g === 0xFFFE) { l = dv.getUint32(p, xl); p += 4; if (e === 0xE00D) return 'enditem'; return null; }
    if (xe) { vr = ascii(u8, p, 2); if (LONG[vr]) { l = dv.getUint32(p + 4, xl); p += 8; } else { l = dv.getUint16(p + 2, xl); p += 4; } } else { vr = null; l = dv.getUint32(p, xl); p += 4; }
    var tag = (g << 16 | e) >>> 0, at = p; if (vr === 'SQ' || (l === 0xFFFFFFFF && tag !== 0x7FE00010)) { var end = at + l; skipSeq(end, l === 0xFFFFFFFF, xl, xe); if (l !== 0xFFFFFFFF) p = end; return null; }
    if (tag === 0x7FE00010 && !inItem) { pix = { off: at, len: l, undef: l === 0xFFFFFFFF }; p = l === 0xFFFFFFFF ? u8.length : at + l; return null; }
    if (!inItem) { if (tag === 0x00020010) ts = ascii(u8, at, l).replace(/[\0 ]+$/, ''); else if (g === 0x0028 || tag === 0x00180050) { T[tag] = vr === 'US' || (!vr && l === 2) ? dv.getUint16(at, xl) : vr === 'SS' ? dv.getInt16(at, xl) : ascii(u8, at, l).replace(/[\0 ]+$/, ''); } }
    p = at + l; return null; }
  while (p < u8.length - 8 && !pix) { var g0 = dv.getUint16(p, true); if (!metaDone && g0 !== 0x0002) { metaDone = true; if (ts === '1.2.840.10008.1.2') explicit = false; else if (ts === '1.2.840.10008.1.2.2') le = false; else if (ts && ts !== '1.2.840.10008.1.2.1') throw new Error('DICOM compressé (syntaxe de transfert ' + ts + ' : JPEG, JPEG 2000 ou RLE) : non pris en charge, exportez-le en non compressé'); }
    if (!metaDone) elem(true, true, false); else elem(le, explicit, false); }
  if (!pix) throw new Error('DICOM : données d\'image absentes'); if (pix.undef) throw new Error('DICOM compressé (données encapsulées) : non pris en charge');
  var h = T[0x00280010], w = T[0x00280011], ba = T[0x00280100] || 16, signed = T[0x00280103] === 1, spp = T[0x00280002] || 1, nf = parseInt(T[0x00280008] || '1', 10) || 1, slope = T[0x00281053] !== undefined ? parseFloat(T[0x00281053]) : 1, inter = T[0x00281052] !== undefined ? parseFloat(T[0x00281052]) : 0;
  if (!w || !h) throw new Error('DICOM : dimensions absentes'); var fr, sp = T[0x00280030] ? parseFloat(String(T[0x00280030]).split('\\')[0]) : 0;
  if (spp === 3) { if (ba !== 8) throw new Error('DICOM couleur ' + ba + ' bits : non pris en charge'); var planar = T[0x00280006] === 1; limit(nf, w, h); fr = []; for (var k = 0; k < nf; k++) { var rgba = new Uint8ClampedArray(w * h * 4), o = pix.off + k * w * h * 3; for (var i = 0; i < w * h; i++) { rgba[i * 4] = planar ? u8[o + i] : u8[o + i * 3]; rgba[i * 4 + 1] = planar ? u8[o + w * h + i] : u8[o + i * 3 + 1]; rgba[i * 4 + 2] = planar ? u8[o + 2 * w * h + i] : u8[o + i * 3 + 2]; rgba[i * 4 + 3] = 255; } fr.push({ rgba: rgba, bits: 8 }); } }
  else { var type = ba === 8 ? (signed ? 'i8' : 'u8') : ba === 16 ? (signed ? 'i16' : 'u16') : ba === 32 ? (signed ? 'i32' : 'u32') : null; if (!type) throw new Error('DICOM ' + ba + ' bits : non pris en charge'); fr = planes(u8, pix.off, w, h, nf, type, le, slope, inter); }
  return F.finish(w, h, fr, meta(nf, 1, 1, 'dicom', sp > 0 ? { ppu: 1 / sp, unit: 'mm' } : null)); };

/* ---- Princeton Instruments SPE (v2) ---- */
F.readSPE = function (buf) { var u8 = new Uint8Array(buf), dv = new DataView(buf); if (u8.length < 4100) throw new Error('SPE : fichier trop court'); var w = dv.getUint16(42, true), dt = dv.getInt16(108, true), h = dv.getUint16(656, true), n = dv.getInt32(1446, true), type = { 0: 'f32', 1: 'i32', 2: 'i16', 3: 'u16', 8: 'u32' }[dt];
  if (!type) throw new Error('SPE : type de données ' + dt + ' non pris en charge'); if (n < 1) n = Math.floor((u8.length - 4100) / (w * h * TB[type])); return F.finish(w, h, planes(u8, 4100, w, h, n, type, true), meta(1, n, 1, 'spe')); };

/* ---- NumPy NPY ---- */
F.readNPY = function (buf) { var u8 = new Uint8Array(buf), dv = new DataView(buf), major = u8[6], hl = major >= 2 ? dv.getUint32(8, true) : dv.getUint16(8, true), off = (major >= 2 ? 12 : 10) + hl, head = ascii(u8, major >= 2 ? 12 : 10, hl);
  var d = /'descr'\s*:\s*'([^']+)'/.exec(head), s = /'shape'\s*:\s*\(([^)]*)\)/.exec(head), fo = /'fortran_order'\s*:\s*True/.test(head); if (!d || !s) throw new Error('NPY : en-tête illisible'); if (fo) throw new Error('NPY en ordre Fortran : non pris en charge');
  var shape = s[1].split(',').map(function (x) { return parseInt(x, 10); }).filter(function (x) { return x === x; }), code = d[1], le = code[0] !== '>', type = { u1: 'u8', i1: 'i8', b1: 'u8', u2: 'u16', i2: 'i16', u4: 'u32', i4: 'i32', f4: 'f32', f8: 'f64', i8: 'i64', u8: 'u64' }[code.slice(1)];
  if (!type) throw new Error('NPY : type « ' + code + ' » non pris en charge'); if (shape.length < 2 || shape.length > 4) throw new Error('NPY : tableau à ' + shape.length + ' dimensions non pris en charge (2 à 4 attendues)');
  var last = shape[shape.length - 1], w, h, n, i;
  if (shape.length >= 3 && (last === 3 || last === 4) && type === 'u8') { h = shape[shape.length - 3]; w = shape[shape.length - 2]; n = shape.length === 4 ? shape[0] : 1; limit(n, w, h); var fr = []; for (var k = 0; k < n; k++) { var rgba = new Uint8ClampedArray(w * h * 4), o = off + k * w * h * last; for (i = 0; i < w * h; i++) { rgba[i * 4] = u8[o + i * last]; rgba[i * 4 + 1] = u8[o + i * last + 1]; rgba[i * 4 + 2] = u8[o + i * last + 2]; rgba[i * 4 + 3] = 255; } fr.push({ rgba: rgba, bits: 8 }); } return F.finish(w, h, fr, meta(1, n, 1, 'npy')); }
  h = shape[shape.length - 2]; w = last; n = shape.length === 2 ? 1 : shape.length === 3 ? shape[0] : shape[0] * shape[1]; return F.finish(w, h, planes(u8, off, w, h, n, type, le), shape.length === 4 ? meta(shape[1], shape[0], 1, 'npy') : meta(n, 1, 1, 'npy')); };

/* ---- PGM / PPM binaires (P5, P6) ---- */
F.readPNM = function (buf) { var u8 = new Uint8Array(buf), p = 0, tok = function () { for (;;) { while (p < u8.length && /\s/.test(String.fromCharCode(u8[p]))) p++; if (u8[p] === 35) { while (p < u8.length && u8[p] !== 10) p++; } else break; } var s = ''; while (p < u8.length && !/\s/.test(String.fromCharCode(u8[p]))) s += String.fromCharCode(u8[p++]); return s; };
  var magic = tok(), w = +tok(), h = +tok(), mx = +tok(); p++; if (magic !== 'P5' && magic !== 'P6') throw new Error('PNM : seuls P5 (gris) et P6 (couleur) binaires sont pris en charge'); limit(1, w, h);
  if (magic === 'P5') return F.finish(w, h, planes(u8, p, w, h, 1, mx > 255 ? 'u16' : 'u8', false), meta(1, 1, 1, 'pgm'));
  if (mx > 255) throw new Error('PPM 16 bits : non pris en charge'); var rgba = new Uint8ClampedArray(w * h * 4); for (var i = 0; i < w * h; i++) { rgba[i * 4] = u8[p + i * 3]; rgba[i * 4 + 1] = u8[p + i * 3 + 1]; rgba[i * 4 + 2] = u8[p + i * 3 + 2]; rgba[i * 4 + 3] = 255; } return F.finish(w, h, [{ rgba: rgba, bits: 8 }], meta(1, 1, 1, 'ppm')); };

/* ---- import brut : l'utilisateur décrit le fichier ---- */
F.readRaw = function (buf, o) { var u8 = new Uint8Array(buf), b = TB[o.type]; if (!b) throw new Error('Type inconnu'); var n = o.n > 0 ? o.n : Math.floor((u8.length - o.offset) / (o.w * o.h * b)); if (n < 1) throw new Error('Le fichier est trop court pour ces dimensions (' + u8.length + ' octets, il en faut ' + (o.offset + o.w * o.h * b) + ')'); return F.finish(o.w, o.h, planes(u8, o.offset, o.w, o.h, n, o.type, o.le !== false), meta(n, 1, 1, 'raw')); };
F.guessRaw = function (size) { /* propose des dimensions plausibles pour un fichier sans en-tête */ var out = []; ['u8', 'u16', 'f32'].forEach(function (t) { var px = size / TB[t]; if (px !== Math.floor(px)) return; var r = Math.round(Math.sqrt(px)); if (r * r === px) out.push({ type: t, w: r, h: r }); [[4, 3], [3, 2], [16, 9], [5, 4]].forEach(function (q) { var u = Math.sqrt(px / (q[0] * q[1])); if (u === Math.floor(u)) out.push({ type: t, w: q[0] * u, h: q[1] * u }); }); }); return out; };

var EXT2 = { stk: 'stk', mrc: 'mrc', mrcs: 'mrc', rec: 'mrc', st: 'mrc', map: 'mrc', ccp4: 'mrc', dv: 'mrc', r3d: 'mrc', nrrd: 'nrrd', fits: 'fits', fit: 'fits', fts: 'fits', nii: 'nifti', dm3: 'dm', dm4: 'dm', dcm: 'dicom', dicom: 'dicom', ima: 'dicom', spe: 'spe', npy: 'npy', pgm: 'pnm', ppm: 'pnm', pnm: 'pnm' };
F.EXT2 = Object.keys(EXT2).concat(['nii.gz']);
F.sniff2 = function (buf, name) { var u8 = new Uint8Array(buf, 0, Math.min(1024, buf.byteLength)), s = ascii(u8, 0, 16), nm = String(name || '').toLowerCase(), e = /\.([a-z0-9]+)$/.exec(nm), ext = e ? e[1] : '';
  if (/\.nii(\.gz)?$/.test(nm)) return 'nifti'; if (s.indexOf('NRRD') === 0) return 'nrrd'; if (s.indexOf('SIMPLE  =') === 0) return 'fits'; if (s.indexOf('\u0093NUMPY') === 0) return 'npy'; if (ascii(u8, 128, 4) === 'DICM') return 'dicom'; if (/^P[56]\s/.test(s)) return 'pnm';
  if (u8.length >= 216 && ascii(u8, 208, 4) === 'MAP ') return 'mrc'; if (u8.length >= 98 && ((u8[96] === 0xA0 && u8[97] === 0xC0) || (u8[96] === 0xC0 && u8[97] === 0xA0))) return 'mrc';
  return EXT2[ext] || null; };
F.read2 = function (buf, name) { var k = F.sniff2(buf, name), R = { stk: F.readSTK, mrc: F.readMRC, nrrd: F.readNRRD, fits: F.readFITS, nifti: F.readNIfTI, dm: F.readDM, dicom: F.readDICOM, spe: F.readSPE, npy: F.readNPY, pnm: F.readPNM }[k]; if (!R) throw new Error('Format non reconnu'); return R(buf); };
})();
