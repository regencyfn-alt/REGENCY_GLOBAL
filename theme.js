(() => {
  const root = document.documentElement;
  const key = 'regency-colour-theme';
  const meta = document.querySelector('meta[name="theme-color"]');
  function saved() {
    try { return localStorage.getItem(key); } catch { return root.dataset.theme; }
  }
  function apply(value) {
    const theme = value === 'light' ? 'light' : 'dark';
    root.dataset.theme = theme;
    meta.content = theme === 'light' ? '#ffffff' : '#0c0d0e';
    for (const button of document.querySelectorAll('.theme-picker [data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === theme));
    }
    for (const img of document.querySelectorAll('img[data-dark][data-light]')) {
      if (img.getAttribute('src') !== img.dataset[theme]) img.src = img.dataset[theme];
    }
  }
  // Load the palette before the first stylesheet to avoid a flash on navigation.
  apply(saved());
  document.addEventListener('DOMContentLoaded', () => {
    apply(root.dataset.theme);
    document.querySelector('.theme-picker')?.addEventListener('click', event => {
      const button = event.target.closest('button[data-mode]');
      if (!button) return;
      apply(button.dataset.mode);
      try { localStorage.setItem(key, root.dataset.theme); } catch { /* Session with blocked storage. */ }
    });
  });
  window.addEventListener('pageshow', event => { if (event.persisted) apply(saved()); });
  window.addEventListener('storage', event => { if (event.key === key) apply(event.newValue); });
})();
