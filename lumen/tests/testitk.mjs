/* Formats lus par ITK-Wasm (Apache-2.0) puis convertis par LUMEN : chaque fichier est comparé à un lecteur Python indépendant (fixtures/make_itk_refs.py).
   Prérequis : npm install @itk-wasm/image-io (dossier indiqué par ITK_WASM_DIR, /tmp/oss par défaut). */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath, pathToFileURL } from 'url';
const require = createRequire(import.meta.url), here = path.dirname(fileURLToPath(import.meta.url)), src = f => fs.existsSync(path.join(here, f)) ? path.join(here, f) : path.join(here, '../src', f);
globalThis.self = globalThis; const vm = require('vm');
vm.runInThisContext(fs.readFileSync(src('lib_pako.js'), 'utf8') + '\n;\n' + fs.readFileSync(src('lib_utif.js'), 'utf8') + '\n;\n' + fs.readFileSync(src('lib_fzstd.js'), 'utf8'));
globalThis.LumenCodecs = require(src('codecs.js')) || globalThis.LumenCodecs; globalThis.LumenIO = require(src('io.js')); require(src('formats.js')); require(src('formats2.js')); const F = globalThis.LumenIO.formats;
const dir = process.env.ITK_WASM_DIR || '/tmp/oss', itk = await import(pathToFileURL(path.join(dir, 'node_modules/@itk-wasm/image-io/dist/index-node.js')).href);
const R = '/tmp/itkref', refs = JSON.parse(fs.readFileSync(R + '/refs.json')); let fail = 0;
const pi = (M, z, t, c) => { const dims = M.order.slice(2).split(''), size = { Z: M.nz, C: M.nc, T: M.nt }; let k = 0, mul = 1; dims.forEach(d => { k += (d === 'Z' ? z : d === 'T' ? t : c) * mul; mul *= size[d]; }); return k; };
for (const [k, r] of Object.entries(refs)) { let msg = '', ok = false;
  try { const im = await itk.readImageNode(r.file), ext = r.file.split('.').pop().toLowerCase(), L = F.fromItk(im, ext), M = L.meta, b = fs.readFileSync(R + '/' + k + '.bin'), ref = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), sh = r.shape;
    const rgb = sh.length === 3 && sh[2] === 3 && L.frames[0].rgba, n = L.w * L.h; let bad = 0, tot = 0, mx = 0;
    if (rgb) { for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { if (L.frames[0].rgba[i * 4 + c] !== ref[i * 3 + c]) bad++; tot++; } }
    else { const nz = sh.length === 3 ? sh[0] : 1; if (L.frames.length !== nz) throw new Error('plans ' + L.frames.length + ' attendus ' + nz); for (let z = 0; z < nz; z++) { const fr = L.frames[pi(M, z, 0, 0)].raw; for (let i = 0; i < n; i++) { const d = Math.abs(fr[i] - ref[z * n + i]); if (d > 1e-6 * Math.max(1, Math.abs(ref[z * n + i]))) bad++; if (d > mx) mx = d; tot++; } } }
    const sp = M.pixel ? 1 / M.pixel.ppu : null, okSp = r.spacing === null || r.spacing === 1 ? true : (sp !== null && Math.abs(sp - r.spacing) < 1e-6 && M.pixel.unit === r.unit);
    ok = bad === 0 && okSp; msg = L.w + '×' + L.h + ', ' + L.frames.length + ' plan(s), ' + L.bits + ' bits : ' + bad + ' valeurs différentes sur ' + tot + (rgb ? ' (couleur)' : '') + ', pixel ' + (sp === null ? 'non lu' : (+sp.toPrecision(6)) + ' ' + M.pixel.unit) + (okSp ? '' : ' (attendu ' + r.spacing + ' ' + r.unit + ')') + ' [' + r.source + ']';
  } catch (e) { msg = 'ERREUR ' + e.message; }
  if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + k + ' ' + msg); }
console.log(fail ? fail + ' ÉCHEC(S)' : 'Tous les tests passent (' + Object.keys(refs).length + ')'); process.exit(fail ? 1 : 0);
