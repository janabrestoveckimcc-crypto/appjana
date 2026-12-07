// Mala Jana: fotografija preko cijelog zaslona, reference kruže oko figure (iza nje i ispred nje),
// a prelazak mišem preko figure pali vatrene piksele. Popis referenci dolazi iz ../refs.js.
import * as THREE from 'three';
import { REFS } from '../refs.js';

const IMG_W = 1448, IMG_H = 1086;            // fotografija jana.jpg
const FOV = 24, DIST = 14;                   // kamera
const CARD_ASPECT = 675 / 909;               // omjer pregleda u site/works
const CARD_H = 1 / CARD_ASPECT, MARGIN = .17; // kartica je široka 1; oko nje je rub za sjenu
const TAU = Math.PI * 2;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const damp = (cur, to, k, dt) => cur + (to - cur) * (1 - Math.exp(-k * dt));

const canvas = document.getElementById('gl');
const tip = document.querySelector('.tip'), tipName = tip.querySelector('b');
const zeroBtn = document.querySelector('.zero');
const indexEl = document.querySelector('.index ol');
const fade = document.getElementById('fade');
const page = (slug) => new URL(`../radovi/${slug}/`, import.meta.url).pathname;

indexEl.innerHTML = REFS.map((r, i) => `<li><a href="${page(r.slug)}" data-i="${i}"><span>${String(i + 1).padStart(2, '0')}</span>${r.name.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</a></li>`).join('');
const indexLinks = [...indexEl.querySelectorAll('a')];

// ---------- prikaz ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x1b1820, 1);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, .1, 100);
camera.position.set(0, 0, DIST);
const tanF = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

const loader = new THREE.TextureLoader();
const load = (url) => new Promise((res, rej) => loader.load(url, (t) => { t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; res(t); }, undefined, rej));
const asset = (f) => new URL(f, import.meta.url).href;
const work = (f) => new URL(`../works/${f}`, import.meta.url).href;

// zajednički dio shadera: fotografija uvijek prekriva cijeli zaslon (kao object-fit: cover), uz isti ton na pozadini i na figuri
const COMMON = /* glsl */`
  precision highp float;
  uniform vec2 uRes, uC, uS, uPar;
  uniform float uTime;
  vec2 cover(vec2 st) { return uC + uPar + (vec2(st.x, 1.0 - st.y) - 0.5) * uS; }
  vec4 img(sampler2D t, vec2 uv) { return texture2D(t, vec2(uv.x, 1.0 - uv.y)); }
  vec3 grade(vec3 c, vec2 st) {
    float v = smoothstep(1.0, 0.3, length((st - 0.5) * vec2(1.0, 1.12)));
    c *= mix(0.66, 1.0, v);
    c *= 1.0 - 0.3 * smoothstep(0.8, 1.0, st.y);
    c *= 1.0 - 0.22 * smoothstep(0.26, 0.0, st.y);
    float n = fract(sin(dot(gl_FragCoord.xy + floor(uTime * 24.0) * 7.0, vec2(12.9898, 78.233))) * 43758.5453);
    return c + (n - 0.5) * 0.03;
  }
`;
const FULL_V = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
const shared = { uRes: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector2(.5, .5) }, uS: { value: new THREE.Vector2(1, 1) }, uPar: { value: new THREE.Vector2() }, uTime: { value: 0 } };
const quad = new THREE.PlaneGeometry(2, 2);
function fullscreen(fragmentShader, uniforms, order) {
  const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ vertexShader: FULL_V, fragmentShader: COMMON + fragmentShader, uniforms: { ...shared, ...uniforms }, transparent: true, depthTest: false, depthWrite: false }));
  m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m;
}

// ---------- vatreni pikseli: mala mreža topline koju računamo na procesoru ----------
const fire = { cell: 10, cols: 1, rows: 1, heat: null, src: null, mask: null, bytes: null, tex: null, glow: null, active: false, acc: 0 };
const fireU = { uHeat: { value: null }, uGlow: { value: null }, uGrid: { value: new THREE.Vector2(1, 1) }, uCell: { value: 10 } };
let maskData = null, maskW = 0, maskH = 0;
function maskAt(u, v) {
  if (!maskData || u < 0 || v < 0 || u >= 1 || v >= 1) return 0;
  return maskData[(Math.floor(v * maskH) * maskW + Math.floor(u * maskW)) * 4] / 255;
}

