const header = document.querySelector('.site-header');
const menu = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.navigation');
const hero = document.querySelector('.hero');
const feature = document.querySelector('[data-depth]');
const stickyFrame = feature?.querySelector('.feature-sticky');
const scenes = [...(feature?.querySelectorAll('.feature-scene') ?? [])];
const sceneLabels = [...(feature?.querySelectorAll('.feature-labels span') ?? [])];
const layers = [...document.querySelectorAll('[data-parallax]')].map(element => ({
  element,
  distance: Number(element.dataset.parallax),
  hasImage: Boolean(element.querySelector(':scope > img'))
}));
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const smallScreen = matchMedia('(max-width: 760px)');
const depthScreen = matchMedia('(min-width: 900px) and (min-height: 560px) and (min-aspect-ratio: 6/5)');
const scrubScreen = matchMedia('(min-width: 1000px) and (min-height: 740px)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const saveData = Boolean(navigator.connection?.saveData);
const film = document.querySelector('.film-dialog');
const player = film?.querySelector('video');
const dialogArtwork = film?.querySelector('.dialog-artwork');
const filmTitle = film?.querySelector('#film-title');
const motionControls = [...document.querySelectorAll('.motion-control')];

let lastScroll = Math.max(0, window.scrollY);
let motionScroll = lastScroll;
let directionStart = lastScroll;
let direction = 0;
let previousFrameTime;
let frame = 0;
let revealObserver;
let mediaRevealObserver;
let activeScene = 0;
let opener;
let activePreview;
let requestedPreview;
let previewsPaused = false;
let heroPointer;

function restoreMotionChoice() {
  try {
    previewsPaused = sessionStorage.getItem('regency-motion-paused') === '1';
  } catch { /* The current page still has a working pause control without storage. */ }
}
restoreMotionChoice();

const localPreviews = [...document.querySelectorAll('video[data-preview-src]')].map(video => ({
  element: video.closest('.cinema-media, .hero-screen, .project-media, .work-reel, .services-reel, .closing-reel') ??
    video.closest('.home-footer')?.querySelector('.contact') ?? video.closest('.home-footer'),
  poster: video.parentElement.querySelector('img'),
  video
}));
const previews = localPreviews;
const scrollScenes = [...document.querySelectorAll('[data-scroll-scene="service"]')].map(element => ({
  element,
  video: element.querySelector('.scroll-video'),
  failed: false
}));
const mediaReveals = [...document.querySelectorAll(
  '.project-media, .package-preview-art, .about-image, .client-feature-image, .work-reel'
)].map(element => {
  element.setAttribute('data-media-reveal', '');
  for (const layer of element.querySelectorAll(':scope > img, :scope > video, .package-preview-layers > img')) {
    layer.classList.add('media-layer');
  }
  return { element, revealed: false };
});
// Proposal 02: move the picture inside its fixed frame, never the card or its caption.
const editorialFrames = document.querySelector('link[href*="light-editorial.css"]') ? [...document.querySelectorAll(
  '.page-cinema:not(.client-hero) .cinema-media, .p2-about .about-image'
)] : [];
for (const element of editorialFrames) element.classList.add('p2-scroll-frame');
const stillFrames = document.querySelector('link[href*="light-editorial.css"]') ? [...document.querySelectorAll(
  '.campaign-spread-image, .p2-isometric-art, .p2-service-art, .about-image, .client-feature-image, .agency-project-image, .project-media, .page-cinema .cinema-media'
)].filter(element => {
  if (element.querySelector('video')) return false;
  const picture = element.querySelector(':scope > img, :scope > .package-preview-layers > img');
  if (!picture) return false;
  element.classList.add('p2-still-frame');
  picture.classList.add('p2-still-picture');
  return true;
}) : [];
if ('IntersectionObserver' in window) {
  const stillObserver = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.classList.toggle('p2-in-view', entry.isIntersecting);
  }, { threshold: .1 });
  for (const element of stillFrames) stillObserver.observe(element);
}
document.documentElement.classList.add('has-js');

function motionEnabled() {
  return !motionPreference.matches && !saveData && !previewsPaused;
}

