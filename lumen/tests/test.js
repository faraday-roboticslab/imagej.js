const C = require('../src/core.js');
let fails = 0;
function ok(name, cond, info) { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  [' + info + ']' : '')); if (!cond) fails++; }

const W = 200, H = 120;
function disc(g, cx, cy, r, v) { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) g[y * W + x] = v; }

// 1. Otsu sur image bimodale
{
  const g = new Uint8ClampedArray(W * H).fill(40);
  disc(g, 100, 60, 30, 210);
  const t = C.otsu(C.hist(g));
  ok('Otsu entre les deux modes', t >= 40 && t < 210, t);
}

// 2. Aire / périmètre / circularité d'un disque r=20
{
  const mask = new Uint8Array(W * H); disc(mask, 100, 60, 20, 1);
  const g = new Uint8ClampedArray(W * H).fill(100);
  const r = C.analyze(mask, g, W, H, {});
  const p = r.rows[0], trueA = Math.PI * 400, trueP = 2 * Math.PI * 20;
  ok('1 particule', r.rows.length === 1);
  ok('aire à 2 %', Math.abs(p.area - trueA) / trueA < 0.02, p.area);
  ok('périmètre à 6 %', Math.abs(p.perim - trueP) / trueP < 0.06, p.perim.toFixed(1) + ' vs ' + trueP.toFixed(1));
  ok('circularité 0.85..1', p.circ > 0.85 && p.circ <= 1, p.circ.toFixed(3));
  ok('centroïde', Math.abs(p.x - 100.5) < 0.6 && Math.abs(p.y - 60.5) < 0.6, p.x + ',' + p.y);
  ok('diamètre éq ~40', Math.abs(p.ed - 40) < 1, p.ed.toFixed(2));
  ok('grand/petit axe ~40', Math.abs(p.major - 40) < 1.5 && Math.abs(p.minor - 40) < 1.5, p.major.toFixed(1) + '/' + p.minor.toFixed(1));
  ok('intensité moyenne', Math.abs(p.mean - 100) < 1e-9);
}

// 3. Ellipse : rapport d'aspect et angle
{
  const mask = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (((x - 100) / 40) ** 2 + ((y - 60) / 15) ** 2 <= 1) mask[y * W + x] = 1;
  const p = C.analyze(mask, new Uint8ClampedArray(W * H), W, H, {}).rows[0];
  ok('ellipse grand axe ~80', Math.abs(p.major - 80) < 2, p.major.toFixed(1));
  ok('ellipse petit axe ~30', Math.abs(p.minor - 30) < 2, p.minor.toFixed(1));
  ok('angle ~0', p.angle < 2 || p.angle > 178, p.angle.toFixed(1));
}

// 4. Watershed : 2 disques qui se chevauchent
{
  const mask = new Uint8Array(W * H);
  disc(mask, 60, 60, 15, 1); disc(mask, 80, 60, 15, 1); disc(mask, 150, 60, 15, 1);
  const n0 = C.analyze(mask, new Uint8ClampedArray(W * H), W, H, {}).rows.length;
  const ws = C.watershed(mask, W, H, 4, 1);
  const rows = C.analyze(ws.mask, new Uint8ClampedArray(W * H), W, H, {}).rows;
  ok('sans watershed : 2 objets', n0 === 2, n0);
  ok('avec watershed : 3 objets', rows.length === 3, rows.length);
  const areas = rows.map(r => Math.round(r.area)).join(',');
  ok('aires des deux moitiés proches', Math.abs(rows[0].area - rows[1].area) / rows[0].area < 0.15, areas);
  // fusion : deux disques presque confondus restent un seul objet
  const m2 = new Uint8Array(W * H); disc(m2, 60, 60, 15, 1); disc(m2, 67, 60, 15, 1);
  const r2 = C.analyze(C.watershed(m2, W, H, 4, 1).mask, new Uint8ClampedArray(W * H), W, H, {}).rows.length;
  ok('disques quasi confondus non coupés', r2 === 1, r2);
}

// 5. Remplissage de trous
{
  const mask = new Uint8Array(W * H); disc(mask, 100, 60, 25, 1); disc(mask, 100, 60, 10, 0);
  const f = C.fillHoles(mask, W, H); let s = 0; for (const v of f) s += v;
  ok('trou rempli', Math.abs(s - Math.PI * 625) / (Math.PI * 625) < 0.03, s);
}

