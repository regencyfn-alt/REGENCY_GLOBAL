(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const navigationType = performance.getEntriesByType('navigation')[0]?.type;
  if (reducedMotion.matches || navigator.connection?.saveData || document.hidden || location.hash || navigationType === 'back_forward') return;

  try {
    if (sessionStorage.getItem('regency-motion-paused') === '1') return;
    const key = 'regency-brand-intro';
    if (sessionStorage.getItem(key) && navigationType !== 'reload') return;
    sessionStorage.setItem(key, 'seen');
  } catch {
    if (navigationType !== 'reload' && document.referrer.startsWith(location.origin + '/')) return;
  }

  // These boundaries fall in the spaces between the seven original glyphs.
  // The mask reveals the existing vector artwork, preserving its exact kerning and ring gap.
  const boundaries = [74, 115, 152, 196, 232, 275, 317, 351];
  const order = [0, 1, 2, 3, 4, 5, 6];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const letters = order.map((rank, i) =>
    `<rect class="intro-letter" x="${boundaries[i]}" width="${boundaries[i + 1] - boundaries[i]}" height="67" fill="white" style="--letter-delay:${1860 + rank * 78}ms"/>`
  );
  const intro = document.createElement('div');
  intro.className = 'brand-intro';
  intro.setAttribute('aria-hidden', 'true');
  intro.innerHTML = `<svg viewBox="0 0 351 67" width="351" height="67" focusable="false">
    <defs><mask id="regency-intro-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="351" height="67">
      <path class="intro-ring" d="M55.4 14.1 A29.5 29.5 0 0 1 10.4 52.3 A29.5 29.5 0 0 1 55.4 14.1"
        fill="none" stroke="white" stroke-width="12" stroke-linecap="butt" pathLength="1" stroke-dasharray="1 1"/>
      ${letters.join('')}
    </mask></defs>
    <image href="assets/regency-wordmark-200.svg" width="351" height="67" mask="url(#regency-intro-mask)"/>
  </svg>`;

  const events = new AbortController();
  const options = { signal: events.signal };
  const fallback = setTimeout(finish, 4100);
  function finish() {
    clearTimeout(fallback);
    events.abort();
    document.documentElement.classList.remove('brand-intro-on');
    intro.remove();
  }
  intro.addEventListener('animationstart', event => {
    if (event.target === intro) document.documentElement.classList.remove('brand-intro-on');
  }, options);
  intro.addEventListener('animationend', event => {
    if (event.target === intro) finish();
  }, options);
  intro.querySelector('image').addEventListener('error', finish, options);
  for (const type of ['keydown', 'pointerdown', 'wheel', 'focusin']) {
    document.addEventListener(type, finish, { signal: events.signal, capture: true, passive: true });
  }
  window.addEventListener('pagehide', finish, options);
  reducedMotion.addEventListener('change', finish, options);
  document.documentElement.classList.add('brand-intro-on');
  document.body.prepend(intro);
})();
