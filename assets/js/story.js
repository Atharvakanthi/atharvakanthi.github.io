/* Experience, education and skills: entries reveal as they scroll into view and the timeline line fills with scroll position. */
(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var tls = [].slice.call(document.querySelectorAll('[data-tl]'));
  var skl = document.querySelector('[data-skl]');
  if (reduce || !('IntersectionObserver' in window)) {
    tls.forEach(function (t) { t.style.setProperty('--p', 1); [].forEach.call(t.querySelectorAll('.tl2-i'), function (i) { i.classList.add('in'); }); });
    if (skl) skl.classList.add('in'); return;
  }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
  tls.forEach(function (t) { [].forEach.call(t.querySelectorAll('.tl2-i'), function (i) { io.observe(i); }); });
  if (skl) {
    var ci = 0; [].forEach.call(skl.querySelectorAll('.chips span'), function (c) { c.style.transitionDelay = (ci++ * 22) + 'ms'; });
    io.observe(skl);
  }
  function fill() {
    var vh = innerHeight;
    tls.forEach(function (t) {
      var r = t.getBoundingClientRect();
      var p = (vh * 0.6 - r.top) / Math.max(r.height, 1);
      t.style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(3));
    });
  }
  var tick = false;
  addEventListener('scroll', function () { if (!tick) { tick = true; requestAnimationFrame(function () { tick = false; fill(); }); } }, { passive: true });
  addEventListener('resize', fill); fill();
})();
