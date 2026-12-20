(() => {
  'use strict';

  // Decorative homepage snow. The theme, checkout and all stored data remain independent.
  const hero = document.getElementById('hp-home-hero');
  if (!hero || !('IntersectionObserver' in window) || !('ResizeObserver' in window)) return;
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let canvas = null;
  let context = null;
  let flakes = [];
  let width = 0;
  let height = 0;
  let frame = null;
  let last = 0;
  let elapsed = 0;
  let inView = false;

  function eligible() {
    return root.dataset.hpStorefrontTheme === 'christmas' &&
      !reducedMotion.matches && document.visibilityState === 'visible' && inView;
  }

  function stop(removeLayer = false) {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    last = 0;
    if (removeLayer && canvas) {
      canvas.remove();
      canvas = context = null;
      flakes = [];
      width = height = 0;
    }
  }

  function makeFlake() {
    // Three depths, with small distant flakes and a few slightly brighter foreground flakes.
    const roll = Math.random();
    const depth = roll < 0.48 ? 0 : roll < 0.86 ? 1 : 2;
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      radius: [0.65, 1.1, 1.7][depth] + Math.random() * 0.45,
      opacity: [0.32, 0.5, 0.66][depth] + Math.random() * 0.18,
      speed: [9, 15, 24][depth] + Math.random() * 6,
      sway: [2.5, 4.5, 7][depth],
      phase: Math.random() * Math.PI * 2,
      frequency: 0.45 + Math.random() * 0.65
    };
  }

  function sizeLayer() {
    if (!canvas || !context) return;
    const nextWidth = hero.clientWidth;
    const nextHeight = hero.clientHeight;
    if (!nextWidth || !nextHeight) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
    const pixelWidth = Math.round(nextWidth * ratio);
    const pixelHeight = Math.round(nextHeight * ratio);
    if (width === nextWidth && height === nextHeight &&
        canvas.width === pixelWidth && canvas.height === pixelHeight && flakes.length) return;
    width = nextWidth;
    height = nextHeight;
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    const count = Math.min(64, Math.max(18, Math.round(width * height / 3400)));
    flakes = Array.from({length: count}, makeFlake);
    draw(0);
  }

  function draw(dt) {
    if (!context || !width || !height) return;
    elapsed += dt;
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#fffaf0';
    for (const flake of flakes) {
      flake.y += flake.speed * dt;
      flake.x += (1.8 + Math.sin(elapsed * flake.frequency + flake.phase) * flake.sway) * dt;
      if (flake.y > height + flake.radius) {
        flake.y = -flake.radius;
        flake.x = Math.random() * width;
      }
      if (flake.x < -flake.radius) flake.x = width + flake.radius;
      else if (flake.x > width + flake.radius) flake.x = -flake.radius;
      context.globalAlpha = flake.opacity;
      context.beginPath();
      context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function tick(now) {
    frame = null;
    if (!eligible() || !canvas) {
      stop();
      return;
    }
    // Around 30 frames per second: gentle motion without unnecessary work on mobile.
    if (!last || now - last >= 31) {
      draw(last ? Math.min((now - last) / 1000, 0.08) : 0);
      last = now;
    }
    frame = requestAnimationFrame(tick);
  }

  function update() {
    if (root.dataset.hpStorefrontTheme !== 'christmas' || reducedMotion.matches) {
      stop(true);
      return;
    }
    if (!eligible()) {
      stop();
      return;
    }
    if (!canvas) {
      const layer = document.createElement('canvas');
      const ctx = layer.getContext('2d');
      if (!ctx) return;
      layer.id = 'hp-hero-snow';
      layer.setAttribute('aria-hidden', 'true');
      // Existing isolated hero clips the flakes. They sit behind the headline and buttons.
      layer.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;border-radius:inherit;display:block;';
      canvas = layer;
      context = ctx;
      hero.prepend(canvas);
    }
    sizeLayer();
    if (frame === null && width && height) frame = requestAnimationFrame(tick);
  }

  new MutationObserver(update).observe(root, {
    attributes: true, attributeFilter: ['data-hp-storefront-theme']
  });
  new IntersectionObserver(entries => {
    inView = entries.some(entry => entry.isIntersecting);
    update();
  }).observe(hero);
  new ResizeObserver(() => {
    if (eligible()) update();
  }).observe(hero);
  document.addEventListener('visibilitychange', update);
  if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', update);
  else reducedMotion.addListener(update);
  window.addEventListener('pageshow', update);
  window.addEventListener('pagehide', () => stop());
})();