let W = 1, H = 1, A = 1, dpr = 1, vwW = 1, vhW = 1;
const cover = { cx: .5, cy: .5, sx: 1, sy: 1 };
const imgToWorld = (u, v) => [((u - cover.cx) / cover.sx) * vwW, -((v - cover.cy) / cover.sy) * vhW];
const screenToImg = (x, y) => [cover.cx + (x / W - .5) * cover.sx, cover.cy + (y / H - .5) * cover.sy];

// dva prstena: veliki s pregledima koji se vrte, i manji, nagnut na drugu stranu, koji ide u suprotnom smjeru
const rings = [
  { R: 1, tilt: .27, roll: .19, dir: 1, cx: 0, cy: 0, size: 1 },
  { R: 1, tilt: .5, roll: -.24, dir: -.62, cx: 0, cy: 0, size: .46 },
];

function layout() {
  W = innerWidth; H = innerHeight; A = W / H; dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
  camera.aspect = A; camera.updateProjectionMatrix();
  vhW = 2 * DIST * tanF; vwW = vhW * A;
  const I = IMG_W / IMG_H, Z = 1.05, P = .012;
  cover.sx = A > I ? 1 / Z : (A / I) / Z; cover.sy = A > I ? (I / A) / Z : 1 / Z;
  cover.cx = clamp(A < 1 ? .52 : .56, cover.sx / 2 + P, 1 - cover.sx / 2 - P);
  cover.cy = clamp(.565, cover.sy / 2 + P, 1 - cover.sy / 2 - P);
  shared.uC.value.set(cover.cx, cover.cy); shared.uS.value.set(cover.sx, cover.sy);
  renderer.getDrawingBufferSize(shared.uRes.value);

  // prsteni se namještaju prema tome gdje je figura na zaslonu
  const wide = A > 1;
  const [x0, y0] = imgToWorld(.535, .665), [x1, y1] = imgToWorld(.55, .5);
  rings[0].R = wide ? Math.min(vwW * .345, vhW * .66) : vwW * .8;
  rings[0].cx = x0; rings[0].cy = y0; rings[0].size = wide ? rings[0].R * .43 : vwW * .39;
  rings[1].R = rings[0].R * (wide ? 1.3 : 1.12);
  rings[1].cx = x1; rings[1].cy = y1; rings[1].size = rings[0].size * .5;

  // mreža za vatru
  const f = fire;
  f.cell = clamp(Math.round(Math.min(W, H) / 84), 6, 12);
  f.cols = Math.ceil(W / f.cell); f.rows = Math.ceil(H / f.cell);
  const n = f.cols * f.rows;
  f.heat = new Float32Array(n); f.src = new Float32Array(n); f.mask = new Float32Array(n); f.bytes = new Uint8Array(n);
  for (let y = 0; y < f.rows; y++) for (let x = 0; x < f.cols; x++) {
    const [u, v] = screenToImg((x + .5) * f.cell, H - (y + .5) * f.cell);
    f.mask[y * f.cols + x] = maskAt(u, v);
  }
  if (f.tex) { f.tex.dispose(); f.glow.dispose(); }
  f.tex = new THREE.DataTexture(f.bytes, f.cols, f.rows, THREE.RedFormat, THREE.UnsignedByteType);
  f.glow = new THREE.DataTexture(f.bytes, f.cols, f.rows, THREE.RedFormat, THREE.UnsignedByteType);
  f.glow.minFilter = f.glow.magFilter = THREE.LinearFilter;
  f.tex.needsUpdate = f.glow.needsUpdate = true;
  fireU.uHeat.value = f.tex; fireU.uGlow.value = f.glow; fireU.uGrid.value.set(f.cols, f.rows); fireU.uCell.value = f.cell * dpr;
  f.active = false;
}

