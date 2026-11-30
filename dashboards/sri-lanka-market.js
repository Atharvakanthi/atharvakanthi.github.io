/* Sri Lanka property market: one filter state drives the KPIs, charts, map and table. */
(function () {
  'use strict';
  try {
    if (typeof echarts === 'undefined') throw new Error('the chart library did not load.');
    if (typeof L === 'undefined') throw new Error('the map library did not load.');
    if (!window.SL_CUBE) throw new Error('the data file did not load.');
    start();
  } catch (err) { DB.fatal(err); }

  function start() {
    const CUBE = window.SL_CUBE, STEP = CUBE.step, MIN = 10;
    const N = DB.fmtNum, esc = DB.esc;
    const R = CUBE.rows.map(r => {
      const o = {}; CUBE.cols.forEach((c, i) => { o[c] = r[i]; });
      o.hp = Object.keys(o.hp).map(k => [+k, o.hp[k]]);
      o.hq = Object.keys(o.hq).map(k => [+k, o.hq[k]]);
      return o;
    });
    const CH = [{ v: 'sale', l: 'For sale' }, { v: 'ltr', l: 'Long-term rent' }, { v: 'str', l: 'Short-term stays' }];
    const CHN = { sale: 'for sale', ltr: 'for long-term rent', str: 'short-term stays' };
    const PRICE_NAME = { sale: 'asking price', ltr: 'monthly rent', str: 'nightly rate' };
    const uniq = a => Array.from(new Set(a)).sort();
    const DISTRICTS = uniq(R.map(r => r.district).filter(d => d !== 'Unknown'));
    const ASSETS = uniq(R.map(r => r.asset));
    const MARKETS = uniq(R.filter(r => r.market !== 'Other markets').map(r => r.market));

    const state = DB.createState({ ch: 'sale', district: '', asset: '', market: '' });
    (function validate() {
      const s = state.all(), fix = {};
      if (!CH.some(c => c.v === s.ch)) fix.ch = 'sale';
      if (s.district && !DISTRICTS.includes(s.district)) fix.district = '';
      if (s.asset && !ASSETS.includes(s.asset)) fix.asset = '';
      if (s.market && !MARKETS.includes(s.market)) fix.market = '';
      if (Object.keys(fix).length) state.set(fix);
    })();
    DB.initTheme(); DB.initCollapsibles(); DB.initTabs();
    DB.initBar({
      state,
      filters: [
        { key: 'ch', label: 'Channel', type: 'seg', options: CH },
        { key: 'district', label: 'District', type: 'select', options: [{ v: '', l: 'All districts' }].concat(DISTRICTS.map(d => ({ v: d, l: d }))) },
        { key: 'asset', label: 'Asset class', type: 'select', options: [{ v: '', l: 'All asset classes' }].concat(ASSETS.map(a => ({ v: a, l: a }))) },
        { key: 'market', label: 'Market', type: 'search', placeholder: 'Search a market', list: MARKETS }
      ]
    });

    /* ---------- aggregation ---------- */
    const rowsFor = (over) => {
      const s = Object.assign({}, state.all(), over || {});
      return R.filter(r => r.ch === s.ch && (!s.district || r.district === s.district) && (!s.asset || r.asset === s.asset) && (!s.market || r.market === s.market));
    };
    const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);
    function combine(rows, f) {
      const m = new Map();
      rows.forEach(r => r[f].forEach(([k, v]) => m.set(k, (m.get(k) || 0) + v)));
      return m;
    }
    function quant(m, p) {
      const ks = Array.from(m.keys()).sort((a, b) => a - b);
      let tot = 0; ks.forEach(k => { tot += m.get(k); });
      if (!tot) return null;
      const target = p * tot; let cum = 0;
      for (const k of ks) {
        const v = m.get(k);
        if (cum + v >= target) return Math.pow(10, (k + (target - cum) / v) * STEP);
        cum += v;
      }
      return Math.pow(10, (ks[ks.length - 1] + 1) * STEP);
    }
    const stat = (rows, f) => {
      const h = combine(rows, f || 'hp'), n = Array.from(h.values()).reduce((a, b) => a + b, 0);
      return { n, med: n >= MIN ? quant(h, 0.5) : null, q1: n >= MIN ? quant(h, 0.25) : null, q3: n >= MIN ? quant(h, 0.75) : null, h };
    };
    function groupBy(rows, key) {
      const g = new Map();
      rows.forEach(r => { const k = r[key]; if (!g.has(k)) g.set(k, []); g.get(k).push(r); });
      return g;
    }

    /* ---------- formatting, lakh and crore as used locally ---------- */
    function lkr(v) {
      if (v == null) return '—';
      const a = Math.abs(v);
      if (a >= 1e7) return 'Rs ' + (v / 1e7).toFixed(a >= 1e8 ? 1 : 2) + ' Cr';
      if (a >= 1e5) return 'Rs ' + (v / 1e5).toFixed(a >= 1e6 ? 1 : 2) + ' L';
      if (a >= 1e3) return 'Rs ' + N(Math.round(v));
      return 'Rs ' + Math.round(v);
    }
    const lkrShort = v => v >= 1e7 ? +(v / 1e7).toFixed(1) + 'Cr' : v >= 1e5 ? +(v / 1e5).toFixed(1) + 'L' : v >= 1e3 ? +(v / 1e3).toFixed(0) + 'K' : String(Math.round(v));
    const pct = v => v == null ? '—' : (v * 100).toFixed(0) + '%';

    /* ---------- charts ---------- */
    const ch = {};
    [['cDist', 0.7], ['cMkt', 0.7], ['cHist', 0.62], ['cPerch', 0.7], ['cVol', 0.7], ['cMix', 0.7], ['cOcc', 0.34]]
      .forEach(([id, r]) => { ch[id] = DB.chart(id, { ratio: r, min: 260, max: 460 }); });

    function barH(id, c, items, fmtV, onClick, selName, tipExtra) {
      const rev = items.slice().reverse();
      ch[id].setOption(Object.assign(DB.base(c), {
        grid: { left: 8, right: 56, top: 8, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, p => { p = Array.isArray(p) ? p[0] : p; const it = rev[p.dataIndex]; return '<b>' + esc(it.name) + '</b><br>' + fmtV(it.value) + (tipExtra ? '<br><span style="color:' + c.sub + '">' + tipExtra(it) + '</span>' : ''); }, 'axis'),
        xAxis: DB.valAxis(c, v => '', { show: false }),
        yAxis: DB.catAxis(c, rev.map(i => i.name), { axisLabel: { color: c.sub, fontSize: 11.5, width: 110, overflow: 'truncate' } }),
        series: [{ type: 'bar', barMaxWidth: 16, data: rev.map(i => ({ value: i.value, itemStyle: { color: !selName || i.name === selName ? c.s[0] : c.muted, borderRadius: [0, 4, 4, 0] } })),
          label: { show: true, position: 'right', color: c.sub, fontSize: 11, formatter: p => fmtV(p.value, true) } }]
      }), true);
      ch[id].off('click');
      if (onClick) ch[id].on('click', p => { const it = rev[p.dataIndex]; if (it) onClick(it.name); });
    }
    const toggle = (key) => (name) => state.set({ [key]: state.get(key) === name ? '' : name });

    /* ---------- map ---------- */
    const map = L.map('map', { scrollWheelZoom: false, zoomControl: true }).setView([7.55, 80.7], 7);
    const esri = s => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/' + s + '/MapServer/tile/{z}/{y}/{x}', { attribution: 'Tiles &copy; Esri', maxZoom: 19 });
    const street = esri('World_Street_Map').addTo(map);
    L.control.layers({ 'Street': street, 'Satellite': esri('World_Imagery'), 'Terrain': esri('World_Topo_Map') }, null, { position: 'topright', collapsed: false }).addTo(map);
    const markers = L.layerGroup().addTo(map);
    let lastView = '';
    function hexMix(a, b, t) {
      const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
      const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
    }
    function renderMap(c) {
      markers.clearLayers();
      const s = state.all(), cents = CUBE.centroids[s.ch] || {};
      const g = new Map();
      rowsFor().forEach(r => { if (r.market === 'Other markets') return; const k = r.district + '|' + r.market; if (!g.has(k)) g.set(k, []); g.get(k).push(r); });
      const pts = [];
      g.forEach((rows, k) => { if (!cents[k]) return; const st = stat(rows); pts.push({ k, name: k.split('|')[1], district: k.split('|')[0], ll: cents[k], n: sum(rows, 'n'), med: st.med }); });
      document.getElementById('mapCount').textContent = pts.length + ' markets with a precise location';
      const vals = pts.map(p => p.med).filter(v => v != null).sort((a, b) => a - b);
      const rank = v => { if (v == null || vals.length < 2) return 0.5; let i = 0; while (i < vals.length && vals[i] < v) i++; return i / (vals.length - 1); };
      document.getElementById('rampLo').textContent = vals.length ? lkr(vals[0]) : '';
      document.getElementById('rampHi').textContent = vals.length ? lkr(vals[vals.length - 1]) : '';
      document.getElementById('rampName').textContent = 'typical ' + PRICE_NAME[s.ch];
      const maxN = Math.max(1, ...pts.map(p => p.n));
      pts.sort((a, b) => b.n - a.n).forEach(p => {
        const on = p.name === s.market;
        const m = L.circleMarker(p.ll, { radius: 3 + 15 * Math.sqrt(p.n / maxN), fillColor: p.med == null ? c.muted : hexMix(c.seq[1], c.seq[4], rank(p.med)), fillOpacity: on ? 0.95 : 0.78, color: on ? c.accent : c.card, weight: on ? 3 : 1, opacity: 1 });
        const d = document.createElement('div'), b = document.createElement('b'); b.textContent = p.name + ', ' + p.district; d.appendChild(b);
        [N(p.n) + ' listings', 'Typical ' + PRICE_NAME[s.ch] + ': ' + lkr(p.med)].forEach(t => { d.appendChild(document.createElement('br')); d.appendChild(document.createTextNode(t)); });
        m.bindPopup(d);
        m.on('click', () => state.set({ market: p.name, district: p.district }));
        m.addTo(markers);
      });
      const view = s.ch + '|' + s.district + '|' + s.market;
      if (view !== lastView) {
        lastView = view;
        if (pts.length && (s.district || s.market)) map.flyToBounds(L.latLngBounds(pts.map(p => p.ll)).pad(0.25), { duration: 0.5, maxZoom: s.market ? 12 : 10 });
        else map.flyTo([7.55, 80.7], 7, { duration: 0.5 });
      }
    }

    /* ---------- table ---------- */
    const tbl = DB.table({
      thead: document.getElementById('thead'), tbody: document.getElementById('tbody'),
      search: document.getElementById('tableSearch'), csvBtn: document.getElementById('csvBtn'), moreBtn: document.getElementById('moreBtn'),
      csvName: 'sri-lanka-markets.csv', defaultSort: 'n', limit: 25,
      cols: [{ key: 'market', label: 'Market' }, { key: 'district', label: 'District' },
        { key: 'n', label: 'Listings', num: true, fmt: v => N(v) }, { key: 'np', label: 'Priced', num: true, fmt: v => N(v) },
        { key: 'med', label: 'Typical price, Rs', num: true, fmt: v => v == null ? '—' : N(Math.round(v)) }]
    });

    function tile(label, value, sub) {
      return '<div class="kpi"><div class="kpi-label">' + esc(label) + '</div><div class="kpi-value" title="' + esc(value) + '">' + esc(value) + '</div><div class="kpi-foot"><div class="kpi-sub">' + sub + '</div></div></div>';
    }
    const setNote = (id, t) => { document.getElementById(id).textContent = t; };

    /* ---------- render ---------- */
    function render() {
      const s = state.all(), c = DB.colors();
      // choosing a market also settles its district, so the two filters never contradict each other
      if (s.market && !s.district) {
        const ds = uniq(R.filter(r => r.ch === s.ch && r.market === s.market).map(r => r.district));
        if (ds.length === 1) { state.set({ district: ds[0] }); return; }
      }
      const rows = rowsFor();
      const scope = [CH.find(x => x.v === s.ch).l, s.asset || 'all asset classes', s.market ? s.market + ', ' + s.district : (s.district || 'all of Sri Lanka')].join(', ');
      document.getElementById('scope').textContent = scope + '.';
      const total = sum(rows, 'n'), st = stat(rows);
      const beds = sum(rows, 'bedSum'), bedN = sum(rows, 'bedN');
      const mk = new Set(rows.filter(r => r.market !== 'Other markets').map(r => r.district + '|' + r.market)).size;

      document.getElementById('kpiPrimary').innerHTML = [
        tile('Listings', N(total), N(st.n) + ' with a usable price'),
        tile('Typical ' + PRICE_NAME[s.ch], lkr(st.med), st.n >= MIN ? 'median of ' + N(st.n) + ' priced' : 'fewer than ' + MIN + ' priced listings'),
        tile('Middle half of prices', st.q1 == null ? '—' : lkr(st.q1) + ' – ' + lkr(st.q3).replace('Rs ', ''), 'the 25th to 75th percentile'),
        tile('Markets', N(mk), s.district || 'across all districts'),
        tile('Average bedrooms', bedN >= MIN ? (beds / bedN).toFixed(1) : '—', bedN >= MIN ? 'where stated, ' + N(bedN) + ' listings' : 'too few state bedrooms')
      ].join('');

      if (!total) {
        ['cDist', 'cMkt', 'cHist', 'cPerch', 'cVol', 'cMix'].forEach(id => DB.setEmpty(id, true, 'No listings match these filters. Try another district or asset class.'));
      }

      // typical price by district: ignores the district filter so districts can be compared
      const dRows = rowsFor({ district: '' });
      const dg = Array.from(groupBy(dRows, 'district'), ([k, v]) => ({ name: k, st: stat(v), n: sum(v, 'n') })).filter(x => x.name !== 'Unknown' && x.st.med != null).sort((a, b) => b.st.med - a.st.med).slice(0, 14);
      if (!DB.setEmpty('cDist', !dg.length, 'Not enough priced listings to compare districts here.')) {
        barH('cDist', c, dg.map(x => ({ name: x.name, value: x.st.med, n: x.st.n })), (v, short) => short ? lkrShort(v) : lkr(v), toggle('district'), s.district, it => N(it.n) + ' priced listings');
      }
      setNote('n-cDist', 'Typical ' + PRICE_NAME[s.ch] + ', ' + CHN[s.ch] + (s.asset ? ', ' + s.asset : '') + '. Click a bar to filter.');

      // typical price by market, within the chosen district
      const mRows = rowsFor({ market: '' }).filter(r => r.market !== 'Other markets');
      const mg = Array.from(groupBy(mRows, 'market'), ([k, v]) => ({ name: k, st: stat(v), n: sum(v, 'n') })).filter(x => x.st.med != null).sort((a, b) => b.st.n - a.st.n).slice(0, 14);
      if (!DB.setEmpty('cMkt', !mg.length, 'No market has ' + MIN + ' or more priced listings here.')) {
        barH('cMkt', c, mg.map(x => ({ name: x.name, value: x.st.med, n: x.st.n })), (v, short) => short ? lkrShort(v) : lkr(v), toggle('market'), s.market, it => N(it.n) + ' priced listings');
      }
      setNote('n-cMkt', 'The 14 markets with most priced listings' + (s.district ? ' in ' + s.district : '') + '. Click a bar to filter.');

      // distribution at 0.2 log steps
      const per = Math.round(0.2 / STEP), bins = new Map();
      st.h.forEach((v, k) => { const b = Math.floor(k / per); bins.set(b, (bins.get(b) || 0) + v); });
      if (!DB.setEmpty('cHist', bins.size === 0, 'No priced listings match these filters.')) {
        const ks = Array.from(bins.keys()), lo = Math.min(...ks), hi = Math.max(...ks), xs = [];
        for (let b = lo; b <= hi; b++) xs.push(b);
        const medBin = st.med ? Math.floor(Math.log10(st.med) / STEP / per) : null;
        ch.cHist.setOption(Object.assign(DB.base(c), {
          grid: { left: 8, right: 12, top: 16, bottom: 24, containLabel: true },
          tooltip: DB.tip(c, p => { p = Array.isArray(p) ? p[0] : p; const b = xs[p.dataIndex]; return '<b>' + N(bins.get(b) || 0) + '</b> listings<br><span style="color:' + c.sub + '">' + lkr(Math.pow(10, b * per * STEP)) + ' to ' + lkr(Math.pow(10, (b + 1) * per * STEP)) + '</span>'; }, 'axis'),
          xAxis: DB.catAxis(c, xs.map(b => lkrShort(Math.pow(10, b * per * STEP))), { axisLabel: { color: c.tert, interval: Math.max(0, Math.ceil(xs.length / 7) - 1), fontSize: 11 } }),
          yAxis: DB.valAxis(c, v => N(v), { splitNumber: 3 }),
          series: [{ type: 'bar', barCategoryGap: '12%', data: xs.map(b => ({ value: bins.get(b) || 0, itemStyle: { color: b === medBin ? c.accent : c.s[0], borderRadius: [3, 3, 0, 0] } })) }]
        }), true);
      }
      setNote('n-cHist', 'Listings by ' + PRICE_NAME[s.ch] + ' band. The highlighted band holds the typical price.');

      // land price per perch (sale only)
      const isSale = s.ch === 'sale';
      document.getElementById('t-cPerch').textContent = 'Land price per perch';
      const pg = Array.from(groupBy(rowsFor({ market: '', asset: '' }).filter(r => r.market !== 'Other markets' && (r.asset === 'Land' || r.asset === 'Farmland') && (!s.asset || r.asset === s.asset)), 'market'), ([k, v]) => ({ name: k, st: stat(v, 'hq') })).filter(x => x.st.med != null).sort((a, b) => b.st.n - a.st.n).slice(0, 14);
      if (!DB.setEmpty('cPerch', !isSale || !pg.length, !isSale ? 'Price per perch applies to land for sale. Switch the channel to For sale.' : 'No market has ' + MIN + ' or more land listings with a price per perch here.')) {
        barH('cPerch', c, pg.map(x => ({ name: x.name, value: x.st.med, n: x.st.n })), (v, short) => short ? lkrShort(v) : lkr(v), toggle('market'), s.market, it => N(it.n) + ' land listings');
      }
      setNote('n-cPerch', isSale ? 'Typical asking price per perch (about 272 sq ft), land and farmland, markets with most listings.' : '');

      // supply
      const vg = Array.from(groupBy(rowsFor({ district: '' }), 'district'), ([k, v]) => ({ name: k, value: sum(v, 'n') })).filter(x => x.name !== 'Unknown').sort((a, b) => b.value - a.value).slice(0, 14);
      if (!DB.setEmpty('cVol', !vg.length, 'No listings match these filters.')) barH('cVol', c, vg, (v, short) => short ? (v >= 1e3 ? +(v / 1e3).toFixed(1) + 'K' : v) : N(v) + ' listings', toggle('district'), s.district);
      setNote('n-cVol', 'Number of listings ' + CHN[s.ch] + '. Click a bar to filter.');
      const ag = Array.from(groupBy(rowsFor({ asset: '' }), 'asset'), ([k, v]) => ({ name: k, value: sum(v, 'n') })).sort((a, b) => b.value - a.value);
      const at = ag.reduce((a, b) => a + b.value, 0);
      if (!DB.setEmpty('cMix', !ag.length, 'No listings match these filters.')) barH('cMix', c, ag, (v, short) => short ? (at ? Math.round(v / at * 100) + '%' : '') : N(v) + ' listings', toggle('asset'), s.asset, it => at ? (it.value / at * 100).toFixed(1) + '% of listings' : '');
      setNote('n-cMix', 'Share of listings by asset class, not by value.');

      // occupancy (short-term only)
      const og = Array.from(groupBy(rowsFor({ district: '' }), 'district'), ([k, v]) => ({ k, n: sum(v, 'occN'), m: sum(v, 'occSum') })).filter(x => x.k !== 'Unknown' && x.n >= 30).map(x => ({ k: x.k, n: x.n, v: x.m / x.n })).sort((a, b) => b.v - a.v);
      const isStr = s.ch === 'str';
      if (!DB.setEmpty('cOcc', !isStr || !og.length, !isStr ? 'Booked share of nights is measured for short-term stays only. Switch the channel to Short-term stays.' : 'Too few measured listings here.')) {
        ch.cOcc.setOption(Object.assign(DB.base(c), {
          tooltip: DB.tip(c, p => { p = Array.isArray(p) ? p[0] : p; const o = og[p.dataIndex]; return '<b>' + esc(o.k) + '</b><br>' + pct(o.v) + ' of nights booked<br><span style="color:' + c.sub + '">' + N(o.n) + ' measured listings</span>'; }, 'axis'),
          xAxis: DB.catAxis(c, og.map(o => o.k), { axisLabel: { color: c.sub, interval: 0, rotate: 35, fontSize: 11 } }),
          yAxis: DB.valAxis(c, v => Math.round(v * 100) + '%', { min: 0 }),
          series: [{ type: 'bar', barMaxWidth: 28, data: og.map(o => ({ value: o.v, itemStyle: { color: !s.district || o.k === s.district ? c.s[0] : c.muted, borderRadius: [4, 4, 0, 0] } })) }]
        }), true);
      }
      document.getElementById('cOcc').closest('.card').style.display = isStr ? '' : 'none';
      setNote('n-cOcc', isStr ? 'Average share of listed nights that were booked, measured listings only, districts with 30 or more. One short observation window, so indicative.' : '');

      renderMap(c);

      const tg = Array.from(groupBy(rows.filter(r => r.market !== 'Other markets'), 'market'), ([k, v]) => ({ market: k, district: v[0].district, n: sum(v, 'n'), np: sum(v, 'np'), med: stat(v).med }));
      tbl.set(tg);
      document.getElementById('asof').textContent = 'Data as of ' + CUBE.stats[s.ch].asof;
    }
    state.on(render);
    DB.onTheme(render);
    render();
  }
})();
