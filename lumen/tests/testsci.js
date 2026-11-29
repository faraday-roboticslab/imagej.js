/* Déconvolution Richardson-Lucy contre scikit-image, analyse FRAP contre SciPy (références : fixtures/make_sci_refs.py) */
const fs = require('fs'), path = require('path'); global.self = global;
const src = f => fs.existsSync(path.join(__dirname, f)) ? path.join(__dirname, f) : path.join(__dirname, '../src', f); require(src('sci.js')); const Q = global.SCI;
const R = process.env.SCI_REF || '/tmp/sci', J = JSON.parse(fs.readFileSync(path.join(R, 'ref.json'))); let fail = 0; const rep = (ok, s) => { if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + s); };
const f64 = f => { const b = fs.readFileSync(path.join(R, f)); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
for (const k of ['heart8', 'coins', 'heart16', 'cell16']) { const j = J[k], t = Date.now(), out = Q.richardsonLucy(f64('in_' + k + '.f64'), j.shape, Q.gaussPSF(j.sigma), j.iter), ref = f64('rl_' + k + '.f64'); let mx = 0; for (let i = 0; i < out.length; i++) mx = Math.max(mx, Math.abs(out[i] - ref[i]));
  rep(mx < 1e-6, 'Richardson-Lucy 2D ' + k + ' (sigma ' + j.sigma + ', ' + j.iter + ' itérations) : écart max avec scikit-image ' + mx.toExponential(1) + ' (' + (Date.now() - t) + ' ms)'); }
{ const j = J.vol, t = Date.now(), out = Q.richardsonLucy(f64('in_vol.f64'), j.shape, Q.gaussPSF(j.sxy, j.sz), j.iter), ref = f64('rl_vol.f64'); let mx = 0; for (let i = 0; i < out.length; i++) mx = Math.max(mx, Math.abs(out[i] - ref[i]));
  rep(mx < 1e-6, 'Richardson-Lucy 3D pile réelle ' + j.shape.join('x') + ' : écart max avec scikit-image ' + mx.toExponential(1) + ' (' + (Date.now() - t) + ' ms)'); }
{ const bl = f64('blur_coins.f64'), tr = f64('truth_coins.f64'), err = o => { let e = 0; for (let i = 0; i < o.length; i++) e += (o[i] - tr[i]) ** 2; return Math.sqrt(e / o.length); }, psf = Q.gaussPSF(2), t = Date.now(), out = Q.deconvolve(bl, [384, 303], psf, 30), ms = Date.now() - t, e = err(out);
  const fft = Q.richardsonLucy(bl, [384, 303], Object.assign({}, psf, { forceFFT: true }), 5), sp = Q.richardsonLucy(bl, [384, 303], psf, 5); let mx = 0; for (let i = 0; i < fft.length; i++) mx = Math.max(mx, Math.abs(fft[i] - sp[i]));
  rep(mx < 1e-9, 'convolution séparable et FFT : même résultat (écart max ' + mx.toExponential(1) + ')');
  /* flou simulé sans artefact de bord : image réelle prolongée par réflexion, floutée, recadrée, bruitée */
  const w = 384, h = 303, pad = 16, W = w + 2 * pad, H = h + 2 * pad, big = new Float64Array(W * H), rf = (i, n) => { const p = 2 * (n - 1); i = ((i % p) + p) % p; return i < n ? i : p - i; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) big[y * W + x] = tr[rf(y - pad, h) * w + rf(x - pad, w)];
  const bb = Q.convolve(big, [W, H], Object.assign({}, psf, { forceFFT: true })), blur = new Float64Array(w * h); let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) blur[y * w + x] = Math.min(1, Math.max(0, bb[(y + pad) * W + x + pad] + (rnd() + rnd() + rnd() - 1.5) * 0.01));
  const e0 = err(blur), e1 = err(Q.deconvolve(blur, [w, h], psf, 30));
  rep(e1 < e0 * 0.9, 'restauration d\'une image réelle floutée (sigma 2) et bruitée, 30 itérations, ' + ms + ' ms : erreur quadratique ' + e0.toFixed(4) + ' avant, ' + e1.toFixed(4) + ' après (' + Math.round((1 - e1 / e0) * 100) + ' % de mieux)'); }
{ const j = J.frap, b = fs.readFileSync(path.join(R, 'frap.u16')), n = j.W * j.H, frames = []; for (let t = 0; t < j.T; t++) { const f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = b.readUInt16LE((t * n + i) * 2); frames.push(f); }
  const times = frames.map((_, i) => i * j.dt), spot = new Uint8Array(fs.readFileSync(path.join(R, 'frap_spot.u8'))), cell = new Uint8Array(fs.readFileSync(path.join(R, 'frap_cell.u8'))), bg = cell.map(v => v ? 0 : 1);
  const a = Q.frap(frames, j.W, j.H, times, { tb: j.tb, roi: spot, cell: cell, bg: bg }); let mx = 0; a.norm.forEach((v, i) => mx = Math.max(mx, Math.abs(v - j.norm[i])));
  rep(mx < 1e-9, 'FRAP, courbe doublement normalisée : écart max avec NumPy ' + mx.toExponential(1));
  rep(Math.abs(a.i0 - j.fit[0]) < 1e-5 && Math.abs(a.a - j.fit[1]) < 1e-5 && Math.abs(a.k - j.fit[2]) < 1e-5, 'FRAP, ajustement exponentiel : i0 ' + a.i0.toFixed(5) + ' a ' + a.a.toFixed(5) + ' k ' + a.k.toFixed(5) + ' | SciPy ' + j.fit.map(v => v.toFixed(5)).join(' '));
  const d = Q.frap(frames, j.W, j.H, times); let inter = 0, uni = 0; for (let i = 0; i < n; i++) { if (d.rois.roi[i] && spot[i]) inter++; if (d.rois.roi[i] || spot[i]) uni++; }
  rep(d.tb === j.tb && inter / uni > 0.8, 'FRAP, détection automatique : image de blanchiment ' + d.tb + ' (attendu ' + j.tb + '), recouvrement de la zone ' + (inter / uni).toFixed(2));
  rep(Math.abs(d.mobile - j.mob_true) < 0.05 && Math.abs(d.thalf - Math.LN2 / j.k_true) / (Math.LN2 / j.k_true) < 0.1, 'FRAP, valeurs retrouvées sans aide : fraction mobile ' + d.mobile.toFixed(3) + ' (vraie ' + j.mob_true + '), t1/2 ' + d.thalf.toFixed(3) + ' s (vrai ' + (Math.LN2 / j.k_true).toFixed(3) + ' s), R2 ' + d.r2.toFixed(4)); }
console.log(fail ? fail + ' ÉCHEC(S)' : 'Tous les tests passent'); process.exit(fail ? 1 : 0);