function ignite(x, y, radius, strength) {       // x, y u CSS pikselima; pali samo ćelije koje su na figuri
  const f = fire, cx = x / f.cell, cy = (H - y) / f.cell, r = Math.ceil(radius);
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const gx = Math.floor(cx) + i, gy = Math.floor(cy) + j;
    if (gx < 0 || gy < 0 || gx >= f.cols || gy >= f.rows) continue;
    const d = Math.hypot(i, j) / radius; if (d > 1) continue;
    const k = gy * f.cols + gx, m = f.mask[k]; if (m < .35) continue;
    const s = strength * (1 - d * d * .7) * (.7 + Math.random() * .3);
    if (s > f.src[k]) f.src[k] = s;
  }
  f.active = true;
}
function fireStep() {
  const f = fire, { cols, rows, heat, src, bytes } = f; let any = false;
  for (let y = rows - 1; y > 0; y--) {
    const o = y * cols, b = o - cols;
    for (let x = 0; x < cols; x++) {
      const r = Math.random(), sx = x + (r < .22 ? -1 : r > .8 ? 1 : 0);
      const v = (sx >= 0 && sx < cols ? heat[b + sx] : 0) - (.02 + Math.random() * .082);
      heat[o + x] = v > 0 ? v : 0;
    }
  }
  for (let x = 0; x < cols; x++) heat[x] = 0;
  for (let k = 0, n = cols * rows; k < n; k++) {
    let s = src[k];
    if (s > .004) { s *= .935; src[k] = s; const e = s * (.7 + Math.random() * .3); if (e > heat[k]) heat[k] = e; } else if (s) src[k] = 0;
    const h = heat[k]; if (h > .004) any = true;
    bytes[k] = h >= 1 ? 255 : h * 255;
  }
  f.tex.needsUpdate = f.glow.needsUpdate = true; f.active = any;
}

// ---------- kartice ----------
const CARD_V = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const CARD_F = /* glsl */`
  precision highp float;
  uniform sampler2D uMap; uniform vec2 uSize; uniform float uM, uMapAspect, uDim, uHover, uAlpha;
  varying vec2 vUv;
  float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
  void main() {
    vec2 p = (vUv - 0.5) * (uSize + 2.0 * uM);
    float r = 0.05, sd = box(p, uSize * 0.5, r), aa = fwidth(sd);
    float a = 1.0 - smoothstep(-aa, aa, sd);
    vec2 uv = p / uSize + 0.5; float k = (uSize.x / uSize.y) / uMapAspect;
    if (k > 1.0) uv.y = (uv.y - 0.5) / k + 0.5; else uv.x = (uv.x - 0.5) * k + 0.5;
    vec3 c = texture2D(uMap, clamp(uv, 0.0, 1.0)).rgb;
    c = mix(c, c * vec3(0.5, 0.47, 0.56), uDim);                       // kartice iza figure tonu u sumrak
    float rim = smoothstep(-0.014 - aa, -0.014, sd);
    c = mix(c, vec3(0.95, 0.925, 0.886), rim * (0.22 + 0.7 * uHover));
    c += uHover * 0.045;
    float sh = (1.0 - smoothstep(-uM * 0.3, uM * 0.8, box(p + vec2(0.0, uM * 0.3), uSize * 0.5, r))) * 0.5 * (1.0 - uDim * 0.6);
    gl_FragColor = vec4(mix(vec3(0.03, 0.015, 0.05), c, a), (a + (1.0 - a) * sh) * uAlpha);
  }
`;
function bent(w, h, segs) {                   // blago zakrivljena ploha, kao da je savijena oko figure
  const g = new THREE.PlaneGeometry(w, h, segs, 1), pos = g.attributes.position, Rc = 3.1;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setXYZ(i, Rc * Math.sin(x / Rc), pos.getY(i), Rc * Math.cos(x / Rc) - Rc); }
  return g;
}
const cardGeo = bent(1 + 2 * MARGIN, CARD_H + 2 * MARGIN, 18);
const capGeo = new THREE.PlaneGeometry(1, .14);
function caption(name) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 72;
  const x = c.getContext('2d');
  x.textBaseline = 'middle'; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 9;
  x.font = '400 37px "DM Mono", ui-monospace, monospace'; x.fillStyle = '#F2ECE2';
  if ('letterSpacing' in x) x.letterSpacing = '3px';
  x.fillText(name.toUpperCase(), 6, 38, 500);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const cards = [], pickable = [];
