/* LUMEN ui : briques d'interface (menus, modales, visite guidée, missions, confettis, thème) */
(function () {
'use strict';
var X = window.LX = window.LX || {};
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
X.$ = $; X.$$ = $$;
X.h = function h(tag, attrs) {
  var e = document.createElement(tag), k, v, kids = Array.prototype.slice.call(arguments, 2);
  attrs = attrs || {};
  for (k in attrs) {
    v = attrs[k];
    if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style' || k === 'for' || k === 'href' || k === 'target' || k === 'rel' || k === 'list' || k === 'role' || k.indexOf('aria-') === 0 || k.indexOf('data-') === 0) e.setAttribute(k, v);
    else if (k in e) e[k] = v;
    else e.setAttribute(k, v);
  }
  kids.forEach(function f(c) { if (Array.isArray(c)) c.forEach(f); else if (c != null && c !== false) e.append(c.nodeType ? c : String(c)); });
  return e;
};
var h = X.h;
X.fmt = function (v, d) { return (typeof v === 'number' && isFinite(v)) ? v.toFixed(d) : '-'; };
X.store = {
  get: function (k, def) { try { var v = localStorage.getItem('lumen.' + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
  set: function (k, v) { try { localStorage.setItem('lumen.' + k, JSON.stringify(v)); } catch (e) { /* stockage indisponible : sans conséquence */ } }
};

/* ---------- toast ---------- */
var toastT;
X.toast = function (msg) { var t = $('#toast'); msg = String(msg); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, Math.max(2200, Math.min(9000, msg.length * 65))); };

/* ---------- modale générique ---------- */
var modalTok = 0;
X.modal = function (o) {
  var m = $('#modal'), box = $('#mbox');
  box.className = 'box' + (o.wide ? ' wide' : '');
  $('#mTitle').textContent = o.title || '';
  var body = $('#mBody'); body.innerHTML = '';
  if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.append(o.body);
  var act = $('#mAct'); act.innerHTML = '';
  var prevFocus = document.activeElement, tok = ++modalTok;
  var close = function () { if (tok !== modalTok) return; modalTok++; m.style.display = 'none'; m.onkeydown = null; if (o.onClose) o.onClose(); if (prevFocus && prevFocus.focus && document.contains(prevFocus)) { try { prevFocus.focus(); } catch (e) { /* élément disparu */ } } };
  (o.actions || [{ label: 'Fermer' }]).forEach(function (a) {
    act.append(h('button', { class: a.primary ? 'pri' : '', onclick: function () { var keep = a.fn ? a.fn() : true; if (keep !== false) close(); } }, a.label));
  });
  m.style.display = 'flex'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'mTitle');
  m.onclick = function (e) { if (e.target === m) close(); };
  /* clavier : Échap ferme, Tab reste dans la fenêtre */
  var foc = function () { return $$('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])', box).filter(function (e) { return !e.disabled && e.offsetParent !== null; }); };
  m.onkeydown = function (e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return; var f = foc(); if (!f.length) return; var i = f.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  };
  setTimeout(function () { if (tok !== modalTok || box.contains(document.activeElement)) return; var f = foc(), p = $('#mAct button.pri') || f[0]; if (p) p.focus(); }, 30);
  return { close: close };
};
X.textModal = function (title, text, apply, label) {
  var ta = h('textarea', { spellcheck: false }); ta.value = text;
  X.modal({ title: title, body: ta, actions: apply ? [{ label: label || 'OK', primary: true, fn: function () { try { apply(ta.value); } catch (e) { X.toast(X.friendly(e, 'texte')); return false; } } }, { label: 'Annuler' }] : [{ label: 'Fermer' }] });
  setTimeout(function () { ta.focus(); if (!apply) ta.select(); }, 40);
};
X.copy = function (text, title) {
  var done = function () { X.toast('Copié ✓'); };
  var fail = function () { X.textModal(title || 'Copier manuellement', text); };
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fail); else fail(); } catch (e) { fail(); }
};

/* ---------- confettis ---------- */
(function () {
  var cv = $('#confetti'), g = cv.getContext('2d'), parts = [], on = false, cols = ['#22d3ee', '#a78bfa', '#ff2bd6', '#fbbf24', '#34d399', '#ffffff'];
  function loop() {
    g.clearRect(0, 0, cv.width, cv.height);
    parts = parts.filter(function (p) { return p.life > 0 && p.y < cv.height + 20; });
    parts.forEach(function (p) {
      p.vy += 0.32; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life--;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.globalAlpha = Math.min(1, p.life / 30); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
    });
    if (parts.length) requestAnimationFrame(loop); else { on = false; g.clearRect(0, 0, cv.width, cv.height); }
  }
  X.confetti = function (x, y) {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    cv.width = window.innerWidth; cv.height = window.innerHeight;
    x = x == null ? cv.width / 2 : x; y = y == null ? cv.height / 3 : y;
    for (var i = 0; i < 90; i++) parts.push({ x: x, y: y, vx: (Math.random() - 0.5) * 11, vy: -Math.random() * 10 - 3, s: 6 + Math.random() * 7, c: cols[i % cols.length], r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, life: 80 + Math.random() * 40 });
    if (!on) { on = true; requestAnimationFrame(loop); }
  };
})();

/* ---------- compteur animé ---------- */
var lastCount = 0;
X.countTo = function (el, to, dec) {
  dec = dec || 0; var from = lastCount, t0 = performance.now(), dur = 500;
  lastCount = to;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = to.toFixed(dec); return; }
  (function step(t) { var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = (from + (to - from) * e).toFixed(dec); if (k < 1) requestAnimationFrame(step); })(t0);
};

