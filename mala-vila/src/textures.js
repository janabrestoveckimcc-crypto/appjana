// Proceduralne teksture (canvas) – bez vanjskih datoteka, uz pravi hrast s fotografije Ignisa.
import * as THREE from 'three';

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

function tex(c, { srgb = true, repeat = [1, 1], aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// Normal mapa iz visinske mape (Sobel), uz wrap rubova.
function normalFromHeight(src, strength = 2) {
  const w = src.width, h = src.height;
  const sd = src.getContext('2d').getImageData(0, 0, w, h).data;
  const [c, ctx] = canvas(w, h);
  const out = ctx.createImageData(w, h);
  const H = (x, y) => sd[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      let nx = -dx, ny = -dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const i = (y * w + x) * 4;
      out.data[i] = (nx / l * 0.5 + 0.5) * 255;
      out.data[i + 1] = (ny / l * 0.5 + 0.5) * 255;
      out.data[i + 2] = (nz / l * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return c;
}

// Vrijednosni šum koji se ponavlja (tileable) za organske površine.
function noiseField(w, h, cell, r) {
  const gw = Math.ceil(w / cell), gh = Math.ceil(h / cell);
  const g = new Float32Array(gw * gh).map(() => r());
  const s = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = x / cell, fy = y / cell;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = s(fx - x0), ty = s(fy - y0);
    const G = (a, b) => g[((b % gh + gh) % gh) * gw + ((a % gw + gw) % gw)];
    const a = G(x0, y0), b = G(x0 + 1, y0), c = G(x0, y0 + 1), d = G(x0 + 1, y0 + 1);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
}

/* ---------------- kora ---------------- */
export function barkTextures() {
  const W = 256, H = 512, r = rng(11);
  const [c, ctx] = canvas(W, H);
  const [hc, hctx] = canvas(W, H);
  const n1 = noiseField(W, H, 32, r), n2 = noiseField(W, H, 8, r), n3 = noiseField(W, H, 3, r);
  const img = ctx.createImageData(W, H), himg = hctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // izdužene pukotine po visini
      const ridge = Math.abs(Math.sin((x / W) * Math.PI * 14 + n1(x, y * 0.25) * 6 + n2(x, y * 0.5) * 1.5));
      const fiss = Math.pow(ridge, 0.6);
      const det = n3(x, y) * 0.35 + n2(x, y) * 0.4;
      const hgt = Math.min(1, fiss * 0.75 + det * 0.4);
      const i = (y * W + x) * 4;
      const base = 34 + hgt * 70 + n1(x, y) * 18;
      img.data[i] = base * 1.02 + 6;
      img.data[i + 1] = base * 0.93 + 2;
      img.data[i + 2] = base * 0.82;
      img.data[i + 3] = 255;
      himg.data[i] = himg.data[i + 1] = himg.data[i + 2] = hgt * 255;
      himg.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  hctx.putImageData(himg, 0, 0);
  // lišajevi
  for (let k = 0; k < 140; k++) {
    ctx.fillStyle = `rgba(${90 + r() * 40},${105 + r() * 40},${80 + r() * 30},${0.08 + r() * 0.12})`;
    ctx.beginPath();
    ctx.ellipse(r() * W, r() * H, 2 + r() * 8, 4 + r() * 18, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return { map: tex(c), normalMap: tex(normalFromHeight(hc, 3.2), { srgb: false }) };
}

/* ---------------- lišće (bagrem / grab – kao na fotografijama) ---------------- */
export function leafTexture(seed = 3, hue = 0) {
  const S = 512, r = rng(seed);
  const [c, ctx] = canvas(S);
  ctx.clearRect(0, 0, S, S);
  const drawSpray = (x0, y0, ang, len, scale) => {
    // peteljka s parovima listića (perasti list)
    const ex = x0 + Math.cos(ang) * len, ey = y0 + Math.sin(ang) * len;
    ctx.strokeStyle = 'rgba(55,60,30,0.9)';
    ctx.lineWidth = 1.6 * scale;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(ex, ey); ctx.stroke();
    const pairs = 5 + Math.floor(r() * 4);
    for (let p = 0; p < pairs; p++) {
      const t = 0.15 + (p / pairs) * 0.85;
      const px = x0 + (ex - x0) * t, py = y0 + (ey - y0) * t;
      for (const side of [-1, 1]) {
        const a = ang + side * (0.9 + r() * 0.5);
        const lw = (9 + r() * 6) * scale, lh = (4.5 + r() * 2.5) * scale;
        const g = 70 + r() * 60, rr = 40 + r() * 40 + hue, b = 18 + r() * 20;
        ctx.fillStyle = `rgb(${rr},${g + 30},${b})`;
        ctx.save();
        ctx.translate(px + Math.cos(a) * lw * 0.8, py + Math.sin(a) * lw * 0.8);
        ctx.rotate(a);
        ctx.beginPath(); ctx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2); ctx.fill();
        // svjetlija polovica – volumen
        ctx.fillStyle = `rgba(${rr + 50},${g + 80},${b + 20},0.35)`;
        ctx.beginPath(); ctx.ellipse(0, -lh * 0.3, lw * 0.9, lh * 0.45, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    // vršni listić
    ctx.fillStyle = `rgb(${60 + hue},${120 + r() * 40},${30})`;
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
    ctx.beginPath(); ctx.ellipse(6 * scale, 0, 10 * scale, 5 * scale, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  };
  // grančica s više izdanaka
  ctx.strokeStyle = 'rgba(45,40,28,1)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(S * 0.5, S); ctx.quadraticCurveTo(S * 0.45, S * 0.6, S * 0.52, S * 0.12); ctx.stroke();
  for (let k = 0; k < 26; k++) {
    const t = r();
    const bx = S * (0.5 - 0.03 * Math.sin(t * 3)), by = S - t * S * 0.86;
    const ang = -Math.PI / 2 + (r() - 0.5) * 2.6;
    drawSpray(bx, by, ang, 80 + r() * 110, 0.9 + r() * 0.6);
  }
  return tex(c, { aniso: 4 });
}

/* ---------------- šumsko tlo (lišće, iverje) ---------------- */
export function groundTextures() {
  const S = 1024, r = rng(21);
  const [c, ctx] = canvas(S);
  const [hc, hctx] = canvas(S);
  const n = noiseField(S, S, 128, r), n2 = noiseField(S, S, 24, r);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = n(x, y) * 0.6 + n2(x, y) * 0.4, i = (y * S + x) * 4;
    img.data[i] = 52 + v * 40; img.data[i + 1] = 36 + v * 26; img.data[i + 2] = 22 + v * 14; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  hctx.fillStyle = '#202020'; hctx.fillRect(0, 0, S, S);
  const leaf = (cx, cy, s, a, col, h) => {
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      for (const [g, colr] of [[ctx, col], [hctx, `rgb(${h},${h},${h})`]]) {
        g.save(); g.translate(cx + dx, cy + dy); g.rotate(a); g.fillStyle = colr;
        g.beginPath(); g.ellipse(0, 0, s, s * 0.45, 0, 0, Math.PI * 2); g.fill(); g.restore();
      }
    }
  };
  // suho lišće u slojevima
  for (let k = 0; k < 5200; k++) {
    const t = r();
    const col = t < 0.45 ? `rgb(${120 + r() * 60},${70 + r() * 40},${30 + r() * 20})`
      : t < 0.8 ? `rgb(${80 + r() * 40},${55 + r() * 25},${30 + r() * 15})`
      : `rgb(${150 + r() * 50},${110 + r() * 40},${60 + r() * 30})`;
    leaf(r() * S, r() * S, 5 + r() * 11, r() * Math.PI, col, 90 + r() * 120);
  }
  // iverje i grančice
  for (let k = 0; k < 900; k++) {
    const x = r() * S, y = r() * S, a = r() * Math.PI, l = 6 + r() * 30;
    const col = `rgb(${110 + r() * 70},${80 + r() * 50},${50 + r() * 30})`;
    for (const [g, cc, w] of [[ctx, col, 1.2 + r() * 2.5], [hctx, '#e8e8e8', 2]]) {
      g.strokeStyle = cc; g.lineWidth = w; g.beginPath();
      g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  }
  return { map: tex(c, { repeat: [1, 1], aniso: 16 }), normalMap: tex(normalFromHeight(hc, 2.4), { srgb: false, aniso: 16 }) };
}

/* ---------------- šljunčana staza ---------------- */
export function gravelTextures() {
  const S = 512, r = rng(31);
  const [c, ctx] = canvas(S), [hc, hctx] = canvas(S);
  ctx.fillStyle = '#8b8172'; ctx.fillRect(0, 0, S, S);
  hctx.fillStyle = '#000'; hctx.fillRect(0, 0, S, S);
  for (let k = 0; k < 9000; k++) {
    const x = r() * S, y = r() * S, s = 1.5 + r() * 4.5, v = 120 + r() * 110;
    const tint = r() * 20;
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      ctx.fillStyle = `rgb(${v},${v - 8 - tint * 0.3},${v - 20 - tint})`;
      ctx.beginPath(); ctx.ellipse(x + dx, y + dy, s, s * (0.6 + r() * 0.4), r() * 3, 0, Math.PI * 2); ctx.fill();
      const g = hctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, s);
      g.addColorStop(0, '#fff'); g.addColorStop(1, '#000');
      hctx.fillStyle = g; hctx.beginPath(); hctx.arc(x + dx, y + dy, s, 0, Math.PI * 2); hctx.fill();
    }
  }
  // listići na stazi
  for (let k = 0; k < 220; k++) {
    ctx.fillStyle = `rgba(${110 + r() * 60},${70 + r() * 30},${30},0.85)`;
    ctx.save(); ctx.translate(r() * S, r() * S); ctx.rotate(r() * 3);
    ctx.beginPath(); ctx.ellipse(0, 0, 4 + r() * 6, 2 + r() * 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  return { map: tex(c), normalMap: tex(normalFromHeight(hc, 3), { srgb: false }) };
}

/* ---------------- tamna drvena obloga (fasada) ---------------- */
export function claddingTextures() {
  const W = 512, H = 1024, r = rng(41);
  const [c, ctx] = canvas(W, H), [hc, hctx] = canvas(W, H);
  const boards = 6, bw = W / boards;
  const img = ctx.createImageData(W, H);
  const bases = Array.from({ length: boards }, () => [72 + r() * 18, 44 + r() * 10, 28 + r() * 8]);
  for (let y = 0; y < H; y++) for (let gx = 0; gx < W; gx++) {
    const b = Math.floor(gx / bw), x = gx - b * bw, base = bases[b];
    const grain = Math.sin(x * 0.55 + Math.sin(y * 0.012 + b * 3) * 5 + Math.sin(y * 0.05 + b) * 0.8) * 0.5 + 0.5;
    const k = 0.78 + grain * 0.32, i = (y * W + gx) * 4;
    img.data[i] = base[0] * k; img.data[i + 1] = base[1] * k; img.data[i + 2] = base[2] * k; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  for (let b = 0; b < boards; b++) {
    // utor između dasaka
    ctx.fillStyle = 'rgba(10,6,4,0.95)'; ctx.fillRect(b * bw, 0, 3, H);
    hctx.fillStyle = '#bbb'; hctx.fillRect(b * bw + 3, 0, bw - 3, H);
    hctx.fillStyle = '#000'; hctx.fillRect(b * bw, 0, 3, H);
    // čvorovi
    for (let k = 0; k < 2; k++) {
      const kx = b * bw + 10 + r() * (bw - 20), ky = r() * H;
      const g = ctx.createRadialGradient(kx, ky, 0, kx, ky, 9);
      g.addColorStop(0, 'rgba(25,14,8,0.9)'); g.addColorStop(1, 'rgba(25,14,8,0)');
      ctx.fillStyle = g; ctx.fillRect(kx - 10, ky - 14, 20, 28);
    }
  }
  return { map: tex(c), normalMap: tex(normalFromHeight(hc, 4), { srgb: false }) };
}

/* ---------------- betonske ploče (pod) ---------------- */
export function concreteTexture() {
  const S = 1024, r = rng(51);
  const [c, ctx] = canvas(S);
  const n = noiseField(S, S, 64, r), n2 = noiseField(S, S, 6, r);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = 96 + n(x, y) * 22 + n2(x, y) * 10, i = (y * S + x) * 4;
    img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v - 3; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // fuge 60x120
  ctx.strokeStyle = 'rgba(40,40,40,0.8)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(0, i * S / 2); ctx.lineTo(S, i * S / 2); ctx.stroke(); }
  for (let row = 0; row < 2; row++) for (let i = 0; i <= 2; i++) {
    const x = (i * S / 2 + row * S / 4) % S;
    ctx.beginPath(); ctx.moveTo(x, row * S / 2); ctx.lineTo(x, (row + 1) * S / 2); ctx.stroke();
  }
  return tex(c);
}

/* ---------------- WPC terasa ---------------- */
export function deckTexture() {
  const W = 512, H = 512, r = rng(61);
  const [c, ctx] = canvas(W, H);
  const rows = 8, bh = H / rows;
  for (let b = 0; b < rows; b++) {
    const v = 52 + r() * 10;
    for (let x = 0; x < W; x += 2) {
      const k = 0.85 + Math.sin(x * 0.08 + b * 2 + Math.sin(x * 0.01) * 3) * 0.08 + r() * 0.05;
      ctx.fillStyle = `rgb(${v * k * 1.15 | 0},${v * k * 0.82 | 0},${v * k * 0.62 | 0})`;
      ctx.fillRect(x, b * bh, 2, bh);
    }
    ctx.fillStyle = 'rgba(8,5,3,0.9)'; ctx.fillRect(0, b * bh, W, 2);
  }
  return tex(c);
}

/* ---------------- tkanina (posteljina, deka, zavjese) ---------------- */
export function fabricTexture(rgb = [200, 198, 192], seed = 71, weave = 0.08) {
  const S = 256, r = rng(seed);
  const [c, ctx] = canvas(S);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const w = (Math.sin(x * 1.9) * Math.sin(y * 1.9)) * weave + (r() - 0.5) * weave * 1.4;
    const i = (y * S + x) * 4;
    img.data[i] = rgb[0] * (1 + w); img.data[i + 1] = rgb[1] * (1 + w); img.data[i + 2] = rgb[2] * (1 + w); img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c);
}

/* ---------------- meki sjaj (sprite) ---------------- */
export function glowTexture(inner = 'rgba(255,200,140,1)', outer = 'rgba(255,120,40,0)') {
  const S = 128;
  const [c, ctx] = canvas(S);
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, inner); g.addColorStop(0.25, 'rgba(255,160,80,0.45)'); g.addColorStop(1, outer);
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  return tex(c);
}

/* ---------------- hrast s fotografije ---------------- */
export function photoOak(loader) {
  const t = loader.load('assets/tex/oak.jpg');
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/* ---------------- mramor (tuš) ---------------- */
export function marbleTexture() {
  const S = 512, r = rng(101);
  const [c, ctx] = canvas(S);
  const n1 = noiseField(S, S, 96, r), n2 = noiseField(S, S, 28, r), n3 = noiseField(S, S, 7, r);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const w = n1(x, y) * 2.2 + n2(x, y) * 0.7;
    const v1 = Math.abs(Math.sin((x * 0.006 + y * 0.011 + w * 1.3) * Math.PI));
    const vein = Math.pow(1 - Math.min(1, v1 * 3.4), 3);
    const v2 = Math.abs(Math.sin((x * 0.017 - y * 0.007 + n2(x, y) * 2.2) * Math.PI));
    const vein2 = Math.pow(1 - Math.min(1, v2 * 7), 3) * 0.5;
    const base = 238 + n3(x, y) * 7 - n1(x, y) * 12;
    const k = vein * 0.5 + vein2 * 0.28, i = (y * S + x) * 4;
    img.data[i] = base - k * 112; img.data[i + 1] = base - k * 114 - 2; img.data[i + 2] = base - k * 128 - 7; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c);
}

/* ---------------- mliječno staklo s uzorkom šume ---------------- */
export function frostTexture() {
  const W = 256, H = 512, r = rng(111);
  const [c, ctx] = canvas(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#dfe6dc'); g.addColorStop(0.5, '#f1f1ea'); g.addColorStop(1, '#e9e4d8');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // prozirne „kapi” koje se spuštaju s vrha, kao na fotografiji kupaonice
  for (let k = 0; k < 90; k++) {
    const x = r() * W, len = 30 + Math.pow(r(), 1.6) * 250, w = 0.8 + r() * 3.2;
    const sg = ctx.createLinearGradient(0, 0, 0, len);
    const a = 0.25 + r() * 0.4;
    sg.addColorStop(0, `rgba(70,95,55,${a})`); sg.addColorStop(0.85, `rgba(90,110,70,${a * 0.6})`); sg.addColorStop(1, 'rgba(90,110,70,0)');
    ctx.fillStyle = sg; ctx.fillRect(x, 0, w, len);
  }
  const top = ctx.createLinearGradient(0, 0, 0, 70);
  top.addColorStop(0, 'rgba(60,85,50,0.55)'); top.addColorStop(1, 'rgba(60,85,50,0)');
  ctx.fillStyle = top; ctx.fillRect(0, 0, W, 70);
  const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/* ---------------- crne WPC letvice (kada) ---------------- */
export function slatTexture() {
  const W = 512, H = 256, r = rng(121);
  const [c, ctx] = canvas(W, H);
  const n = 16, sw = W / n;
  for (let i = 0; i < n; i++) {
    const v = 24 + r() * 9;
    for (let x = 0; x < sw; x++) {
      const k = 0.85 + Math.sin(x * 0.9 + i) * 0.06 + r() * 0.08;
      ctx.fillStyle = `rgb(${v * k | 0},${v * k | 0},${(v + 2) * k | 0})`;
      ctx.fillRect(i * sw + x, 0, 1, H);
    }
    ctx.fillStyle = '#020202'; ctx.fillRect(i * sw, 0, 2.5, H);
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(i * sw + 3, 0, 1.5, H);
  }
  return tex(c);
}

/* ---------------- pramen pare ---------------- */
export function wispTexture(seed = 131) {
  const S = 128, r = rng(seed);
  const [c, ctx] = canvas(S);
  for (let k = 0; k < 9; k++) {
    const x = 34 + r() * 60, y = 30 + r() * 68, rad = 16 + r() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(255,255,255,${0.16 + r() * 0.16})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  }
  const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/* ---------------- sitne pločice / tamna keramika ---------------- */
export function tileTexture(rgb = [74, 76, 78], seed = 141) {
  const S = 512, r = rng(seed);
  const [c, ctx] = canvas(S);
  const n = noiseField(S, S, 48, r), n2 = noiseField(S, S, 5, r);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = 0.9 + n(x, y) * 0.16 + n2(x, y) * 0.06, i = (y * S + x) * 4;
    img.data[i] = rgb[0] * k; img.data[i + 1] = rgb[1] * k; img.data[i + 2] = rgb[2] * k; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(20,20,20,0.85)'; ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, S - 2, S - 2);
  return tex(c);
}

/* ---------------- staklo tuša: mliječni film s prozirnim „kapima” kroz koje se vidi šuma ---------------- */
export function frostGlassTexture() {
  const W = 256, H = 512, r = rng(211);
  const [c, ctx] = canvas(W, H);
  ctx.clearRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(226,232,226,0.10)'); g.addColorStop(0.45, 'rgba(236,238,232,0.20)'); g.addColorStop(1, 'rgba(236,236,230,0.30)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 110; k++) {
    const x = r() * W, len = 40 + Math.pow(r(), 1.5) * 300, w = 0.8 + r() * 3.4;
    const sg = ctx.createLinearGradient(0, 0, 0, len);
    const a = 0.55 + r() * 0.4;
    sg.addColorStop(0, `rgba(0,0,0,${a})`); sg.addColorStop(0.8, `rgba(0,0,0,${a * 0.7})`); sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg; ctx.fillRect(x, 0, w, len);
  }
  const top = ctx.createLinearGradient(0, 0, 0, 60);
  top.addColorStop(0, 'rgba(0,0,0,0.75)'); top.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = top; ctx.fillRect(0, 0, W, 60);
  ctx.globalCompositeOperation = 'source-over';
  const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
