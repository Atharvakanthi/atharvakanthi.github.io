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

  // Wires a button (by id) to collapse/expand every .chart-card / .table-card
  // within a container (selector, default whole document) in one click.
  // Button label flips between the two verbs automatically.
  function initCollapseAllButton(btnId, containerSelector, labels) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    labels = labels || { collapse: 'Collapse all', expand: 'Expand all' };
    btn.addEventListener('click', () => {
      const scope = containerSelector ? document.querySelector(containerSelector) : document;
      if (!scope) return;
      const cards = scope.querySelectorAll('.chart-card, .table-card');
      const anyExpanded = Array.from(cards).some(c => !c.classList.contains('collapsed'));
      cards.forEach(c => c.classList.toggle('collapsed', anyExpanded));
      btn.textContent = anyExpanded ? labels.expand : labels.collapse;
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

  return { isDark, themeColors, initThemeToggle, initCollapsibles, initCollapseAllButton, fmtNum, fmtCompact, fmtPct };
})();
