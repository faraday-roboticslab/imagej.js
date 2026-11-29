/* Portages ImageJ (ijport.js) contre les sorties du vrai ImageJ (références dans fixtures/ijref, régénérables avec les macros jointes) */
const fs = require('fs'), zlib = require('zlib'), path = require('path');
global.self = global; require(require('fs').existsSync(__dirname + '/ijport.js') ? './ijport.js' : '../src/ijport.js'); const T = global.IJT, B = global.IJB, W = global.IJW, P = global.IJP;
const R = fs.existsSync(path.join(__dirname, 'fixtures/ijref')) ? path.join(__dirname, 'fixtures/ijref') : path.join(__dirname, 'fixtures', 'ijref');
const gz = f => zlib.gunzipSync(fs.readFileSync(path.join(R, f + '.gz'))); let fail = 0; const rep = (ok, s) => { if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + s); };
/* 1. seuils automatiques */
{ const H = gz('hists.txt').toString().trim().split('\n').map(l => Int32Array.from(l.split(' ').map(Number))), X = gz('ref_thr.txt').toString().trim().split('\n'); let tot = 0, ok = 0;
  H.forEach((h, i) => X[i].split(' ').forEach(kv => { const [m, v] = kv.split('='); let mine; try { mine = T.getThreshold(m, h); } catch (e) { mine = -999; } tot++; if (mine === +v) ok++; }));
  rep(ok === tot, 'seuils ImageJ (17 méthodes, ' + H.length + ' histogrammes) : ' + ok + ' / ' + tot + ' identiques'); }
/* 2. rolling ball */
{ const dims = { heart8: [512, 512, 255], kidney8: [512, 512, 255], coins: [384, 303, 255], dsb: [512, 512, 255], cell16: [411, 300, 65535] };
  const f32 = (b, be) => { const n = b.length / 4, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = be ? b.readFloatBE(i * 4) : b.readFloatLE(i * 4); return o; };
  fs.readdirSync(R).filter(f => f.startsWith('bg_')).forEach(f => { const m = /bg_([a-z0-9]+)_(\d+)(_light)?\.raw/.exec(f), [w, h, mx] = dims[m[1]], src = f32(gz(m[1] + '.f32'), false), ref = f32(gz(f.replace('.gz', '')), true), out = B.subtract(src, w, h, +m[2], mx, { light: !!m[3] }); let bad = 0; for (let i = 0; i < out.length; i++) if (out[i] !== ref[i]) bad++;
    rep(bad === 0, 'rolling ball ' + m[1] + ' rayon ' + m[2] + (m[3] ? ' fond clair' : '') + ' : ' + bad + ' pixels différents / ' + out.length); }); }
/* 3. watershed et 4. Analyze Particles */
{ const D = JSON.parse(fs.readFileSync(path.join(R, 'masks.json')));
  const map = { Area: 'area', X: 'x', Y: 'y', 'Perim.': 'perim', 'Circ.': 'circ', Major: 'major', Minor: 'minor', Angle: 'angle', AR: 'ar', Round: 'round', Solidity: 'solidity', Feret: 'feret', MinFeret: 'minFeret' };
  for (const k in D) { const [w, h] = D[k], m = new Uint8Array(gz('mask_' + k + '.u8')), ref = new Uint8Array(gz('ws_' + k + '.raw')), out = W.watershed(m, w, h); let bad = 0; for (let i = 0; i < out.length; i++) if ((out[i] ? 255 : 0) !== ref[i]) bad++;
    rep(bad === 0, 'watershed ' + k + ' ' + w + 'x' + h + ' : ' + bad + ' pixels différents');
    for (const mode of ['all', 'filt']) { const L = fs.readFileSync(path.join(R, 'pa_' + k + '_' + mode + '.csv'), 'utf8').trim().split('\n'), head = L[0].split(','), rf = L.slice(1).map(l => l.split(',')), o = P.analyze(m, null, w, h, mode === 'all' ? {} : { minArea: 30, maxArea: 2000, minCirc: 0.4, excludeEdges: true }); let worst = 0, ok = o.rows.length === rf.length;
      if (ok) o.rows.forEach((r, i) => head.forEach((hn, c) => { const key = map[hn]; if (!key) return; const e = Math.abs(r[key] - +rf[i][c]) / Math.max(1e-9, Math.abs(+rf[i][c])); if (!(e <= worst)) worst = e; }));
      rep(ok && worst < 1e-6, 'Analyze Particles ' + k + ' ' + mode + ' : ' + o.rows.length + ' / ' + rf.length + ' objets, écart relatif max ' + worst.toExponential(1)); } } }
/* 5. flou gaussien, filtres médian et moyen, Unsharp Mask, morphologie binaire */
{ const G = global.IJG, dims = { heart8: [512, 512, 255], coins: [384, 303, 255], heart16: [512, 512, 65535], cell16: [411, 300, 65535] }, f32 = (b, be) => { const n = b.length / 4, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = be ? b.readFloatBE(i * 4) : b.readFloatLE(i * 4); return o; };
  fs.readdirSync(R).filter(f => /^(gb|rkmed|rkmean|us)_/.test(f)).forEach(f => { const m = /^(gb|rkmed|rkmean|us)_([a-z0-9]+)_([\d.]+?)(?:_([\d.]+))?\.raw\.gz$/.exec(f), [w, h, mx] = dims[m[2]], src = f32(gz(m[2] + '.f32'), false), ref = f32(gz(f.replace('.gz', '')), true);
    const out = m[1] === 'gb' ? G.blur(src, w, h, +m[3], mx) : m[1] === 'us' ? G.unsharp(src, w, h, +m[3], +m[4], mx) : G.rank(src, w, h, +m[3], m[1] === 'rkmed' ? 'median' : 'mean', mx); let bad = 0; for (let i = 0; i < out.length; i++) if (out[i] !== ref[i]) bad++;
    rep(bad === 0, ({ gb: 'Gaussian Blur', rkmed: 'Median', rkmean: 'Mean', us: 'Unsharp Mask' })[m[1]] + ' ' + m[2] + ' ' + m[3] + (m[4] ? ' poids ' + m[4] : '') + ' : ' + bad + ' pixels différents'); });
  const D = JSON.parse(fs.readFileSync(path.join(R, 'masks.json')));
  fs.readdirSync(R).filter(f => /^mo3?_/.test(f)).forEach(f => { const m = /^(mo3?)_([a-z]+)_([A-Za-z]+)-?\.raw\.gz$/.exec(f), [w, h] = D[m[2]], mk = new Uint8Array(gz('mask_' + m[2] + '.u8')), ref = new Uint8Array(gz(f.replace('.gz', ''))), out = G.morph(mk, w, h, m[3].toLowerCase(), m[1] === 'mo3' ? 3 : 1); let bad = 0; for (let i = 0; i < out.length; i++) if ((out[i] ? 255 : 0) !== ref[i]) bad++;
    rep(bad === 0, 'morphologie binaire ' + m[3] + ' ' + m[2] + (m[1] === 'mo3' ? ' (3 itérations)' : '') + ' : ' + bad + ' pixels différents'); }); }
console.log(fail ? fail + ' ÉCHEC(S)' : 'Tous les tests passent'); process.exit(fail ? 1 : 0);
