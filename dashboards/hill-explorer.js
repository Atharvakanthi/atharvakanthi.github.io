/* Hill markets: explore by year and category.
   Reads the aggregate cube (hill-cube.js) and follows the page's Market filter.
   If the cube is not present the section stays hidden. */
(function () {
  'use strict';
  function boot() {
    const X = window.HILL, CUBE = window.HILL_CUBE, sec = document.getElementById('explore');
    if (!sec) return;
    if (!CUBE || !X || typeof echarts === 'undefined') { sec.hidden = true; document.querySelectorAll('.tab-explore').forEach(t => t.hidden = true); return; }
    sec.hidden = false; document.querySelectorAll('.tab-explore').forEach(t => t.hidden = false);

    const N = DB.fmtNum, esc = DB.esc, state = X.state;
    const MK = CUBE.markets.map(m => m.id), MN = CUBE.markets.map(m => m.name);
    const YEARS = CUBE.years, CATS = CUBE.cats, PART = CUBE.partialYear;
    const V = CUBE.videos.map(r => ({ m: r[0], y: r[1], c: r[2], f: r[3], n: r[4], v: r[5], l: r[6], k: r[7], lw: r[8] }));
    const S = CUBE.sent.map(r => ({ m: r[0], y: r[1], c: r[2], s: r[3], n: r[4] }));
    const yl = y => (y === PART ? y + ' to ' + new Date(CUBE.asof).toLocaleString('en', { month: 'short' }) : String(y));

    /* controls */
    const xf = document.getElementById('xf'), xt = document.getElementById('xt'), xc = document.getElementById('xc'), xr = document.getElementById('xr');
    const fill = (sel, opts) => { sel.textContent = ''; opts.forEach(o => sel.appendChild(DB.el('option', { value: o[0] }, o[1]))); };
    fill(xf, [['', 'First year']].concat(YEARS.map(y => [String(y), String(y)])));
    fill(xt, [['', 'Latest year']].concat(YEARS.map(y => [String(y), yl(y)])));
    fill(xc, [['', 'All categories']].concat(CATS.map(c => [c, c])));
    const sync = () => { xf.value = state.get('yf') || ''; xt.value = state.get('yt') || ''; xc.value = state.get('ecat') || ''; };
    xf.addEventListener('change', () => state.set({ yf: xf.value })); xt.addEventListener('change', () => state.set({ yt: xt.value }));
    xc.addEventListener('change', () => state.set({ ecat: xc.value }));
    xr.addEventListener('click', () => state.set({ yf: '', yt: '', ecat: '' }));

    /* selection */
    function sel() {
      const mk = state.get('market');
      const ms = mk === 'compare' || !MK.includes(mk) ? MK.map((_, i) => i) : [MK.indexOf(mk)];
      let a = +state.get('yf') || YEARS[0], b = +state.get('yt') || YEARS[YEARS.length - 1];
      if (a > b) { const t = a; a = b; b = t; }
      const cat = state.get('ecat') ? CATS.indexOf(state.get('ecat')) : -1;
      return { ms, a, b, cat, mk };
    }
    const inScope = (r, s, useCat) => s.ms.includes(r.m) && r.y >= s.a && r.y <= s.b && (!useCat || s.cat < 0 || r.c === s.cat);
    const sum = (rows, k) => rows.reduce((t, r) => t + r[k], 0);
    const pct = (a, b) => b ? a / b * 100 : null;

    const spec = { xVideos: 0.5, xViews: 0.9, xHeat: 0.52, xFmt: 0.9, xSent: 0.62, xEng: 0.62 };
    const charts = {};
    Object.entries(spec).forEach(([id, ratio]) => { charts[id] = DB.chart(id, { ratio, min: 230, max: 440 }); });
    const set = (id, o) => charts[id].setOption(o, true);
    const sentCols = c => [c.seq[3], c.muted, c.tert, c.neg];
    const dim = (s, ci) => (s.cat >= 0 && ci !== s.cat ? 0.3 : 1);

    function render() {
      sync();
      const c = DB.colors(), s = sel();
      const scope = V.filter(r => inScope(r, s, true));
      const scopeAllCats = V.filter(r => inScope(r, s, false));
      const scopeSent = S.filter(r => inScope(r, s, true));
      const years = YEARS.filter(y => y >= s.a && y <= s.b);
      const who = s.mk === 'compare' || !MK.includes(s.mk) ? 'the three markets combined' : MN[MK.indexOf(s.mk)];
      const rangeTxt = (s.a === s.b ? yl(s.a) : yl(s.a) + ' to ' + yl(s.b)) + (s.cat >= 0 ? ', ' + CATS[s.cat] : '');
      document.getElementById('s-explore').textContent = 'Showing ' + who + ', ' + rangeTxt + '. The Market filter above chooses the market; year and category are set here.';
      sec.querySelector('.xcount').textContent = N(sum(scope, 'n')) + ' videos in view';

      /* KPIs */
      const vids = sum(scope, 'n'), views = sum(scope, 'v');
      const eng = pct(sum(scope, 'l') + sum(scope, 'k'), views);
      const sTot = sum(scopeSent, 'n'), sPos = sum(scopeSent.filter(r => r.s === 0), 'n');
      const tile = (label, value, sub) => '<div class="kpi"><div class="kpi-label">' + esc(label) + '</div><div class="kpi-value">' + esc(value) + '</div><div class="kpi-foot"><div class="kpi-sub">' + sub + '</div></div></div>';
      document.getElementById('xKpis').innerHTML =
        tile('Videos', N(vids), 'uploaded in the range') +
        tile('Views', DB.fmtCompact(views), 'lifetime views of those videos') +
        tile('Views per video', vids ? DB.fmtCompact(views / vids) : '—', 'average, so a few hits lift it') +
        tile('Likes and comments per 100 views', eng == null ? '—' : eng.toFixed(1), 'a measure of how engaged viewers are') +
        tile('Positive comments', sTot ? (sPos / sTot * 100).toFixed(0) + '%' : '—', sTot ? N(sTot) + ' scored comments' : 'no scored comments in range');
      const empty = !vids;
      Object.keys(charts).forEach(id => DB.setEmpty(id, empty, 'No videos match this range and category. Widen the years or clear the category.'));
      if (empty) return;

      /* 1. videos per year, top categories stacked */
      const byCat = CATS.map((_, i) => sum(scopeAllCats.filter(r => r.c === i), 'n'));
      const order = CATS.map((_, i) => i).filter(i => byCat[i] > 0).sort((a, b) => byCat[b] - byCat[a]);
      const top = (s.cat >= 0 ? [s.cat] : order.slice(0, 4));
      const stackSeries = top.map((ci, k) => ({ name: CATS[ci], type: 'bar', stack: 'v', barMaxWidth: 34, color: c.s[k % c.s.length], itemStyle: { borderColor: c.card, borderWidth: 1 },
        data: years.map(y => sum(scope.filter(r => r.y === y && r.c === ci), 'n')) }));
      if (s.cat < 0) stackSeries.push({ name: 'Other categories', type: 'bar', stack: 'v', barMaxWidth: 34, color: c.muted, itemStyle: { borderColor: c.card, borderWidth: 1 },
        data: years.map(y => sum(scope.filter(r => r.y === y && !top.includes(r.c)), 'n')) });
      set('xVideos', Object.assign(DB.base(c), {
        legend: DB.legend(c), grid: { left: 8, right: 16, top: 34, bottom: 8, containLabel: true },
        xAxis: DB.catAxis(c, years.map(yl)), yAxis: DB.valAxis(c),
        tooltip: DB.tip(c, ps => '<div style="color:' + c.sub + '">' + ps[0].axisValueLabel + '</div>' + ps.filter(p => p.value).map(p => '<div><b>' + N(p.value) + '</b> ' + esc(p.seriesName) + '</div>').join('') + '<div style="color:' + c.sub + ';margin-top:4px">' + N(ps.reduce((t, p) => t + p.value, 0)) + ' in total</div>'),
        series: stackSeries
      }));

      /* 2. views per video by year, one line per market */
      const lineOf = mi => years.map(y => { const rs = scope.filter(r => r.m === mi && r.y === y); const n = sum(rs, 'n'); return n >= 20 ? Math.round(sum(rs, 'v') / n) : null; });
      set('xViews', Object.assign(DB.base(c), {
        legend: s.ms.length > 1 ? DB.legend(c) : { show: false }, grid: { left: 8, right: 16, top: s.ms.length > 1 ? 34 : 18, bottom: 8, containLabel: true },
        xAxis: DB.catAxis(c, years.map(yl), { boundaryGap: false }), yAxis: DB.valAxis(c),
        tooltip: DB.tip(c, ps => '<div style="color:' + c.sub + '">' + ps[0].axisValueLabel + '</div>' + ps.map(p => '<div><b>' + (p.value == null ? 'too few videos' : N(p.value)) + '</b> ' + esc(p.seriesName) + '</div>').join('')),
        series: s.ms.map((mi, k) => ({ name: MN[mi], type: 'line', symbolSize: 6, lineStyle: { width: 2 }, color: c.s[mi % c.s.length], connectNulls: false, data: lineOf(mi) }))
      }));

      /* 3. category mix by year, share of that year's videos */
      const cellsC = CATS.map((_, i) => i).filter(i => byCat[i] > 0);
      const cells = []; let mx = 1;
      years.forEach((y, xi) => {
        const tot = sum(scopeAllCats.filter(r => r.y === y), 'n');
        cellsC.forEach((ci, yi) => { const p = tot ? sum(scopeAllCats.filter(r => r.y === y && r.c === ci), 'n') / tot * 100 : 0; mx = Math.max(mx, p); cells.push([xi, yi, p, tot]); });
      });
      set('xHeat', Object.assign(DB.base(c), {
        grid: { left: 8, right: 16, top: 6, bottom: 52, containLabel: true },
        tooltip: DB.tip(c, p => '<b>' + p.value[2].toFixed(1) + '%</b> of ' + yl(years[p.value[0]]) + ' uploads<br><span style="color:' + c.sub + '">' + esc(CATS[cellsC[p.value[1]]]) + ', out of ' + N(p.value[3]) + ' videos</span>', 'item'),
        xAxis: DB.catAxis(c, years.map(yl), { axisLabel: { color: c.sub } }), yAxis: DB.catAxis(c, cellsC.map(i => CATS[i]), { inverse: true, axisLabel: { color: c.sub, interval: 0 } }),
        visualMap: { dimension: 2, min: 0, max: mx, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 140, itemWidth: 10, calculable: false, inRange: { color: c.seq.slice() }, textStyle: { color: c.tert, fontSize: 10 }, formatter: v => v.toFixed(0) + '%' },
        series: [{ type: 'heatmap', data: cells.map(d => ({ value: d, itemStyle: { opacity: dim(s, cellsC[d[1]]) }, label: { color: d[2] / mx > 0.55 ? c.bg : c.text } })),
          label: { show: years.length <= 9, fontSize: 10.5, formatter: p => (p.value[2] >= 1 ? p.value[2].toFixed(0) + '%' : '') }, itemStyle: { borderColor: c.card, borderWidth: 2, borderRadius: 3 } }]
      }));

      /* 4. format: share of videos with a known format that are Shorts */
      const known = years.map(y => scope.filter(r => r.y === y && r.f !== 2));
      const covered = pct(sum(scope.filter(r => r.f !== 2), 'n'), vids);
      document.getElementById('n-xFmt').textContent = 'Share of uploads that are Shorts, among videos whose length is known (' + (covered == null ? 0 : covered.toFixed(0)) + '% of the videos in view). Hollow dots rest on fewer than 30 videos.';
      const shortShare = known.map(rs => { const n = sum(rs, 'n'); return n ? pct(sum(rs.filter(r => r.f === 1), 'n'), n) : null; });
      const smallN = known.map(rs => sum(rs, 'n') < 30);
      set('xFmt', Object.assign(DB.base(c), {
        grid: { left: 8, right: 16, top: 18, bottom: 8, containLabel: true },
        xAxis: DB.catAxis(c, years.map(yl), { boundaryGap: false }), yAxis: DB.valAxis(c, v => v + '%', { min: 0, max: 100 }),
        tooltip: DB.tip(c, ps => '<div style="color:' + c.sub + '">' + ps[0].axisValueLabel + '</div><b>' + (ps[0].value == null ? 'no data' : ps[0].value.toFixed(0) + '%') + '</b> Shorts<div style="color:' + c.sub + '">' + N(sum(known[ps[0].dataIndex], 'n')) + ' videos with a known length</div>'),
        series: [{ type: 'line', color: c.s[2], symbolSize: 8, lineStyle: { width: 2 }, connectNulls: false,
          data: shortShare.map((v, i) => ({ value: v, itemStyle: smallN[i] ? { color: c.card, borderColor: c.s[2], borderWidth: 2 } : {} })) }]
      }));

      /* 5. sentiment by category, 100% columns */
      const sCats = CATS.map((_, i) => i).filter(i => sum(S.filter(r => inScope(r, s, false) && r.c === i), 'n') >= 100);
      const labs = ['Positive', 'Neutral', 'Mixed', 'Negative'], sc = sentCols(c);
      const share = (ci, li) => { const rs = S.filter(r => inScope(r, s, false) && r.c === ci); const t = sum(rs, 'n'); return t ? +(sum(rs.filter(r => r.s === li), 'n') / t * 100).toFixed(1) : 0; };
      document.getElementById('n-xSent').textContent = 'Share of scored comments by label, for categories with at least 100 scored comments in the range.';
      if (!sCats.length) DB.setEmpty('xSent', true, 'Fewer than 100 scored comments in this range. Widen the years.');
      else set('xSent', Object.assign(DB.base(c), {
        legend: DB.legend(c), grid: { left: 8, right: 16, top: 34, bottom: 8, containLabel: true },
        xAxis: DB.catAxis(c, sCats.map(i => CATS[i]), { axisLabel: { color: c.sub, interval: 0, rotate: 35, overflow: 'truncate', width: 84, fontSize: 11 } }), yAxis: DB.valAxis(c, v => v + '%', { max: 100 }),
        tooltip: DB.tip(c, ps => '<div style="color:' + c.sub + '">' + esc(ps[0].axisValueLabel) + '</div>' + ps.map(p => '<div><b>' + p.value + '%</b> ' + p.seriesName.toLowerCase() + '</div>').join('')),
        series: labs.map((name, li) => ({ name, type: 'bar', stack: 's', barMaxWidth: 36, color: sc[li], itemStyle: { borderColor: c.card, borderWidth: 1 }, data: sCats.map(ci => ({ value: share(ci, li), itemStyle: { opacity: dim(s, ci) } })) }))
      }));

      /* 6. engagement by category, lollipop */
      const eC = CATS.map((_, i) => i).filter(i => sum(scopeAllCats.filter(r => r.c === i), 'n') >= 30);
      const eVal = eC.map(ci => { const rs = scopeAllCats.filter(r => r.c === ci); return +pct(sum(rs, 'l') + sum(rs, 'k'), sum(rs, 'v')).toFixed(2); });
      document.getElementById('n-xEng').textContent = 'Likes plus comments for every 100 views, for categories with at least 30 videos in the range.';
      if (!eC.length) DB.setEmpty('xEng', true, 'No category has 30 videos in this range.');
      else set('xEng', Object.assign(DB.base(c), {
        grid: { left: 8, right: 12, top: 20, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => { const i = ps[0].dataIndex; return '<b>' + eVal[i].toFixed(1) + '</b> per 100 views<br><span style="color:' + c.sub + '">' + esc(CATS[eC[i]]) + ', ' + N(sum(scopeAllCats.filter(r => r.c === eC[i]), 'n')) + ' videos</span>'; }),
        xAxis: DB.catAxis(c, eC.map(i => CATS[i]), { axisLabel: { color: c.sub, interval: 0, rotate: 40, overflow: 'truncate', width: 80, fontSize: 11 } }), yAxis: DB.valAxis(c, v => v.toFixed(1)),
        series: [
          { type: 'bar', barWidth: 2, silent: true, data: eVal.map((v, i) => ({ value: v, itemStyle: { color: c.muted, opacity: dim(s, eC[i]) } })) },
          { type: 'scatter', symbolSize: 12, data: eVal.map((v, i) => ({ value: v, itemStyle: { color: s.cat === eC[i] ? c.accent : c.s[0], borderColor: c.card, borderWidth: 2, opacity: dim(s, eC[i]) } })) }
        ]
      }));
    }
    state.on(render); DB.onTheme(render); render();
  }
  window.addEventListener('DOMContentLoaded', () => setTimeout(boot, 0));
})();