function clamp(value) {
  return Math.max(0, Math.min(1, value));
}

function smoothStep(value) {
  return value * value * (3 - 2 * value);
}

function requestScrollFrame() {
  if (!frame) frame = requestAnimationFrame(updateScroll);
}

hero?.addEventListener('pointermove', (event) => {
  if (!motionEnabled() || smallScreen.matches || !finePointer.matches || event.pointerType === 'touch') return;
  heroPointer = { x: event.clientX, y: event.clientY };
  requestScrollFrame();
}, { passive: true });
function resetHeroPointer() {
  heroPointer = undefined;
  hero?.style.removeProperty('--hero-pointer-x');
  hero?.style.removeProperty('--hero-pointer-y');
}
hero?.addEventListener('pointerleave', resetHeroPointer);

function setMenu(open) {
  header?.classList.toggle('menu-open', open);
  menu?.setAttribute('aria-expanded', String(open));
  navigation?.toggleAttribute('inert', smallScreen.matches && !open);
}

setMenu(false);
menu?.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
navigation?.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link || !header.classList.contains('menu-open')) return;
  setMenu(false);
  const heading = link.hash && document.getElementById(link.hash.slice(1))?.querySelector('h2');
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && header?.classList.contains('menu-open')) {
    setMenu(false);
    menu?.focus();
  }
});

function setSceneLabel(index) {
  if (index === activeScene || !sceneLabels[index]) return;
  sceneLabels[activeScene]?.classList.remove('is-current');
  sceneLabels[index].classList.add('is-current');
  activeScene = index;
}

function scrollShowcase(lag, viewport) {
  if (!feature || !stickyFrame || !depthScreen.matches) return;
  const bounds = feature.getBoundingClientRect();
  if (bounds.top > viewport * 1.5 || bounds.bottom < -viewport * 0.5) return;
  const top = bounds.top + lag;
  const duration = Math.max(1, bounds.height - stickyFrame.offsetHeight);
  const progress = clamp(-top / duration);
  const expansion = smoothStep(clamp((viewport * 0.72 - top) / (viewport * 0.97)));
  feature.style.setProperty('--stage-edge', `${20 * (1 - expansion)}%`);
  feature.style.setProperty('--stage-pad', `${120 * (1 - expansion)}px`);
  feature.style.setProperty('--stage-corner', `${72 * (1 - expansion)}px`);
  feature.style.setProperty('--feature-progress', progress.toFixed(4));

  let visible = 0;
  scenes.forEach((scene, index) => {
    const start = 0.17 + (index - 1) * 0.41;
    const eased = index === 0 ? 1 : smoothStep(clamp((progress - start) / 0.29));
    const pan = index === 0 ? progress : clamp((progress - start) / 0.5);
    scene.style.setProperty('--scene-opacity', eased.toFixed(4));
    const zoom = index === 0 ? 1.4 - smoothStep(clamp(progress / .5)) * .32 : 1.32 - pan * .32;
    scene.style.setProperty('--scene-zoom', zoom.toFixed(4));
    scene.style.setProperty('--scene-y', `${pan * -Math.min(92, viewport * .09)}px`);
    if (eased > 0.55) visible = index;
  });
  setSceneLabel(visible);
}

// One scroll clock drives the media panels. Intra-frame clips can seek both
// directions without decoding a long chain of frames; stills remain underneath.
for (const scene of scrollScenes) {
  scene.element.querySelectorAll(':scope > li').forEach((item, index) => {
    item.style.setProperty('--item-index', String(index));
  });
  if (!scene.video) continue;
  scene.video.muted = true;
  scene.video.addEventListener('loadeddata', requestScrollFrame);
  scene.video.addEventListener('seeked', requestScrollFrame);
  scene.video.addEventListener('error', () => {
    scene.failed = true;
    scene.video.classList.remove('is-ready');
  });
}

