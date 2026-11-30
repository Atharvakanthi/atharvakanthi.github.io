/* Dashboard core script — shared behaviour for every dashboard page.
   Provides: theme toggle wiring, collapsible card/table toggling, and
   the number formatters every dashboard needs. Page-specific logic
   (data, charts, filters, map) stays in the page itself and calls
   into this. Added 2026-11-30 as part of the dashboard redesign pass. */
window.DashboardCore = (function () {
  function isDark() {
    return document.documentElement.getAttribute('data-theme') !== 'light';
  }

  function themeColors() {
    const cs = getComputedStyle(document.documentElement);
    const g = (name) => cs.getPropertyValue(name).trim();
    return {
      text: g('--text-primary'), sub: g('--text-secondary'), tert: g('--text-tertiary'),
      border: g('--border'), gold: g('--accent-gold'), teal: g('--accent-teal'),
      positive: g('--positive'), negative: g('--negative'), card: g('--bg-card')
    };
  }

  // onChange(newTheme) fires after the attribute + localStorage are updated,
  // so the page can re-tile a map or re-render theme-aware charts.
  function initThemeToggle(onChange) {
    const btn = document.getElementById('themeToggle');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const t = isDark() ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', t);
      try { localStorage.setItem('theme', t); } catch (e) {}
      if (onChange) onChange(t);
    });
  }

  // Wires every .collapse-toggle button to toggle the .collapsed class
  // on its nearest .chart-card or .table-card ancestor.
  function initCollapsibles(selector) {
    document.querySelectorAll(selector || '.collapse-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const card = btn.closest('.chart-card, .table-card');
        if (card) card.classList.toggle('collapsed');
      });
    });
  }

  function fmtNum(n) {
    if (n === null || n === undefined) return '—';
    return n.toLocaleString('en-US');
  }
  function fmtCompact(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(0) + 'K';
    return n.toFixed(0);
  }
  function fmtPct(n, digits) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(digits === undefined ? 1 : digits) + '%';
  }

  return { isDark, themeColors, initThemeToggle, initCollapsibles, fmtNum, fmtCompact, fmtPct };
})();
