/* Moteur de scripts : 5 macros IJM exécutées par LUMEN et par le vrai ImageJ (journal et table de résultats comparés) */
const fs = require('fs'), path = require('path'), zlib = require('zlib'); global.self = global;
const src = f => fs.existsSync(path.join(__dirname, f)) ? path.join(__dirname, f) : path.join(__dirname, '../src', f);
require(src('ijport.js')); require(src('script.js')); const S = global.SCR;
const R = process.env.SCR_REF || path.join(__dirname, 'fixtures/scrref'), IM = process.env.IJ_IMG || path.join(__dirname, 'fixtures/ijref');
const dims = { heart8: [512, 512, 8], coins: [384, 303, 8], dsb: [512, 512, 8], heart16: [512, 512, 16], cell16: [411, 300, 16] };
const rd = f => fs.existsSync(f) ? fs.readFileSync(f) : zlib.gunzipSync(fs.readFileSync(f + '.gz'));
const f32 = b => { const o = new Float32Array(b.length / 4); for (let i = 0; i < o.length; i++) o[i] = b.readFloatLE(i * 4); return o; };
let fail = 0, n = 0;
for (const m of ['m1', 'm2', 'm3', 'm4', 'm5']) for (const im in dims) {
  const [w, h, bits] = dims[im], code = rd(path.join(R, m + '.ijm')).toString(), refLog = rd(path.join(R, 'ref_' + m + '_' + im + '.log')).toString().split('\n').filter(l => l && !/\t/.test(l) && !/^Picked up/.test(l));
  const cf = path.join(R, 'ref_' + m + '_' + im + '.csv'), refCsv = fs.existsSync(cf) || fs.existsSync(cf + '.gz') ? rd(cf).toString().trim().split('\n') : [' ']; let msg = '', ok = true; n++;
  try { const c = S.newCtx(f32(rd(path.join(IM, im + '.f32'))), w, h, bits, im + '.tif'); S.runIJM(c, code); const r = S.result(c);
    if (r.log.join('\n') !== refLog.join('\n')) { ok = false; const k = r.log.findIndex((l, i) => l !== refLog[i]); msg = 'journal différent ligne ' + (k + 1) + ' : « ' + r.log[k] + ' » / ImageJ « ' + refLog[k] + ' » (' + r.log.length + '/' + refLog.length + ')'; }
    const head = refCsv[0].split(','), rows = refCsv.slice(1).map(l => l.split(',')); let worst = 0, wk = '';
    if (rows.length !== r.results.length) { ok = false; msg += ' | lignes ' + r.results.length + ' / ' + rows.length; }
    else rows.forEach((row, i) => head.forEach((hn, ci) => { if (ci === 0 || /^Feret[XY]|FeretAngle/.test(hn)) return; const a = r.results[i][hn], b = +row[ci]; if (a === undefined) { ok = false; msg += ' | colonne absente ' + hn; return; } const e = Math.abs(a - b) / Math.max(1e-4, Math.abs(b)); if (e > worst) { worst = e; wk = hn; } }));
    if (worst > 2e-5) { ok = false; msg += ' | écart ' + worst.toExponential(1) + ' sur ' + wk; }
    msg = (msg || '') + ' [' + r.results.length + ' lignes, ' + r.log.length + ' messages, écart max ' + worst.toExponential(1) + ']';
  } catch (e) { ok = false; msg = 'ERREUR ' + e.message; }
  if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + m + ' ' + im + ' ' + msg);
}
/* Groovy : même analyse que m1.ijm, même table et même début de journal */
for (const im of ['heart8', 'coins', 'heart16']) { const [w, h, bits] = dims[im], px = f32(rd(path.join(IM, im + '.f32'))), c1 = S.newCtx(px, w, h, bits, im + '.tif'), c2 = S.newCtx(px, w, h, bits, im + '.tif'); n++; let ok = false, msg = '';
  try { S.runIJM(c1, rd(path.join(R, 'm1.ijm')).toString()); S.runGroovy(c2, rd(path.join(R, 'g1.groovy')).toString()); ok = JSON.stringify(c1.results) === JSON.stringify(c2.results) && c1.log.slice(0, 3).join('|') === c2.log.slice(0, 3).join('|') && /controle=true/.test(c2.log[3]); msg = c2.results.length + ' lignes, ' + c2.log[3]; } catch (e) { msg = 'ERREUR ' + e.message; }
  if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + 'Groovy g1 ' + im + ' = macro m1 [' + msg + ']'); }
console.log(fail ? fail + ' ÉCHEC(S) sur ' + n : 'Tous les tests passent (' + n + ')'); process.exit(fail ? 1 : 0);