function updateScrollScenes(lag, viewport) {
  for (const scene of scrollScenes) {
    const bounds = scene.element.getBoundingClientRect();
    if (bounds.top > viewport * 1.25 || bounds.bottom < -128) continue;
    let progress = smoothStep(clamp((viewport * .86 - bounds.top - lag) /
      Math.max(1, viewport * .7 + bounds.height * .45)));
    if (scene.video && scene.element.dataset.scrollScene === 'service' && scrubScreen.matches) {
      // Match the full camera move to the actual sticky interval, rather than
      // spending most of the orbit before the artwork has reached its pin.
      if (!scene.metrics) {
        const spacing = getComputedStyle(scene.element);
        const visual = scene.element.querySelector('.service-stage') ?? scene.video.parentElement;
        scene.metrics = {
          inset: parseFloat(getComputedStyle(visual).top) || 0,
          height: visual.offsetHeight,
          paddingTop: parseFloat(spacing.paddingTop) || 0,
          paddingBottom: parseFloat(spacing.paddingBottom) || 0
        };
      }
      const { inset, height, paddingTop, paddingBottom } = scene.metrics;
      const start = inset - paddingTop + 70;
      const end = inset + height + paddingBottom - bounds.height;
      progress = clamp((start - bounds.top - lag) / Math.max(1, start - end));
    }
    scene.element.style.setProperty('--scene-progress', progress.toFixed(4));
    const video = scene.video;
    if (!video || scene.failed || !scrubScreen.matches || document.hidden || film?.open) continue;
    if (!video.getAttribute('src')) {
      loadScrubVideo(scene);
      continue;
    }
    if (video.readyState < 2 || !Number.isFinite(video.duration)) continue;
    // Coalesce seeks while decoding, then catch up on the seeked event, even
    // after scrolling has stopped. Quantizing avoids a seek feedback loop.
    const target = Math.round(progress * Math.max(0, video.duration - 1 / 24) * 24) / 24;
    if (!video.seeking && Math.abs(video.currentTime - target) > 1 / 48) {
      video.currentTime = target;
    } else if (!video.seeking) {
      video.classList.add('is-ready');
    }
  }
}

function loadScrubVideo(scene) {
  if (scene.loading || scene.failed) return;
  scene.loading = true;
  // Pages may stream a full MP4 without byte ranges. A local Blob gives these
  // three short clips a seekable resource without changing the original media.
  fetch(scene.video.dataset.scrubSrc).then(response => {
    if (!response.ok) throw new Error('Service preview unavailable');
    return response.blob();
  }).then(blob => {
    scene.blobUrl = URL.createObjectURL(blob);
    scene.video.preload = 'auto';
    scene.video.src = scene.blobUrl;
    scene.video.load();
  }).catch(() => {
    scene.failed = true;
    scene.video.classList.remove('is-ready');
  }).finally(() => {
    scene.loading = false;
    requestScrollFrame();
  });
}

function revealMedia(item) {
  item.revealed = true;
  item.element.classList.remove('media-pending');
  item.element.classList.add('media-revealed');
}

function syncMediaReveals(enabled) {
  mediaRevealObserver?.disconnect();
  // Supporting artwork enters once. It must never close up again on reverse
  // scroll, or lag behind the native page scroll with a second moving mask.
  if (enabled && 'IntersectionObserver' in window) {
    mediaRevealObserver = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const item = mediaReveals.find(item => item.element === entry.target);
        if (item) revealMedia(item);
        mediaRevealObserver.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px 64px 0px', threshold: 0 });
  }
  for (const item of mediaReveals) {
    if (!enabled || item.revealed || !mediaRevealObserver ||
        item.element.getBoundingClientRect().top <= innerHeight + 64) {
      revealMedia(item);
    } else {
      item.element.classList.add('media-pending');
      mediaRevealObserver.observe(item.element);
    }
  }
}

function stopPreview(item) {
  if (!item) return;
  item.video.pause();
  item.video.classList.remove('is-playing');
}

