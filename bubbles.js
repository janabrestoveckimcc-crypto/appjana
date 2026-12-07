// Trag miša: mjehurići od sapunice koji se dižu, ljuljaju i puknu. Samo za miš; uz „smanjeno kretanje" se ne crta ništa.
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!REDUCED) {
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:30';
  document.body.appendChild(cv);
  const g = cv.getContext('2d');
  const B = [], MAX = 70, GAP = 34, TAU = Math.PI * 2;
  let dpr = 1, lx, ly, lt = 0, acc = 0, running = false, last = 0, clock = 0;
  const size = () => { dpr = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr); };
  addEventListener('resize', size); size();
  const rnd = (a, b) => a + Math.random() * (b - a);

  const spawn = (x, y, vx, vy) => {
    if (B.length >= MAX) B.shift();
    const k = Math.random();
    B.push({ x: x + rnd(-6, 6), y: y + rnd(-6, 6), r: 5 + k * k * 22, age: 0, life: rnd(1.5, 3.1), pop: -1,
      vx: vx * 0.07 + rnd(-14, 14), vy: vy * 0.05 - rnd(16, 46), ph: rnd(0, TAU), wf: rnd(1.4, 2.8), wa: rnd(6, 16), rot: rnd(0, TAU) });
  };
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const x = e.clientX, y = e.clientY, now = performance.now();
    if (lx === undefined || now - lt > 400) { lx = x; ly = y; lt = now; return; }
    const dx = x - lx, dy = y - ly, d = Math.hypot(dx, dy), dt = Math.max(8, now - lt) / 1000;
    acc += d;
    while (acc > GAP) { acc -= GAP; const u = Math.random(); spawn(lx + dx * u, ly + dy * u, dx / dt, dy / dt); }
    lx = x; ly = y; lt = now;
    if (!running && B.length) { running = true; last = now; requestAnimationFrame(frame); }
  }, { passive: true });

  const conic = !!g.createConicGradient;
  const draw = (b) => {
    const grow = Math.min(1, b.age / 0.22), s = 1 - Math.pow(1 - grow, 3);
    const R = b.r * (0.35 + 0.65 * s) * (1 + 0.03 * Math.sin(clock * 5 + b.ph));
    g.save(); g.translate(b.x, b.y);
    if (b.pop >= 0) {                                   // pucanje: prsten se raširi, kapljice odlete
      const p = b.pop / 0.24;
      g.globalAlpha = (1 - p) * 0.8; g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1;
      g.beginPath(); g.arc(0, 0, R * (1 + 0.45 * p), 0, TAU); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.9)';
      for (let i = 0; i < 7; i++) { const a = b.rot + i * TAU / 7, q = R * (1 + 0.9 * p); g.beginPath(); g.arc(Math.cos(a) * q, Math.sin(a) * q, Math.max(0.7, R * 0.05 * (1 - p)), 0, TAU); g.fill(); }
      g.restore(); return;
    }
    g.globalAlpha = Math.min(1, s * 1.2) * Math.min(1, (b.life - b.age) / 0.5 + 0.35);
    const body = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.05, 0, 0, R);
    body.addColorStop(0, 'rgba(255,255,255,.13)'); body.addColorStop(0.72, 'rgba(190,220,255,.03)'); body.addColorStop(1, 'rgba(255,255,255,.2)');
    g.fillStyle = body; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
    const lw = Math.max(1, R * 0.075);
    if (conic) {                                        // preljev boja po rubu, kao na pravoj sapunici
      const c = g.createConicGradient(b.rot + clock * 0.7, 0, 0);
      c.addColorStop(0, 'rgba(255,170,220,.9)'); c.addColorStop(0.22, 'rgba(160,215,255,.9)'); c.addColorStop(0.48, 'rgba(185,255,215,.75)');
      c.addColorStop(0.74, 'rgba(255,232,160,.85)'); c.addColorStop(1, 'rgba(255,170,220,.9)');
      g.strokeStyle = c;
    } else g.strokeStyle = 'rgba(210,230,255,.8)';
    g.lineWidth = lw; g.beginPath(); g.arc(0, 0, R - lw / 2, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = Math.max(1, R * 0.09); g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, R * 0.66, Math.PI * 1.1, Math.PI * 1.4); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(R * 0.4, R * 0.44, Math.max(0.6, R * 0.07), 0, TAU); g.fill();
    g.restore();
  };

  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = B.length - 1; i >= 0; i--) {
      const b = B[i];
      if (b.pop >= 0) { b.pop += dt; if (b.pop >= 0.24) { B.splice(i, 1); continue; } }
      else {
        b.age += dt; b.vx *= Math.pow(0.2, dt); b.vy += (-(22 + b.r) - b.vy) * Math.min(1, dt * 1.2);
        b.x += (b.vx + Math.sin(clock * b.wf + b.ph) * b.wa) * dt; b.y += b.vy * dt;
        if (b.age >= b.life || b.y < -40) b.pop = 0;
      }
      draw(b);
    }
    if (B.length) requestAnimationFrame(frame); else { running = false; g.clearRect(0, 0, innerWidth, innerHeight); }
  };
  // za provjeru: stanje i ručno crtanje
  window.__bubbles = { count: () => B.length, spawn, tick: (n = 1, ms = 16) => { for (let i = 0; i < n; i++) { const keep = B.length; frame(last + ms); if (!keep) break; } } };
}
