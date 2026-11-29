const fs = require('fs');
const rd = f => fs.readFileSync(f, 'utf8');
const libs = '/* UTIF.js (MIT, Photopea) et pako (MIT/Zlib) : décodage TIFF intégré */\n' + rd('lib_pako.js') + '\n;\n' + rd('lib_utif.js') + '\n;\n/* lz-string (MIT) : liens de partage */\n' + rd('lib_lz.js') + '\n;\n/* fzstd (MIT, Arjun Barrett) : décodage zstd */\n' + rd('lib_fzstd.js');
const py = JSON.stringify(rd('pyengine.py')).replace(/</g, '\\u003c');
const out = rd('template.html').replace('/*LIBS*/', () => libs).replace('/*CORE*/', () => rd('core.js') + '\n' + rd('ijport.js') + '\n' + rd('ml.js') + '\n' + rd('sci.js') + '\n' + rd('script.js')).replace('/*PYSRC*/', () => py)
  .replace('/*I18N*/', () => rd('i18n.js')).replace('/*UI*/', () => rd('ui.js')).replace('/*ENGINE*/', () => rd('engine.js')).replace('/*IO*/', () => rd('codecs.js') + rd('io.js') + (fs.existsSync('formats.js') ? rd('formats.js') : '') + (fs.existsSync('wsi.js') ? rd('wsi.js') : '') + rd('formats2.js')).replace('/*PLUGINS*/', () => rd('plugins.js') + rd('dl.js')).replace('/*APP*/', () => rd('app.js').replace('/*EXT*/', () => rd('ext.js') + rd('ext2.js') + (fs.existsSync('ext3.js') ? rd('ext3.js') : '') + (fs.existsSync('ext4.js') ? rd('ext4.js') : '') + rd('ext5.js') + rd('ext6.js') + rd('ext7.js') + rd('ext8.js') + 'var REAL16="' + fs.readFileSync('real_demo16.b64','utf8') + '";var REAL3D="' + fs.readFileSync('real_demo3d.b64','utf8') + '";'));
/* garde-fou : deux fonctions de premier niveau du même nom dans l'application s'écraseraient en silence */
{ const names = {}; ['app.js', 'ext.js', 'ext2.js', 'ext3.js', 'ext4.js', 'ext5.js', 'ext6.js', 'ext7.js', 'ext8.js'].filter(f => fs.existsSync(f)).forEach(f => (rd(f).match(/^(?:async )?function [A-Za-z0-9_]+/gm) || []).forEach(m => { const n = m.replace(/^(async )?function /, ''); if (names[n] && names[n] !== f) { console.error('ERREUR : fonction « ' + n + ' » définie dans ' + names[n] + ' et ' + f); process.exit(1); } names[n] = f; })); }
if (process.env.LUMEN_ARTIFACT) fs.writeFileSync('lumen.html', out);
const sa = out.replace('<head>', '<head>\n<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#0b0f17">\n<script>window.LX_STANDALONE=1;</script>');
fs.writeFileSync('../index.html', sa);
console.log('lumen.html', (out.length / 1024).toFixed(1) + ' KB');