function startPreview(item) {
  if (!item) return;
  item.video.muted = true;
  if (!item.video.getAttribute('src')) {
    const { previewSrc, previewSmall } = item.video.dataset;
    item.video.src = smallScreen.matches && previewSmall ? previewSmall : previewSrc;
  }
  item.video.play().catch(() => {});
}
const pageRoot = document.documentElement;
if (pageRoot.classList.contains('brand-intro-on')) {
  const intro = new MutationObserver(() => {
    if (pageRoot.classList.contains('brand-intro-on')) return;
    intro.disconnect();
    requestScrollFrame();
  });
  intro.observe(pageRoot, {attributes: true, attributeFilter: ['class']});
}
function pickPreview(viewport) {
  if (previewsPaused || saveData || motionPreference.matches || document.hidden || film?.open ||
      pageRoot.classList.contains('brand-intro-on')) return;
  // Play only the most centrally placed visible preview.
  let selected;
  let best = 0;
  let activeScore = -Infinity;
  for (const item of previews) {
    if (item.poster && !item.poster.complete) continue;
    const box = item.element.getBoundingClientRect();
    const visible = Math.max(0, Math.min(box.bottom, viewport) - Math.max(box.top, 0));
    if (!box.height) continue;
    if (item === requestedPreview && visible > Math.min(box.height, viewport) * .25) return item;
    const focus = 1 - Math.min(1, Math.abs(box.top + box.height / 2 - viewport / 2) / viewport);
    const score = visible / box.height + focus * 0.27;
    if (item === activePreview && visible >= box.height * .38) activeScore = score;
    if (visible < box.height * .55) continue;
    if (score > best) {
      best = score;
      selected = item;
    }
  }
  // A small reversal or near tie must not restart both cards' poster dissolves.
  if (activeScore > -Infinity && (!selected || best < activeScore + .16)) return activePreview;
  return selected;
}

function refreshPreview(viewport) {
  const next = pickPreview(viewport);
  if (next === activePreview) return;
  stopPreview(activePreview);
  activePreview = next;
  startPreview(next);
}

for (const item of localPreviews) {
  if (item.element.classList.contains('project-media')) {
    // Let the latest interaction win, even when closing a film restored keyboard
    // focus to a different card in the same row.
    const request = event => {
      if (event.pointerType === 'touch') return;
      requestedPreview = item;
      requestScrollFrame();
    };
    const clear = () => {
      if (requestedPreview === item) requestedPreview = undefined;
      requestScrollFrame();
    };
    item.element.addEventListener('pointerenter', request);
    item.element.addEventListener('pointerleave', clear);
    item.element.addEventListener('focus', request);
    item.element.addEventListener('blur', clear);
  }
  item.poster?.addEventListener('load', requestScrollFrame);
  item.poster?.addEventListener('error', requestScrollFrame);
  item.video.addEventListener('playing', () => {
    if (activePreview === item) item.video.classList.add('is-playing', 'has-preview-frame');
    else item.video.pause();
  });
  item.video.addEventListener('error', () => {
    item.video.classList.remove('is-playing', 'has-preview-frame');
  });
}
document.fonts?.ready.then(requestScrollFrame);
window.addEventListener('load', requestScrollFrame);

function bindPackageOrbit(layers) {
  const card = layers.closest('.package-preview-card');
  const source = layers.dataset.orbitSrc;
  let hovering = false;
  let session;
  let cachedAsset;
  let localReplay = 0;

  function stop() {
    if (!session) return;
    session.image.remove();
    if (session.url) URL.revokeObjectURL(session.url);
    session = undefined;
  }

  async function play() {
    const image = new Image();
    const playback = { image };
    session = playback;
    image.className = 'package-preview-orbit media-layer';
    image.alt = '';
    image.decoding = 'async';
    try {
      if (location.protocol === 'file:') {
        image.src = `${source}#orbit-${++localReplay}`;
      } else {
        // A fresh image URL restarts the GIF while reusing the downloaded bytes.
        cachedAsset ??= fetch(source).then(response => {
          if (!response.ok) throw new Error('Package preview unavailable');
          return response.blob();
        }).catch(error => {
          cachedAsset = undefined;
          throw error;
        });
        const blob = await cachedAsset;
        if (session !== playback) return;
        playback.url = URL.createObjectURL(blob);
        image.src = playback.url;
      }
      await image.decode();
      if (session === playback) layers.append(image);
    } catch {
      if (session === playback) stop();
    }
  }

  function sync() {
    const enabled = pageRoot.dataset.theme === 'dark' && finePointer.matches && !motionPreference.matches && !saveData && !previewsPaused && !document.hidden;
    if (enabled && (hovering || card.querySelector(':focus-visible'))) {
      if (!session) play();
    } else {
      stop();
    }
  }

  card.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch') return;
    hovering = true;
    sync();
  });
  card.addEventListener('pointerleave', event => {
    if (event.pointerType === 'touch') return;
    hovering = false;
    sync();
  });
  card.addEventListener('focusin', sync);
  card.addEventListener('focusout', () => queueMicrotask(sync));
  return sync;
}