function buildCards(posters) {
  REFS.forEach((ref, i) => {
    const map = { value: posters[i] }, aspect = { value: posters[i].image.width / posters[i].image.height };
    for (const k of [0, 1]) {
      const group = new THREE.Group();
      const mat = new THREE.ShaderMaterial({ vertexShader: CARD_V, fragmentShader: CARD_F, transparent: true, depthTest: false, depthWrite: false,
        uniforms: { uMap: map, uMapAspect: aspect, uSize: { value: new THREE.Vector2(1, CARD_H) }, uM: { value: MARGIN }, uDim: { value: 0 }, uHover: { value: 0 }, uAlpha: { value: 0 } } });
      const mesh = new THREE.Mesh(cardGeo, mat); group.add(mesh);
      let cap = null;
      if (k === 0) {
        cap = new THREE.Mesh(capGeo, new THREE.MeshBasicMaterial({ map: caption(ref.name), transparent: true, depthTest: false, depthWrite: false, opacity: 0 }));
        cap.position.set(0, -(CARD_H / 2 + .115), .01); group.add(cap);
      }
      scene.add(group);
      const card = { ref, i, k, group, mesh, mat, cap, phase: (i / REFS.length) * TAU + (k ? TAU / (REFS.length * 2) + 1.1 : 0), seed: i * 1.7 + k * 3.1 + .4,
        p: new THREE.Vector3(), v: new THREE.Vector3(), hop: 0, hopV: 0, nextHop: 2 + Math.random() * 5, hover: 0, alpha: 0, born: .35 + (k ? .5 : 0) + i * .13, lane: 1, started: false };
      mesh.userData.card = card; cards.push(card); pickable.push(mesh);
    }
    // pregled se vrti čim se video učita; do tada stoji slika
    const video = document.createElement('video');
    video.muted = true; video.loop = true; video.playsInline = true; video.preload = 'auto'; video.src = work(ref.video);
    video.addEventListener('playing', () => {
      const t = new THREE.VideoTexture(video); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
      map.value = t; if (video.videoWidth) aspect.value = video.videoWidth / video.videoHeight;
    }, { once: true });
    video.play().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause(); else video.play().catch(() => {}); });
  });
}

// ---------- stanje i ulaz ----------
const ptr = { x: -1e4, y: -1e4, nx: 0, ny: 0, sx: 0, sy: 0, inside: false, mouse: true, down: false, mode: '', startX: 0, startY: 0, lastX: 0, lastY: 0, moved: 0, t0: 0, fx: -1, fy: -1 };
let theta = 0, cruise = reduce ? 0 : .13, kick = 0, spinDir = 1, zero = false, zeroMix = 0, hovered = null, focusI = -1, overHer = false, time = 0, started = 0;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();

