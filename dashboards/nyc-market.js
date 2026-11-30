/* New York City property sales dashboard on the shared DB scaffold. */
(function () {
  'use strict';
  try {
    if (typeof echarts === 'undefined') throw new Error('the chart library did not load.');
    start();
  } catch (err) { DB.fatal(err); }

  function start() {
    const D = JSON.parse(document.getElementById('dashboard-data').textContent);
    const N = DB.fmtNum, C = DB.fmtCompact, P = DB.fmtPct, esc = DB.esc;
    const B = D.boroughs, Y = D.years;
    const usd = v => '$' + C(v), usdN = v => '$' + N(v);

    const state = DB.createState({ borough: 'All', from: Y[0], to: Y[Y.length - 1], scale: 'usd', nb: 'n' });
    (function validate() {
      const s = state.all(), fix = {};
      if (!['All'].concat(B).includes(s.borough)) fix.borough = 'All';
      if (!Y.includes(s.from)) fix.from = Y[0];
      if (!Y.includes(s.to)) fix.to = Y[Y.length - 1];
      if (!['usd', 'index'].includes(s.scale)) fix.scale = 'usd';
      if (!['n', 'avg'].includes(s.nb)) fix.nb = 'n';
      if (Object.keys(fix).length) state.set(fix);
    })();
    DB.initTheme(); DB.initCollapsibles(); DB.initTabs();
    DB.initBar({
      state,
      filters: [
        { key: 'borough', label: 'Borough', type: 'seg', options: [{ v: 'All', l: 'All boroughs' }].concat(B.map(b => ({ v: b, l: b }))) },
        { key: 'from', label: 'From', type: 'select', options: Y.map(y => ({ v: y, l: 'From ' + y })) },
        { key: 'to', label: 'To', type: 'select', options: Y.map(y => ({ v: y, l: 'To ' + y })) }
      ]
    });
    [['scaleBy', 'scale'], ['nbBy', 'nb']].forEach(([id, key]) => {
      const box = document.getElementById(id);
      box.querySelectorAll('button').forEach(b => b.addEventListener('click', () => state.set({ [key]: b.dataset.v })));
      const sync = () => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === state.get(key) ? 'true' : 'false'));
      state.on(sync); sync();
    });

    const ch = {};
    [['cPsf', 0.62], ['cPrice', 0.62], ['cYoY', 0.24], ['cBubble', 0.5], ['cNbScatter', 0.75], ['cTypes', 0.38]]
      .forEach(([id, r]) => { ch[id] = DB.chart(id, { ratio: r, min: 240, max: 460 }); });
    const bcol = (c, b) => c.s[B.indexOf(b)];
    const sel = () => state.get('borough');
    const focus = (c, b) => sel() === 'All' || sel() === b;
    const tile = (label, value, sub, spark) => '<div class="kpi"><div class="kpi-label">' + esc(label) + '</div><div class="kpi-value">' + esc(value) + '</div><div class="kpi-foot"><div class="kpi-sub">' + sub + '</div>' + (spark || '') + '</div></div>';
    const chg = (a, b) => (b - a) / a * 100;
    const arrow = v => '<span class="' + (v >= 0 ? 'up' : 'down') + '">' + (v >= 0 ? '▲ ' : '▼ ') + P(v, 0) + '</span>';

    const tbl = DB.table({
      thead: document.getElementById('thead'), tbody: document.getElementById('tbody'),
      search: document.getElementById('tableSearch'), csvBtn: document.getElementById('csvBtn'), moreBtn: document.getElementById('moreBtn'),
      csvName: 'nyc-building-class-by-borough.csv', defaultSort: 'n', limit: 25,
      cols: [{ key: 'borough', label: 'Borough' }, { key: 'cls', label: 'Building class' },
        { key: 'n', label: 'Sales', num: true, fmt: v => N(v) }, { key: 'psf', label: 'Average $ per sq ft', num: true, fmt: v => usdN(Math.round(v)) }]
    });

    function render() {
      if (state.get('from') > state.get('to')) { state.set({ to: state.get('from') }); return; }
      const c = DB.colors();
      const yi = Y.map((y, i) => i).filter(i => Y[i] >= state.get('from') && Y[i] <= state.get('to'));
      const yrs = yi.map(i => Y[i]);
      const first = yrs[0], last = yrs[yrs.length - 1];
      const b = sel();

      // KPIs
      const T = D.totals, O = D.overview;
      const growth = B.map(x => ({ b: x, g: chg(D.psf[x][yi[0]], D.psf[x][yi[yi.length - 1]]) })).sort((p, q) => q.g - p.g);
      const pricey = B.slice().sort((p, q) => O[q].psf - O[p].psf)[0], busy = B.slice().sort((p, q) => O[q].n - O[p].n)[0];
      if (b === 'All') {
        document.getElementById('kpiPrimary').innerHTML =
          tile('Sales analysed', N(T.n), 'Cleaned from a 120,080-row sample') +
          tile('Value of those sales', usd(T.value), 'All five boroughs, 2018 to 2025') +
          tile('Median sale price', usdN(T.median), 'Whole period') +
          tile('Average price per sq ft', usdN(Math.round(T.psf)), 'Whole period');
        document.getElementById('kpiSecondary').innerHTML =
          tile('Fastest price per sq ft growth', growth[0].b, arrow(growth[0].g) + ' ' + first + ' to ' + last) +
          tile('Priciest borough per sq ft', pricey, usdN(Math.round(O[pricey].psf)) + ', ' + (O[pricey].psf / T.psf).toFixed(1) + '× the city average') +
          tile('Busiest borough', busy, (O[busy].n / T.n * 100).toFixed(0) + '% of all sales') +
          tile('Neighbourhoods', N(T.neighbourhoods), 'With at least one cleaned sale');
      } else {
        const o = O[b], ps = yi.map(i => D.psf[b][i]), pr = yi.map(i => D.price[b][i]);
        const rank = B.slice().sort((p, q) => O[q].psf - O[p].psf).indexOf(b) + 1;
        const topCls = D.cls.filter(r => r.borough === b).sort((p, q) => q.psf - p.psf)[0];
        const topNb = D.nb.filter(r => r.borough === b).sort((p, q) => q.n - p.n)[0];
        document.getElementById('kpiPrimary').innerHTML =
          tile('Sales analysed', N(o.n), (o.n / T.n * 100).toFixed(0) + '% of the city total') +
          tile('Average sale price', usd(o.avg), 'Whole period') +
          tile('Average price per sq ft', usdN(Math.round(o.psf)), arrow(chg(T.psf, o.psf)) + ' against the city') +
          tile('Median price per sq ft, ' + last, usdN(Math.round(ps[ps.length - 1])), arrow(chg(ps[0], ps[ps.length - 1])) + ' since ' + first, DB.sparkline(ps));
        document.getElementById('kpiSecondary').innerHTML =
          tile('Median sale price, ' + last, usd(pr[pr.length - 1]), arrow(chg(pr[0], pr[pr.length - 1])) + ' since ' + first, DB.sparkline(pr)) +
          tile('Rank by price per sq ft', rank + ' of 5', rank === 1 ? 'The priciest borough' : rank === 5 ? 'The most affordable borough' : 'Among the five boroughs') +
          tile('Busiest neighbourhood', topNb ? topNb.name : '—', topNb ? N(topNb.n) + ' sales' : 'None in the citywide top 15') +
          tile('Priciest building class', topCls ? topCls.cls : '—', topCls ? usdN(Math.round(topCls.psf)) + ' per sq ft' : '');
      }

      // Trend lines
      const idx = state.get('scale') === 'index';
      function lines(id, src, fmt, title) {
        ch[id].setOption(Object.assign(DB.base(c), {
          grid: { left: 8, right: 96, top: 16, bottom: 8, containLabel: true },
          xAxis: DB.catAxis(c, yrs, { boundaryGap: false }),
          yAxis: DB.valAxis(c, idx ? (v => v) : fmt, { scale: true }),
          tooltip: DB.tip(c, ps => '<span style="color:' + c.sub + '">' + ps[0].axisValueLabel + '</span>' + ps.slice().sort((p, q) => q.value - p.value).map(p => '<div><span style="display:inline-block;width:12px;height:2px;background:' + p.color + ';margin-right:6px;vertical-align:3px"></span><b>' + (idx ? p.value.toFixed(0) : fmt(p.value)) + '</b> ' + p.seriesName + '</div>').join('')),
          series: B.map(x => {
            const on = focus(c, x), raw = yi.map(i => src[x][i]);
            return { name: x, type: 'line', data: idx ? raw.map(v => +(v / raw[0] * 100).toFixed(1)) : raw,
              color: on ? bcol(c, x) : c.muted, z: on ? 3 : 1, symbolSize: on ? 6 : 3, lineStyle: { width: on ? 2.5 : 1.5 },
              endLabel: { show: true, color: on ? c.text : c.tert, fontSize: 11, formatter: p => p.seriesName } };
          }).concat(idx ? [{ type: 'line', data: [], markLine: { silent: true, symbol: 'none', lineStyle: { color: c.tert, type: 'solid', width: 1 }, label: { show: false }, data: [{ yAxis: 100 }] } }] : [])
        }), true);
        document.getElementById('n-' + id).textContent = idx ? title + ' indexed to ' + first + ' = 100, so growth compares across boroughs.' : title + ' per year.';
      }
      lines('cPsf', D.psf, v => '$' + N(Math.round(v)), 'Median price per square foot');
      lines('cPrice', D.price, usd, 'Median sale price');

      // YoY heatmap (diverging)
      const hy = yi.filter(i => i > 0);
      const cells = []; let mx = 1;
      B.forEach((x, r) => hy.forEach((i, k) => { const v = chg(D.psf[x][i - 1], D.psf[x][i]); mx = Math.max(mx, Math.abs(v)); cells.push({ value: [k, r, +v.toFixed(1)], itemStyle: { opacity: focus(c, x) ? 1 : 0.3 } }); }));
      if (!DB.setEmpty('cYoY', !hy.length, 'Pick at least two years to see year-on-year change.')) {
        const lim = Math.ceil(mx / 5) * 5;
        ch.cYoY.setOption(Object.assign(DB.base(c), {
          grid: { left: 8, right: 12, top: 8, bottom: 40, containLabel: true },
          tooltip: DB.tip(c, p => '<b>' + P(p.value[2]) + '</b> on ' + (+Y[hy[p.value[0]]] - 1) + '<br><span style="color:' + c.sub + '">' + B[p.value[1]] + ', ' + Y[hy[p.value[0]]] + '</span>', 'item'),
          xAxis: DB.catAxis(c, hy.map(i => Y[i])), yAxis: DB.catAxis(c, B, { inverse: true, axisLabel: { color: c.sub } }),
          visualMap: { min: -lim, max: lim, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 160, itemWidth: 10, calculable: false,
            inRange: { color: [c.s[3], c.raised, c.s[0]] }, textStyle: { color: c.tert, fontSize: 10 }, formatter: v => (v > 0 ? '+' : '') + Math.round(v) + '%' },
          series: [{ type: 'heatmap', data: cells, itemStyle: { borderColor: c.card, borderWidth: 3, borderRadius: 4 },
            label: { show: true, color: c.text, fontSize: 11, formatter: p => (p.value[2] > 0 ? '+' : '') + p.value[2].toFixed(0) + '%' } }]
        }), true);
      }

      // Borough bubble + share
      const maxAvg = Math.max(...B.map(x => O[x].avg));
      ch.cBubble.setOption(Object.assign(DB.base(c), {
        grid: { left: 8, right: 40, top: 24, bottom: 28, containLabel: true },
        tooltip: DB.tip(c, p => '<b>' + usdN(Math.round(p.value[1])) + '</b> per sq ft<br><b>' + N(p.value[0]) + '</b> sales<br><b>' + usd(p.value[2]) + '</b> average price<br><span style="color:' + c.sub + '">' + p.name + '</span>', 'item'),
        xAxis: DB.valAxis(c, v => C(v), { name: 'Sales', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: c.tert }, splitLine: { show: false } }),
        yAxis: DB.valAxis(c, v => '$' + C(v), { name: 'Average $ per sq ft', nameTextStyle: { color: c.tert, align: 'left' } }),
        series: [{ type: 'scatter', data: B.map(x => ({ name: x, value: [O[x].n, O[x].psf, O[x].avg],
          symbolSize: 18 + 46 * Math.sqrt(O[x].avg / maxAvg),
          itemStyle: { color: bcol(c, x), opacity: focus(c, x) ? 0.85 : 0.2, borderColor: c.card, borderWidth: 2 },
          label: { show: true, position: 'right', color: focus(c, x) ? c.text : c.tert, fontSize: 12, fontWeight: 500, formatter: x } })) }]
      }), true);
      const sh = document.getElementById('shareSplit'); sh.textContent = '';
      const bar = DB.el('div', { class: 'segbar', role: 'img', 'aria-label': 'Share of sales by borough' });
      const rows = DB.el('div', { class: 'cmp-rows' });
      B.slice().sort((p, q) => O[q].n - O[p].n).forEach(x => {
        const pct = O[x].n / T.n * 100;
        const d = DB.el('div'); d.style.flex = String(pct); d.style.background = bcol(c, x); d.style.opacity = focus(c, x) ? 1 : 0.3; d.title = x + ': ' + pct.toFixed(1) + '%'; bar.appendChild(d);
        const r = DB.el('div', { class: 'cmp-row' }); r.style.opacity = focus(c, x) ? 1 : 0.5;
        const i = DB.el('i'); i.style.background = bcol(c, x); r.appendChild(i);
        r.appendChild(DB.el('span', null, x + ', ' + N(O[x].n) + ' sales')); r.appendChild(DB.el('b', null, pct.toFixed(1) + '%'));
        rows.appendChild(r);
      });
      sh.appendChild(bar); sh.appendChild(rows);

      // Neighbourhoods
      const key = state.get('nb');
      const nbs = D.nb.filter(r => b === 'All' || r.borough === b).sort((p, q) => q[key] - p[key]);
      const lb = document.getElementById('nbList'); lb.textContent = '';
      const card = lb.closest('.card');
      if (!nbs.length) {
        lb.appendChild(DB.el('p', { class: 'kpi-sub', style: 'padding:24px 0' }, 'None of the 15 busiest neighbourhoods citywide are in ' + b + '. Pick another borough or All.'));
      } else {
        const max = Math.max(...nbs.map(r => r[key]));
        const box = DB.el('div', { class: 'meters' });
        nbs.forEach((r, k) => {
          const m = DB.el('div', { class: 'meter' }); m.style.cursor = 'default';
          const nm = DB.el('span', { class: 'nm', title: r.name });
          nm.appendChild(DB.el('span', null, (k + 1) + '. ' + r.name));
          const s = DB.el('small', null, r.borough); s.style.cssText = 'display:block;color:var(--text-tertiary);font-size:11.5px'; nm.appendChild(s);
          const tr = DB.el('span', { class: 'tr' }), fl = DB.el('span', { class: 'fl' });
          fl.style.display = 'block'; fl.style.width = (r[key] / max * 100).toFixed(1) + '%'; fl.style.background = bcol(c, r.borough);
          tr.appendChild(fl); m.appendChild(nm); m.appendChild(tr);
          m.appendChild(DB.el('span', { class: 'vl' }, key === 'n' ? N(r.n) : usd(r.avg)));
          box.appendChild(m);
        });
        lb.appendChild(box);
      }
      document.getElementById('n-nbList').textContent = (key === 'n' ? 'Ranked by number of sales' : 'Ranked by average sale price') + (b === 'All' ? '.' : ', ' + b + ' only.');
      const top5 = new Set(D.nb.slice().sort((p, q) => q.n - p.n).slice(0, 4).map(r => r.name));
      ch.cNbScatter.setOption(Object.assign(DB.base(c), {
        grid: { left: 8, right: 30, top: 24, bottom: 28, containLabel: true },
        tooltip: DB.tip(c, p => '<b>' + usd(p.value[1]) + '</b> average price<br><b>' + N(p.value[0]) + '</b> sales<br><span style="color:' + c.sub + '">' + esc(p.name) + ', ' + p.data.borough + '</span>', 'item'),
        xAxis: DB.valAxis(c, v => N(v), { name: 'Sales', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: c.tert }, scale: true, splitLine: { show: false } }),
        yAxis: DB.valAxis(c, v => '$' + C(v), { name: 'Average price', nameTextStyle: { color: c.tert, align: 'left' } }),
        series: [{ type: 'scatter', symbolSize: 13, data: D.nb.map(r => ({ name: r.name, borough: r.borough, value: [r.n, r.avg],
          itemStyle: { color: bcol(c, r.borough), opacity: focus(c, r.borough) ? 0.9 : 0.15, borderColor: c.card, borderWidth: 2 },
          label: { show: focus(c, r.borough) && (b !== 'All' || top5.has(r.name)), position: 'right', color: c.sub, fontSize: 10.5, formatter: r.name } })) }]
      }), true);

      // Building class dot plot
      const classes = Array.from(new Set(D.cls.map(r => r.cls))).sort((p, q) => {
        const a = D.cls.filter(r => r.cls === p), z = D.cls.filter(r => r.cls === q);
        return Math.max(...z.map(r => r.psf)) - Math.max(...a.map(r => r.psf));
      });
      ch.cTypes.setOption(Object.assign(DB.base(c), {
        legend: DB.legend(c, { data: B }),
        grid: { left: 8, right: 24, top: 32, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, p => '<b>' + usdN(Math.round(p.value[0])) + '</b> per sq ft<br><b>' + N(p.data.n) + '</b> sales<br><span style="color:' + c.sub + '">' + esc(p.value[1]) + ', ' + p.seriesName + '</span>', 'item'),
        xAxis: DB.valAxis(c, v => '$' + C(v)),
        yAxis: DB.catAxis(c, classes, { inverse: true, axisLabel: { color: c.sub }, splitLine: { show: true, lineStyle: { color: c.border } } }),
        series: B.map(x => ({ name: x, type: 'scatter', symbolSize: 13, color: bcol(c, x), z: focus(c, x) ? 3 : 1,
          data: D.cls.filter(r => r.borough === x).map(r => ({ value: [r.psf, r.cls], n: r.n, itemStyle: { opacity: focus(c, x) ? 0.95 : 0.15, borderColor: c.card, borderWidth: 2 } })) }))
      }), true);

      tbl.set(D.cls.filter(r => b === 'All' || r.borough === b));
    }
    state.on(render); DB.onTheme(render); render();
  }
})();