const packageOrbits = [...document.querySelectorAll('.package-preview-layers[data-orbit-src]')].map(bindPackageOrbit);
function syncPackageOrbits() {
  for (const sync of packageOrbits) sync();
}

if (packageOrbits.length) {
  new MutationObserver(syncPackageOrbits).observe(pageRoot, {attributes:true, attributeFilter:['data-theme']});
  finePointer.addEventListener('change', syncPackageOrbits);
  motionPreference.addEventListener('change', syncPackageOrbits);
  document.addEventListener('visibilitychange', syncPackageOrbits);
}

for (const control of motionControls) {
  control.addEventListener('click', () => {
    previewsPaused = !previewsPaused;
    if (previewsPaused) resetHeroPointer();
    try {
      if (previewsPaused) sessionStorage.setItem('regency-motion-paused', '1');
      else sessionStorage.removeItem('regency-motion-paused');
    } catch { /* Keep the choice for this page when storage is unavailable. */ }
    syncMotion();
    refreshPreview(window.innerHeight);
    syncPackageOrbits();
  });
}
document.addEventListener('visibilitychange', () => {
  document.documentElement.classList.toggle('p2-document-hidden', document.hidden);
  if (document.hidden) refreshPreview(window.innerHeight);
  else requestScrollFrame();
});

function updateScroll(time) {
  frame = 0;
  const scroll = Math.max(0, window.scrollY);
  const nextDirection = Math.sign(scroll - lastScroll);
  if (nextDirection && nextDirection !== direction) {
    direction = nextDirection;
    directionStart = lastScroll;
  }
  if (scroll <= 70 || (direction < 0 && directionStart - scroll > 12)) {
    header?.classList.remove('is-away');
  } else if (direction > 0 && scroll - directionStart > 18) {
    header?.classList.add('is-away');
  }
  lastScroll = scroll;
  const viewport = window.innerHeight;
  refreshPreview(viewport);
  if (!motionEnabled()) return;

  const elapsed = previousFrameTime === undefined ? 16.7 : Math.min(48, time - previousFrameTime);
  previousFrameTime = time;
  const backlog = Math.max(-128, Math.min(128, scroll - motionScroll));
  motionScroll = scroll - backlog * Math.exp(-elapsed / 72);
  if (Math.abs(scroll - motionScroll) < .35) motionScroll = scroll;
  const lag = scroll - motionScroll;
  const compact = smallScreen.matches;

  if (hero) {
    const progress = clamp(motionScroll / Math.max(1, hero.offsetHeight));
    const exit = smoothStep(clamp((progress - 0.2) / 0.65));
    hero.style.setProperty('--hero-media-y', `${(progress * (compact ? 66 : 260)).toFixed(2)}px`);
    hero.style.setProperty('--hero-copy-y', `${(progress * (compact ? 16 : 32)).toFixed(2)}px`);
    hero.style.setProperty('--hero-media-scale', (1 + progress * (compact ? 0.06 : 0.24)).toFixed(4));
    hero.style.setProperty('--hero-copy-opacity', (1 - exit * (compact ? 0.32 : 0.62)).toFixed(3));
    hero.style.setProperty('--p2-hero-drift', `${(progress * (compact ? 6 : 28)).toFixed(2)}px`);
    hero.style.setProperty('--p2-copy-drift', `${(progress * (compact ? 0 : -16)).toFixed(2)}px`);
    if (heroPointer && progress < 1) {
      const bounds = hero.getBoundingClientRect();
      const x = clamp((heroPointer.x - bounds.left) / Math.max(1, bounds.width)) * 2 - 1;
      const y = clamp((heroPointer.y - bounds.top) / Math.max(1, bounds.height)) * 2 - 1;
      hero.style.setProperty('--hero-pointer-x', `${x * -14}px`);
      hero.style.setProperty('--hero-pointer-y', `${y * -10}px`);
    }
  }
  scrollShowcase(lag, viewport);
  updateScrollScenes(lag, viewport);
  for (const element of editorialFrames) {
    const box = element.getBoundingClientRect();
    if (box.bottom < -128 || box.top > viewport + 128) continue;
    const progress = clamp((viewport - box.top - lag) / (viewport + box.height));
    const travel = Math.min(compact ? 5 : 12, box.height * .018);
    element.style.setProperty('--p2-picture-y', `${((progress * 2 - 1) * travel).toFixed(2)}px`);
  }
  for (const { element, distance, hasImage } of layers) {
    const box = element.getBoundingClientRect();
    if (box.bottom < -128 || box.top > viewport + 128) continue;
    const progress = clamp(1 - (box.top + lag + box.height) / (viewport + box.height));
    const travel = compact ? distance * 0.55 : distance;
    const limit = hasImage ? Math.min(travel, box.height * .063) : travel;
    element.style.setProperty('--layer-y', `${((progress * 2 - 1) * limit).toFixed(2)}px`);
  }
  if (motionScroll !== scroll) requestScrollFrame();
}

