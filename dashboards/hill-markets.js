/* Hill markets on YouTube: Coorg, Chikmagalur and Sakleshpur in one dashboard. */
(function () {
  'use strict';
  try {
    if (typeof echarts === 'undefined') throw new Error('the chart library did not load.');
    start();
  } catch (err) { DB.fatal(err); }

  function start() {
    const D = JSON.parse(document.getElementById('dashboard-data').textContent);
    const M = D.markets, KEYS = ['coorg', 'chikmagalur', 'sakleshpur'];
    const N = DB.fmtNum, C = DB.fmtCompact, esc = DB.esc;
    const PARTIAL_YEAR = '2026';
    const CATS = Array.from(new Set(KEYS.flatMap(k => M[k].cats.map(c => c.cat)))).sort();

    const state = DB.createState({ market: 'compare', cat: '', demand: 'median', yf: '', yt: '', ecat: '' });
    window.HILL = { state, KEYS, M };
    (function validate() {
      const s = state.all(), fix = {};
      if (!['compare'].concat(KEYS).includes(s.market)) fix.market = 'compare';
      if (s.cat && !CATS.includes(s.cat)) fix.cat = '';
      if (!['median', 'avg'].includes(s.demand)) fix.demand = 'median';
      if (Object.keys(fix).length) state.set(fix);
    })();

    DB.initTheme(); DB.initCollapsibles(); DB.initTabs();
    DB.initBar({
      state,
      filters: [
        { key: 'market', label: 'Market', type: 'seg', options: [{ v: 'compare', l: 'Compare all' }].concat(KEYS.map(k => ({ v: k, l: M[k].name }))) },
        { key: 'cat', label: 'Highlight category', chip: 'Highlight', type: 'select', options: [{ v: '', l: 'No category highlighted' }].concat(CATS.map(c => ({ v: c, l: c }))) }
      ]
    });
    const demandSeg = document.getElementById('demandBy');
    demandSeg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => state.set({ demand: b.dataset.v })));

    /* ---------- helpers ---------- */
    const mcol = (c, k) => c.s[KEYS.indexOf(k)];
    const hl = () => state.get('cat');
    const dimIf = (c, name) => hl() && name !== hl() ? 0.28 : 1;
    const pctFmt = v => v.toFixed(v >= 10 ? 0 : 1) + '%';
    function parseViews(s) { const m = /([\d.]+)\s*([KMB]?)/.exec(s || ''); return m ? parseFloat(m[1]) * ({ K: 1e3, M: 1e6, B: 1e9 }[m[2]] || 1) : null; }
    const catShare = (m, name) => (m.cats.find(c => c.cat === name) || {}).share;
    const partialDecal = c => ({ color: c.hatch, dashArrayX: [1, 0], dashArrayY: [2, 4], rotation: -Math.PI / 4 });
    const sentColors = c => ({ pos: c.seq[3], neu: c.muted, mix: c.tert, neg: c.neg });
    const wrapCat = { overflow: 'break', width: 64, interval: 0, fontSize: 11 };
    function set(id, opt) { charts[id].setOption(opt, true); }
    function tile(label, value, sub, spark) {
      return '<div class="kpi"><div class="kpi-label">' + esc(label) + '</div><div class="kpi-value">' + esc(value) + '</div><div class="kpi-foot"><div class="kpi-sub">' + sub + '</div>' + (spark || '') + '</div></div>';
    }
    function cmpTile(label, values, c) {
      return '<div class="kpi"><div class="kpi-label">' + esc(label) + '</div><div class="cmp-rows">' + KEYS.map((k, i) =>
        '<div class="cmp-row"><i style="background:' + c.s[i] + '"></i><span>' + esc(M[k].name) + '</span><b>' + esc(values[i]) + '</b></div>').join('') + '</div></div>';
    }
    function segbar(el, parts) {
      el.textContent = '';
      const bar = DB.el('div', { class: 'segbar', role: 'img', 'aria-label': parts.map(p => p.name + ' ' + pctFmt(p.pct)).join(', ') });
      parts.forEach(p => { const d = DB.el('div'); d.style.flex = String(Math.max(p.pct, 0.6)); d.style.background = p.color; d.title = p.name + ': ' + pctFmt(p.pct); bar.appendChild(d); });
      el.appendChild(bar);
      const list = DB.el('div', { class: 'cmp-rows' });
      parts.forEach(p => {
        const r = DB.el('div', { class: 'cmp-row' });
        const i = DB.el('i'); i.style.background = p.color; r.appendChild(i);
        r.appendChild(DB.el('span', { title: p.name }, p.name + (p.extra ? ', ' + p.extra : '')));
        r.appendChild(DB.el('b', null, pctFmt(p.pct)));
        list.appendChild(r);
      });
      el.appendChild(list);
    }
    function meterList(el, rows, c, color) {
      el.textContent = '';
      const max = Math.max(1, ...rows.map(r => r.v));
      const box = DB.el('div', { class: 'meters' });
      rows.forEach(r => {
        const on = hl() && r.cat === hl();
        const b = DB.el('div', { class: 'meter' + (on ? ' on' : '') });
        b.style.cursor = 'default';
        b.style.opacity = r.cat ? dimIf(c, r.cat) : 1;
        const nm = DB.el('span', { class: 'nm', title: r.name + (r.sub ? ', ' + r.sub : '') });
        nm.appendChild(DB.el('span', null, r.name));
        if (r.sub) { const s = DB.el('small', null, r.sub); s.style.cssText = 'display:block;color:var(--text-tertiary);font-size:11.5px;overflow:hidden;text-overflow:ellipsis'; nm.appendChild(s); }
        const tr = DB.el('span', { class: 'tr' }), fl = DB.el('span', { class: 'fl' });
        fl.style.display = 'block'; fl.style.width = (r.v / max * 100).toFixed(1) + '%'; fl.style.background = on ? c.accent : color;
        tr.appendChild(fl);
        b.appendChild(nm); b.appendChild(tr); b.appendChild(DB.el('span', { class: 'vl' }, r.label));
        box.appendChild(b);
      });
      el.appendChild(box);
    }
    function lollipop(id, cats, vals, c, color, fmt, tipFn, rotate) {
      set(id, Object.assign(DB.base(c), {
        grid: { left: 8, right: 12, top: 20, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => { const i = ps[0].dataIndex; return tipFn ? tipFn(i) : '<b>' + fmt(vals[i]) + '</b><br><span style="color:' + c.sub + '">' + esc(cats[i]) + '</span>'; }),
        xAxis: DB.catAxis(c, cats, { axisLabel: Object.assign({ color: c.sub }, wrapCat, rotate ? { rotate: 40, overflow: 'truncate', width: 80 } : {}) }),
        yAxis: DB.valAxis(c, fmt),
        series: [
          { type: 'bar', barWidth: 2, silent: true, data: cats.map((n, i) => ({ value: vals[i], itemStyle: { color: c.muted, opacity: dimIf(c, n) } })) },
          { type: 'scatter', symbolSize: 12, data: cats.map((n, i) => ({ value: vals[i], itemStyle: { color: hl() === n ? c.accent : color, borderColor: c.card, borderWidth: 2, opacity: dimIf(c, n) } })) }
        ]
      }));
    }

    /* ---------- chart registry (all created once; hidden ones size when shown) ---------- */
    const charts = {};
    const spec = { cUploads: 0.42, cSurge: 0.9, cFormatEng: 0.9, cDuration: 0.9, cSupply: 0.5, cTiers: 0.9, cConc: 0.9, cEff: 0.28,
      cSentCat: 0.55, cSentTrend: 0.28, cREYears: 0.9, cComVol: 0.5, cEver: 0.5,
      cRadar: 0.75, cmpUploads: 0.75, cmpHeat: 0.26, cmpSent: 0.5, cmpConc: 0.6, cmpRE: 0.6, cmpEff: 0.6 };
    Object.entries(spec).forEach(([id, ratio]) => { charts[id] = DB.chart(id, { ratio, min: 220, max: 460 }); });

    /* ---------- single market ---------- */
    function renderSingle(k, c) {
      const m = M[k], col = mcol(c, k);
      document.getElementById('pageTitle').textContent = m.name + ' on YouTube';
      document.getElementById('pageLede').textContent = N(m.stats.videos) + ' videos from ' + N(m.stats.channels) + ' channels and ' + N(m.stats.comments) + ' scored comments, ' + m.years[0].y + ' to August 2026.';

      // KPIs
      const full = m.years.filter(y => y.y !== PARTIAL_YEAR);
      const lastFull = full[full.length - 1];
      const big = m.tiers[m.tiers.length - 1];
      const cover = m.stats.viewVideos / m.stats.videos * 100;
      const re = m.cats.find(x => x.cat === 'Real estate') || {};
      document.getElementById('kpiPrimary').innerHTML =
        tile('Videos', N(m.stats.videos), N(lastFull.n) + ' uploaded in ' + lastFull.y, DB.sparkline(full.map(y => y.n))) +
        tile('Channels', N(m.stats.channels), N(big.channels) + ' with 100K+ subscribers') +
        tile('Views recorded', m.stats.views, cover >= 99.5 ? 'Every video has view data' : 'From the ' + cover.toFixed(0) + '% of videos with view data, so a lower bound') +
        tile('Comments scored', N(m.stats.comments), m.sent.pos + '% positive', DB.sparkline(m.commentVol.map(q => q.n)));
      document.getElementById('kpiSecondary').innerHTML =
        tile('Positive comments', m.sent.pos + '%', m.sent.neg + '% negative') +
        tile('Views held by the top 1% of videos', m.conc[0].share + '%', N(m.conc[0].videos) + ' videos') +
        tile('Real-estate share of videos', (re.share || 0) + '%', N(re.videos || 0) + ' videos', DB.sparkline(m.reYears.filter(y => y.y !== PARTIAL_YEAR).map(y => y.n))) +
        tile('Shorts share', m.format ? m.format.shorts.pct + '%' : '—', m.format ? N(m.format.shorts.n) + ' Shorts' : 'Format was not collected for ' + m.name);

      // Growth
      set('cUploads', Object.assign(DB.base(c), {
        grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => { const y = m.years[ps[0].dataIndex]; return '<b>' + N(y.n) + '</b> uploads<br><b>' + N(y.cum) + '</b> in total by then<br><span style="color:' + c.sub + '">' + y.y + (y.y === PARTIAL_YEAR ? ', to August' : '') + '</span>'; }),
        xAxis: DB.catAxis(c, m.years.map(y => y.y)), yAxis: DB.valAxis(c),
        series: [{ type: 'bar', barMaxWidth: 40, data: m.years.map(y => ({ value: y.n, itemStyle: y.y === PARTIAL_YEAR ? { color: c.muted, decal: partialDecal(c), borderRadius: [4, 4, 0, 0] } : { color: col, borderRadius: [4, 4, 0, 0] } })) }]
      }));
      document.getElementById('t-cSurge').textContent = 'What grew, ' + m.surge.title;
      document.getElementById('n-cSurge').textContent = 'Net new videos per category between those two years.';
      lollipop('cSurge', m.surge.rows.map(r => r.cat), m.surge.rows.map(r => r.n), c, col, v => '+' + N(v), null, true);

      // Format
      const fs = document.getElementById('format');
      document.querySelectorAll('a[href="#format"]').forEach(a => { a.style.display = m.format ? '' : 'none'; });
      fs.style.display = m.format ? '' : 'none';
      if (m.format) {
        segbar(document.getElementById('fmtSplit'), [
          { name: 'Shorts', pct: m.format.shorts.pct, color: col, extra: N(m.format.shorts.n) + ' videos' },
          { name: 'Long-form', pct: m.format.long.pct, color: c.tert, extra: N(m.format.long.n) + ' videos' }]);
        const eng = m.format.eng;
        const links = eng.map(r => r.shorts > 0 ? { type: 'line', silent: true, symbol: 'none', z: 1, lineStyle: { color: c.muted, width: 4, opacity: dimIf(c, r.cat) }, data: [[r.shorts, r.cat], [r.long, r.cat]], tooltip: { show: false } } : null).filter(Boolean);
        set('cFormatEng', Object.assign(DB.base(c), {
          legend: DB.legend(c, { data: ['Shorts', 'Long-form'] }),
          grid: { left: 8, right: 16, top: 32, bottom: 8, containLabel: true },
          tooltip: DB.tip(c, p => '<b>' + p.value[0].toFixed(2) + '%</b> likes per view<br><span style="color:' + c.sub + '">' + esc(p.value[1]) + ', ' + p.seriesName.toLowerCase() + '</span>', 'item'),
          xAxis: DB.valAxis(c, v => v + '%'),
          yAxis: DB.catAxis(c, eng.map(r => r.cat), { inverse: true, axisLabel: { color: c.sub } }),
          series: links.concat([
            { name: 'Shorts', type: 'scatter', symbolSize: 12, color: c.tert, z: 3, data: eng.filter(r => r.shorts > 0).map(r => ({ value: [r.shorts, r.cat], itemStyle: { opacity: dimIf(c, r.cat), borderColor: c.card, borderWidth: 2 } })) },
            { name: 'Long-form', type: 'scatter', symbolSize: 12, color: col, z: 3, data: eng.map(r => ({ value: [r.long, r.cat], itemStyle: { opacity: dimIf(c, r.cat), borderColor: c.card, borderWidth: 2 } })) }
          ])
        }));
        const zeroShorts = eng.filter(r => !(r.shorts > 0)).map(r => r.cat);
        document.getElementById('n-cFormatEng').textContent = 'Median like-to-view ratio. Further right is more engaged.' + (zeroShorts.length ? ' No Shorts data for ' + zeroShorts.join(', ').toLowerCase() + '.' : '');
        const du = m.format.duration;
        set('cDuration', Object.assign(DB.base(c), {
          grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
          tooltip: DB.tip(c, ps => { const r = du[ps[0].dataIndex]; return '<b>' + N(r.median) + '</b> median views<br><span style="color:' + c.sub + '">' + esc(r.b) + ', ' + N(r.videos) + ' videos</span>'; }),
          xAxis: DB.catAxis(c, du.map(r => r.b.replace('m', ' min'))), yAxis: DB.valAxis(c),
          series: [{ type: 'bar', barMaxWidth: 44, data: du.map(r => ({ value: r.median, itemStyle: { color: r.videos < 50 ? c.card : col, borderColor: col, borderWidth: r.videos < 50 ? 2 : 0, borderRadius: [4, 4, 0, 0] } })) }]
        }));
      }

      // Categories
      const dem = state.get('demand');
      demandSeg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === dem ? 'true' : 'false'));
      const pts = m.cats.filter(x => x[dem] != null);
      const xs = pts.map(p => p.videos).sort((a, b) => a - b), ys = pts.map(p => p[dem]).sort((a, b) => a - b);
      const med = a => a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
      set('cSupply', Object.assign(DB.base(c), {
        grid: { left: 8, right: 40, top: 28, bottom: 28, containLabel: true },
        tooltip: DB.tip(c, p => { const x = pts[p.dataIndex]; return x ? '<b>' + N(x[dem]) + '</b> ' + (dem === 'avg' ? 'average' : 'median') + ' views<br><b>' + N(x.videos) + '</b> videos, ' + x.share + '% of all<br><span style="color:' + c.sub + '">' + esc(x.cat) + '</span>' : ''; }, 'item'),
        xAxis: DB.valAxis(c, v => C(v), { name: 'Videos (supply)', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: c.tert }, splitLine: { show: false } }),
        yAxis: DB.valAxis(c, v => C(v), { name: (dem === 'avg' ? 'Average' : 'Median') + ' views (demand)', nameTextStyle: { color: c.tert, align: 'left' } }),
        series: [{ type: 'scatter', symbolSize: 13,
          data: pts.map(p => ({ value: [p.videos, p[dem]], itemStyle: { color: hl() === p.cat ? c.accent : col, opacity: dimIf(c, p.cat), borderColor: c.card, borderWidth: 2 },
            label: { show: true, position: 'right', color: c.sub, fontSize: 11, formatter: p.cat, opacity: dimIf(c, p.cat) } })),
          markLine: { silent: true, symbol: 'none', lineStyle: { color: c.tert, type: 'solid', width: 1, opacity: 0.6 }, label: { color: c.tert, fontSize: 10 },
            data: [{ xAxis: med(xs), label: { formatter: 'Median supply', position: 'end' } }, { yAxis: med(ys), label: { formatter: 'Median demand', position: 'insideEndTop' } }] } }]
      }));
      document.getElementById('n-cSupply').textContent = 'Each dot is a category. Top left is under-supplied: few videos, many views each. Bottom right is crowded.' + (dem === 'avg' ? ' Averages are pulled up by single viral videos; median is the typical video.' : '');
      meterList(document.getElementById('domList'), m.dominance.slice().sort((a, b) => b.share - a.share).map(r => ({ name: r.cat, sub: r.channel, v: r.share, label: r.share + '%', cat: r.cat })), c, col);
      const kw = document.getElementById('kwCloud'); kw.textContent = '';
      const kmax = Math.max(...m.keywords.map(x => x.n));
      const kbox = DB.el('div', { class: 'kw' });
      m.keywords.forEach(x => { const s = DB.el('span', null, x.k); s.style.fontSize = (12 + 14 * Math.sqrt(x.n / kmax)).toFixed(1) + 'px'; s.appendChild(DB.el('small', null, N(x.n) + ' uses, ' + x.cats + ' categories')); kbox.appendChild(s); });
      kw.appendChild(kbox);

      // Channels and reach
      const total = parseViews(m.stats.views);
      const top = m.topChannels.map(t => ({ name: t.name, pct: t.views / total * 100 }));
      const rest = Math.max(0, 100 - top.reduce((s, t) => s + t.pct, 0));
      const ramp = [c.seq[4], c.seq[3], c.seq[2], c.seq[1], c.seq[1]];
      segbar(document.getElementById('topSplit'), top.map((t, i) => ({ name: t.name, pct: t.pct, color: ramp[i] })).concat([{ name: 'All other channels', pct: rest, color: c.muted }]));
      set('cTiers', Object.assign(DB.base(c), {
        grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => { const t = m.tiers[ps[0].dataIndex]; return '<b>' + N(t.channels) + '</b> channels<br><b>' + N(t.videos) + '</b> videos in scope<br><span style="color:' + c.sub + '">' + esc(t.tier) + ' subscribers</span>'; }),
        xAxis: DB.catAxis(c, m.tiers.map(t => t.tier), { axisLabel: { color: c.tert, interval: 0, fontSize: 10.5 } }), yAxis: DB.valAxis(c),
        series: [{ type: 'bar', barMaxWidth: 40, color: col, itemStyle: { borderRadius: [4, 4, 0, 0] }, data: m.tiers.map(t => t.channels) }]
      }));
      set('cConc', Object.assign(DB.base(c), {
        grid: { left: 8, right: 40, top: 20, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => { const r = m.conc[ps[0].dataIndex]; return '<b>' + r.share + '%</b> of views<br><span style="color:' + c.sub + '">Top ' + r.p + '% of videos, ' + N(r.videos) + ' videos</span>'; }),
        xAxis: DB.catAxis(c, m.conc.map(r => 'Top ' + r.p + '%'), { boundaryGap: false }),
        yAxis: DB.valAxis(c, v => v + '%', { min: 0, max: 100 }),
        series: [{ type: 'line', data: m.conc.map(r => r.share), color: col, symbolSize: 9, lineStyle: { width: 2 }, areaStyle: { opacity: 0.14 },
          label: { show: true, position: 'top', color: c.text, fontWeight: 600, formatter: p => p.value + '%' } }]
      }));
      const eff = m.eff.slice().sort((a, b) => b.ratio - a.ratio);
      lollipop('cEff', eff.map(r => r.cat), eff.map(r => r.ratio), c, col, v => v.toFixed(2),
        i => '<b>' + eff[i].ratio.toFixed(3) + '</b> views per subscriber<br><span style="color:' + c.sub + '">' + esc(eff[i].cat) + ', median channel ' + N(eff[i].subs) + ' subscribers</span>');

      // Sentiment
      const sc = sentColors(c);
      segbar(document.getElementById('sentSplit'), [
        { name: 'Positive', pct: m.sent.pos, color: sc.pos }, { name: 'Neutral', pct: m.sent.neu, color: sc.neu },
        { name: 'Mixed', pct: m.sent.mix, color: sc.mix }, { name: 'Negative', pct: m.sent.neg, color: sc.neg }]);
      document.getElementById('n-sentSplit').textContent = N(m.sent.n) + ' comments with a sentiment label.';
      const scat = m.sentCat;
      const S = (name, vals, color) => ({ name, type: 'bar', stack: 'd', barMaxWidth: 22, color, data: vals.map((v, i) => ({ value: v, itemStyle: { opacity: dimIf(c, scat[i].cat) } })) });
      set('cSentCat', Object.assign(DB.base(c), {
        legend: DB.legend(c, { data: ['Negative', 'Neutral', 'Positive'] }),
        grid: { left: 8, right: 16, top: 32, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => { const r = scat[ps[0].dataIndex]; return '<span style="color:' + c.sub + '">' + esc(r.cat) + '</span><br><b>' + r.pos + '%</b> positive<br><b>' + r.neu + '%</b> neutral<br><b>' + r.neg + '%</b> negative'; }),
        xAxis: DB.valAxis(c, v => Math.abs(v) + '%'),
        yAxis: DB.catAxis(c, scat.map(r => r.cat), { inverse: true, axisLabel: { color: c.sub } }),
        series: [S('Neutral', scat.map(r => -r.neu / 2), sc.neu), S('Negative', scat.map(r => -r.neg), sc.neg),
                 Object.assign(S('Neutral', scat.map(r => r.neu / 2), sc.neu), { legendHoverLink: false }), S('Positive', scat.map(r => r.pos), sc.pos)]
      }));
      const st = m.sentTrend;
      set('cSentTrend', Object.assign(DB.base(c), {
        legend: DB.legend(c),
        grid: { left: 8, right: 48, top: 32, bottom: 8, containLabel: true },
        xAxis: DB.catAxis(c, st.map(r => r.q)), yAxis: DB.valAxis(c, v => v + '%', { min: 0 }),
        tooltip: DB.tip(c, ps => '<span style="color:' + c.sub + '">' + ps[0].axisValueLabel + '</span>' + ps.map(p => '<div><b>' + p.value + '%</b> ' + p.seriesName.toLowerCase() + '</div>').join('')),
        series: [
          { name: 'Positive', type: 'line', data: st.map(r => r.pos), color: sc.pos, symbolSize: 7, lineStyle: { width: 2 }, endLabel: { show: true, color: c.text, formatter: p => p.value + '%' } },
          { name: 'Negative', type: 'line', data: st.map(r => r.neg), color: sc.neg, symbolSize: 7, lineStyle: { width: 2 }, endLabel: { show: true, color: c.text, formatter: p => p.value + '%' } }]
      }));

      // Real estate
      const reSent = m.sentCat.find(r => r.cat === 'Real estate');
      const reEver = m.evergreen.find(r => r.cat === 'Real estate');
      const ry = m.reYears, r25 = ry.find(y => y.y === '2025'), r24 = ry.find(y => y.y === '2024');
      const rs = document.getElementById('reStats'); rs.innerHTML = '';
      const grid = DB.el('div', { class: 're-stats' });
      [[(re.share || 0) + '%', 'of all videos are about land or property'],
       [r25 && r24 ? DB.fmtPct((r25.n - r24.n) / r24.n * 100, 0) : '—', 'change in real-estate uploads, 2024 to 2025'],
       [reSent ? reSent.pos + '%' : '—', reSent ? 'of comments on them are positive, against ' + m.sent.pos + '% overall' : 'sentiment not reported for this category'],
       [reEver ? reEver.pct + '%' : '—', reEver ? 'of their comments arrive 90+ days after upload' : 'late-comment share not reported']]
        .forEach(([b, s]) => { const d = DB.el('div', { class: 'stat' }); d.appendChild(DB.el('b', null, b)); d.appendChild(DB.el('span', null, s)); grid.appendChild(d); });
      rs.appendChild(grid);
      set('cREYears', Object.assign(DB.base(c), {
        grid: { left: 8, right: 12, top: 16, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => '<b>' + N(ps[0].value) + '</b> real-estate videos<br><span style="color:' + c.sub + '">' + ps[0].name + (ps[0].name === PARTIAL_YEAR ? ', to August' : '') + '</span>'),
        xAxis: DB.catAxis(c, ry.map(y => y.y)), yAxis: DB.valAxis(c),
        series: [{ type: 'bar', barMaxWidth: 40, data: ry.map(y => ({ value: y.n, itemStyle: y.y === PARTIAL_YEAR ? { color: c.muted, decal: partialDecal(c), borderRadius: [4, 4, 0, 0] } : { color: col, borderRadius: [4, 4, 0, 0] } })) }]
      }));
      meterList(document.getElementById('reList'), m.reChannels.map(r => ({ name: r.name, sub: N(r.views) + ' views', v: r.videos, label: N(r.videos) })), c, col);

      // Comments
      set('cComVol', Object.assign(DB.base(c), {
        grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => '<b>' + N(ps[0].value) + '</b> comments<br><span style="color:' + c.sub + '">' + ps[0].name + '</span>'),
        xAxis: DB.catAxis(c, m.commentVol.map(q => q.q), { boundaryGap: false }), yAxis: DB.valAxis(c),
        series: [{ type: 'line', data: m.commentVol.map(q => q.n), color: col, symbolSize: 7, lineStyle: { width: 2 }, areaStyle: { opacity: 0.14 } }]
      }));
      const ev = m.evergreen.slice().sort((a, b) => b.pct - a.pct);
      lollipop('cEver', ev.map(r => r.cat), ev.map(r => r.pct), c, col, v => v + '%');

      // Analysis text per section
      const TXT = { growth: ['Growth'], format: ['Format'], categories: ['Categories', 'Gaps', 'Keywords'], channels: ['Channels', 'Efficiency'], sentiment: ['Sentiment'], realestate: ['Real Estate'], comments: ['Comments'] };
      Object.entries(TXT).forEach(([sid, keys]) => {
        const body = document.querySelector('#a-' + sid + ' .body'); if (!body) return;
        body.textContent = '';
        keys.forEach(kk => (m.text[kk] || []).forEach(p => body.appendChild(DB.el('p', null, p))));
      });
      const mb = document.getElementById('methodBody'); mb.textContent = '';
      ['Introduction', 'Methodology', 'Limitations'].forEach(h => { if (!m.text[h]) return; mb.appendChild(DB.el('h4', { style: 'margin:14px 0 6px;color:var(--text-primary)' }, h)); m.text[h].forEach(p => mb.appendChild(DB.el('p', null, p))); });
    }

    /* ---------- compare ---------- */
    function renderCompare(c) {
      document.getElementById('pageTitle').textContent = 'Hill markets on YouTube';
      document.getElementById('pageLede').textContent = 'Coorg, Chikmagalur and Sakleshpur compared: ' + N(KEYS.reduce((s, k) => s + M[k].stats.videos, 0)) + ' videos and ' + N(KEYS.reduce((s, k) => s + M[k].stats.comments, 0)) + ' scored comments, tracked by one unattended pipeline.';
      const v = f => KEYS.map(k => f(M[k]));
      document.getElementById('kpiPrimary').innerHTML =
        cmpTile('Videos', v(m => N(m.stats.videos)), c) + cmpTile('Channels', v(m => N(m.stats.channels)), c) +
        cmpTile('Views recorded', v(m => m.stats.views + (m.stats.viewVideos / m.stats.videos < 0.995 ? '*' : '')), c) + cmpTile('Comments scored', v(m => N(m.stats.comments)), c);
      document.getElementById('kpiSecondary').innerHTML =
        cmpTile('Positive comments', v(m => m.sent.pos + '%'), c) + cmpTile('Views held by top 1% of videos', v(m => m.conc[0].share + '%'), c) +
        cmpTile('Real-estate share of videos', v(m => (catShare(m, 'Real estate') || 0) + '%'), c) + cmpTile('Shorts share', v(m => m.format ? m.format.shorts.pct + '%' : 'not collected'), c);

      const R = D.radar;
      set('cRadar', {
        backgroundColor: 'transparent', textStyle: { fontFamily: "'IBM Plex Sans', sans-serif" },
        legend: DB.legend(c, { data: KEYS.map(k => M[k].name) }),
        tooltip: { trigger: 'item', confine: true, backgroundColor: c.card, borderColor: c.border, textStyle: { color: c.text, fontSize: 12 },
          formatter: p => '<span style="color:' + c.sub + '">' + esc(p.name) + '</span>' + R.axes.map((a, i) => '<div><b>' + p.value[i] + '</b> ' + esc(a.toLowerCase()) + '</div>').join('') },
        radar: { indicator: R.axes.map(a => ({ name: a, max: 100 })), radius: '64%', center: ['50%', '56%'], splitNumber: 4,
          axisName: { color: c.sub, fontSize: 11.5 }, splitLine: { lineStyle: { color: c.border } }, splitArea: { show: false }, axisLine: { lineStyle: { color: c.border } } },
        series: [{ type: 'radar', symbolSize: 6, data: KEYS.map((k, i) => ({ name: M[k].name, value: R.v[k], lineStyle: { color: c.s[i], width: 2 }, itemStyle: { color: c.s[i] }, areaStyle: { color: c.s[i], opacity: 0.1 } })) }]
      }, true);

      const years = M.coorg.years.map(y => y.y);
      const line = (k, i, data, extra) => Object.assign({ name: M[k].name, type: 'line', data, color: c.s[i], symbolSize: 6, lineStyle: { width: 2 } }, extra || {});
      set('cmpUploads', Object.assign(DB.base(c), {
        legend: DB.legend(c), grid: { left: 8, right: 16, top: 32, bottom: 8, containLabel: true },
        xAxis: DB.catAxis(c, years), yAxis: DB.valAxis(c),
        series: KEYS.map((k, i) => line(k, i, years.map(y => (M[k].years.find(x => x.y === y) || {}).n)))
      }));

      const cats = CATS.filter(x => x !== 'Off topic').concat(['Off topic']);
      const cells = []; let mx = 0;
      KEYS.forEach((k, y) => cats.forEach((cat, x) => { const s = catShare(M[k], cat) || 0; mx = Math.max(mx, s); cells.push([x, y, s]); }));
      set('cmpHeat', Object.assign(DB.base(c), {
        grid: { left: 8, right: 12, top: 8, bottom: 44, containLabel: true },
        tooltip: DB.tip(c, p => '<b>' + p.value[2] + '%</b> of videos<br><span style="color:' + c.sub + '">' + esc(cats[p.value[0]]) + ', ' + M[KEYS[p.value[1]]].name + '</span>', 'item'),
        xAxis: DB.catAxis(c, cats, { axisLabel: { color: c.sub, interval: 0, overflow: 'break', width: 70, fontSize: 11 } }),
        yAxis: DB.catAxis(c, KEYS.map(k => M[k].name), { axisLabel: { color: c.sub } }),
        visualMap: { min: 0, max: mx, orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 140, itemWidth: 10, calculable: false,
          inRange: { color: c.seq.slice() }, textStyle: { color: c.tert, fontSize: 10 }, formatter: v => v.toFixed(0) + '%' },
        series: [{ type: 'heatmap', data: cells.map(d => ({ value: d, itemStyle: { opacity: dimIf(c, cats[d[0]]) }, label: { color: d[2] / (mx || 1) > 0.55 ? c.bg : c.text } })),
          label: { show: true, fontSize: 11, formatter: p => p.value[2] >= 1 ? p.value[2].toFixed(0) + '%' : '' },
          itemStyle: { borderColor: c.card, borderWidth: 3, borderRadius: 4 } }]
      }));

      const sc = sentColors(c);
      const sp = [['Positive', 'pos', sc.pos], ['Neutral', 'neu', sc.neu], ['Mixed', 'mix', sc.mix], ['Negative', 'neg', sc.neg]];
      set('cmpSent', Object.assign(DB.base(c), {
        legend: DB.legend(c), grid: { left: 8, right: 16, top: 32, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, ps => '<span style="color:' + c.sub + '">' + ps[0].name + '</span>' + ps.map(p => '<div><b>' + p.value + '%</b> ' + p.seriesName.toLowerCase() + '</div>').join('')),
        xAxis: DB.valAxis(c, v => v + '%', { max: 100 }),
        yAxis: DB.catAxis(c, KEYS.map(k => M[k].name), { inverse: true, axisLabel: { color: c.sub } }),
        series: sp.map(([name, f, color]) => ({ name, type: 'bar', stack: 's', barMaxWidth: 30, color, itemStyle: { borderColor: c.card, borderWidth: 1 }, data: KEYS.map(k => M[k].sent[f]),
          label: { show: f === 'pos', position: 'insideLeft', color: '#fff', fontWeight: 600, formatter: p => p.value + '%' } }))
      }));

      set('cmpConc', Object.assign(DB.base(c), {
        legend: DB.legend(c), grid: { left: 8, right: 24, top: 32, bottom: 8, containLabel: true },
        xAxis: DB.catAxis(c, ['Top 1%', 'Top 5%', 'Top 10%'], { boundaryGap: false }), yAxis: DB.valAxis(c, v => v + '%', { min: 40, max: 100 }),
        tooltip: DB.tip(c, ps => '<span style="color:' + c.sub + '">' + ps[0].axisValueLabel + ' of videos</span>' + ps.map(p => '<div><b>' + p.value + '%</b> of views, ' + p.seriesName + '</div>').join('')),
        series: KEYS.map((k, i) => line(k, i, M[k].conc.map(r => r.share)))
      }));

      const reYears = ['2022', '2023', '2024', '2025', '2026'];
      set('cmpRE', Object.assign(DB.base(c), {
        legend: DB.legend(c), grid: { left: 8, right: 16, top: 32, bottom: 8, containLabel: true },
        xAxis: DB.catAxis(c, reYears.map(y => y === PARTIAL_YEAR ? y + ' to Aug' : y)), yAxis: DB.valAxis(c, v => v + '%', { min: 0 }),
        tooltip: DB.tip(c, ps => '<span style="color:' + c.sub + '">' + ps[0].axisValueLabel + '</span>' + ps.map(p => '<div><b>' + (p.value == null ? '—' : p.value.toFixed(1) + '%') + '</b> ' + p.seriesName + '</div>').join('')),
        series: KEYS.map((k, i) => line(k, i, reYears.map(y => { const r = M[k].reYears.find(x => x.y === y), u = M[k].years.find(x => x.y === y); return r && u ? r.n / u.n * 100 : null; })))
      }));

      const ecats = CATS.filter(x => KEYS.every(k => M[k].eff.some(e => e.cat === x)));
      set('cmpEff', Object.assign(DB.base(c), {
        legend: DB.legend(c), grid: { left: 8, right: 16, top: 32, bottom: 8, containLabel: true },
        tooltip: DB.tip(c, p => '<b>' + p.value[1].toFixed(3) + '</b> views per subscriber<br><span style="color:' + c.sub + '">' + esc(p.value[0]) + ', ' + p.seriesName + '</span>', 'item'),
        xAxis: DB.catAxis(c, ecats, { axisLabel: Object.assign({ color: c.sub }, wrapCat) }),
        yAxis: DB.valAxis(c, v => v.toFixed(2)),
        series: KEYS.map((k, i) => ({ name: M[k].name, type: 'scatter', symbolSize: 11, color: c.s[i],
          data: ecats.map(cat => ({ value: [cat, (M[k].eff.find(e => e.cat === cat) || {}).ratio], itemStyle: { opacity: dimIf(c, cat), borderColor: c.card, borderWidth: 2 } })) }))
      }));

      const mb = document.getElementById('methodBody'); mb.textContent = '';
      mb.appendChild(DB.el('p', null, 'All three markets ran through the same pipeline: YouTube Data API discovery with English and Kannada queries, a landmark relevance filter, LLM classification into ten categories with low-confidence results flagged, and comment sentiment scored by an Indian-language model with a fallback cascade.'));
      if (KEYS.some(k => M[k].stats.viewVideos / M[k].stats.videos < 0.995)) { mb.appendChild(DB.el('p', null, '* Sakleshpur view totals cover only the ' + N(M.sakleshpur.stats.viewVideos) + ' videos with view data, so its reach is a lower bound. Pick a single market above to read its full method and limits.')); }
    }

    function render() {
      const mk = state.get('market'), c = DB.colors();
      document.body.classList.toggle('m-compare', mk === 'compare');
      document.body.classList.toggle('m-single', mk !== 'compare');
      if (mk === 'compare') renderCompare(c); else renderSingle(mk, c);
    }
    state.on(render); DB.onTheme(render); render();
  }
})();
