/* global document, window, matchMedia, FormData, fetch, performance, setTimeout, clearTimeout, devicePixelRatio, requestAnimationFrame, cancelAnimationFrame, ResizeObserver, MutationObserver */

const target = 10_000;
const tolerance = 200;
const limit = 13_000;
const game = document.querySelector('#game');
const canvas = document.querySelector('#molecule');
const context = canvas.getContext('2d');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const action = document.querySelector('#charge');
const gameActions = document.querySelector('#game-actions');
const registration = document.querySelector('#registration');
const registrationError = document.querySelector('#registration-error');
const submit = registration.querySelector('button[type="submit"]');
const newPlayer = document.querySelector('#new-player');
const instructions = document.querySelector('#instructions');
const result = document.querySelector('#result');
const heading = document.querySelector('#result-heading');

let state = 'registration';
let startTime = 0;
let finishTime = 0;
let timeoutId;

function showState(next, label, reactorStatus) {
  state = next;
  game.dataset.state = next;
  document.querySelector('#action-label').textContent = label;
  document.querySelector('#reactor-state').textContent = reactorStatus;
}

registration.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const values = Object.fromEntries(new FormData(registration));
  values.consent = values.consent === 'on';
  submit.disabled = true;
  submit.firstElementChild.textContent = 'Saving…';
  registrationError.hidden = true;

  try {
    const response = await fetch(registration.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });
    if (!response.ok) {
      const problem = await response.json().catch(() => ({}));
      throw new Error(problem.error || 'Could not save your details. Please try again.');
    }
    registration.reset();
    registration.hidden = true;
    gameActions.hidden = false;
    instructions.hidden = false;
    instructions.textContent = 'Start charging and stop as close to 10 seconds as you can. Count the seconds yourself.';
    action.setAttribute('aria-describedby', 'instructions');
    showState('ready', 'Start charging', 'Ready to charge');
    action.focus();
  } catch (error) {
    registrationError.textContent = error instanceof TypeError ? 'The booth server is unavailable. Please ask a CROZ team member for help.' : error.message;
    registrationError.hidden = false;
  } finally {
    submit.disabled = false;
    submit.firstElementChild.textContent = 'Continue to the challenge';
  }
});

newPlayer.addEventListener('click', () => {
  gameActions.hidden = true;
  newPlayer.hidden = true;
  result.hidden = true;
  document.querySelector('#play-panel').hidden = false;
  instructions.hidden = true;
  registration.hidden = false;
  showState('registration', 'Start charging', 'Awaiting player');
  registration.elements.firstName.focus();
});

function startRound() {
  result.hidden = true;
  document.querySelector('#play-panel').hidden = false;
  newPlayer.hidden = true;
  instructions.textContent = 'The core is charging. Press Enter or tap Stop charging when you think 10 seconds have passed.';
  action.setAttribute('aria-describedby', 'instructions');
  showState('charging', 'Stop charging', 'Charging');
  startTime = performance.now();
  timeoutId = setTimeout(() => finishRound(limit), limit);
}

function finishRound(elapsed) {
  clearTimeout(timeoutId);
  finishTime = performance.now();
  const delta = elapsed - target;
  const perfect = Math.abs(delta) <= tolerance;
  const timedOut = elapsed >= limit;
  const tooEarly = delta < 0;
  const next = timedOut ? 'timeout' : perfect ? 'perfect' : tooEarly ? 'early' : 'late';
  const status = perfect ? 'Sweet spot hit' : tooEarly ? 'Undercharged' : 'Overheated';
  const difference = `${(Math.abs(delta) / 1000).toFixed(3)} s ${tooEarly ? 'early' : 'late'}`;
  const detail = timedOut
    ? 'Charging cut off automatically at 13 seconds.'
    : perfect ? 'You landed within 0.2 s of the 10-second target.' : `${difference}. The target was 10 seconds.`;

  document.querySelector('#result-time').textContent = `${(elapsed / 1000).toFixed(3)} s`;
  document.querySelector('#result-detail').textContent = detail;
  heading.textContent = status;
  document.querySelector('#play-panel').hidden = true;
  result.hidden = false;
  newPlayer.hidden = false;
  action.removeAttribute('aria-describedby');
  showState(next, 'Try again', perfect ? 'Stable charge' : timedOut ? 'Safety cutoff' : status);
  heading.focus({ preventScroll: true });
}

