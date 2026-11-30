/* Sakleshpur search interest: Google Trends dashboard on the shared DB scaffold. */
(function () {
  'use strict';
  try {
    if (typeof echarts === 'undefined') throw new Error('the chart library did not load.');
    start();
  } catch (err) { DB.fatal(err); }

  function start() {
    const D = JSON.parse(document.getElementById('dashboard-data').textContent);
    const N = DB.fmtNum, esc = DB.esc;
    const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mLab = ym => MN[+ym.slice(5) - 1] + ' ' + ym.slice(0, 4);
    const YEARS = Array.from(new Set(D.dates.map(d => d.slice(0, 4))));
    const PARTIAL_YEAR = YEARS[YEARS.length - 1];
    const GROUPS = Object.keys(D.groups);
    const groupLabel = g => g.replace(' (raw, own scale)', '');

    const state = DB.createState({ from: YEARS[0], to: PARTIAL_YEAR, group: GROUPS[0] });
    (function validate() {
      const s = state.all(), fix = {};
      if (!YEARS.includes(s.from)) fix.from = YEARS[0];
      if (!YEARS.includes(s.to)) fix.to = PARTIAL_YEAR;
      if (!GROUPS.includes(s.group)) fix.group = GROUPS[0];
      if (Object.keys(fix).length) state.set(fix);
    })();
    DB.initTheme(); DB.initCollapsibles(); DB.initTabs();
    DB.initBar({
      state,
      filters: [
        { key: 'from', label: 'From', type: 'select', options: YEARS.map(y => ({ v: y, l: 'From ' + y })) },
        { key: 'to', label: 'To', type: 'select', options: YEARS.map(y => ({ v: y, l: 'To ' + y + (y === PARTIAL_YEAR ? ' (to Aug)' : '') })) },
        { key: 'group', label: 'Search group', chip: 'Group', type: 'select', options: GROUPS.map(g => ({ v: g, l: groupLabel(g) })) }
      ]
    });

    const ch = {};
    [['cLine', 0.3], ['cHeat', 0.42], ['cSeason', 0.9], ['cYear', 0.55], ['cMonthYoY', 0.55], ['cMomentum', 0.32], ['cVilla', 0.6]]
      .forEach(([id, r]) => { ch[id] = DB.chart(id, { ratio: r, min: 230, max: 460 }); });
    const partialDecal = c => ({ color: c.hatch, dashArrayX: [1, 0], dashArrayY: [2, 4], rotation: -Math.PI / 4 });
    const avg = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);

    function kpis() {
      const s = D.sakleshpur, n = s.length;
      const last = s[n - 1], yearAgo = s[n - 13];
      const l12 = avg(s.slice(-12)), p12 = avg(s.slice(-24, -12));
      const peakI = s.indexOf(Math.max(...s));
      const si = D.seasonal_index, sMax = Math.max(...si), sIdx = si.indexOf(sMax);
      const sak = D.re_summary.filter(r => r.group === 'sakleshpur');
      const active = sak.filter(r => r.nonzero_months > 3).length;
      const tile = (label, value, sub, spark) => '<div class="kpi"><div class="kpi-label">' + esc(label) + '</div><div class="kpi-value">' + esc(value) + '</div><div class="kpi-foot"><div class="kpi-sub">' + sub + '</div>' + (spark || '') + '</div></div>';
      const d = (last - yearAgo) / yearAgo * 100, m = (l12 - p12) / p12 * 100;
      const cls = v => v >= 0 ? 'up' : 'down';
      document.getElementById('kpiPrimary').innerHTML =
        tile('Latest month', N(last), '<span class="' + cls(d) + '">' + (d >= 0 ? '▲ ' : '▼ ') + DB.fmtPct(d) + '</span> on ' + mLab(D.dates[n - 13]), DB.sparkline(s.slice(-24))) +
        tile('Last 12 months against the 12 before', DB.fmtPct(m), 'Average index ' + l12.toFixed(1) + ' against ' + p12.toFixed(1)) +
        tile('Busiest month of the year', MN[sIdx], Math.round(sMax - 100) + '% above an average month; peak was ' + mLab(D.dates[peakI])) +
        tile('Property terms with a pulse', active + ' of ' + sak.length, 'Sakleshpur property searches seen in more than 3 of 61 months');
    }

    function render() {
      if (state.get('from') > state.get('to')) { state.set({ to: state.get('from') }); return; }
      const c = DB.colors();
      const keep = D.dates.map(d => d.slice(0, 4) >= state.get('from') && d.slice(0, 4) <= state.get('to'));
      const idx = D.dates.map((_, i) => i).filter(i => keep[i]);
      kpis();

      ch.cLine.setOption(Object.assign(DB.base(c), {
        legend: DB.legend(c, { data: ['Monthly interest', '12-month average'] }),
        grid: { left: 8, right: 30, top: 32, bottom: 34, containLabel: true },
        dataZoom: DB.zoom(c),
        xAxis: DB.catAxis(c, idx.map(i => mLab(D.dates[i])), { boundaryGap: false }),
        yAxis: DB.valAxis(c, v => v, { min: 0, max: 100 }),
        tooltip: DB.tip(c, ps => '<span style="color:' + c.sub + '">' + ps[0].axisValueLabel + '</span>' + ps.filter(p => p.value != null).map(p => '<div><b>' + (+p.value).toFixed(0) + '</b> ' + p.seriesName.toLowerCase() + '</div>').join('')),
        series: [
          { name: 'Monthly interest', type: 'line', data: idx.map(i => D.sakleshpur[i]), color: c.s[2], symbol: 'none', lineStyle: { width: 1.5 }, areaStyle: { opacity: 0.1 } },
          { name: '12-month average', type: 'line', data: idx.map(i => D.trend[i]), color: c.s[1], symbol: 'none', lineStyle: { width: 2.5 }, connectNulls: false }
        ]
      }), true);

      const ys = YEARS.filter(y => y >= state.get('from') && y <= state.get('to'));
      const cells = [];
      D.dates.forEach((d, i) => { const y = ys.indexOf(d.slice(0, 4)); if (y >= 0) cells.push([+d.slice(5) - 1, y, D.sakleshpur[i]]); });
      ch.cHeat.setOption(Object.assign(DB.base(c), {
        grid: { left: 8, right: 12, top: 8, bottom: 40, containLabel: true },
        tooltip: DB.tip(c, p => '<b>' + p.value[2] + '</b> index<br><span style="color:' + c.sub + '">' + MN[p.value[0]] + ' ' + ys[p.value[1]] + '</span>', 'item'),
        xAxis: DB.catAxis(c, MN), yAxis: DB.catAxis(c, ys, { inverse: true, axisLabel: { color: c.sub } }),
        visualMap: { min: 30, max: 100, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 140, itemWidth: 10, calculable: false, inRange: { color: c.seq.slice() }, textStyle: { color: c.tert, fontSize: 10 } },
        series: [{ type: 'heatmap', data: cells.map(v => ({ value: v, label: { color: (v[2] - 30) / 70 > 0.55 ? c.bg : c.text } })), itemStyle: { borderColor: c.card, borderWidth: 3, borderRadius: 4 },
          label: { show: true, fontSize: 10.5, formatter: p => p.value[2].toFixed(0) } }]
      }), true);

      const dev = D.seasonal_index.map(v => +(v - 100).toFixed(1));
      ch.cSeason.setOption(Object.assign(DB.base(c), {
        grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => '<b>' + DB.fmtPct(ps[0].value, 0) + '</b> against an average month<br><span style="color:' + c.sub + '">' + ps[0].name + '</span>'),
        xAxis: DB.catAxis(c, D.seasonal_months, { axisLabel: { color: c.tert, interval: 0, fontSize: 10.5 } }),
        yAxis: DB.valAxis(c, v => (v > 0 ? '+' : '') + v + '%'),
        series: [{ type: 'bar', barMaxWidth: 22, data: dev.map(v => ({ value: v, itemStyle: { color: v >= 0 ? c.s[0] : c.s[3], borderRadius: v >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3] } })) }]
      }), true);

      const yi = D.years.map((y, i) => i).filter(i => ys.includes(D.years[i]));
      ch.cYear.setOption(Object.assign(DB.base(c), {
        grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => { const i = yi[ps[0].dataIndex]; return '<b>' + D.yearly_avg[i] + '</b> average index<br><span style="color:' + c.sub + '">' + D.years[i] + ', ' + D.yearly_count[i] + ' months</span>'; }),
        xAxis: DB.catAxis(c, yi.map(i => D.years[i])), yAxis: DB.valAxis(c, v => v, { min: 0 }),
        series: [{ type: 'bar', barMaxWidth: 46, data: yi.map(i => ({ value: D.yearly_avg[i], itemStyle: D.years[i] === PARTIAL_YEAR ? { color: c.muted, decal: partialDecal(c), borderRadius: [4, 4, 0, 0] } : { color: c.s[2], borderRadius: [4, 4, 0, 0] } })) }]
      }), true);

      const yo = idx.filter(i => i >= 12).map(i => ({ m: D.dates[i], v: D.sakleshpur[i] - D.sakleshpur[i - 12] }));
      if (!DB.setEmpty('cMonthYoY', !yo.length, 'Pick a range that ends in 2022 or later; the first year has nothing to compare against.')) {
        ch.cMonthYoY.setOption(Object.assign(DB.base(c), {
          grid: { left: 8, right: 30, top: 16, bottom: 8, containLabel: true },
          tooltip: DB.tip(c, ps => { const r = yo[ps[0].dataIndex]; return '<b>' + (r.v > 0 ? '+' : '') + r.v.toFixed(0) + '</b> index points<br><span style="color:' + c.sub + '">' + mLab(r.m) + ' against a year earlier</span>'; }),
          xAxis: DB.catAxis(c, yo.map(r => mLab(r.m))), yAxis: DB.valAxis(c, v => (v > 0 ? '+' : '') + v),
          series: [{ type: 'bar', barCategoryGap: '20%', data: yo.map(r => ({ value: r.v, itemStyle: { color: r.v >= 0 ? c.s[0] : c.s[3] } })) }]
        }), true);
      }

      const g = D.groups[state.get('group')];
      const kws = g.keywords.map((k, i) => ({ k, a: g.prior12[i], b: g.last12[i] })).sort((x, y) => (y.b - y.a) / (y.a || 1) - (x.b - x.a) / (x.a || 1));
      document.getElementById('t-cMomentum').textContent = 'Momentum: ' + groupLabel(state.get('group')).toLowerCase();
      ch.cMomentum.setOption(Object.assign(DB.base(c), {
        legend: DB.legend(c, { data: ['Prior 12 months', 'Last 12 months'] }),
        grid: { left: 8, right: 64, top: 32, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, p => '<b>' + p.value[0].toFixed(2) + '</b> average index<br><span style="color:' + c.sub + '">' + esc(p.value[1]) + ', ' + p.seriesName.toLowerCase() + '</span>', 'item'),
        xAxis: DB.valAxis(c, v => v, { scale: true }),
        yAxis: DB.catAxis(c, kws.map(r => r.k), { inverse: true, axisLabel: { color: c.sub } }),
        series: kws.map(r => ({ type: 'line', silent: true, symbol: 'none', z: 1, lineStyle: { color: c.muted, width: 4 }, data: [[r.a, r.k], [r.b, r.k]], tooltip: { show: false } })).concat([
          { name: 'Prior 12 months', type: 'scatter', symbolSize: 12, color: c.tert, z: 3, itemStyle: { borderColor: c.card, borderWidth: 2 }, data: kws.map(r => [r.a, r.k]) },
          { name: 'Last 12 months', type: 'scatter', symbolSize: 12, z: 3, color: c.s[2], itemStyle: { borderColor: c.card, borderWidth: 2 },
            data: kws.map(r => ({ value: [r.b, r.k], itemStyle: { color: r.b >= r.a ? c.s[0] : c.s[3] } })) },
          { type: 'scatter', silent: true, symbolSize: 0, z: 4, tooltip: { show: false },
            data: kws.map(r => ({ value: [Math.max(r.a, r.b), r.k], ch: r.a ? (r.b - r.a) / r.a * 100 : null })),
            label: { show: true, position: 'right', distance: 12, color: c.text, fontWeight: 600, fontSize: 11.5, formatter: p => p.data.ch == null ? 'new' : DB.fmtPct(p.data.ch, 0) } }
        ])
      }), true);

      // Real-estate keyword pulse (meter list, two groups)
      const box = document.getElementById('reList'); box.textContent = '';
      const leg = DB.el('div', { class: 'legend', style: 'margin-bottom:8px' });
      [['Sakleshpur terms', c.s[2]], ['Coorg benchmark', c.s[1]]].forEach(([t, col]) => { const s = DB.el('span'); const i = DB.el('i'); i.style.background = col; s.appendChild(i); s.appendChild(document.createTextNode(t)); leg.appendChild(s); });
      box.appendChild(leg);
      const meters = DB.el('div', { class: 'meters' });
      D.re_summary.slice().sort((a, b) => b.nonzero_months - a.nonzero_months || b.overall_avg - a.overall_avg).forEach(r => {
        const row = DB.el('div', { class: 'meter' }); row.style.cursor = 'default';
        row.appendChild(DB.el('span', { class: 'nm', title: r.keyword }, r.keyword));
        const tr = DB.el('span', { class: 'tr' }), fl = DB.el('span', { class: 'fl' });
        fl.style.display = 'block'; fl.style.width = (r.nonzero_months / 61 * 100).toFixed(1) + '%';
        fl.style.background = r.group === 'coorg' ? c.s[1] : c.s[2];
        tr.appendChild(fl); row.appendChild(tr);
        row.appendChild(DB.el('span', { class: 'vl' }, r.nonzero_months ? r.nonzero_months + ' mo' : 'none'));
        meters.appendChild(row);
      });
      box.appendChild(meters);

      ch.cVilla.setOption(Object.assign(DB.base(c), {
        grid: { left: 8, right: 30, top: 16, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => '<b>' + ps[0].value + '</b> index<br><span style="color:' + c.sub + '">' + ps[0].axisValueLabel + '</span>'),
        xAxis: DB.catAxis(c, D.re_dates.map(mLab), { boundaryGap: false }), yAxis: DB.valAxis(c, v => v, { min: 0 }),
        series: [{ type: 'line', step: 'middle', data: D.re_villa_series, color: c.s[2], symbol: 'none', lineStyle: { width: 1.5 }, areaStyle: { opacity: 0.15 } }]
      }), true);
    }
    state.on(render); DB.onTheme(render); render();
  }
})();
