/* Free-floating dotted particles. Ignores the mouse. Always visible (above cards, below nothing). */
(function () {
  if (document.getElementById('bgParticles')) return;
  const st = document.createElement('style');
  st.textContent = '#bgParticles{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;' +
    'z-index:2147483000!important;pointer-events:none!important;display:block!important;opacity:1!important;visibility:visible!important;will-change:transform,filter;transform:translateZ(0);contain:strict;transition:filter .2s ease}' +
    '#bgParticles.particles-blurred{filter:blur(4px)!important}';
  document.head.appendChild(st);

  const c = document.createElement('canvas');
  c.id = 'bgParticles';
  // attach to <html> (not <body>) so no parent stacking-context / overflow / transform can hide it
  document.documentElement.appendChild(c);
  const ctx = c.getContext('2d');
  let W = 0, H = 0, dots = [], alphaScale = 1;

  const PALETTE = {
    dark:  ['52,211,153', '96,165,250', '203,213,225'],
    light: ['5,150,105', '37,99,235', '71,85,105']
  };
  const theme = () => document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';

  function build() {
    const d = window.devicePixelRatio || 1;
    W = c.width = Math.round(innerWidth * d); H = c.height = Math.round(innerHeight * d);
    const n = Math.max(40, Math.min(120, Math.round(innerWidth * innerHeight / 14000)));
    dots = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random() - .5) * .5 * d, vy: (Math.random() - .5) * .5 * d,
      r: (Math.random() * 0.9 + 0.55) * d,
      k: (Math.random() * 3) | 0,
      a: Math.random() * .3 + .35
    }));
  }
  function tick() {
    ctx.clearRect(0, 0, W, H);
    const pal = PALETTE[theme()];
    const anyModalOpen = !![...document.querySelectorAll('.modal-backdrop')].find(
      m => m.style.display && m.style.display !== 'none' && !m.classList.contains('auth-closing')
    );
    c.classList.toggle('particles-blurred', anyModalOpen);
    const targetScale = 1;
    alphaScale += (targetScale - alphaScale) * 0.14;
    for (const p of dots) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < -6) p.x = W + 6; else if (p.x > W + 6) p.x = -6;
      if (p.y < -6) p.y = H + 6; else if (p.y > H + 6) p.y = -6;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283);
      ctx.fillStyle = `rgba(${pal[p.k]},${(p.a * alphaScale).toFixed(3)})`; ctx.fill();
    }
    requestAnimationFrame(tick);
  }
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(build, 150); });
  build(); tick();
})();