function activate() {
  if (state === 'registration') return;
  if (state === 'charging') {
    finishRound(Math.min(limit, Math.round(performance.now() - startTime)));
  } else {
    startRound();
  }
}

action.addEventListener('click', activate);
window.addEventListener('keydown', event => {
  if (state === 'registration') return;
  if (event.key !== 'Enter' || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
  const interactive = event.target.closest?.('a, button, input, textarea, select, [contenteditable]');
  if (interactive && interactive !== action) return;
  event.preventDefault();
  if (!event.repeat) activate();
});

// Cutting each corner off an icosahedron gives the 60 atoms of a C60 molecule.
function makeMolecule() {
  const phi = (1 + Math.sqrt(5)) / 2;
  const corners = [];
  for (const a of [-1, 1]) {
    for (const b of [-phi, phi]) {
      corners.push([0, a, b], [a, b, 0], [b, 0, a]);
    }
  }
  const neighbors = corners.map((corner, index) => corners.flatMap((other, j) => {
    if (index === j || Math.abs(Math.hypot(...corner.map((value, axis) => value - other[axis])) - 2) > .001) return [];
    return [j];
  }));
  const atoms = [];
  const byEdge = new Map();
  neighbors.forEach((adjacent, from) => {
    for (const to of adjacent) {
      const point = corners[from].map((value, axis) => (2 * value + corners[to][axis]) / 3);
      const radius = Math.hypot(...point);
      byEdge.set(`${from}:${to}`, atoms.length);
      atoms.push(point.map(value => value / radius));
    }
  });
  const bonds = [];
  neighbors.forEach((adjacent, from) => {
    for (const to of adjacent) {
      const atom = byEdge.get(`${from}:${to}`);
      if (from < to) bonds.push([atom, byEdge.get(`${to}:${from}`)]);
      for (const around of adjacent) {
        if (around > to && neighbors[to].includes(around)) bonds.push([atom, byEdge.get(`${from}:${around}`)]);
      }
    }
  });
  return { atoms, bonds };
}

const { atoms, bonds } = makeMolecule();
const motes = Array.from({ length: 64 }, (_, index) => ({ angle: index * 2.39996, radius: 1.1 + (index % 17) * .026, size: 1 + index % 3 * .36, speed: .10 + (index % 7) * .035 }));
let width = 0;
let height = 0;
let drawId;

function resize() {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  const scale = Math.min(devicePixelRatio || 1, 2);
  width = w;
  height = h;
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
}

function draw(now) {
  const ctx = context;
  const quiet = motion.matches;
  const t = quiet ? 0 : now / 1000;
  const elapsed = (now - startTime) / 1000;
  const charge = state === 'charging' ? Math.max(0, Math.min(1, elapsed / 10)) : 0;
  const overheated = state === 'late' || state === 'timeout' || (state === 'charging' && elapsed > 10.2);
  const isResult = !result.hidden;
  const burst = isResult && !quiet ? (now - finishTime) / 1000 : 1;
  const color = overheated ? '#ff733a' : '#00e46b';
  const power = isResult ? (state === 'early' ? .3 : 1) : .13 + charge * .87;
  const radius = Math.min(width, height) * .38;
  const cx = width / 2;
  const cy = height / 2;
  const yaw = .5 + t * .39;
  const tilt = .33 + Math.sin(t * .53) * .15;
  const pulse = 1 + Math.sin(t * 3 + (quiet ? 0 : 15 * charge ** 2)) * power * .035;
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosTilt = Math.cos(tilt);
  const sinTilt = Math.sin(tilt);
  const sphere = atoms.map(([x, y, z]) => {
    const x1 = x * cosYaw + z * sinYaw;
    const z1 = z * cosYaw - x * sinYaw;
    const y1 = y * cosTilt - z1 * sinTilt;
    const depth = y * sinTilt + z1 * cosTilt;
    const perspective = 3.9 / (3.9 - depth);
    return { x: cx + radius * x1 * perspective * pulse, y: cy + radius * y1 * perspective * pulse, z: depth, perspective };
  });
  ctx.clearRect(0, 0, width, height);
  if (radius <= 0) return;

  const bloom = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * .84);
  bloom.addColorStop(0, '#eaffef');
  bloom.addColorStop(.13, color);
  bloom.addColorStop(1, `${color}00`);
  ctx.globalAlpha = power * (.37 + .16 * Math.sin(t * 4)) + Math.max(0, .38 - burst) * .8;
  ctx.fillStyle = bloom;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  // A slow orbital field and a ripple that follows the stop action.
  ctx.fillStyle = color;
  for (const mote of motes) {
    const angle = mote.angle + t * mote.speed;
    ctx.globalAlpha = (.16 + power * .41) * (.65 + .35 * Math.cos(angle * 3));
    ctx.beginPath();
    ctx.arc(cx + Math.cos(angle) * radius * mote.radius, cy + Math.sin(angle) * radius * mote.radius * .85, mote.size, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const delay of [0, .15]) {
    const wave = burst - delay;
    if (wave < 0 || wave >= .85) continue;
    ctx.strokeStyle = color;
    ctx.globalAlpha = (1 - wave / .85) * .78;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * (.43 + wave * 1.5), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Paint from back to front so the atoms hide the bonds behind them.
  const faces = sphere.map((point, index) => ({ depth: point.z, point, index }));
  const edges = bonds.map(([from, to], index) => ({ depth: (sphere[from].z + sphere[to].z) / 2, from: sphere[from], to: sphere[to], index }));
  const geometry = [...faces, ...edges].sort((a, b) => a.depth - b.depth);
  ctx.lineCap = 'round';
  for (const piece of geometry) {
    ctx.globalAlpha = .4 + (piece.depth + 1) * .3;
    if (piece.point) {
      const { x, y, perspective } = piece.point;
      const atomRadius = Math.max(2, radius * .065 * perspective);
      const lit = piece.index % 7 < (charge > .7 || isResult ? 3 : 2);
      const sphereFill = ctx.createRadialGradient(x - atomRadius * .32, y - atomRadius * .4, atomRadius * .1, x, y, atomRadius);
      sphereFill.addColorStop(0, lit ? '#e2fff0' : '#edf9f8');
      sphereFill.addColorStop(.45, lit ? color : '#a4bdbd');
      sphereFill.addColorStop(1, lit ? '#123b28' : '#3c5350');
      ctx.fillStyle = sphereFill;
      ctx.beginPath();
      ctx.arc(x, y, atomRadius, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    const { from, to, index } = piece;
    const hot = index % 7 < (charge > .55 ? 3 : 2);
    ctx.strokeStyle = hot ? color : '#657e7d';
    ctx.lineWidth = Math.max(1, radius * .024 * (from.perspective + to.perspective) / 2);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    if (hot && (state === 'charging' || isResult)) {
      const head = (t * (.7 + power * 1.6) + index * .618) % 1;
      const tail = Math.max(0, head - .21);
      ctx.strokeStyle = power > .75 ? '#defff0' : color;
      ctx.globalAlpha *= power;
      ctx.lineWidth *= 2;
      ctx.beginPath();
      ctx.moveTo(from.x + (to.x - from.x) * tail, from.y + (to.y - from.y) * tail);
      ctx.lineTo(from.x + (to.x - from.x) * head, from.y + (to.y - from.y) * head);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(from.x + (to.x - from.x) * head, from.y + (to.y - from.y) * head, 1 + power * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function frame(now) {
  draw(now);
  drawId = requestAnimationFrame(frame);
}

if (context) {
  new ResizeObserver(() => {
    resize();
    draw(performance.now());
  }).observe(canvas);
  // Freeze geometry for reduced motion while keeping charge intensity and feedback visible.
  const refresh = () => {
    cancelAnimationFrame(drawId);
    draw(performance.now());
    if (!motion.matches) drawId = requestAnimationFrame(frame);
  };
  motion.addEventListener('change', refresh);
  new MutationObserver(refresh).observe(game, { attributes: true, attributeFilter: ['data-state'] });
  refresh();
}