// 6. Filtres de taille / bord
{
  const mask = new Uint8Array(W * H); disc(mask, 100, 60, 20, 1); disc(mask, 10, 60, 4, 1); disc(mask, 150, 5, 8, 1); disc(mask, 170, 90, 2, 1);
  const g = new Uint8ClampedArray(W * H);
  const all = C.analyze(mask, g, W, H, {}).rows.length;
  const f = C.analyze(mask, g, W, H, { minArea: 30, excludeEdges: true }).rows.length;
  ok('4 objets bruts', all === 4, all);
  ok('filtre aire + bords -> 2 (r=4 passe, r=2 et bord exclus)', f === 2, f);
}

// 7. Flou : conserve la moyenne, lisse un pic
{
  const g = new Uint8ClampedArray(W * H).fill(0); g[60 * W + 100] = 255;
  const b = C.blur(g, W, H, 2); let s = 0, mx = 0; for (const v of b) { s += v; if (v > mx) mx = v; }
  ok('flou conserve la somme', Math.abs(s - 255) < 0.5, s.toFixed(2));
  ok('flou étale le pic', mx < 40, mx.toFixed(1));
}

// 8. Aplatissement du fond : gradient d'illumination supprimé
{
  const g = new Uint8ClampedArray(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = 40 + x * 0.5;
  const f = C.flatten(g, W, H, 30); let mn = 255, mx = 0;
  for (let y = 30; y < 90; y++) for (let x = 60; x < 140; x++) { const v = f[y * W + x]; if (v < mn) mn = v; if (v > mx) mx = v; }
  ok('gradient aplati au centre', mx - mn < 6, (mx - mn));
}

// 9. Résumé
{
  const s = C.summary([{ area: 10 }, { area: 20 }, { area: 30 }], 10, 10);
  ok('résumé', s.count === 3 && s.mean === 20 && s.median === 20 && Math.abs(s.sd - 10) < 1e-9 && s.fraction === 60, JSON.stringify(s));
}

// 10. Méthodes de seuillage : image bimodale (fond 40, objets 210) -> seuil entre les modes
{
  const g = new Uint8ClampedArray(W * H).fill(40); disc(g, 100, 60, 30, 210);
  for (let i = 0; i < g.length; i++) g[i] = Math.max(0, Math.min(255, g[i] + ((i * 7919) % 11) - 5));
  const hh = C.hist(g);
  ['otsu', 'isodata', 'li', 'triangle'].forEach(m => { const T = C.autoThreshold(m, hh); const mask = C.threshold(g, T, 'bright'); let s = 0; for (const v of mask) s += v; ok('seuil ' + m + ' sépare les modes', T > 30 && T < 215 && Math.abs(s - Math.PI * 900) / (Math.PI * 900) < 0.05, 'T=' + T + ' aire=' + s); });
}
// 11. Seuillage adaptatif sur gradient d'éclairage
{
  const g = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = 30 + x * 0.6;
  disc(g, 60, 60, 12, 0); disc(g, 150, 60, 12, 0);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x - 60) ** 2 + (y - 60) ** 2 <= 144 || (x - 150) ** 2 + (y - 60) ** 2 <= 144) g[y * W + x] = 30 + x * 0.6 + 70;
  const m = C.adaptive(g, W, H, 15, 10, 'bright'); const n = C.analyze(m, g, W, H, { minArea: 30 }).rows.length;
  ok('adaptatif trouve les 2 objets malgré le gradient', n === 2, n);
}
// 12. Flottants : un 16 bits n'est pas écrasé en 8 bits
{
  const raw = new Uint16Array([0, 100, 30000, 65535]); const f = C.fromRaw(raw, 65535);
  ok('16 bits conservé en flottant', Math.abs(f[1] - 100 / 65535 * 255) < 1e-4 && Math.abs(f[3] - 255) < 1e-4, f[1].toFixed(4));
}
console.log(fails ? '\n' + fails + ' ECHEC(S)' : '\nTous les tests passent');
process.exit(fails ? 1 : 0);
