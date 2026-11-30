/* Homepage behaviour: agent scene, markets globe tour, library filters, smooth scroll.
   Motion is reserved for the globe tour and the agent scene; everything works
   without it (reduced motion, touch, no WebGL). */
(function () {
  'use strict';
  var A = window.anime;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /* ---------- Smooth scrolling (Lenis) driving GSAP ScrollTrigger ---------- */
  var lenis = null;
  if (window.gsap && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
  if (window.Lenis && window.gsap && fine && !reduce) {
    lenis = new Lenis({ lerp: 0.12, wheelMultiplier: 1, anchors: { offset: -72 } });
    if (window.ScrollTrigger) lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
  }
  function scrollToY(y) { if (lenis) lenis.scrollTo(y, { duration: 1 }); else window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' }); }

  /* ---------- Agent scene: scroll picks the stage ---------- */
  var sc = document.getElementById('agent');
  if (sc) {
    var lis = $$('.steps li', sc), figs = $$('.frame figure', sc), bar = $('.pbar i', sc), n = lis.length, last = -1;
    var setStage = function (i) {
      if (i === last) return; last = i;
      lis.forEach(function (e, k) { e.classList.toggle('on', k === i); e.classList.toggle('done', k < i); });
      figs.forEach(function (e, k) { e.classList.toggle('on', k === i); });
    };
    var tick = function () {
      var r = sc.getBoundingClientRect(), span = sc.offsetHeight - innerHeight + 64;
      var t = Math.min(1, Math.max(0, -(r.top - 64) / Math.max(1, span)));
      setStage(Math.min(n - 1, Math.floor(t * n * 0.999)));
      if (bar) bar.style.transform = 'scaleY(' + t + ')';
    };
    addEventListener('scroll', tick, { passive: true }); addEventListener('resize', tick); tick();
  }

  /* ---------- Markets: panel, chips, globe tour ---------- */
  var M = window.MARKETS || [];
  var panel = document.getElementById('apanel');
  var section = document.getElementById('markets');
  var chips = $$('.mchip');
  var label = document.getElementById('glabel');
  var globe = null, current = null;

  function renderPanel(m) {
    panel.textContent = '';
    panel.appendChild(el('div', 'kind ' + m.kind, m.kind === 'private' ? 'Client work, not public' : 'Open to read'));
    panel.appendChild(el('h3', null, m.name));
    panel.appendChild(el('div', 'sub', m.tag));
    if (m.finds.length) {
      var fds = el('div', 'fds');
      m.finds.forEach(function (f) { var d = el('div', 'fd'); d.appendChild(el('b', null, f[0])); d.appendChild(el('span', null, f[1])); fds.appendChild(d); });
      panel.appendChild(fds);
    }
    panel.appendChild(el('p', 'just', m.text));
    if (m.more) panel.appendChild(el('p', 'more', m.more));
    if (m.links.length) {
      var cta = el('div', 'cta');
      m.links.forEach(function (l, i) { var a = el('a', 'btn' + (i ? '' : ' primary'), l[0]); a.href = l[1]; cta.appendChild(a); });
      panel.appendChild(cta);
    }
    if (A && !reduce) A.animate(panel.children, { opacity: [0, 1], translateY: [8, 0], duration: 300, delay: A.stagger(40), ease: 'outCubic' });
  }
  function select(id, animate) {
    var m = M.filter(function (x) { return x.id === id; })[0];
    if (!m || id === current) return;
    current = id;
    chips.forEach(function (c) { var on = c.getAttribute('data-id') === id; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    renderPanel(m);
    if (globe) globe.focus(id, animate !== false);
    if (label) label.textContent = m.short || m.name;
  }
  function placeLabel() {
    if (!globe || !label || !current) return;
    var p = globe.labelPos(current);
    if (!p) return;
    label.style.transform = 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px)';
    label.style.opacity = p.facing ? 1 : 0;
  }
  function globeColors() {
    var cs = getComputedStyle(document.documentElement);
    var g = function (v) { return cs.getPropertyValue(v).trim(); };
    return { body: g('--surface'), land: g('--muted'), public: g('--teal'), private: g('--amber') };
  }

  // Tour mode: the section pins and scroll steps through markets (wide screens, motion allowed, WebGL).
  var tourMode = false;
  function stepY(i) {
    var top = section.getBoundingClientRect().top + scrollY;
    var span = section.offsetHeight - innerHeight;
    return top + span * ((i + 0.5) / M.length);
  }
  chips.forEach(function (c) {
    c.addEventListener('click', function () {
      var id = c.getAttribute('data-id');
      if (tourMode) { var i = M.map(function (m) { return m.id; }).indexOf(id); scrollToY(stepY(i)); }
      else select(id);
    });
  });
  select(M[0] && M[0].id, false);

  function startTour() {
    if (!window.ScrollTrigger || !globe) return;
    tourMode = innerWidth > 900 && !reduce;
    section.classList.toggle('is-tour', tourMode);
    if (!tourMode) return;
    ScrollTrigger.create({
      trigger: section, start: 'top top', end: 'bottom bottom',
      onUpdate: function (self) {
        var i = Math.min(M.length - 1, Math.floor(self.progress * M.length));
        select(M[i].id, true);
      }
    });
    ScrollTrigger.refresh();
  }

  function loadGlobe() {
    if (globe !== null || !section) return;
    globe = false;
    var s = document.createElement('script');
    s.src = 'assets/vendor/globe.min.js';
    s.onload = function () {
      var canvas = document.getElementById('globe');
      var g = window.PortfolioGlobe && window.PortfolioGlobe.create(canvas, {
        markers: M.map(function (m) { return { id: m.id, lat: m.lat, lng: m.lng, kind: m.kind }; }),
        colors: globeColors(),
        onDraw: placeLabel
      });
      if (!g) { section.classList.add('no-globe'); return; }
      globe = g;
      section.classList.add('has-globe');
      var keep = current; current = null; select(keep, false);
      if (window.SITE) SITE.onTheme(function () { setTimeout(function () { globe.setColors(globeColors()); }, 30); });
      startTour();
    };
    s.onerror = function () { section.classList.add('no-globe'); };
    document.body.appendChild(s);
  }
  if (section) {
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); loadGlobe(); } }, { rootMargin: '900px 0px' });
      io.observe(section);
    } else loadGlobe();
  }

  /* ---------- Library: type and market filters ---------- */
  var f = { k: 'all', m: 'all' };
  var cards = $$('.wk'), empty = $('.lib-empty');
  function applyLib() {
    var shown = 0;
    cards.forEach(function (c) {
      var on = (f.k === 'all' || c.getAttribute('data-k') === f.k) && (f.m === 'all' || c.getAttribute('data-m') === f.m);
      c.style.display = on ? '' : 'none';
      if (on) { shown++; if (A && !reduce) A.animate(c, { opacity: [0, 1], translateY: [6, 0], duration: 260, ease: 'outCubic' }); }
    });
    if (empty) empty.hidden = shown > 0;
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }
  function wire(sel, attr, key) {
    var bs = $$(sel);
    bs.forEach(function (b) {
      b.addEventListener('click', function () {
        f[key] = b.getAttribute(attr);
        bs.forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
        applyLib();
      });
    });
  }
  wire('.filt button', 'data-f', 'k');
  wire('.mfilt button', 'data-m', 'm');

  /* ---------- radar: hill markets ---------- */
  var HM = [
    { id: 'coorg', name: 'Coorg', v: [100, 100, 55, 20, 53], videos: '11,945', ch: '623', views: '327.2M', top: '80.2%', pos: '54.6%', re: '4.7%' },
    { id: 'chik', name: 'Chikmagalur', v: [67, 65, 61, 44, 51], videos: '7,948', ch: '648', views: '212.0M', top: '56.1%', pos: '60.8%', re: '4.5%' },
    { id: 'sak', name: 'Sakleshpur', v: [60, 8, 58, 26, 100], videos: '7,107', ch: '429', views: '27.2M', top: '73.9%', pos: '58.0%', re: '8.8%' }];
  var RD = {
    coorg: 'The largest market by every measure of scale, and the most top-heavy: one channel holds a fifth of all views, driven by a single dance clip. Real estate is a small share of content.',
    chik: 'Smaller than Coorg but the healthiest on attention: views are spread across more videos, and comments are the most positive of the three.',
    sak: 'The smallest audience but the most commercial: nearly one video in eleven is about land or property. View data covers about half the videos, so reach is a lower bound.' };
  function buildRadar() {
    if (!window.Radar || !$('#radar')) return;
    var pal = SITE.palette(), cols = [pal[1], pal[0], pal[2]];
    var S = HM.map(function (h, i) {
      return { id: h.id, name: h.name, color: cols[i], values: h.v, title: h.name, sub: 'Hill market, YouTube content analysis',
        kv: [[h.videos, 'Videos tracked'], [h.views, 'Views recorded'], [h.top, 'Views held by top 1% of videos'], [h.pos, 'Comments that are positive'], [h.re, 'Videos about real estate'], [h.ch, 'Channels']], read: RD[h.id] };
    });
    var intro = '<div class="eyebrow">Hill markets</div><h3>Pick a market</h3><div class="sub">Coorg, Chikmagalur and Sakleshpur</div><p class="read">Each shape is a market scored 0 to 100 on five lenses. A wide, even shape means scale, reach and sentiment all hold up. A spike means one lens carries the market.</p>';
    $('#radar').innerHTML = '';
    Radar({ el: $('#radar'), panel: $('#ov'), label: 'Hill markets radar chart', axes: ['Content scale', 'Audience reach', 'Positive sentiment', 'Attention spread', 'Real-estate intent'], series: S, kicker: 'Hill markets', intro: intro });
  }
  buildRadar();
  if (window.SITE) { var rt; SITE.onTheme(function () { clearTimeout(rt); rt = setTimeout(buildRadar, 60); }); }
})();
