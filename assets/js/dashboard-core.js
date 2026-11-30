/* Dashboard scaffold v2 — shared engine for every dashboard page.
   - Filter state lives in the URL hash, so any view can be shared as a link.
   - One sticky bar holds the universal filters; on phones they open as a bottom sheet.
   - Charts size from their container width (ResizeObserver), so they keep their
     proportions from phone to ultrawide and reflow on collapse/expand.
   Page-specific data and chart options stay in each page. */
window.DB = (function () {
  'use strict';
  const root = document.documentElement;

  /* ---------- Theme ---------- */
  const isDark = () => root.getAttribute('data-theme') !== 'light';
  function colors() {
    const cs = getComputedStyle(root);
    const g = n => cs.getPropertyValue(n).trim();
    return {
      text: g('--text-primary'), sub: g('--text-secondary'), tert: g('--text-tertiary'),
      border: g('--border'), card: g('--bg-card'), raised: g('--bg-raised'), bg: g('--bg'),
      accent: g('--accent'), muted: g('--muted-series'), hatch: g('--hatch'),
      s: [g('--s1'), g('--s2'), g('--s3'), g('--s4'), g('--s5')],
      seq: [g('--seq-0'), g('--seq-1'), g('--seq-2'), g('--seq-3'), g('--seq-4')],
      pos: g('--positive'), neg: g('--negative')
    };
  }
  const themeListeners = [];
  function onTheme(fn) { themeListeners.push(fn); }
  function initTheme() {
    const btn = document.getElementById('themeToggle');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const t = isDark() ? 'light' : 'dark';
      root.setAttribute('data-theme', t);
      try { localStorage.setItem('theme', t); } catch (e) {}
      themeListeners.forEach(fn => fn(t));
    });
  }

  /* ---------- State (URL hash) ---------- */
  function createState(defaults) {
    const listeners = [];
    const s = Object.assign({}, defaults);
    try {
      const p = new URLSearchParams(location.hash.slice(1));
      Object.keys(defaults).forEach(k => { if (p.has(k)) s[k] = p.get(k); });
    } catch (e) {}
    function write() {
      const p = new URLSearchParams();
      Object.keys(defaults).forEach(k => { if (s[k] !== defaults[k] && s[k] !== '' && s[k] != null) p.set(k, s[k]); });
      const h = p.toString();
      history.replaceState(null, '', h ? '#' + h : location.pathname + location.search);
    }
    return {
      get: k => s[k],
      all: () => Object.assign({}, s),
      defaults: () => Object.assign({}, defaults),
      set(patch) { Object.assign(s, patch); write(); listeners.forEach(fn => fn(s)); },
      reset() { Object.assign(s, defaults); write(); listeners.forEach(fn => fn(s)); },
      on(fn) { listeners.push(fn); },
      activeCount: () => Object.keys(defaults).filter(k => s[k] !== defaults[k] && s[k] !== '').length
    };
  }

  /* ---------- Sticky bar + filters ---------- */
  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    if (attrs) Object.entries(attrs).forEach(([k, v]) => { if (v === false || v == null) return; e.setAttribute(k, v === true ? '' : v); });
    if (text != null) e.textContent = text;
    return e;
  }

  function initBar(opts) {
    const state = opts.state, filters = opts.filters;
    const box = document.getElementById('dbarFilters');
    const chips = document.getElementById('chips');
    const bar = document.querySelector('.dbar');
    const scrim = document.querySelector('.scrim');
    const fbtn = document.getElementById('filtersBtn');

    // Sheet header (mobile only, hidden on desktop by CSS)
    const sheetHead = el('div', { class: 'sheet-close' });
    sheetHead.appendChild(el('span', null, 'Filters'));
    const done = el('button', { class: 'ibtn', type: 'button' }, 'Done');
    sheetHead.appendChild(done);
    box.appendChild(sheetHead);

    const controls = {};
    filters.forEach(f => {
      const g = el('div', { class: 'f-group' });
      g.appendChild(el('span', { class: 'f-label', id: 'lbl-' + f.key }, f.label));
      if (f.type === 'seg') {
        const seg = el('div', { class: 'seg', role: 'group', 'aria-labelledby': 'lbl-' + f.key });
        f.options.forEach(o => {
          const b = el('button', { type: 'button', 'data-v': o.v }, o.l);
          b.addEventListener('click', () => state.set({ [f.key]: o.v }));
          seg.appendChild(b);
        });
        g.appendChild(seg); controls[f.key] = { f, node: seg };
      } else if (f.type === 'select') {
        const sel = el('select', { class: 'f-select', 'aria-labelledby': 'lbl-' + f.key });
        f.options.forEach(o => sel.appendChild(el('option', { value: o.v }, o.l)));
        sel.addEventListener('change', () => state.set({ [f.key]: sel.value }));
        g.appendChild(sel); controls[f.key] = { f, node: sel };
      } else if (f.type === 'search') {
        const listId = 'dl-' + f.key;
        const inp = el('input', { class: 'f-search', type: 'search', placeholder: f.placeholder || 'Search', list: listId, 'aria-labelledby': 'lbl-' + f.key });
        const dl = el('datalist', { id: listId });
        (f.list || []).forEach(n => dl.appendChild(el('option', { value: n })));
        const commit = () => {
          const v = inp.value.trim();
          if (!v) { state.set({ [f.key]: '' }); return; }
          const hit = (f.list || []).find(n => n.toLowerCase() === v.toLowerCase());
          if (hit) state.set({ [f.key]: hit });
        };
        inp.addEventListener('change', commit);
        inp.addEventListener('search', commit);
        g.appendChild(inp); g.appendChild(dl); controls[f.key] = { f, node: inp };
      }
      box.appendChild(g);
    });

    function sync() {
      const s = state.all();
      Object.values(controls).forEach(({ f, node }) => {
        const v = s[f.key];
        if (f.type === 'seg') {
          node.querySelectorAll('button').forEach(b => {
            b.setAttribute('aria-pressed', b.dataset.v === v ? 'true' : 'false');
            const opt = f.options.find(o => o.v === b.dataset.v);
            b.disabled = !!(f.isDisabled && f.isDisabled(opt.v, s));
          });
        } else if (f.type === 'select') { node.value = v; }
        else if (f.type === 'search') { if (document.activeElement !== node) node.value = v || ''; }
      });
      // chips
      chips.textContent = '';
      const d = state.defaults();
      filters.forEach(f => {
        const v = s[f.key];
        if (v === d[f.key] || v === '') return;
        const lab = f.options ? (f.options.find(o => o.v === v) || {}).l : v;
        chips.appendChild(el('span', { class: 'chip' }, (f.chip || f.label) + ': ' + lab));
      });
      if (!chips.children.length) chips.appendChild(el('span', { class: 'kpi-sub' }, 'All data'));
      if (fbtn) fbtn.querySelector('.n').textContent = state.activeCount() ? ' (' + state.activeCount() + ')' : '';
    }
    state.on(sync); sync();

    // sheet open/close (mobile)
    const setSheet = open => { box.classList.toggle('open', open); if (scrim) scrim.classList.toggle('open', open); };
    if (fbtn) fbtn.addEventListener('click', () => setSheet(true));
    done.addEventListener('click', () => setSheet(false));
    if (scrim) scrim.addEventListener('click', () => setSheet(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') setSheet(false); });

    // share + reset
    const share = document.getElementById('shareBtn');
    if (share) share.addEventListener('click', () => {
      const url = location.href;
      const ok = () => toast('Link to this view copied');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, () => fallbackCopy(url));
      else fallbackCopy(url);
    });
    const reset = document.getElementById('resetBtn');
    if (reset) reset.addEventListener('click', () => { state.reset(); toast('Filters reset'); });

    // stuck state: compact title appears once the page header scrolls away
    const head = document.querySelector('.page-head');
    if (head && 'IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => bar.classList.toggle('stuck', !e.isIntersecting), { threshold: 0 }).observe(head);
    }
    return { sync };
  }
  function fallbackCopy(text) {
    const t = el('textarea'); t.value = text; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); toast('Link to this view copied'); } catch (e) { toast('Copy the address bar to share this view'); }
    t.remove();
  }
  let toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) { toastEl = el('div', { class: 'toast', role: 'status' }); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1800);
  }

  /* ---------- Section tabs (scroll-spy) ---------- */
  function initTabs() {
    const links = Array.from(document.querySelectorAll('.tabs a'));
    if (!links.length || !('IntersectionObserver' in window)) return;
    const map = new Map(links.map(a => [a.getAttribute('href').slice(1), a]));
    const io = new IntersectionObserver(es => {
      es.forEach(e => {
        if (!e.isIntersecting) return;
        links.forEach(a => a.classList.remove('on'));
        const a = map.get(e.target.id);
        if (a) {
          a.classList.add('on');
          // move only the tab strip sideways; scrollIntoView would also scroll the page and fight the user's scrolling
          const box = a.parentElement && a.closest('.tabs');
          if (box && box.scrollWidth > box.clientWidth) {
            const left = a.offsetLeft - (box.clientWidth - a.offsetWidth) / 2;
            box.scrollTo ? box.scrollTo({ left: left, behavior: 'auto' }) : (box.scrollLeft = left);
          }
        }
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    map.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  }

  /* ---------- Collapsible cards ---------- */
  function initCollapsibles() {
    document.querySelectorAll('.collapse-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const card = btn.closest('.card');
        const c = card.classList.toggle('collapsed');
        btn.setAttribute('aria-expanded', c ? 'false' : 'true');
      });
    });
  }

  /* ---------- Charts: width-driven height ---------- */
  const charts = [];
  function chart(id, o) {
    o = Object.assign({ ratio: 0.55, min: 230, max: 440 }, o || {});
    const node = document.getElementById(id);
    const inst = echarts.init(node, null, { renderer: 'svg' });
    // ECharts calls preventDefault on every wheel event over a chart, which freezes page scrolling under the cursor.
    // Let plain wheel and touchpad scrolling reach the page; Ctrl+wheel still goes to the chart.
    node.addEventListener('wheel', e => { if (!e.ctrlKey) e.stopPropagation(); }, { capture: true, passive: true });
    let lastW = 0;
    const fit = () => {
      const w = node.clientWidth;
      if (!w || w === lastW) return;
      lastW = w;
      node.style.height = Math.round(Math.max(o.min, Math.min(o.max, w * o.ratio))) + 'px';
      inst.resize();
    };
    if ('ResizeObserver' in window) new ResizeObserver(fit).observe(node.parentElement);
    addEventListener('resize', fit);
    fit();
    charts.push(inst);
    return inst;
  }
  function setEmpty(id, empty, msg) {
    const card = document.getElementById(id).closest('.card');
    card.classList.toggle('is-empty', !!empty);
    let m = card.querySelector('.empty-msg');
    if (!m) { m = el('div', { class: 'empty-msg' }); document.getElementById(id).after(m); }
    if (msg) m.textContent = msg;
    return !!empty;
  }

  /* ECharts building blocks — recessive axes, values lead in tooltips */
  function base(c, extra) {
    return Object.assign({
      backgroundColor: 'transparent', animationDuration: 300, animationDurationUpdate: 250,
      textStyle: { color: c.sub, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5 },
      grid: { left: 8, right: 16, top: 30, bottom: 8, containLabel: true },
      tooltip: tip(c)
    }, extra || {});
  }
  function tip(c, fmt, trigger) {
    return {
      trigger: trigger || 'axis', confine: true,
      backgroundColor: c.card, borderColor: c.border, borderWidth: 1, padding: [8, 10],
      textStyle: { color: c.text, fontSize: 12 },
      axisPointer: { type: 'line', lineStyle: { color: c.tert, width: 1 } },
      formatter: fmt ? fmt : params => {
        const ps = Array.isArray(params) ? params : [params];
        const head = ps[0].axisValueLabel || ps[0].name || '';
        return '<div style="color:' + c.sub + ';margin-bottom:4px">' + esc(head) + '</div>' + ps.map(p => {
          const v = Array.isArray(p.value) ? p.value[p.encode && p.encode.y ? p.encode.y[0] : 1] : p.value;
          return '<div style="display:flex;align-items:center;gap:8px"><span style="display:inline-block;width:12px;height:2px;background:' + p.color + '"></span><b>' + (v == null ? '—' : fmtNum(v)) + '</b><span style="color:' + c.sub + '">' + esc(p.seriesName || '') + '</span></div>';
        }).join('');
      }
    };
  }
  const catAxis = (c, data, extra) => Object.assign({
    type: 'category', data, axisLine: { lineStyle: { color: c.border } }, axisTick: { show: false },
    axisLabel: { color: c.tert, hideOverlap: true }
  }, extra || {});
  const valAxis = (c, fmt, extra) => Object.assign({
    type: 'value', axisLabel: { color: c.tert, formatter: fmt || (v => fmtCompact(v)) },
    splitLine: { lineStyle: { color: c.border } }, axisLine: { show: false }
  }, extra || {});
  const legend = (c, extra) => Object.assign({ top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: c.sub, fontSize: 12 } }, extra || {});
  const zoom = c => [
    { type: 'inside', zoomOnMouseWheel: 'ctrl', moveOnMouseWheel: false, moveOnMouseMove: true },
    { type: 'slider', height: 16, bottom: 4, borderColor: c.border, fillerColor: c.raised, backgroundColor: 'transparent',
      dataBackground: { lineStyle: { color: c.border }, areaStyle: { color: c.border, opacity: .4 } },
      selectedDataBackground: { lineStyle: { color: c.s[0] }, areaStyle: { color: c.s[0], opacity: .2 } },
      handleStyle: { color: c.card, borderColor: c.tert }, moveHandleSize: 0, textStyle: { color: c.tert, fontSize: 10 } }
  ];
  function hatch(c) {
    // Diagonal fill used for partial periods
    return { image: (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 6;
      const x = cv.getContext('2d'); x.strokeStyle = c.tert; x.lineWidth = 1.2;
      x.beginPath(); x.moveTo(0, 6); x.lineTo(6, 0); x.stroke(); return cv;
    })(), repeat: 'repeat' };
  }

  /* ---------- KPI sparkline (inline SVG, no chart instance) ---------- */
  function sparkline(vals) {
    const v = vals.filter(x => x != null);
    if (v.length < 2) return '';
    const w = 96, h = 26, p = 3;
    const mn = Math.min(...v), mx = Math.max(...v), r = mx - mn || 1;
    const pts = v.map((y, i) => [p + i * (w - 2 * p) / (v.length - 1), h - p - (y - mn) / r * (h - 2 * p)]);
    const d = pts.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('');
    const last = pts[pts.length - 1];
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><path class="area" d="' + d + 'L' + last[0].toFixed(1) + ' ' + h + 'L' + p + ' ' + h + 'Z"/><path class="line" d="' + d + '"/><circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="2.2"/></svg>';
  }

  /* ---------- Sortable, searchable table with CSV export ---------- */
  function table(o) {
    // o: { tbody, thead, cols:[{key,label,num,fmt}], search, csvBtn, csvName, moreBtn, limit }
    let rows = [], sort = { key: o.defaultSort || o.cols[1].key, dir: -1 }, q = '', all = false;
    const thead = o.thead, tbody = o.tbody;
    thead.innerHTML = '';
    const tr = el('tr');
    o.cols.forEach(col => {
      const th = el('th', { class: col.num ? 'num' : null, scope: 'col', tabindex: 0 }, col.label);
      const go = () => { if (sort.key === col.key) sort.dir *= -1; else { sort.key = col.key; sort.dir = col.num ? -1 : 1; } draw(); };
      th.addEventListener('click', go);
      th.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      tr.appendChild(th);
    });
    thead.appendChild(tr);
    if (o.search) o.search.addEventListener('input', () => { q = o.search.value.trim().toLowerCase(); draw(); });
    if (o.moreBtn) o.moreBtn.addEventListener('click', () => { all = !all; draw(); });
    if (o.csvBtn) o.csvBtn.addEventListener('click', () => {
      const lines = [o.cols.map(c => '"' + c.label + '"').join(',')].concat(filtered().map(r => o.cols.map(c => {
        const v = r[c.key]; return typeof v === 'number' ? v : '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      }).join(',')));
      const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
      const a = el('a', { href: URL.createObjectURL(blob), download: o.csvName || 'data.csv' });
      document.body.appendChild(a); a.click(); a.remove();
    });
    const filtered = () => rows.filter(r => !q || o.cols.some(c => !c.num && String(r[c.key] || '').toLowerCase().includes(q)))
      .sort((a, b) => { const x = a[sort.key], y = b[sort.key]; return typeof x === 'string' ? sort.dir * x.localeCompare(y) : sort.dir * ((x == null ? -Infinity : x) - (y == null ? -Infinity : y)); });
    function draw() {
      thead.querySelectorAll('th').forEach((th, i) => th.setAttribute('aria-sort', o.cols[i].key === sort.key ? (sort.dir < 0 ? 'descending' : 'ascending') : 'none'));
      const f = filtered(), lim = o.limit || 50, show = all || q ? f : f.slice(0, lim);
      tbody.textContent = '';
      show.forEach(r => {
        const row = el('tr');
        o.cols.forEach(col => {
          const td = el('td', { class: col.num ? 'num' : (col.muted ? 'muted' : null) });
          td.textContent = col.fmt ? col.fmt(r[col.key], r) : (r[col.key] == null ? '—' : r[col.key]);
          if (col.badge && col.badge(r)) td.appendChild(el('span', { class: 'badge' }, col.badge(r)));
          row.appendChild(td);
        });
        tbody.appendChild(row);
      });
      if (o.moreBtn) { o.moreBtn.hidden = f.length <= lim || !!q; o.moreBtn.textContent = all ? 'Show top ' + lim : 'Show all ' + f.length + ' rows'; }
    }
    return { set(r) { rows = r || []; draw(); } };
  }

  /* ---------- Formatters ---------- */
  function fmtNum(n, d) {
    if (n == null || isNaN(n)) return '—';
    return Number(n).toLocaleString('en-US', { maximumFractionDigits: d == null ? (Math.abs(n) < 10 && n % 1 ? 2 : 0) : d });
  }
  function fmtCompact(n) {
    if (n == null || isNaN(n)) return '—';
    const a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(a >= 1e11 ? 0 : 1).replace(/\.0$/, '') + 'B';
    if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e8 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (a >= 1e3) return (n / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'K';
    return fmtNum(n);
  }
  const fmtPct = (n, d) => (n == null || isNaN(n)) ? '—' : (n > 0 ? '+' : '') + n.toFixed(d == null ? 1 : d) + '%';
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  function fatal(err) {
    const w = document.querySelector('.wrap');
    const box = el('div', { style: 'border:1px solid var(--negative);color:var(--text-primary);padding:14px 18px;border-radius:10px;margin:20px 0' });
    box.textContent = 'This dashboard could not start: ' + err.message;
    if (w) w.prepend(box);
    console.error(err);
  }

  return {
    isDark, colors, onTheme, initTheme, createState, initBar, initTabs, initCollapsibles, toast,
    chart, setEmpty, base, tip, catAxis, valAxis, legend, zoom, hatch, sparkline, table,
    fmtNum, fmtCompact, fmtPct, esc, el, fatal, charts
  };
})();
