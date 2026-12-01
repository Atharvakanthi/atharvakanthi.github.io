/* Archive rows: clicking anywhere on a row opens its first link */
(function () {
  document.querySelectorAll('.arch tbody tr').forEach(function (tr) {
    var a = tr.querySelector('a');
    if (!a) return;
    tr.classList.add('has-link');
    tr.addEventListener('click', function (e) {
      if (e.target.closest('a')) return;
      if (window.getSelection && String(window.getSelection())) return;
      if (a.target === '_blank') window.open(a.href, '_blank', 'noopener'); else location.href = a.href;
    });
  });
})();