function syncMotion() {
  revealObserver?.disconnect();
  const sections = document.querySelectorAll('.reveal, [data-editorial-reveal]');
  const enabled = motionEnabled();
  // A manual pause freezes the current media and keeps the same page geometry.
  // Reduced motion and data saving use the unpinned static layout instead.
  const enhanced = !motionPreference.matches && !saveData;
  // Each document opts into navigation transitions before its external styles arrive.
  const transitions = document.getElementById('page-transitions');
  if (transitions) transitions.media = enabled ? 'all' : 'not all';
  document.documentElement.classList.toggle('previews-paused', previewsPaused);
  document.documentElement.classList.toggle('has-motion', enabled);
  if (!enabled) document.documentElement.classList.remove('cinema-arriving');
  document.documentElement.classList.toggle('motion-enhanced', enhanced);
  document.documentElement.classList.toggle('motion-depth', Boolean(feature) && enhanced && depthScreen.matches);
  if (!enhanced || !depthScreen.matches) {
    for (const name of ['--stage-edge', '--stage-pad', '--stage-corner', '--feature-progress']) feature?.style.removeProperty(name);
    for (const scene of scenes) {
      for (const name of ['--scene-y', '--scene-zoom', '--scene-opacity', '--scene-inset', '--scene-corner']) scene.style.removeProperty(name);
    }
    setSceneLabel(0);
  }
  motionScroll = Math.max(0, window.scrollY);
  previousFrameTime = undefined;
  if (smallScreen.matches) resetHeroPointer();
  if (!enhanced) {
    resetHeroPointer();
    for (const name of ['--hero-media-y', '--hero-copy-y', '--hero-media-scale', '--hero-copy-opacity', '--p2-hero-drift', '--p2-copy-drift']) hero?.style.removeProperty(name);
    for (const { element } of layers) element.style.removeProperty('--layer-y');
    for (const element of editorialFrames) element.style.removeProperty('--p2-picture-y');
  }
  for (const scene of scrollScenes) {
    scene.metrics = undefined;
    if (!enhanced) scene.element.style.removeProperty('--scene-progress');
    if (!enhanced || !scrubScreen.matches) scene.video?.classList.remove('is-ready');
  }
  syncMediaReveals(enabled);
  for (const button of motionControls) {
    button.hidden = motionPreference.matches || saveData;
    button.title = previewsPaused ? 'Resume motion' : 'Pause motion';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(previewsPaused));
    const label = button.querySelector('[data-motion-label]');
    if (label) label.textContent = button.title;
  }
  requestScrollFrame();
  if (!enabled || !('IntersectionObserver' in window)) {
    for (const section of sections) section.classList.remove('is-pending');
    return;
  }
  revealObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.remove('is-pending');
      if (entry.target.hasAttribute('data-editorial-reveal')) entry.target.classList.add('editorial-entered');
      revealObserver.unobserve(entry.target);
    }
  }, { threshold: .08 });
  for (const section of sections) {
    if (section.classList.contains('editorial-entered') || section.getBoundingClientRect().top <= innerHeight) {
      section.classList.remove('is-pending');
      if (section.hasAttribute('data-editorial-reveal')) section.classList.add('editorial-entered');
      continue;
    }
    section.classList.add('is-pending');
    revealObserver.observe(section);
  }
}