function herAt(x, y) { const f = fire, gx = Math.floor(x / f.cell), gy = Math.floor((H - y) / f.cell); return gx >= 0 && gy >= 0 && gx < f.cols && gy < f.rows && f.mask[gy * f.cols + gx] > .5; }
function pick() {
  hovered = null; overHer = false;
  if (!ptr.inside) return;
  ndc.set(ptr.x / W * 2 - 1, -(ptr.y / H) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(pickable, false).map((h) => ({ c: h.object.userData.card, uv: h.uv }))
    .filter(({ c, uv }) => c.alpha > .5 && Math.abs(uv.x - .5) < .5 / (1 + 2 * MARGIN) && Math.abs(uv.y - .5) < .5 * CARD_H / (CARD_H + 2 * MARGIN));
  const front = hits.filter((h) => h.c.p.z > 0).sort((a, b) => b.c.p.z - a.c.p.z)[0];
  if (front) { hovered = front.c; return; }
  if (herAt(ptr.x, ptr.y)) { overHer = true; return; }
  const back = hits.sort((a, b) => b.c.p.z - a.c.p.z)[0];
  if (back) hovered = back.c;
}
function paint(x, y) {                         // vatra prati put pokazivača
  const f = fire, step = f.cell * .8, dx = x - ptr.fx, dy = y - ptr.fy, d = ptr.fx < 0 ? 0 : Math.hypot(dx, dy), n = Math.min(40, Math.max(1, Math.ceil(d / step)));
  const rad = clamp(3.3 + d / f.cell * .25, 3.3, 6.5);
  for (let i = 1; i <= n; i++) ignite(ptr.fx < 0 ? x : ptr.fx + dx * i / n, ptr.fx < 0 ? y : ptr.fy + dy * i / n, rad, 1);
  ptr.fx = x; ptr.fy = y;
}
function burst(x, y) {                         // klik na figuru: plamen i skok svih kartica
  ignite(x, y, 16, 1.7);
  kick += spinDir * 1.5;
  for (const c of cards) c.nextHop = Math.min(c.nextHop, .05 + Math.random() * .35);
}
function go(card) {
  fade.classList.add('on');
  setTimeout(() => { location.href = page(card.ref.slug); }, 330);
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  ptr.down = true; ptr.mouse = e.pointerType === 'mouse'; ptr.inside = true; ptr.x = ptr.startX = ptr.lastX = e.clientX; ptr.y = ptr.startY = ptr.lastY = e.clientY; ptr.moved = 0; ptr.t0 = performance.now();
  pick(); ptr.mode = overHer ? 'fire' : 'spin'; ptr.fx = -1;
  if (overHer) paint(ptr.x, ptr.y);
  canvas.setPointerCapture(e.pointerId); canvas.classList.toggle('drag', ptr.mode === 'spin');
});
canvas.addEventListener('pointermove', (e) => {
  ptr.mouse = e.pointerType === 'mouse'; ptr.inside = true; ptr.x = e.clientX; ptr.y = e.clientY; ptr.nx = e.clientX / W * 2 - 1; ptr.ny = e.clientY / H * 2 - 1;
  if (ptr.down) {
    const dx = e.clientX - ptr.lastX; ptr.moved += Math.abs(dx) + Math.abs(e.clientY - ptr.lastY); ptr.lastX = e.clientX; ptr.lastY = e.clientY;
    if (ptr.mode === 'spin' && !zero) { const d = -dx / (rings[0].R / vwW * W); theta += d; kick = damp(kick, d * 60, 18, 1 / 60); if (Math.abs(dx) > 1) spinDir = Math.sign(d); }
  }
});
function release(e) {
  if (!ptr.down) return; ptr.down = false; canvas.classList.remove('drag');
  const tap = ptr.moved < 7 && performance.now() - ptr.t0 < 600;
  if (tap) { pick(); if (hovered) go(hovered); else if (overHer) burst(ptr.x, ptr.y); }
  if (ptr.mode === 'spin') kick = clamp(kick, -4.5, 4.5);
  if (e.pointerType !== 'mouse') { ptr.inside = false; hovered = null; overHer = false; }
  ptr.fx = -1;
}
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', () => { if (!ptr.down) { ptr.inside = false; ptr.fx = -1; } });
addEventListener('wheel', (e) => { if (document.documentElement.classList.contains('mj-open')) return; const d = clamp((e.deltaY || e.deltaX) * .0022, -.9, .9); kick = clamp(kick + d, -4.5, 4.5); if (d) spinDir = Math.sign(d); }, { passive: true });
indexLinks.forEach((a) => {
  const on = () => { focusI = +a.dataset.i; }, off = () => { focusI = -1; };
  a.addEventListener('pointerenter', on); a.addEventListener('focus', on); a.addEventListener('pointerleave', off); a.addEventListener('blur', off);
  a.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(cards.find((c) => c.i === +a.dataset.i)); });
});
zeroBtn.addEventListener('click', () => {
  zero = !zero; zeroBtn.setAttribute('aria-pressed', zero);
  for (const c of cards) {
    if (zero) { c.lane = c.p.z >= 0 ? 1 : -1; c.v.x += (Math.random() - .5) * 2.4; c.v.y += (Math.random() - .5) * 2 + .6; c.v.z += (Math.random() - .5) * .8; }
    else c.nextHop = .9 + Math.random() * 2;
  }
});
addEventListener('resize', layout);
addEventListener('pageshow', () => fade.classList.remove('on'));

