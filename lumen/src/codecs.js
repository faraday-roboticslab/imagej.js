/* ---------------- codecs : LZ4, BloscLZ, Blosc 1.x, zstd (via fzstd), zlib (via pako) ---------------- */
(function (root) {
var Z = {};
Z.lz4 = function (src, out) { /* décodage d'un bloc LZ4 brut */
  var ip = 0, op = 0, n = src.length;
  while (ip < n) {
    var tok = src[ip++], lit = tok >> 4;
    if (lit === 15) { var b; do { b = src[ip++]; lit += b; } while (b === 255); }
    for (var i = 0; i < lit; i++) out[op++] = src[ip++];
    if (ip >= n) break;
    var off = src[ip] | (src[ip + 1] << 8); ip += 2;
    var ml = tok & 15; if (ml === 15) { var c; do { c = src[ip++]; ml += c; } while (c === 255); }
    ml += 4; var r = op - off; if (off === 0 || r < 0) throw new Error('LZ4 corrompu');
    for (i = 0; i < ml; i++) out[op++] = out[r + i];
  }
  return op;
};
Z.blosclz = function (src, out) { /* BloscLZ (dérivé de FastLZ niveau 1, distances 16 bits) */
  var ip = 0, op = 0, n = src.length, ctrl = src[ip++] & 31, loop = true, MAXD = 8191;
  while (loop) {
    if (ctrl >= 32) {
      var len = (ctrl >> 5) - 1, ofs = (ctrl & 31) << 8, code, ref = op - ofs;
      if (len === 6) { do { code = src[ip++]; len += code; } while (code === 255); }
      code = src[ip++]; len += 3; ref -= code;
      if (code === 255 && ofs === (31 << 8)) { ofs = src[ip++] << 8; ofs += src[ip++]; ref = op - ofs - MAXD; }
      if (ip < n) ctrl = src[ip++]; else loop = false;
      ref--; if (ref < 0) throw new Error('BloscLZ corrompu');
      for (var i = 0; i < len; i++) out[op++] = out[ref + i];
    } else {
      ctrl++; for (var j = 0; j < ctrl; j++) out[op++] = src[ip++];
      if (ip < n) ctrl = src[ip++]; else loop = false;
    }
  }
  return op;
};
Z.lzw = function (src, size, out, o0) { /* LZW TIFF (MSB, early change), tolérant à une table pleine sans code de remise à zéro */
  o0 = o0 || 0; out = out || new Uint8Array(size); size = Math.min(o0 + size, out.length); var op = o0, pre = new Int32Array(4096), suf = new Uint8Array(4096), len = new Uint16Array(4096), first = new Uint8Array(4096);
  for (var i = 0; i < 256; i++) { pre[i] = -1; suf[i] = i; len[i] = 1; first[i] = i; }
  var next = 258, bits = 9, bp = 0, nb = src.length * 8, old = -1;
  var emit = function (c) { var l = len[c], p = op + l - 1; if (op + l > size) l = size - op, p = op + l - 1; var k = c, q = op + len[c] - 1; while (k >= 0) { if (q < size) out[q] = suf[k]; q--; k = pre[k]; } op += len[c]; };
  while (bp + bits <= nb && op < size) {
    var v = 0; for (var b = 0; b < bits; b++) { var bi = bp + b; v = (v << 1) | ((src[bi >> 3] >> (7 - (bi & 7))) & 1); } bp += bits;
    if (v === 257) break;
    if (v === 256) { next = 258; bits = 9; old = -1; continue; }
    if (old < 0) { emit(v); old = v; continue; }
    if (v < next) { emit(v); if (next < 4096) { pre[next] = old; suf[next] = first[v]; len[next] = len[old] + 1; first[next] = first[old]; next++; } }
    else { if (next < 4096) { pre[next] = old; suf[next] = first[old]; len[next] = len[old] + 1; first[next] = first[old]; next++; } emit(v); }
    old = v; if (next + 1 >= (1 << bits) && bits < 12) bits++;
  }
  return out;
};
if (root.UTIF) root.UTIF.decode._decodeLZW = function (data, off, tgt, toff) { Z.lzw(data.subarray(off), tgt.length - toff, tgt, toff); };
Z.zstd = function (src) { if (!root.fzstd) throw new Error('Décodeur zstd absent'); return root.fzstd.decompress(src); };
Z.zlib = function (src) { return root.pako.inflate(src); };
Z.unshuffle = function (src, ts, size) {
  var out = new Uint8Array(size), ne = Math.floor(size / ts), i, j;
  for (j = 0; j < ts; j++) for (i = 0; i < ne; i++) out[i * ts + j] = src[j * ne + i];
  for (i = ne * ts; i < size; i++) out[i] = src[i];
  return out;
};
Z.bitunshuffle = function (src, ts, size) {
  var out = new Uint8Array(size), ne = Math.floor(size / ts), n8 = ne - ne % 8, nb = ts * 8, rowB = n8 >> 3, b, i;
  for (b = 0; b < nb; b++) {
    var row = b * rowB, byteIn = b >> 3, bit = 1 << (b & 7);
    for (i = 0; i < n8; i++) if (src[row + (i >> 3)] & (1 << (i & 7))) out[i * ts + byteIn] |= bit;
  }
  for (i = n8 * ts; i < size; i++) out[i] = src[i];
  return out;
};
Z.blosc = function (src) {
  var dv = new DataView(src.buffer, src.byteOffset, src.byteLength), ver = src[0], flags = src[2], ts = src[3];
  var nbytes = dv.getUint32(4, true), bsize = dv.getUint32(8, true), out = new Uint8Array(nbytes);
  if (flags & 2) { out.set(src.subarray(16, 16 + nbytes)); return out; }
  var fmt = (flags >> 5) & 7, shuf = (flags & 1) && ts > 1, bshuf = (flags & 4) && !(flags & 1), dontSplit = (flags & 0x10) !== 0;
  var dec = function (s, o, sz) {
    if (fmt === 0) return Z.blosclz(s, o);
    if (fmt === 1) return Z.lz4(s, o);
    var r = fmt === 3 ? Z.zlib(s) : fmt === 4 ? Z.zstd(s) : null;
    if (!r) throw new Error(fmt === 2 ? 'Blosc/snappy non pris en charge' : 'Codec Blosc inconnu (' + fmt + ')');
    o.set(r.subarray(0, sz)); return r.length;
  };
  var nblocks = Math.ceil(nbytes / bsize), leftover = nbytes % bsize;
  for (var k = 0; k < nblocks; k++) {
    var start = dv.getUint32(16 + 4 * k, true), isLeft = leftover && k === nblocks - 1, bs = isLeft ? leftover : bsize;
    var splits = !dontSplit && ts <= 16 && bs / ts >= 128 && !isLeft ? ts : 1;
    var tmp = new Uint8Array(bs), ne = bs / splits, p = start, tp = 0;
    for (var s = 0; s < splits; s++) {
      var cb = dv.getInt32(p, true); p += 4;
      var part = tmp.subarray(tp, tp + ne);
      if (cb === ne) part.set(src.subarray(p, p + ne));
      else if (cb < 0) part.fill(src[p]);
      else dec(src.subarray(p, p + cb), part, ne);
      p += Math.max(cb, cb < 0 ? 1 : 0); tp += ne;
    }
    var nel = Math.floor(bs / ts), blk = shuf ? Z.unshuffle(tmp, ts, bs) : bshuf && (ver > 2 || nel % 8 === 0) ? Z.bitunshuffle(tmp, ts, bs) : tmp;
    out.set(blk, k * bsize);
  }
  return out;
};
/* décompression d'un chunk Zarr selon la config numcodecs (v2) */
Z.numcodec = function (u, cfg) {
  if (!cfg) return u; var id = cfg.id || cfg.name;
  if (id === 'zlib' || id === 'gzip') return Z.zlib(u);
  if (id === 'blosc') return Z.blosc(u);
  if (id === 'zstd') return Z.zstd(u);
  if (id === 'lz4') { var dv = new DataView(u.buffer, u.byteOffset, u.byteLength), o = new Uint8Array(dv.getUint32(0, true)); Z.lz4(u.subarray(4), o); return o; }
  throw new Error('Compresseur Zarr « ' + id + ' » non pris en charge');
};
root.Z = Z;
})(typeof self !== 'undefined' ? self : global);
