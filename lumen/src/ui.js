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
    else if (k === 'style' || k === 'for' || k === 'href' || k === 'target' || k === 'rel') e.setAttribute(k, v);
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
X.toast = function (msg) { var t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2200); };

/* ---------- modale générique ---------- */
X.modal = function (o) {
  var m = $('#modal'), box = $('#mbox');
  box.className = 'box' + (o.wide ? ' wide' : '');
  $('#mTitle').textContent = o.title || '';
  var body = $('#mBody'); body.innerHTML = '';
  if (typeof o.body === 'string') body.innerHTML = o.body; else if (o.body) body.append(o.body);
  var act = $('#mAct'); act.innerHTML = '';
  var close = function () { m.style.display = 'none'; if (o.onClose) o.onClose(); };
  (o.actions || [{ label: 'Fermer' }]).forEach(function (a) {
    act.append(h('button', { class: a.primary ? 'pri' : '', onclick: function () { var keep = a.fn ? a.fn() : true; if (keep !== false) close(); } }, a.label));
  });
  m.style.display = 'flex';
  m.onclick = function (e) { if (e.target === m) close(); };
  return { close: close };
};
X.textModal = function (title, text, apply, label) {
  var ta = h('textarea', { spellcheck: false }); ta.value = text;
  X.modal({ title: title, body: ta, actions: apply ? [{ label: label || 'OK', primary: true, fn: function () { try { apply(ta.value); } catch (e) { X.toast(e.message); return false; } } }, { label: 'Annuler' }] : [{ label: 'Fermer' }] });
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
  function close() { if (dd) { dd.remove(); dd = null; } if (openBtn) openBtn.classList.remove('open'); openBtn = null; }
  function open(btn, def) {
    close(); openBtn = btn; btn.classList.add('open');
    dd = h('div', { class: 'dd' });
    def.items().forEach(function (it) {
      if (it.sep) { dd.append(h('div', { class: 'sep' })); return; }
      if (it.head) { dd.append(h('div', { class: 'hd' }, it.head)); return; }
      var dis = it.disabled && it.disabled();
      dd.append(h('div', { class: 'it' + (dis ? ' dis' : ''), onclick: function () { close(); if (it.fn) it.fn(); } },
        h('span', { class: 'ck' }, it.check && it.check() ? '✓' : ''), h('span', {}, it.label), h('span', { class: 'k' }, it.key || '')));
    });
    document.body.append(dd);
    var r = btn.getBoundingClientRect(); dd.style.left = Math.min(r.left, window.innerWidth - dd.offsetWidth - 8) + 'px'; dd.style.top = (r.bottom + 4) + 'px';
  }
  bar.innerHTML = '';
  defs.forEach(function (def) {
    var b = h('button', { onclick: function (e) { e.stopPropagation(); if (openBtn === b) close(); else open(b, def); }, onmouseenter: function () { if (openBtn && openBtn !== b) open(b, def); } }, def.label);
    bar.append(b);
  });
  document.addEventListener('click', close);
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.addEventListener('blur', close);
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
})();