// ---------- petlja ----------
const tmp = new THREE.Vector3();
function target(c, out) {
  const g = rings[c.k], a = c.phase + theta * g.dir, x = g.R * Math.cos(a), z0 = g.R * Math.sin(a), y = -Math.sin(g.tilt) * z0, cr = Math.cos(g.roll), sr = Math.sin(g.roll);
  out.set(g.cx + x * cr - y * sr, g.cy + x * sr + y * cr, Math.cos(g.tilt) * z0); return a;
}
function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000, dt = Math.min(.05, t - time || .016); time = t; if (!started) started = t;
  const age = t - started;
  shared.uTime.value = t;

  // lagani pomak kamere i fotografije za pokazivačem
  ptr.sx = damp(ptr.sx, ptr.inside && ptr.mouse ? ptr.nx : 0, 3, dt); ptr.sy = damp(ptr.sy, ptr.inside && ptr.mouse ? ptr.ny : 0, 3, dt);
  shared.uPar.value.set(-ptr.sx * .008, -ptr.sy * .008);
  camera.position.set(ptr.sx * .42, -ptr.sy * .28, DIST); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();

  if (!ptr.down || ptr.mode !== 'fire') pick();
  if ((overHer || (ptr.down && ptr.mode === 'fire')) && ptr.inside) { if (herAt(ptr.x, ptr.y)) paint(ptr.x, ptr.y); else ptr.fx = -1; } else ptr.fx = -1;

  // uvod: plamen jednom prijeđe figurom od nogu do glave
  if (!reduce && age > .5 && age < 2.1) {
    const f = fire, row = Math.floor((age - .5) / 1.6 * f.rows);
    for (let y = Math.max(0, row - 1); y <= Math.min(f.rows - 1, row + 1); y++) for (let x = 0; x < f.cols; x++) { const k = y * f.cols + x; if (f.mask[k] > .5 && Math.random() < .8) f.src[k] = Math.max(f.src[k], .55 + Math.random() * .4); }
    f.active = true;
  }
  fire.acc = Math.min(fire.acc + dt, .1);
  while (fire.acc >= 1 / 30) { fire.acc -= 1 / 30; if (fire.active) fireStep(); }

  // vrtnja: mirno krstarenje + zamah od povlačenja ili kotačića; staje kad je pokazivač na kartici
  let want = reduce ? 0 : .13 * spinDir;
  if (hovered || (ptr.down && ptr.mode === 'spin')) want = 0;
  if (focusI >= 0) { const c = cards.find((k) => k.i === focusI && k.k === 0); let d = (TAU / 4 - (c.phase + theta)) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; want = clamp(d * 2.2, -1.6, 1.6); }
  cruise = damp(cruise, want, focusI >= 0 ? 6 : 1.6, dt);
  if (!(ptr.down && ptr.mode === 'spin')) { theta += (cruise + kick) * dt; kick = damp(kick, 0, 1.5, dt); }
  zeroMix = damp(zeroMix, zero ? 1 : 0, 3, dt);

  // pokazivač u svijetu (za odguravanje kartica u bestežinskom stanju)
  ndc.set(ptr.nx, -ptr.ny); ray.setFromCamera(ndc, camera);
  const rd = ray.ray.direction, ro = ray.ray.origin;

  for (const c of cards) {
    const g = rings[c.k], a = target(c, tmp), size = g.size;
    if (!c.started) { c.p.set(g.cx, g.cy + size * .2, -g.R * .5); if (age > c.born) c.started = true; else { c.group.visible = false; continue; } }
    c.group.visible = true;
    if (zero) {
      const s = t * .35 + c.seed;
      let ax = Math.sin(s * 1.3 + c.seed * 7) * .55, ay = Math.cos(s * 1.1 + c.seed * 3) * .45, az = Math.sin(s * .7 + c.seed * 5) * .3;
      const hh = (DIST - c.p.z) * tanF, hw = hh * A - size * .35, hy = hh - size * .75;
      if (c.p.x > hw) ax -= (c.p.x - hw) * 7; if (c.p.x < -hw) ax -= (c.p.x + hw) * 7;
      if (c.p.y > hy) ay -= (c.p.y - hy) * 7; if (c.p.y < -hy) ay -= (c.p.y + hy) * 7;
      const z0 = c.lane > 0 ? .9 : -g.R * 1.1, z1 = c.lane > 0 ? g.R * 1.05 : -.9;
      if (c.p.z < z0) az += (z0 - c.p.z) * 6; if (c.p.z > z1) az -= (c.p.z - z1) * 6;
      if (ptr.inside && ptr.mouse) {
        const k = (c.p.z - ro.z) / rd.z, dx = c.p.x - (ro.x + rd.x * k), dy = c.p.y - (ro.y + rd.y * k), d = Math.hypot(dx, dy) || 1, rr = size * 1.9;
        if (d < rr) { const push = (1 - d / rr) * 11; ax += dx / d * push; ay += dy / d * push; }
      }
      for (const o of cards) {
        if (o === c || o.lane !== c.lane) continue;
        const dx = c.p.x - o.p.x, dy = c.p.y - o.p.y, d = Math.hypot(dx, dy) || 1, rr = (size + rings[o.k].size) * .75;
        if (d < rr) { const push = (1 - d / rr) * 5; ax += dx / d * push; ay += dy / d * push; }
      }
      c.v.x += ax * dt; c.v.y += ay * dt; c.v.z += az * dt; c.v.multiplyScalar(Math.exp(-dt * .7));
    } else {
      const K = 46, C = 12.5;
      c.v.x += ((tmp.x - c.p.x) * K - c.v.x * C) * dt; c.v.y += ((tmp.y - c.p.y) * K - c.v.y * C) * dt; c.v.z += ((tmp.z - c.p.z) * K - c.v.z * C) * dt;
    }
    c.p.addScaledVector(c.v, dt);

    // skok: opruga s povremenim trzajem
    if (!reduce && !zero) { c.nextHop -= dt; if (c.nextHop <= 0) { c.hopV += (1.5 + Math.random() * 1.1) * size; c.nextHop = 3.5 + Math.random() * 6; } }
    c.hopV += (-52 * c.hop - 5.2 * c.hopV) * dt; c.hop += c.hopV * dt;
    const bob = reduce ? 0 : Math.sin(t * .9 + c.seed * 2) * size * .035;

    c.hover = damp(c.hover, c === hovered || (focusI === c.i) ? 1 : 0, 9, dt);
    c.alpha = damp(c.alpha, 1, 3.2, dt);
    const sc = size * (1 + c.hover * .075);
    c.group.position.set(c.p.x, c.p.y + c.hop + bob, c.p.z);
    c.group.scale.set(sc * (1 - clamp(c.hopV / size, -1, 1) * .03), sc * (1 + clamp(c.hopV / size, -1, 1) * .05), sc);
    const s = t + c.seed, zm = zeroMix;
    c.group.rotation.set(-.1 * (1 - zm) + Math.sin(s * .5 + c.seed * 3) * .4 * zm, Math.cos(a) * .58 * (1 - zm) * (1 - c.hover * .6) + Math.sin(s * .4 + c.seed * 5) * .6 * zm, g.roll * .35 * (1 - zm) + Math.sin(s * .6) * .025 + Math.sin(s * .3 + c.seed) * .28 * zm);
    c.mat.uniforms.uDim.value = clamp(-c.p.z / (rings[0].R * .9), 0, 1) * .8 * (1 - c.hover * .5);
    c.mat.uniforms.uHover.value = c.hover; c.mat.uniforms.uAlpha.value = c.alpha;
    if (c.cap) c.cap.material.opacity = c.alpha * (.35 + .65 * smooth(-.2, .5, c.p.z / rings[0].R)) * (1 - zm * .5);
  }
  // redoslijed crtanja: pozadina, kartice iza figure, figura s vatrom, kartice ispred
  const order = cards.filter((c) => c.started).sort((p, q) => p.p.z - q.p.z);
  order.forEach((c, n) => { c.mesh.renderOrder = (c.p.z > 0 ? 60 : 10) + n; if (c.cap) c.cap.renderOrder = c.mesh.renderOrder + .5; });

  const label = hovered && ptr.mouse && ptr.inside;
  canvas.classList.toggle('over', !!hovered); canvas.classList.toggle('her', overHer && !hovered);
  tip.classList.toggle('on', !!label);
  if (label) { tipName.textContent = hovered.ref.name; tip.style.transform = `translate3d(${Math.min(ptr.x + 18, W - tip.offsetWidth - 10)}px, ${ptr.y + 20}px, 0)`; }
  indexLinks.forEach((el) => el.classList.toggle('on', !!hovered && hovered.i === +el.dataset.i));

  renderer.render(scene, camera);
}

