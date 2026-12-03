(() => {
  'use strict';

  const endpoint = 'https://script.google.com/macros/s/AKfycbxzLCwvSwWAvq3--IsXVQM8n5aNY3jeBcxQSuLG0t8nlBzDlZiEhJYnRREUhHaGsqu9/exec?action=getStorefrontThemePublic';
  const cacheKey = 'hp.storefront.theme';
  const root = document.documentElement;
  let pending = false;

  function show(theme) {
    if (theme === 'christmas') {
      if (!document.getElementById('hp-storefront-theme-css')) {
        const stylesheet = document.createElement('link');
        stylesheet.id = 'hp-storefront-theme-css';
        stylesheet.rel = 'stylesheet';
        stylesheet.href = '/assets/storefront-theme-20261203.css';
        document.head.append(stylesheet);
      }
      root.dataset.hpStorefrontTheme = 'christmas';
    } else {
      delete root.dataset.hpStorefrontTheme;
    }
  }

  async function refresh() {
    if (pending) return;
    pending = true;
    const request = new AbortController();
    const timeout = setTimeout(() => request.abort(), 7000);
    try {
      const response = await fetch(endpoint, {cache: 'no-store', credentials: 'omit', signal: request.signal});
      if (!response.ok) return;
      const state = await response.json();
      if (state?.success !== true || !['standard', 'christmas'].includes(state.theme)) return;
      show(state.theme);
      try { sessionStorage.setItem(cacheKey, state.theme); } catch (_) {}
    } catch (_) {
      // The page continues with its existing appearance if the service is unavailable.
    } finally {
      clearTimeout(timeout);
      pending = false;
    }
  }

  try { show(sessionStorage.getItem(cacheKey)); } catch (_) {}
  refresh();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refresh();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) refresh();
  });
})();