/* ---------- thème ---------- */
X.setTheme = function (t) { document.documentElement.setAttribute('data-theme', t); X.store.set('theme', t); };
X.toggleTheme = function () { X.setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); if (X.onTheme) X.onTheme(); };

/* ---------- menus ---------- */
X.menus = function (defs) {
  var bar = $('#menubar'), openBtn = null, dd = null;
  function close(refocus) { var b = openBtn; if (dd) { dd.remove(); dd = null; } if (openBtn) { openBtn.classList.remove('open'); openBtn.setAttribute('aria-expanded', 'false'); } openBtn = null; if (refocus && b) b.focus(); }
  function items() { return dd ? $$('.it:not(.dis)', dd) : []; }
  function open(btn, def, focusFirst) {
    close(); openBtn = btn; btn.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
    dd = h('div', { class: 'dd', role: 'menu', 'aria-label': btn.textContent });
    def.items().forEach(function (it) {
      if (it.sep) { dd.append(h('div', { class: 'sep', role: 'separator' })); return; }
      if (it.head) { dd.append(h('div', { class: 'hd' }, it.head)); return; }
      var dis = it.disabled && it.disabled(), on = it.check ? !!it.check() : null, el = h('div', { class: 'it' + (dis ? ' dis' : ''), role: on === null ? 'menuitem' : 'menuitemcheckbox', tabindex: '-1', onclick: function () { close(); if (it.fn) it.fn(); } },
        h('span', { class: 'ck', 'aria-hidden': 'true' }, on ? '✓' : ''), h('span', {}, it.label), h('span', { class: 'k' }, it.key || ''));
      if (dis) el.setAttribute('aria-disabled', 'true'); if (on !== null) el.setAttribute('aria-checked', on ? 'true' : 'false'); dd.append(el);
    });
    dd.onkeydown = function (e) {
      var f = items(), i = f.indexOf(document.activeElement), bs = $$('button', bar), bi = bs.indexOf(btn), k = e.key;
      if (k === 'ArrowDown') { e.preventDefault(); if (f.length) f[(i + 1) % f.length].focus(); }
      else if (k === 'ArrowUp') { e.preventDefault(); if (f.length) f[(i - 1 + f.length) % f.length].focus(); }
      else if (k === 'Home') { e.preventDefault(); if (f.length) f[0].focus(); } else if (k === 'End') { e.preventDefault(); if (f.length) f[f.length - 1].focus(); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); if (i >= 0) f[i].click(); }
      else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (k === 'ArrowRight' || k === 'ArrowLeft') { e.preventDefault(); var nb = bs[(bi + (k === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length]; open(nb, nb.__def, true); }
      else if (k === 'Tab') close();
    };
    document.body.append(dd);
    var r = btn.getBoundingClientRect(), z = X.textScale || 1; dd.style.left = Math.max(4, Math.min(r.left, window.innerWidth - dd.offsetWidth * z - 8)) / z + 'px'; dd.style.top = (r.bottom + 4) / z + 'px';
    if (focusFirst) { var f0 = items(); if (f0.length) f0[0].focus(); }
  }
  bar.innerHTML = ''; bar.setAttribute('role', 'menubar');
  defs.forEach(function (def) {
    var b = h('button', { role: 'menuitem', 'aria-haspopup': 'true', 'aria-expanded': 'false', onclick: function (e) { e.stopPropagation(); if (openBtn === b) close(); else open(b, def, e.detail === 0); }, onmouseenter: function () { if (openBtn && openBtn !== b) open(b, def); },
      onkeydown: function (e) { var bs = $$('button', bar), bi = bs.indexOf(b); if (e.key === 'ArrowDown') { e.preventDefault(); open(b, def, true); } else if (e.key === 'ArrowRight') { e.preventDefault(); bs[(bi + 1) % bs.length].focus(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); bs[(bi - 1 + bs.length) % bs.length].focus(); } } }, def.label);
    b.__def = def; bar.append(b);
  });
  document.addEventListener('click', function () { close(); });
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.addEventListener('blur', function () { close(); });
};

/* ---------- visite guidée ---------- */
X.tour = (function () {
  var steps, i, onDone, root = $('#tour'), spot = $('#spot'), card = $('#tcard');
  function place() {
    var s = steps[i], el = s.sel ? $(s.sel) : null, vw = window.innerWidth, vh = window.innerHeight, cw = Math.min(350, vw * 0.94), pad = 8, r = null;
    if (el && el.offsetParent !== null) { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); r = el.getBoundingClientRect(); }
    if (!r || r.width === 0) {
      spot.style.cssText = 'left:' + (vw / 2) + 'px;top:' + (vh / 2) + 'px;width:0;height:0';
      card.style.left = (vw - cw) / 2 + 'px'; card.style.top = Math.max(20, vh / 2 - card.offsetHeight / 2) + 'px'; return;
    }
    spot.style.left = (r.left - pad) + 'px'; spot.style.top = (r.top - pad) + 'px'; spot.style.width = (r.width + pad * 2) + 'px'; spot.style.height = (r.height + pad * 2) + 'px';
    var ch = card.offsetHeight, x, y;
    if (r.right + cw + 24 < vw) { x = r.right + 18; y = r.top; }
    else if (r.left - cw - 24 > 0) { x = r.left - cw - 18; y = r.top; }
    else { x = Math.max(10, Math.min(vw - cw - 10, r.left)); y = r.bottom + 18; if (y + ch > vh - 10) y = Math.max(10, r.top - ch - 18); }
    card.style.left = Math.max(10, Math.min(vw - cw - 10, x)) + 'px'; card.style.top = Math.max(10, Math.min(vh - ch - 10, y)) + 'px';
  }
  function render() {
    var s = steps[i];
    if (s.before) s.before();
    card.innerHTML = '';
    card.append(
      h('div', { class: 'hd' }, h('div', { innerHTML: '<svg class="lumi"><use href="#lumi"/></svg>', style: 'width:40px;height:40px;flex:none' }), h('h5', {}, s.title)),
      h('p', {}, s.text),
      h('div', { class: 'row' }, h('div', { class: 'dots' }, steps.map(function (_, k) { return h('i', { class: k === i ? 'on' : '' }); })),
        h('button', { class: 'ghost sm', onclick: finish }, i === steps.length - 1 ? '' : 'Passer'),
        i > 0 ? h('button', { class: 'sm', onclick: function () { i--; render(); } }, '←') : null,
        h('button', { class: 'pri sm', onclick: function () { if (i === steps.length - 1) finish(true); else { i++; render(); } } }, i === steps.length - 1 ? 'Terminer 🎉' : 'Suivant →')));
    setTimeout(place, 60);
  }
  function finish(done) { root.style.display = 'none'; window.removeEventListener('resize', place); X.store.set('tourSeen', true); if (done === true && onDone) onDone(); }
  return { start: function (st, cb) { steps = st; i = 0; onDone = cb; root.style.display = 'block'; window.addEventListener('resize', place); render(); } };
})();