motionPreference.addEventListener('change', syncMotion);
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  restoreMotionChoice();
  syncMotion();
  refreshPreview(window.innerHeight);
  syncPackageOrbits();
});
depthScreen.addEventListener('change', syncMotion);
scrubScreen.addEventListener('change', syncMotion);
smallScreen.addEventListener('change', () => {
  const reel = hero?.querySelector('.p2-hero-frame .hero-video[src]');
  if (reel) {
    const position = reel.currentTime;
    reel.classList.remove('is-playing', 'has-preview-frame');
    reel.src = smallScreen.matches ? reel.dataset.previewSmall : reel.dataset.previewSrc;
    reel.currentTime = position;
    if (activePreview?.video === reel) startPreview(activePreview);
  }
  setMenu(false);
  syncMotion();
});
window.addEventListener('scroll', requestScrollFrame, { passive: true });
window.addEventListener('resize', () => {
  for (const scene of scrollScenes) scene.metrics = undefined;
  requestScrollFrame();
}, { passive: true });
const ambientMotion = document.querySelectorAll('.discipline-rotator, .client-marquee');
if ('IntersectionObserver' in window) {
  const ambientObserver = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.classList.toggle('in-view', entry.isIntersecting);
  }, { threshold: .1 });
  for (const element of ambientMotion) ambientObserver.observe(element);
} else {
  for (const element of ambientMotion) element.classList.add('in-view');
}
if (motionEnabled()) {
  const plate = document.querySelector('.cinema-media');
  if (plate) {
    document.documentElement.classList.add('cinema-arriving');
    plate.addEventListener('animationend', event => {
      if (event.animationName === 'cinema-open') document.documentElement.classList.remove('cinema-arriving');
    });
  }
}
syncMotion();

if (film && player && dialogArtwork && filmTitle) {
  for (const trigger of document.querySelectorAll('[data-film], [data-artwork]')) {
    trigger.addEventListener('click', (event) => {
      if (trigger instanceof HTMLAnchorElement) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !film.showModal) return;
        event.preventDefault();
      }
      opener = trigger;
      const { title, film: fullFilm, filmSmall, artwork: imageSrc, poster } = trigger.dataset;
      const videoSrc = (smallScreen.matches || saveData) && filmSmall ? filmSmall : fullFilm;
      const preview = trigger.querySelector('img');
      filmTitle.textContent = title;
      player.hidden = !videoSrc;
      dialogArtwork.hidden = !imageSrc;
      film.classList.toggle('portrait-film', Boolean(videoSrc) && trigger.hasAttribute('data-portrait'));
      if (videoSrc) {
        player.poster = (videoSrc === filmSmall && trigger.dataset.posterSmall) || poster || preview?.currentSrc || preview?.src || '';
        player.muted = true;
        player.src = videoSrc;
        player.setAttribute('aria-label', title);
      } else if (imageSrc) {
        dialogArtwork.src = imageSrc;
        dialogArtwork.alt = title;
      }
      film.showModal();
      refreshPreview(innerHeight);
      if (videoSrc) player.play().catch(() => {});
    });
  }
  film.querySelector('.close-film')?.addEventListener('click', () => film.close());
  film.addEventListener('click', (event) => {
    if (event.target !== film) return;
    const bounds = film.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) film.close();
  });
  film.addEventListener('close', () => {
    if (film.open) return;
    film.classList.remove('portrait-film');
    player.pause();
    player.removeAttribute('src');
    player.removeAttribute('poster');
    player.load();
    dialogArtwork.removeAttribute('src');
    opener?.focus({ preventScroll: true });
    requestScrollFrame();
  });
}
