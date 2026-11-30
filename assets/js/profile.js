/* Profile interactions: two-sided hero, rules accordion, work explorer, model bench.
   Every control is a real button with keyboard support; motion is short and skipped for reduced-motion users. */
(function () {
  'use strict';
  var A = window.anime;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function link(l, primary) { var a = el('a', 'btn' + (primary ? ' primary' : ''), l[0]); a.href = l[1]; if (/^https?:/.test(l[1])) { a.target = '_blank'; a.rel = 'noopener'; } return a; }
  function swap(node, kids) {
    node.textContent = '';
    kids.forEach(function (k) { if (k) node.appendChild(k); });
    if (A && !reduce) A.animate(node.children, { opacity: [0, 1], translateY: [6, 0], duration: 220, delay: A.stagger(30), ease: 'outCubic' });
  }
  function roving(list, sel, onGo) {
    list.addEventListener('keydown', function (e) {
      var items = Array.prototype.slice.call(list.querySelectorAll(sel)).filter(function (x) { return x.offsetParent !== null; });
      var i = items.indexOf(document.activeElement);
      if (i < 0) return;
      var nx = null;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') nx = items[(i + 1) % items.length];
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') nx = items[(i - 1 + items.length) % items.length];
      else if (e.key === 'Home') nx = items[0];
      else if (e.key === 'End') nx = items[items.length - 1];
      if (nx) { e.preventDefault(); nx.focus(); onGo(nx); }
    });
  }

  /* ---------- Hero: business side and technical side ---------- */
  var lanes = $('#lanes');
  if (lanes && window.LANES) {
    var detail = $('#lane-detail'), btns = [];
    var cols = { biz: $('.lane[data-lane="biz"]', lanes), data: $('.lane[data-lane="data"]', lanes) };
    window.LANES.forEach(function (s, i) {
      var b = el('button', 'step', s.title); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.dataset.i = i;
      cols[s.lane].appendChild(b); btns.push(b);
    });
    var showStep = function (i, focusless) {
      var s = window.LANES[i];
      btns.forEach(function (b, k) { b.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
      detail.dataset.lane = s.lane;
      var fact = el('div', 'fact'); fact.appendChild(el('b', null, s.fig)); fact.appendChild(el('span', null, s.figl));
      var cta = el('div', 'cta'); s.links.forEach(function (l, k) { cta.appendChild(link(l, k === 0)); });
      swap(detail, [el('h3', null, s.title), el('p', null, s.text), fact, cta]);
    };
    btns.forEach(function (b, i) { b.addEventListener('click', function () { showStep(i); }); });
    roving(lanes, '.step', function (b) { showStep(+b.dataset.i); });
    showStep(3);
  }

  /* ---------- How I work: accordion ---------- */
  var acc = $('#acc');
  if (acc && window.HOW) {
    window.HOW.forEach(function (h, i) {
      var item = el('div', 'acc-i');
      var hb = el('button', 'acc-h'); hb.type = 'button'; hb.id = 'acc-h' + i; hb.setAttribute('aria-expanded', 'false'); hb.setAttribute('aria-controls', 'acc-p' + i);
      hb.appendChild(el('span', 'acc-n', String(i + 1)));
      hb.appendChild(el('span', 'acc-t', h.t));
      hb.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>');
      var pn = el('div', 'acc-p'); pn.id = 'acc-p' + i; pn.setAttribute('role', 'region'); pn.setAttribute('aria-labelledby', hb.id);
      var inner = el('div', 'acc-in');
      inner.appendChild(el('p', null, h.b));
      var ex = el('p', 'acc-ex'); ex.appendChild(el('b', null, 'Where it shows up. ')); ex.appendChild(document.createTextNode(h.ex + ' ')); var a = el('a', null, h.l[0]); a.href = h.l[1]; ex.appendChild(a);
      inner.appendChild(ex); pn.appendChild(inner);
      item.appendChild(hb); item.appendChild(pn); acc.appendChild(item);
      hb.addEventListener('click', function () {
        var open = hb.getAttribute('aria-expanded') === 'true';
        Array.prototype.forEach.call(acc.querySelectorAll('.acc-h'), function (x) { x.setAttribute('aria-expanded', 'false'); x.parentNode.classList.remove('open'); });
        if (!open) { hb.setAttribute('aria-expanded', 'true'); item.classList.add('open'); }
      });
    });
    roving(acc, '.acc-h', function () {});
    acc.firstChild.classList.add('open'); acc.firstChild.querySelector('.acc-h').setAttribute('aria-expanded', 'true');
  }

  /* ---------- Work explorer ---------- */
  var wl = $('#wx-list'), wp = $('#wx-panel');
  if (wl && wp && window.WORK) {
    var KIND = { dash: 'Dashboard', report: 'Report', code: 'Model or code' };
    var rows = window.WORK.map(function (w) {
      var b = el('button', 'wx-row'); b.type = 'button'; b.setAttribute('role', 'option'); b.dataset.k = w.k; b.dataset.id = w.id;
      b.appendChild(el('span', 'wx-kind ' + w.k, KIND[w.k])); b.appendChild(el('span', 'wx-t', w.t));
      wl.appendChild(b); return b;
    });
    var cur = null;
    var pick = function (id, noAnim) {
      var w = window.WORK.filter(function (x) { return x.id === id; })[0]; if (!w) return;
      cur = id;
      rows.forEach(function (r) { var on = r.dataset.id === id; r.setAttribute('aria-selected', on ? 'true' : 'false'); r.classList.toggle('on', on); });
      var vis;
      if (w.img) { vis = el('div', 'wx-img'); var im = el('img'); im.src = 'assets/img/' + w.img; im.alt = ''; im.width = 900; im.height = 560; vis.appendChild(im); }
      else vis = el('div', 'wx-img wx-fig');
      var fg = el('div', 'wx-badge'); fg.appendChild(el('b', null, w.fig)); fg.appendChild(el('span', null, w.figl)); vis.appendChild(fg);
      var two = el('div', 'wx-two');
      var s1 = el('div', 'wx-side biz'); s1.appendChild(el('h4', null, 'Business side')); s1.appendChild(el('p', null, w.biz));
      var s2 = el('div', 'wx-side data'); s2.appendChild(el('h4', null, 'Technical side')); s2.appendChild(el('p', null, w.tech));
      two.appendChild(s1); two.appendChild(s2);
      var cta = el('div', 'cta'); w.links.forEach(function (l, i) { cta.appendChild(link(l, i === 0)); });
      var kids = [vis, el('h3', null, w.t), el('p', 'wx-blurb', w.blurb), two, w.stack ? el('div', 'wx-stack', w.stack) : null, cta];
      if (noAnim) { wp.textContent = ''; kids.forEach(function (k) { if (k) wp.appendChild(k); }); } else swap(wp, kids);
    };
    rows.forEach(function (r) { r.addEventListener('click', function () { pick(r.dataset.id); }); r.addEventListener('focus', function () { /* focus alone does not change selection */ }); });
    roving(wl, '.wx-row', function (r) { pick(r.dataset.id); });
    var applyF = function (f) {
      Array.prototype.forEach.call($('#wx-filter').children, function (b) { b.setAttribute('aria-pressed', b.dataset.f === f ? 'true' : 'false'); });
      var first = null;
      rows.forEach(function (r) { var on = f === 'all' || r.dataset.k === f; r.hidden = !on; if (on && !first) first = r; });
      var curRow = rows.filter(function (r) { return r.dataset.id === cur; })[0];
      if (!curRow || curRow.hidden) pick(first.dataset.id);
    };
    $('#wx-filter').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) applyF(b.dataset.f); });
    pick(window.WORK[0].id, true);
  }

  /* ---------- AI models: pick a job ---------- */
  var tabs = $('#mb-tabs'), mp = $('#mb-panel');
  if (tabs && mp && window.MODELS_AI) {
    var tb = window.MODELS_AI.map(function (m, i) {
      var b = el('button', 'mb-tab', m.job); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', 'false'); b.id = 'mb-t' + i;
      tabs.appendChild(b); return b;
    });
    var all = $('#mb-all'), seen = {}, names = [];
    window.MODELS_AI.forEach(function (m) { m.models.forEach(function (x) { if (!seen[x]) { seen[x] = 1; names.push(x); } }); });
    var allChips = names.map(function (n) { var c = el('span', 'chip', n); all.appendChild(c); return c; });
    var show = function (i) {
      var m = window.MODELS_AI[i];
      allChips.forEach(function (c) { c.classList.toggle('lit', m.models.indexOf(c.textContent) >= 0); });
      tb.forEach(function (b, k) { b.setAttribute('aria-selected', k === i ? 'true' : 'false'); b.tabIndex = k === i ? 0 : -1; });
      mp.setAttribute('aria-labelledby', 'mb-t' + i);
      var chips = el('div', 'mb-chips'); m.models.forEach(function (x) { chips.appendChild(el('span', 'chip', x)); });
      var kids = [el('h3', null, m.job), chips, el('p', null, m.text), m.note ? el('p', 'mb-note', m.note) : null];
      if (m.l) { var cta = el('div', 'cta'); cta.appendChild(link(m.l, false)); kids.push(cta); }
      swap(mp, kids);
    };
    tb.forEach(function (b, i) { b.addEventListener('click', function () { show(i); }); });
    roving(tabs, '.mb-tab', function (b) { show(tb.indexOf(b)); });
    show(0);
  }

  /* ---------- Agent case study: click through the stages ---------- */
  var sc = $('#agent');
  if (sc) {
    var lis = Array.prototype.slice.call(sc.querySelectorAll('.steps li')), figs = Array.prototype.slice.call(sc.querySelectorAll('.frame figure'));
    var setStage = function (i) {
      lis.forEach(function (e, k) { e.classList.toggle('on', k === i); e.classList.toggle('done', k < i); e.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
      figs.forEach(function (e, k) { e.classList.toggle('on', k === i); });
    };
    lis.forEach(function (li, i) {
      li.tabIndex = 0; li.setAttribute('role', 'button');
      li.addEventListener('click', function () { setStage(i); });
      li.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setStage(i); }
        else if (e.key === 'ArrowDown' && lis[i + 1]) { e.preventDefault(); lis[i + 1].focus(); setStage(i + 1); }
        else if (e.key === 'ArrowUp' && lis[i - 1]) { e.preventDefault(); lis[i - 1].focus(); setStage(i - 1); }
      });
    });
    setStage(0);
  }
})();