/* ---------- missions ---------- */
X.missions = (function () {
  var defs = [
    ['open', '🧫', 'Premier contact', 'Charger une image (ou la démo)'],
    ['count', '🔢', 'Compteur de cellules', 'Obtenir un comptage automatique'],
    ['split', '✂️', 'Séparateur', 'Séparer des objets collés avec le watershed'],
    ['calib', '🎯', 'Cartographe', 'Calibrer l\'échelle spatiale'],
    ['measure', '📏', 'Règle d\'or', 'Mesurer une distance sur l\'image'],
    ['methods', '📝', 'Plume rigoureuse', 'Copier le paragraphe Méthodes'],
    ['batch', '🏭', 'Industriel', 'Lancer un lot sur au moins 2 images'],
    ['manual', '⚖️', 'Juge de paix', 'Compter à la main et obtenir un F1'],
    ['robust', '🧐', 'Sceptique', 'Tester la robustesse du seuil'],
    ['blind', '🕶️', 'Double aveugle', 'Activer le mode aveugle'],
    ['python', '🐍', 'Pythoniste', 'Charger le moteur Python'],
    ['tour', '🎓', 'Diplômé de Lumi', 'Terminer la visite guidée']
  ];
  var levels = [[0, 'Stagiaire curieux 🧫'], [3, 'Doctorant·e 🔬'], [6, 'Post-doc 🧪'], [9, 'Chef·fe d\'équipe 🧬'], [12, 'Prix Nobel (en rêve) 🏆']];
  var done = X.store.get('missions', []);
  function level() { var l = levels[0]; levels.forEach(function (x) { if (done.length >= x[0]) l = x; }); return l; }
  function render() {
    var box = $('#missions'); if (!box) return; box.innerHTML = '';
    var l = level(), next = levels.filter(function (x) { return x[0] > done.length; })[0];
    box.append(h('div', { class: 'lvl' }, h('div', { class: 't' }, l[1]), h('div', { style: 'font-size:12px;opacity:.9' }, done.length + ' / ' + defs.length + ' missions' + (next ? ' · encore ' + (next[0] - done.length) + ' pour « ' + next[1] + ' »' : ' · bravo, tout est fait !')),
      h('div', { class: 'bar' }, h('i', { style: 'width:' + (done.length / defs.length * 100) + '%' }))));
    defs.forEach(function (d) { var ok = done.indexOf(d[0]) >= 0; box.append(h('div', { class: 'mis' + (ok ? ' done' : '') }, h('span', { class: 'em' }, d[1]), h('div', {}, h('b', {}, d[2]), h('span', { class: 'ds' }, d[3])), h('span', { class: 'sp' }), ok ? h('span', { style: 'color:var(--ok);font-weight:800' }, '✓') : null)); });
  }
  function award(id) {
    if (done.indexOf(id) >= 0) return; var d = defs.filter(function (x) { return x[0] === id; })[0]; if (!d) return;
    done.push(id); X.store.set('missions', done); render();
    X.toast(d[1] + ' Mission accomplie : ' + d[2]); X.confetti();
    var tb = $('#tabbtn-mis'); if (tb) { tb.textContent = '🏆 ' + done.length + '/' + defs.length; }
  }
  return { award: award, render: render, count: function () { return done.length; }, total: defs.length, isDone: function (id) { return done.indexOf(id) >= 0; } };
})();

