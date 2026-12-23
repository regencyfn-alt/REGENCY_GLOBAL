// Match only the featured campaign link, including keyboard activation.
(() => {
  if (!('onpageswap' in window && 'onpagereveal' in window)) return;
  const key = 'regency-shaltoux-arrival';
  const root = document.documentElement;
  let card;

  const motionAllowed = () => !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !navigator.connection?.saveData && !root.classList.contains('previews-paused');

  function canonicalUrl(value) {
    const url = new URL(value);
    // Pages redirects .html links to the matching extensionless page.
    url.pathname = url.pathname.replace(/\.html$/, '');
    return url.href;
  }

  function observeTransition(transition, cleanup) {
    // Browsers can cancel either snapshot during a history traversal or a change in motion preference.
    transition?.ready.catch(() => {});
    transition?.finished.then(cleanup, cleanup);
  }

  addEventListener('click', event => {
    card = !event.defaultPrevented && event.button === 0 &&
      !(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) &&
      event.target.closest?.('#work a.campaign-spread-lead[href="shaltoux.html"]');
  });

  addEventListener('pageswap', event => {
    observeTransition(event.viewTransition, () => root.classList.remove('shaltoux-departure'));
    const link = card;
    card = null;
    const targetUrl = event.activation?.entry?.url;
    if (!link || !targetUrl || !event.viewTransition || !motionAllowed() ||
        canonicalUrl(link.href) !== canonicalUrl(targetUrl)) return;
    const image = link.querySelector('img');
    const bounds = image.getBoundingClientRect();
    if (!image.naturalWidth || bounds.bottom <= 0 || bounds.top >= innerHeight) return;
    try {
      sessionStorage.setItem(key, canonicalUrl(link.href) + '|' + event.activation.from.key);
    } catch { return; }
    root.classList.add('shaltoux-departure');
  });

  addEventListener('pagereveal', event => {
    observeTransition(event.viewTransition, () => {
      if (root.classList.contains('shaltoux-arrival')) root.classList.remove('cinema-arriving', 'shaltoux-arrival');
    });
    // Consume this marker even on navigation recovery, reload or a history return.
    let destination;
    try {
      destination = sessionStorage.getItem(key);
      sessionStorage.removeItem(key);
      if (sessionStorage.getItem('regency-motion-paused') === '1') return;
    } catch { return; }
    if (destination !== canonicalUrl(location.href) + '|' + window.navigation?.activation?.from?.key ||
        !event.viewTransition || !motionAllowed() ||
        !document.getElementById('shaltoux-art')) return;
    root.classList.add('shaltoux-arrival');
  });
})();