// ---------- pokretanje ----------
(async () => {
  const [photo, mask, ...posters] = await Promise.all([load(asset('jana.jpg')), load(asset('jana-mask.png')), ...REFS.map((r) => load(work(r.poster)))]);
  if (document.fonts) await document.fonts.load('400 37px "DM Mono"').catch(() => {});
  const mc = document.createElement('canvas'); maskW = mc.width = 362; maskH = mc.height = 272;
  const mx = mc.getContext('2d', { willReadFrequently: true }); mx.drawImage(mask.image, 0, 0, maskW, maskH); maskData = mx.getImageData(0, 0, maskW, maskH).data;

  fullscreen(/* glsl */`
    uniform sampler2D uPhoto;
    void main() { vec2 st = gl_FragCoord.xy / uRes; gl_FragColor = vec4(grade(img(uPhoto, cover(st)).rgb, st), 1.0); }
  `, { uPhoto: { value: photo } }, 0);

  fullscreen(/* glsl */`
    uniform sampler2D uPhoto, uMask, uHeat, uGlow; uniform vec2 uGrid; uniform float uCell;
    vec3 flame(float h) {
      vec3 c = mix(vec3(0.34, 0.0, 0.02), vec3(0.95, 0.11, 0.02), smoothstep(0.04, 0.34, h));
      c = mix(c, vec3(1.0, 0.48, 0.04), smoothstep(0.3, 0.6, h));
      c = mix(c, vec3(1.0, 0.83, 0.3), smoothstep(0.55, 0.82, h));
      return mix(c, vec3(1.0, 0.97, 0.86), smoothstep(0.82, 1.0, h));
    }
    void main() {
      vec2 st = gl_FragCoord.xy / uRes, uv = cover(st);
      float m = img(uMask, uv).r;
      vec3 col = grade(img(uPhoto, uv).rgb, st);
      vec2 cf = gl_FragCoord.xy / uCell, ci = floor(cf), f = fract(cf) - 0.5;
      float h = texture2D(uHeat, (ci + 0.5) / uGrid).r, g = texture2D(uGlow, cf / uGrid).r;
      float size = mix(0.26, 0.93, smoothstep(0.02, 0.42, h));
      float on = step(max(abs(f.x), abs(f.y)), size * 0.5) * smoothstep(0.025, 0.09, h);
      vec2 stc = (ci + 0.5) * uCell / uRes;
      vec3 mos = grade(img(uPhoto, cover(stc)).rgb, stc);                 // isti kadar, ali u kockicama
      vec3 fl = flame(h);
      vec3 hot = mix(mos * (1.0 + h * 1.4) + fl * 0.18, fl, smoothstep(0.22, 0.66, h) * 0.9);
      vec3 c = mix(col, hot, on * m);
      float outside = on * (1.0 - m) * smoothstep(0.06, 0.26, h);
      c = mix(c, fl, outside);
      float a = max(m, outside);
      float glow = g * g;
      c += vec3(1.0, 0.4, 0.07) * glow * 0.5;
      gl_FragColor = vec4(c, max(a, glow * 0.42));
    }
  `, { uPhoto: { value: photo }, uMask: { value: mask }, ...fireU }, 50);

  buildCards(posters);
  layout();
  document.body.classList.remove('pre');
  requestAnimationFrame(frame);
})().catch((e) => { console.error(e); document.body.classList.remove('pre'); document.body.classList.add('plain'); });