/* ---------- langue : interface française d'origine, traduction anglaise appliquée au document ---------- */
(function () {
  var q = null; try { q = new URLSearchParams(location.search).get('lang'); } catch (e) { q = null; }
  X.lang = q === 'en' || q === 'fr' ? q : X.store.get('lang', 'fr');
  var D = window.LX_EN || {}, PAT = null, neg = new Set(), NUM = /\d+(?:[.,]\d+)?/g, miss = {};
  X.i18nMiss = miss;
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  /* motifs « {} » : du plus précis au plus général */
  function compile() { PAT = []; Object.keys(D).forEach(function (k) { if (k.indexOf('{}') < 0) return; var lit = k.replace(/\{\}/g, '').trim().length; if (lit < 3) return; PAT.push([new RegExp('^' + esc(k).replace(/\\\{\\\}/g, '([\\s\\S]*?)') + '$'), D[k], lit]); }); PAT.sort(function (a, b) { return b[2] - a[2]; }); }
  function fill(t, vals) { var i = 0; return t.replace(/\{(\d)\}|\{\}/g, function (m, d) { var v = d ? vals[+d - 1] : vals[i++]; if (v === undefined || v === '') return ''; var o = /[A-Za-zÀ-ÿ]{3}/.test(v) ? en(v.trim()) : null; return o === null ? v : v.replace(v.trim(), o); }); }
  function en(core) {
    if (D.hasOwnProperty(core) && core.indexOf('{}') < 0) return D[core];
    var key = core.replace(NUM, '#'); if (neg.has(key)) return null;
    if (!PAT) compile();
    for (var i = 0; i < PAT.length; i++) { var m = PAT[i][0].exec(core); if (m) return fill(PAT[i][1], m.slice(1)); }
    if (neg.size < 6000) neg.add(key); return null;
  }
  function trEN(s) {
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m[2]; if (!core || !/[A-Za-zÀ-ÿ]/.test(core)) return s;
    var o = en(core); if (o === null) { if (X.i18nDebug && /[a-zà-ÿ]{3}/.test(core)) miss[core] = 1; return s; } return m[1] + o + m[3];
  }
  X.tr = function (s) { return X.lang === 'en' && typeof s === 'string' ? trEN(s) : s; };
  var ATTR = ['title', 'placeholder', 'aria-label'], obs = null;
  function skip(el) { return !el || !el.closest || !!el.closest('[data-notr],textarea,script,style,code,pre'); }
  function trText(n) { var v = n.nodeValue; if (!v || n.__en === v || skip(n.parentNode)) return; var t = trEN(v); if (t !== v) { n.__fr = v; n.__en = t; n.nodeValue = t; } }
  function trAttr(el) { if (!el.getAttribute || !el.closest || el.closest('[data-notr],script,style')) return; ATTR.forEach(function (a) { var v = el.getAttribute(a); if (!v) return; el.__tr = el.__tr || {}; if (el.__tr[a] && el.__tr[a][1] === v) return; var t = trEN(v); if (t !== v) { el.__tr[a] = [v, t]; el.setAttribute(a, t); } }); }
  function walk(root, fn, fa) { if (root.nodeType === 3) { fn(root); return; } if (root.nodeType !== 1) return; fa(root); var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT), n; while ((n = w.nextNode())) { if (n.nodeType === 3) fn(n); else fa(n); } }
  function toEN() { walk(document.body, trText, trAttr); if (!obs) obs = new MutationObserver(function (L) { L.forEach(function (r) { if (r.type === 'characterData') trText(r.target); else if (r.type === 'attributes') trAttr(r.target); else r.addedNodes.forEach(function (n) { walk(n, trText, trAttr); }); }); });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR }); }
  function toFR() { if (obs) obs.disconnect(); walk(document.body, function (n) { if (n.__en !== undefined && n.nodeValue === n.__en) n.nodeValue = n.__fr; n.__en = undefined; }, function (el) { if (el.__tr) { ATTR.forEach(function (a) { if (el.__tr[a] && el.getAttribute(a) === el.__tr[a][1]) el.setAttribute(a, el.__tr[a][0]); }); el.__tr = null; } }); }
  X.setLang = function (l, quiet) {
    X.lang = l === 'en' ? 'en' : 'fr'; X.store.set('lang', X.lang); document.documentElement.lang = X.lang;
    document.title = X.lang === 'en' ? 'LUMEN · the image analysis lab in your browser' : 'LUMEN · le labo d\'analyse d\'images dans votre navigateur';
    if (X.lang === 'en') toEN(); else toFR();
    if (!quiet && X.onLang) X.onLang();
  };
})();

