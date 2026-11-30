/* Dubai sales dashboard: page logic on top of the shared DB scaffold. */
(function () {
  'use strict';
  try {
    if (typeof L === 'undefined') throw new Error('the map library did not load.');
    if (typeof echarts === 'undefined') throw new Error('the chart library did not load.');
    start();
  } catch (err) { DB.fatal(err); }

  function start() {
    const DATA = JSON.parse(document.getElementById('dashboard-data').textContent);
    const N = DB.fmtNum, C = DB.fmtCompact, P = DB.fmtPct;
    const TYPES = ['All', 'Unit', 'Building', 'Land'];
    const STATUSES = ['All', 'Off-Plan', 'Ready'];
    const MONTHS = DATA.monthly['All|All'].map(m => m.month);
    const mShort = m => new Date(m + '-01T00:00:00').toLocaleString('en-US', { month: 'short' });
    const mYr = m => new Date(m + '-01T00:00:00').toLocaleString('en-US', { month: 'short', year: 'numeric' });
    const mLong = m => new Date(m + '-01T00:00:00').toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const counts = DATA.monthly['All|All'].map(m => m.n).slice().sort((a, b) => a - b);
    const medCount = counts[Math.floor(counts.length / 2)];
    const PARTIAL = new Set(DATA.monthly['All|All'].filter(m => m.n < 0.4 * medCount).map(m => m.month));
    const EMPTY = 'No sales match these filters. Land is only sold ready, so try Ready or All.';
    const AREAS = Array.from(new Set(DATA.area_rollup['All|All'].map(r => r.area))).sort();

    const state = DB.createState({ type: 'All', status: 'All', from: MONTHS[0], to: MONTHS[MONTHS.length - 1], area: '', colour: 'median_ppsm', rank: 'n' });

    // Guard against hand-edited links
    (function validate() {
      const s = state.all(), fix = {};
      if (!TYPES.includes(s.type)) fix.type = 'All';
      if (!STATUSES.includes(s.status)) fix.status = 'All';
      if (!MONTHS.includes(s.from)) fix.from = MONTHS[0];
      if (!MONTHS.includes(s.to)) fix.to = MONTHS[MONTHS.length - 1];
      if (s.area && !AREAS.includes(s.area)) fix.area = '';
      if (Object.keys(fix).length) state.set(fix);
    })();

    DB.initTheme();
    DB.initCollapsibles();
    DB.initTabs();
    DB.initBar({
      state,
      filters: [
        { key: 'type', label: 'Property type', chip: 'Type', type: 'seg',
          options: TYPES.map(v => ({ v, l: v === 'All' ? 'All types' : v })),
          isDisabled: (v, s) => v === 'Land' && s.status === 'Off-Plan' },
        { key: 'status', label: 'Status', type: 'seg',
          options: [{ v: 'All', l: 'Any status' }, { v: 'Off-Plan', l: 'Off-plan' }, { v: 'Ready', l: 'Ready' }],
          isDisabled: (v, s) => v === 'Off-Plan' && s.type === 'Land' },
        { key: 'from', label: 'From', type: 'select', options: MONTHS.map(m => ({ v: m, l: 'From ' + mYr(m) })) },
        { key: 'to', label: 'To', type: 'select', options: MONTHS.map(m => ({ v: m, l: 'To ' + mYr(m) + (PARTIAL.has(m) ? ' (partial)' : '') })) },
        { key: 'area', label: 'Area', type: 'search', placeholder: 'Find an area', list: AREAS }
      ]
    });

    // In-card toggles share the same state (so they travel in the share link too)
    function segInto(id, key, opts) {
      const box = document.getElementById(id);
      opts.forEach(o => {
        const b = DB.el('button', { type: 'button', 'data-v': o.v }, o.l);
        b.addEventListener('click', () => state.set({ [key]: o.v }));
        box.appendChild(b);
      });
      const sync = () => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === state.get(key) ? 'true' : 'false'));
      state.on(sync); sync();
    }
    segInto('colorBy', 'colour', [{ v: 'median_ppsm', l: 'Per sqm' }, { v: 'median_value', l: 'Median price' }, { v: 'n', l: 'Sales' }]);
    segInto('rankBy', 'rank', [{ v: 'n', l: 'Sales' }, { v: 'total_value', l: 'Value' }, { v: 'median_value', l: 'Median' }, { v: 'median_ppsm', l: 'Per sqm' }]);

    /* ---------- helpers ---------- */
    const key = () => state.get('type') + '|' + state.get('status');
    const inRange = m => m >= state.get('from') && m <= state.get('to');
    const rangeRows = k => (DATA.monthly[k] || []).filter(r => inRange(r.month));
    const complete = rows => rows.filter(r => !PARTIAL.has(r.month));
    const median = arr => { const a = arr.slice().sort((x, y) => x - y); const n = a.length; return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : null; };
    function hexMix(a, b, t) {
      const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
      const x = p(a), y = p(b);
      return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
    }
    const partialDecal = c => ({ color: c.hatch, dashArrayX: [1, 0], dashArrayY: [2, 4], rotation: -Math.PI / 4, symbolSize: 1 });

    /* ---------- charts ---------- */
    const ch = {
      monthly: DB.chart('cMonthly', { ratio: 0.42 }),
      offShare: DB.chart('cOffShare', { ratio: 0.8 }),
      indexed: DB.chart('cIndexed'),
      value: DB.chart('cValue'),
      heat: DB.chart('cHeat', { ratio: 0.5 }),
      premium: DB.chart('cPremium', { ratio: 0.5 }),
      beds: DB.chart('cBeds', { ratio: 0.8 }),
      bedPrice: DB.chart('cBedPrice', { ratio: 0.8 }),
      mix: DB.chart('cMix', { ratio: 0.8 }),
      scatter: DB.chart('cScatter', { ratio: 0.7 }),
      pareto: DB.chart('cPareto'),
      hist: DB.chart('cHist')
    };
    const toggleArea = name => state.set({ area: state.get('area') === name ? '' : name });
    ch.scatter.on('click', p => p.data && p.data.value && toggleArea(p.data.value[2]));

    /* ---------- map ---------- */
    const map = L.map('map', { scrollWheelZoom: false, zoomControl: true }).setView([25.12, 55.25], 10.4);
    const esri = s => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/' + s + '/MapServer/tile/{z}/{y}/{x}', { attribution: 'Tiles &copy; Esri', maxZoom: 19 });
    const street = esri('World_Street_Map').addTo(map);
    L.control.layers({ 'Street': street, 'Satellite': esri('World_Imagery'), 'Terrain': esri('World_Topo_Map') }, null, { position: 'topright', collapsed: false }).addTo(map);
    const markers = L.layerGroup().addTo(map);
    let markerByArea = new Map(), lastFocused = '';

    function popupNode(r) {
      const d = document.createElement('div');
      const b = document.createElement('b'); b.textContent = r.area; d.appendChild(b);
      [[N(r.n) + ' sales'], ['Median AED ' + N(r.median_value)], r.median_ppsm ? ['AED ' + N(r.median_ppsm) + ' per sqm'] : null, r.conf === 'medium' ? ['Approximate location'] : null]
        .filter(Boolean).forEach(([t]) => { d.appendChild(document.createElement('br')); d.appendChild(document.createTextNode(t)); });
      return d;
    }

    function renderMap(rows, c) {
      markers.clearLayers(); markerByArea = new Map();
      const pts = rows.filter(r => r.lat && r.lng);
      document.getElementById('mapCount').textContent = pts.length + ' areas';
      const metric = state.get('colour');
      const vals = pts.map(r => r[metric]).filter(v => v != null).sort((a, b) => a - b);
      const rank = v => { if (v == null || vals.length < 2) return 0.5; let i = 0; while (i < vals.length && vals[i] < v) i++; return i / (vals.length - 1); };
      const fmt = metric === 'n' ? N : C;
      document.getElementById('rampLo').textContent = vals.length ? fmt(vals[0]) : '';
      document.getElementById('rampHi').textContent = vals.length ? fmt(vals[vals.length - 1]) : '';
      document.getElementById('rampName').textContent = { median_ppsm: 'AED per sqm', median_value: 'median price, AED', n: 'sales' }[metric];
      const maxN = Math.max(1, ...pts.map(r => r.n));
      const sel = state.get('area');
      pts.slice().sort((a, b) => b.n - a.n).forEach(r => {
        const col = r[metric] == null ? c.muted : hexMix(c.seq[1], c.seq[4], rank(r[metric]));
        const on = r.area === sel;
        const m = L.circleMarker([r.lat, r.lng], {
          radius: 3 + 16 * Math.sqrt(r.n / maxN), fillColor: col, fillOpacity: on ? 0.95 : 0.78,
          color: on ? c.accent : c.card, weight: on ? 3 : 1, opacity: 1
        }).bindPopup(popupNode(r));
        m.on('click', () => { if (state.get('area') !== r.area) state.set({ area: r.area }); });
        m.addTo(markers); markerByArea.set(r.area, m);
      });
      const focus = markerByArea.get(sel);
      if (focus) { focus.bringToFront(); if (lastFocused !== sel) { map.flyTo(focus.getLatLng(), Math.max(map.getZoom(), 12), { duration: 0.5 }); focus.openPopup(); } }
      lastFocused = sel;
    }

    /* ---------- KPIs ---------- */
    function tile(label, value, sub, spark) {
      return '<div class="kpi"><div class="kpi-label">' + DB.esc(label) + '</div><div class="kpi-value" title="' + DB.esc(value) + '">' + DB.esc(value) + '</div><div class="kpi-foot"><div class="kpi-sub">' + sub + '</div>' + (spark || '') + '</div></div>';
    }
    function deltaText(rows, f) {
      const cr = complete(rows);
      if (cr.length < 2) return '<span>Not enough complete months</span>';
      const a = cr[cr.length - 2], b = cr[cr.length - 1];
      const d = (b[f] - a[f]) / a[f] * 100;
      return '<span class="' + (d >= 0 ? 'up' : 'down') + '">' + (d >= 0 ? '▲ ' : '▼ ') + P(d) + '</span> ' + mShort(a.month) + ' to ' + mShort(b.month);
    }
    function renderKPIs(rows, area) {
      const k = DATA.kpis[key()];
      const prim = document.getElementById('kpiPrimary'), sec = document.getElementById('kpiSecondary');
      if (!k || !k.n) {
        prim.innerHTML = ['Sales', 'Value sold', 'Median price', 'Median price per sqm'].map(l => tile(l, '—', 'No sales for these filters')).join('');
        sec.innerHTML = '';
        return;
      }
      const narrowed = state.get('from') !== MONTHS[0] || state.get('to') !== MONTHS[MONTHS.length - 1];
      const tx = rows.reduce((s, r) => s + r.n, 0), val = rows.reduce((s, r) => s + r.total_value, 0);
      const cr = complete(rows);
      prim.innerHTML =
        tile('Sales', N(tx), deltaText(rows, 'n'), DB.sparkline(cr.map(r => r.n))) +
        tile('Value sold', 'AED ' + C(val), deltaText(rows, 'total_value'), DB.sparkline(cr.map(r => r.total_value))) +
        tile('Median price', 'AED ' + C(k.median_value), narrowed ? 'Full-period median' : deltaText(rows, 'median_value'), DB.sparkline(cr.map(r => r.median_value))) +
        tile('Median price per sqm', 'AED ' + N(k.median_ppsm), narrowed ? 'Full-period median' : deltaText(rows, 'median_ppsm'), DB.sparkline(cr.map(r => r.median_ppsm)));

      const t = state.get('type');
      const kt = DATA.kpis[t + '|All'], ko = DATA.kpis[t + '|Off-Plan'], kr = DATA.kpis[t + '|Ready'];
      const typeName = t === 'All' ? 'all types' : t.toLowerCase() + 's';
      const share = ko && ko.n ? ko.n / kt.n * 100 : 0;
      const prem = ko && ko.median_ppsm && kr && kr.median_ppsm ? (ko.median_ppsm / kr.median_ppsm - 1) * 100 : null;
      const top = area.slice().sort((a, b) => b.n - a.n)[0];
      const pricey = area.filter(r => r.n >= 50).sort((a, b) => b.median_value - a.median_value)[0];
      sec.innerHTML =
        tile('Off-plan share', share.toFixed(0) + '%', 'Of sales, ' + typeName) +
        tile('Off-plan premium per sqm', prem == null ? '—' : P(prem, 0), prem == null ? 'Land is only sold ready' : 'Off-plan against ready, ' + typeName) +
        tile('Busiest area', top ? top.area : '—', top ? N(top.n) + ' sales' : '') +
        tile('Highest median price', pricey ? pricey.area : '—', pricey ? 'AED ' + C(pricey.median_value) + ', areas with 50+ sales' : '');
    }

    /* ---------- trends ---------- */
    function renderTrends(rows, c) {
      const empty = DB.setEmpty('cMonthly', !rows.length, EMPTY);
      DB.setEmpty('cIndexed', complete(rows).length < 2, rows.length ? 'Pick at least two complete months.' : EMPTY);
      DB.setEmpty('cValue', !complete(rows).length, EMPTY);
      if (!empty) {
        ch.monthly.setOption(Object.assign(DB.base(c), {
          grid: { left: 8, right: 16, top: 16, bottom: 34, containLabel: true },
          tooltip: DB.tip(c, ps => { const p = ps[0]; const m = rows[p.dataIndex]; return '<b>' + N(p.value) + '</b> sales<br><span style="color:' + c.sub + '">' + mLong(m.month) + (PARTIAL.has(m.month) ? ', partial month' : '') + '</span>'; }),
          dataZoom: DB.zoom(c),
          xAxis: DB.catAxis(c, rows.map(r => mShort(r.month))),
          yAxis: DB.valAxis(c),
          series: [{ type: 'bar', name: 'Sales', barMaxWidth: 36,
            data: rows.map(r => PARTIAL.has(r.month)
              ? { value: r.n, itemStyle: { color: c.muted, decal: partialDecal(c), borderRadius: [4, 4, 0, 0] } }
              : { value: r.n, itemStyle: { color: c.s[0], borderRadius: [4, 4, 0, 0] } }),
            emphasis: { itemStyle: { opacity: 0.85 } } }]
        }), true);
      }
      const cr = complete(rows);
      if (cr.length >= 2) {
        const b = cr[0];
        ch.indexed.setOption(Object.assign(DB.base(c), {
          legend: DB.legend(c, { icon: 'path://M0,0h12v2h-12z', itemHeight: 3 }),
          xAxis: DB.catAxis(c, cr.map(r => mShort(r.month))),
          yAxis: DB.valAxis(c, v => v.toFixed(0), { scale: true }),
          tooltip: DB.tip(c, ps => '<span style="color:' + c.sub + '">' + mLong(cr[ps[0].dataIndex].month) + '</span>' + ps.map(p => '<div><span style="display:inline-block;width:12px;height:2px;background:' + p.color + ';margin-right:6px;vertical-align:3px"></span><b>' + p.value.toFixed(1) + '</b> ' + p.seriesName + '</div>').join('')),
          series: [
            { name: 'Median price', type: 'line', data: cr.map(r => r.median_value / b.median_value * 100), color: c.s[0], lineStyle: { width: 2 }, symbolSize: 6, smooth: 0.2,
              markLine: { silent: true, symbol: 'none', lineStyle: { color: c.tert, type: 'solid', width: 1 }, label: { show: false }, data: [{ yAxis: 100 }] } },
            { name: 'Median price per sqm', type: 'line', data: cr.map(r => r.median_ppsm / b.median_ppsm * 100), color: c.s[1], lineStyle: { width: 2 }, symbolSize: 6, smooth: 0.2 }
          ]
        }), true);
        ch.value.setOption(Object.assign(DB.base(c), {
          grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
          xAxis: DB.catAxis(c, cr.map(r => mShort(r.month)), { boundaryGap: false }),
          yAxis: DB.valAxis(c),
          tooltip: DB.tip(c, ps => '<b>AED ' + C(ps[0].value) + '</b><br><span style="color:' + c.sub + '">' + mLong(cr[ps[0].dataIndex].month) + '</span>'),
          series: [{ type: 'line', name: 'Value sold', data: cr.map(r => r.total_value), color: c.s[0], lineStyle: { width: 2 }, symbolSize: 6, areaStyle: { opacity: 0.14 } }]
        }), true);
      }

      // Off-plan share (by type, ignores the status filter by definition)
      const t = state.get('type');
      const allR = rangeRows(t + '|All'), offM = new Map(rangeRows(t + '|Off-Plan').map(r => [r.month, r.n]));
      const sr = complete(allR);
      document.getElementById('nOffShare').textContent = 'Share of each month\'s sales that were off-plan, ' + (t === 'All' ? 'all types' : t.toLowerCase() + 's') + '. Partial September left out.';
      if (!DB.setEmpty('cOffShare', t === 'Land' || !sr.length, t === 'Land' ? 'Land is only sold ready, so there is no off-plan share.' : EMPTY)) {
        ch.offShare.setOption(Object.assign(DB.base(c), {
          grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
          xAxis: DB.catAxis(c, sr.map(r => mShort(r.month))),
          yAxis: DB.valAxis(c, v => v + '%', { min: 0, max: 100 }),
          tooltip: DB.tip(c, ps => '<b>' + ps[0].value.toFixed(1) + '%</b> off-plan<br><span style="color:' + c.sub + '">' + mLong(sr[ps[0].dataIndex].month) + '</span>'),
          series: [{ type: 'line', name: 'Off-plan share', data: sr.map(r => (offM.get(r.month) || 0) / r.n * 100), color: c.s[0], lineStyle: { width: 2 }, symbolSize: 6,
            endLabel: { show: true, color: c.text, formatter: p => p.value.toFixed(0) + '%' } }]
        }), true);
      }
    }

    /* ---------- composition ---------- */
    const COMBOS = [['Unit', 'Off-Plan'], ['Unit', 'Ready'], ['Building', 'Off-Plan'], ['Building', 'Ready'], ['Land', 'Ready']];
    const BEDS = ['Studio', '1 B/R', '2 B/R', '3 B/R', '4 B/R', '5 B/R', '6 B/R'];
    const bedLabel = b => b === 'Studio' ? 'Studio' : b.replace(' B/R', ' bed');
    function renderComposition(c) {
      const months = MONTHS.filter(inRange);
      const cells = [];
      let max = 0;
      COMBOS.forEach(([t, s], y) => {
        const mm = new Map((DATA.monthly[t + '|' + s] || []).map(r => [r.month, r.n]));
        months.forEach((m, x) => { const v = mm.get(m) || 0; max = Math.max(max, v); cells.push([x, y, v]); });
      });
      const rowLab = ([t, s]) => t + ', ' + (s === 'Off-Plan' ? 'off-plan' : 'ready');
      ch.heat.setOption(Object.assign(DB.base(c), {
        grid: { left: 8, right: 12, top: 8, bottom: 40, containLabel: true },
        tooltip: DB.tip(c, p => '<b>' + N(p.value[2]) + '</b> sales<br><span style="color:' + c.sub + '">' + rowLab(COMBOS[p.value[1]]) + ', ' + mLong(months[p.value[0]]) + (PARTIAL.has(months[p.value[0]]) ? ' (partial)' : '') + '</span>', 'item'),
        xAxis: DB.catAxis(c, months.map(mShort), { splitArea: { show: false } }),
        yAxis: DB.catAxis(c, COMBOS.map(rowLab), { inverse: true, axisLabel: { color: c.sub } }),
        visualMap: { min: 0, max: max || 1, calculable: false, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 120, itemWidth: 10,
          inRange: { color: [c.seq[0], c.seq[1], c.seq[2], c.seq[3], c.seq[4]] }, textStyle: { color: c.tert, fontSize: 10 }, formatter: v => C(v) },
        series: [{ type: 'heatmap', data: cells, itemStyle: { borderColor: c.card, borderWidth: 2, borderRadius: 3 }, emphasis: { itemStyle: { borderColor: c.text, borderWidth: 1 } } }]
      }), true);

      // Dumbbell: ready vs off-plan per sqm, per type
      const cats = ['All types', 'Unit', 'Building', 'Land'];
      const k = t => t === 'All types' ? 'All' : t;
      const ready = cats.map(t => (DATA.kpis[k(t) + '|Ready'] || {}).median_ppsm || null);
      const off = cats.map(t => (DATA.kpis[k(t) + '|Off-Plan'] || {}).median_ppsm || null);
      const links = cats.map((t, i) => ready[i] && off[i] ? { type: 'line', silent: true, symbol: 'none', lineStyle: { color: c.muted, width: 4 }, data: [[ready[i], t], [off[i], t]], z: 1, tooltip: { show: false } } : null).filter(Boolean);
      ch.premium.setOption(Object.assign(DB.base(c), {
        legend: DB.legend(c, { data: ['Ready', 'Off-plan'] }),
        grid: { left: 8, right: 56, top: 32, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, p => '<b>AED ' + N(p.value[0]) + '</b> per sqm<br><span style="color:' + c.sub + '">' + p.value[1] + ', ' + p.seriesName.toLowerCase() + '</span>', 'item'),
        xAxis: DB.valAxis(c, v => C(v), { scale: true }),
        yAxis: DB.catAxis(c, cats, { inverse: true, axisLabel: { color: c.sub, fontWeight: 500 } }),
        series: links.concat([
          { name: 'Ready', type: 'scatter', symbolSize: 13, color: c.s[0], z: 3, data: cats.map((t, i) => ready[i] ? [ready[i], t] : null).filter(Boolean), itemStyle: { borderColor: c.card, borderWidth: 2 } },
          { name: 'Off-plan', type: 'scatter', symbolSize: 13, color: c.s[1], z: 3, itemStyle: { borderColor: c.card, borderWidth: 2 },
            data: cats.map((t, i) => off[i] ? { value: [off[i], t], prem: (off[i] / ready[i] - 1) * 100 } : null).filter(Boolean),
            label: { show: true, position: 'right', color: c.text, fontSize: 12, fontWeight: 600, formatter: p => P(p.data.prem, 0) } }
        ])
      }), true);

      // Bedrooms (units, full period)
      const bmap = new Map(DATA.bedroom_breakdown.map(b => [b.label, b]));
      const bd = BEDS.map(b => bmap.get(b)).filter(Boolean);
      ch.beds.setOption(Object.assign(DB.base(c), {
        grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => '<b>' + N(ps[0].value) + '</b> sales<br><span style="color:' + c.sub + '">' + ps[0].name + '</span>'),
        xAxis: DB.catAxis(c, bd.map(b => bedLabel(b.label))),
        yAxis: DB.valAxis(c),
        series: [{ type: 'bar', name: 'Sales', data: bd.map(b => b.n), color: c.s[0], barMaxWidth: 30, itemStyle: { borderRadius: [4, 4, 0, 0] } }]
      }), true);
      ch.bedPrice.setOption(Object.assign(DB.base(c), {
        grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => { const b = bd[ps[0].dataIndex]; return '<b>AED ' + C(b.median_value) + '</b> median<br><span style="color:' + c.sub + '">' + bedLabel(b.label) + ', ' + N(b.n) + ' sales' + (b.n < 100 ? ' (small sample)' : '') + '</span>'; }),
        xAxis: DB.catAxis(c, bd.map(b => bedLabel(b.label))),
        yAxis: DB.valAxis(c, v => C(v), { type: 'log', logBase: 10, min: v => Math.pow(10, Math.floor(Math.log10(v.min))), max: v => Math.pow(10, Math.ceil(Math.log10(v.max))) }),
        series: [
          { type: 'bar', data: bd.map(b => b.median_value), barWidth: 2, color: c.muted, silent: true },
          { type: 'scatter', name: 'Median price', symbolSize: 12, data: bd.map(b => ({ value: b.median_value, itemStyle: b.n < 100 ? { color: c.card, borderColor: c.s[1], borderWidth: 2 } : { color: c.s[1], borderColor: c.card, borderWidth: 2 } })) }
        ]
      }), true);

      // Type mix per month (100% stacked)
      const tm = ['Unit', 'Building', 'Land'].map(t => new Map((DATA.monthly[t + '|All'] || []).map(r => [r.month, r.n])));
      const tot = months.map(m => tm.reduce((s, mp) => s + (mp.get(m) || 0), 0));
      ch.mix.setOption(Object.assign(DB.base(c), {
        legend: DB.legend(c),
        grid: { left: 8, right: 12, top: 32, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => '<span style="color:' + c.sub + '">' + mLong(months[ps[0].dataIndex]) + (PARTIAL.has(months[ps[0].dataIndex]) ? ' (partial)' : '') + '</span>' + ps.map(p => '<div><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + p.color + ';margin-right:6px"></span><b>' + p.value.toFixed(1) + '%</b> ' + p.seriesName + '</div>').join('')),
        xAxis: DB.catAxis(c, months.map(mShort)),
        yAxis: DB.valAxis(c, v => v + '%', { max: 100 }),
        series: ['Unit', 'Building', 'Land'].map((t, i) => ({
          name: t, type: 'bar', stack: 'mix', barMaxWidth: 30, color: c.s[i],
          itemStyle: { borderColor: c.card, borderWidth: 1 },
          data: months.map((m, j) => ({ value: tot[j] ? (tm[i].get(m) || 0) / tot[j] * 100 : 0, itemStyle: PARTIAL.has(m) ? { decal: partialDecal(c) } : undefined }))
        }))
      }), true);
    }

    /* ---------- areas ---------- */
    const RANK = { n: { l: 'sales', f: N, min: 1 }, total_value: { l: 'AED sold', f: v => 'AED ' + C(v), min: 1 }, median_value: { l: 'median price', f: v => 'AED ' + C(v), min: 50 }, median_ppsm: { l: 'AED per sqm', f: N, min: 50 } };
    function renderMeters(rows, c) {
      const box = document.getElementById('meters'); box.textContent = '';
      const card = box.closest('.card');
      card.classList.toggle('is-empty', !rows.length);
      card.querySelector('.empty-msg').textContent = EMPTY;
      const r = RANK[state.get('rank')], keyName = state.get('rank');
      document.getElementById('rankNote').textContent = r.min > 1 ? 'Areas with 50+ sales, so a handful of sales can\'t top the list.' : 'Ranked by ' + r.l + '.';
      const elig = rows.filter(x => x.n >= r.min && x[keyName] != null).sort((a, b) => b[keyName] - a[keyName]);
      const list = elig.slice(0, 15);
      const sel = state.get('area');
      const selRow = elig.find(x => x.area === sel);
      if (selRow && !list.includes(selRow)) list.push(selRow);
      const max = Math.max(1, ...list.map(x => x[keyName]));
      list.forEach(x => {
        const b = DB.el('button', { class: 'meter' + (x.area === sel ? ' on' : ''), type: 'button', 'aria-pressed': x.area === sel ? 'true' : 'false' });
        const nm = DB.el('span', { class: 'nm', title: x.area }, (elig.indexOf(x) + 1) + '. ' + x.area);
        const tr = DB.el('span', { class: 'tr' }); const fl = DB.el('span', { class: 'fl' });
        fl.style.width = (x[keyName] / max * 100).toFixed(1) + '%';
        fl.style.display = 'block';
        if (x.area === sel) fl.style.background = c.accent;
        tr.appendChild(fl);
        b.appendChild(nm); b.appendChild(tr); b.appendChild(DB.el('span', { class: 'vl' }, r.f(x[keyName])));
        b.addEventListener('click', () => toggleArea(x.area));
        box.appendChild(b);
      });
    }

    function renderAreaCharts(rows, c) {
      const sel = state.get('area');
      const pts = rows.filter(r => r.n >= 20 && r.median_ppsm);
      const none = !pts.length;
      DB.setEmpty('cScatter', none, EMPTY); DB.setEmpty('cHist', none, EMPTY); DB.setEmpty('cPareto', !rows.length, EMPTY);
      if (!none) {
        const mx = median(pts.map(r => r.n)), my = median(pts.map(r => r.median_ppsm));
        const top5 = new Set(pts.slice().sort((a, b) => b.n - a.n).slice(0, 3).map(r => r.area));
        ch.scatter.setOption(Object.assign(DB.base(c), {
          grid: { left: 8, right: 24, top: 24, bottom: 24, containLabel: true },
          tooltip: DB.tip(c, p => p.data && p.data.value ? '<b>AED ' + N(p.data.value[1]) + '</b> per sqm<br><b>' + N(p.data.value[0]) + '</b> sales<br><span style="color:' + c.sub + '">' + DB.esc(p.data.value[2]) + '</span>' : '', 'item'),
          xAxis: DB.valAxis(c, v => C(v), { type: 'log', name: 'Sales (log scale)', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: c.tert }, splitLine: { show: false } }),
          yAxis: DB.valAxis(c, v => C(v), { name: 'AED per sqm', nameTextStyle: { color: c.tert, align: 'left' } }),
          series: [{
            type: 'scatter', symbolSize: 9, cursor: 'pointer',
            data: pts.map(r => {
              const on = r.area === sel;
              return { value: [r.n, r.median_ppsm, r.area],
                symbolSize: on ? 16 : 9,
                itemStyle: { color: on ? c.accent : c.s[0], opacity: on ? 1 : 0.72, borderColor: c.card, borderWidth: on ? 2 : 1 },
                label: { show: on || top5.has(r.area), position: 'right', color: on ? c.text : c.sub, fontSize: 10.5, formatter: p => p.data.value[2] },
                z: on ? 10 : 2 };
            }),
            markLine: { silent: true, symbol: 'none', lineStyle: { color: c.tert, type: 'solid', width: 1, opacity: 0.6 },
              label: { color: c.tert, fontSize: 10 },
              data: [{ xAxis: mx, label: { formatter: 'Median sales', position: 'end' } }, { yAxis: my, label: { formatter: 'Median per sqm', position: 'insideEndTop' } }] }
          }]
        }), true);

        // histogram of area AED/sqm
        const w = 5000;
        const lo = Math.floor(Math.min(...pts.map(r => r.median_ppsm)) / w) * w;
        const hi = Math.ceil(Math.max(...pts.map(r => r.median_ppsm)) / w) * w;
        const bins = [];
        for (let x = lo; x < hi || bins.length === 0; x += w) bins.push({ x, n: 0, sel: false });
        pts.forEach(r => { const i = Math.min(bins.length - 1, Math.floor((r.median_ppsm - lo) / w)); bins[i].n++; if (r.area === sel) bins[i].sel = true; });
        const medBin = Math.min(bins.length - 1, Math.floor((my - lo) / w));
        ch.hist.setOption(Object.assign(DB.base(c), {
          grid: { left: 8, right: 16, top: 24, bottom: 8, containLabel: true },
          tooltip: DB.tip(c, ps => '<b>' + ps[0].value + '</b> areas<br><span style="color:' + c.sub + '">AED ' + C(bins[ps[0].dataIndex].x) + ' to ' + C(bins[ps[0].dataIndex].x + w) + ' per sqm</span>'),
          xAxis: DB.catAxis(c, bins.map(b => C(b.x))),
          yAxis: DB.valAxis(c, v => v, { minInterval: 1 }),
          series: [{ type: 'bar', name: 'Areas', barCategoryGap: '8%', data: bins.map(b => ({ value: b.n, itemStyle: { color: b.sel ? c.accent : c.s[0], borderRadius: [3, 3, 0, 0] } })),
            markLine: { silent: true, symbol: 'none', lineStyle: { color: c.text, width: 1 }, label: { formatter: 'Median AED ' + C(my), color: c.sub, fontSize: 10.5 }, data: [{ xAxis: medBin }] } }]
        }), true);
      }

      if (rows.length) {
        const byV = rows.slice().sort((a, b) => b.total_value - a.total_value);
        const total = byV.reduce((s, r) => s + r.total_value, 0) || 1;
        let run = 0;
        const cum = byV.map(r => (run += r.total_value) / total * 100);
        const k80 = cum.findIndex(v => v >= 80) + 1;
        const t10 = cum[Math.min(9, cum.length - 1)];
        ch.pareto.setOption(Object.assign(DB.base(c), {
          grid: { left: 8, right: 24, top: 24, bottom: 24, containLabel: true },
          tooltip: DB.tip(c, ps => { const i = ps[0].dataIndex; return '<b>' + cum[i].toFixed(1) + '%</b> of value<br><span style="color:' + c.sub + '">Top ' + (i + 1) + ' areas, the last being ' + DB.esc(byV[i].area) + '</span>'; }),
          xAxis: DB.catAxis(c, byV.map((_, i) => String(i + 1)), { boundaryGap: false, name: 'Areas ranked by value', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: c.tert } }),
          yAxis: DB.valAxis(c, v => v + '%', { min: 0, max: 100 }),
          series: [{ type: 'line', name: 'Share of value', data: cum, color: c.s[0], symbol: 'none', lineStyle: { width: 2 }, areaStyle: { opacity: 0.12 },
            markPoint: { symbol: 'circle', symbolSize: 9, itemStyle: { color: c.s[1], borderColor: c.card, borderWidth: 2 },
              label: { position: 'right', color: c.text, fontSize: 11.5, fontWeight: 600, distance: 8 },
              data: [{ coord: [String(Math.min(10, cum.length)), t10], value: 'Top 10 areas: ' + t10.toFixed(0) + '%' },
                     k80 > 0 ? { coord: [String(k80), cum[k80 - 1]], value: k80 + ' areas: 80%', label: { position: 'bottom' } } : null].filter(Boolean) } }]
        }), true);
      }
    }

    /* ---------- table ---------- */
    const tbl = DB.table({
      thead: document.getElementById('thead'), tbody: document.getElementById('tbody'),
      search: document.getElementById('tableSearch'), csvBtn: document.getElementById('csvBtn'), moreBtn: document.getElementById('moreBtn'),
      csvName: 'dubai-sales-areas.csv', defaultSort: 'n',
      cols: [
        { key: 'area', label: 'Area', badge: r => r.conf === 'medium' ? 'approx' : '' },
        { key: 'n', label: 'Sales', num: true, fmt: v => N(v) },
        { key: 'total_value', label: 'Value sold (AED)', num: true, fmt: v => N(v) },
        { key: 'median_value', label: 'Median price (AED)', num: true, fmt: v => N(v) },
        { key: 'median_ppsm', label: 'Median AED per sqm', num: true, fmt: v => N(v) }
      ]
    });

    /* ---------- render ---------- */
    function render() {
      if (state.get('from') > state.get('to')) { state.set({ to: state.get('from') }); return; }
      const c = DB.colors();
      const rows = rangeRows(key());
      const area = DATA.area_rollup[key()] || [];
      renderKPIs(rows, area);
      renderMap(area, c);
      renderTrends(rows, c);
      renderComposition(c);
      renderMeters(area, c);
      renderAreaCharts(area, c);
      tbl.set(area);
    }
    state.on(render);
    DB.onTheme(render);
    render();
  }
})();
