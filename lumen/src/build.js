// Assemble lumen/index.html (page autonome) à partir des sources. Usage : cd lumen/src && node build.js
const fs = require('fs');
const rd = f => fs.readFileSync(f, 'utf8');
const libs = '/* UTIF.js (MIT, Photopea) et pako (MIT/Zlib) : décodage TIFF intégré */\n' + rd('lib_pako.js') + '\n;\n' + rd('lib_utif.js') + '\n;\n/* lz-string (MIT) : liens de partage */\n' + rd('lib_lz.js');
const py = JSON.stringify(rd('pyengine.py')).replace(/</g, '\\u003c');
const out = rd('template.html').replace('/*LIBS*/', () => libs).replace('/*CORE*/', () => rd('core.js')).replace('/*PYSRC*/', () => py)
  .replace('/*UI*/', () => rd('ui.js')).replace('/*ENGINE*/', () => rd('engine.js')).replace('/*IO*/', () => rd('io.js')).replace('/*PLUGINS*/', () => rd('plugins.js'))
  .replace('/*APP*/', () => rd('app.js').replace('/*EXT*/', () => rd('ext.js') + rd('ext2.js')));
const standalone = out.replace('<head>', '<head>\n<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#0b0f17">\n<script>window.LX_STANDALONE=1;</script>');
fs.writeFileSync('../index.html', standalone);
console.log('lumen/index.html', (standalone.length / 1024).toFixed(1) + ' KB');