/* ---------- messages d'erreur : dire quoi faire, garder le détail technique à part ---------- */
X.friendly = function (e, ctx) {
  var raw = String(e && e.message !== undefined ? e.message : e), m = raw, T = X.tr;
  var R = [
    [/Invalid typed array length|Array buffer allocation failed|out of memory|Maximum call stack|invalid array length|allocation/i, 'Mémoire insuffisante pour cette opération. Fermez d\'autres onglets, réduisez l\'image, ou ouvrez-la comme lame entière (Fichier > Ouvrir une lame entière).'],
    [/Unexpected token|Unexpected end of JSON|is not valid JSON|JSON\.parse|in JSON at position|JSON de pipeline invalide/i, ctx === 'fichier' ? 'Ce fichier JSON est incomplet ou abîmé. LUMEN attend un pipeline (copié avec « Copier le pipeline (JSON) ») ou un fichier de TP.' : 'Ce texte n\'est pas un pipeline LUMEN valide. Collez le JSON complet, tel que copié avec « Copier le pipeline (JSON) ».'],
    [/Failed to fetch|NetworkError|Load failed|ERR_INTERNET|fetch failed/i, 'Téléchargement impossible. Vérifiez la connexion, l\'adresse, et que le serveur autorise l\'accès depuis une page web (CORS).'],
    [/QuotaExceeded|quota/i, 'L\'espace de stockage du navigateur est plein. Enregistrez le projet dans un fichier (Fichier > Enregistrer le projet), puis effacez la session enregistrée.'],
    [/The source image could not be decoded|InvalidStateError|EncodingError/i, 'Ce fichier n\'est pas une image lisible par le navigateur. Vérifiez qu\'il n\'est pas abîmé ; pour un fichier sans en-tête, utilisez Fichier > Importer un fichier brut.'],
    [/is not a function|is not defined|Cannot read prop|undefined is not|null is not/i, 'Une erreur interne est survenue. Votre travail est conservé : essayez Annuler (Ctrl+Z), ou rechargez la page et reprenez la session enregistrée.'],
    [/SecurityError|not allowed|denied|permission/i, 'Le navigateur a refusé cette action. Utilisez la copie manuelle ou le téléchargement proposé.']
  ];
  for (var i = 0; i < R.length; i++) if (R[i][0].test(raw)) { m = T(R[i][1]); X.lastError = raw; return m; }
  X.lastError = raw;
  /* message d'une bibliothèque (anglais technique) : il part dans le journal, l'utilisateur reçoit une consigne */
  if (!/[àâçéèêëîïôùûœ]|\b(le|la|les|des|une?|du|de|est|pas|pour|sur|dans|avec|non|aucune?)\b/i.test(raw)) return T('L\'opération n\'a pas abouti. Vérifiez le fichier ou les réglages de l\'étape, puis réessayez ; le détail technique est dans Aide > Journal technique.');
  m = T(raw); return m.charAt(0).toUpperCase() + m.slice(1);
};

/* ---------- taille du texte ---------- */
X.setTextScale = function (k) { k = Math.max(0.85, Math.min(1.6, +k || 1)); X.textScale = k; document.documentElement.style.setProperty('--z', String(k)); X.store.set('textScale', k); window.dispatchEvent(new Event('resize')); };
})();
