// Element vatre: pravo ognjište uz kuću (sadržaj kampa Mala Vila), žeravica, dim,
// iskre koje prate pokazivač i proceduralni zvuk pucketanja.
import * as THREE from 'three';
import { rng, barkTextures } from './textures.js';
import { FIRE } from './route.js';

const NOISE = `
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a*n(p); p *= 2.03; a *= .5; } return v; }
`;

function flameMaterial(seed) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, seed: { value: seed }, power: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float time, seed, power;
      ${NOISE}
      void main(){
        vec2 uv = vUv;
        float t = time * 1.6 + seed * 10.;
        // oblik jezika plamena: širi pri dnu, uži prema vrhu, ljulja se
        float sway = (fbm(vec2(uv.y * 2. - t * .6, seed)) - .5) * .35 * uv.y;
        float x = (uv.x - .5 - sway) * 2.;
        float shape = 1. - smoothstep(0., 1., abs(x) / (1.05 - uv.y * .95));
        float turb = fbm(vec2(uv.x * 3.2 + seed, uv.y * 2.4 - t * 1.4));
        float turb2 = fbm(vec2(uv.x * 7. - seed, uv.y * 5. - t * 2.3));
        float f = shape * (turb * 1.25 + turb2 * .45) - uv.y * .95;
        f = smoothstep(.05, .55, f) * smoothstep(0., .08, uv.y);
        vec3 deep = vec3(.75, .12, .01), mid = vec3(1.0, .42, .06), hot = vec3(1.0, .82, .45), core = vec3(1.0, .96, .85);
        vec3 col = mix(deep, mid, smoothstep(.0, .35, f));
        col = mix(col, hot, smoothstep(.35, .7, f));
        col = mix(col, core, smoothstep(.8, 1., f) * (1. - uv.y) * .6);
        gl_FragColor = vec4(col * f * 1.25 * power, f);
      }`,
  });
}

export class FirePit {
  constructor(scene) {
    const r = rng(91);
    this.group = new THREE.Group();
    this.group.position.copy(FIRE);
    scene.add(this.group);

    // kameni prsten
    const stoneGeo = new THREE.DodecahedronGeometry(0.17, 1);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3d3934, roughness: 0.95, flatShading: true });
    const N = 15;
    const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, N);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + r() * 0.1;
      q.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3));
      s.set(0.9 + r() * 0.5, 0.5 + r() * 0.25, 0.8 + r() * 0.4);
      m.compose(new THREE.Vector3(Math.cos(a) * 0.72, 0.09, Math.sin(a) * 0.72), q, s);
      stones.setMatrixAt(i, m);
    }
    stones.castShadow = true; stones.receiveShadow = true;
    this.group.add(stones);

    // pepeo i žar
    const emberCanvas = document.createElement('canvas'); emberCanvas.width = emberCanvas.height = 256;
    const ec = emberCanvas.getContext('2d');
    ec.fillStyle = '#000'; ec.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 700; i++) {
      const x = 128 + (r() - 0.5) * 200, y = 128 + (r() - 0.5) * 200;
      if (Math.hypot(x - 128, y - 128) > 100) continue;
      const g = ec.createRadialGradient(x, y, 0, x, y, 3 + r() * 9);
      g.addColorStop(0, `rgba(255,${120 + r() * 100},40,${0.4 + r() * 0.6})`); g.addColorStop(1, 'rgba(255,60,0,0)');
      ec.fillStyle = g; ec.fillRect(x - 12, y - 12, 24, 24);
    }
    const emberTex = new THREE.CanvasTexture(emberCanvas); emberTex.colorSpace = THREE.SRGBColorSpace;
    this.bedMat = new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 1, emissive: 0xffffff, emissiveMap: emberTex, emissiveIntensity: 2.5 });
    const bed = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40), this.bedMat);
    bed.rotation.x = -Math.PI / 2; bed.position.y = 0.04; this.group.add(bed);

    // cjepanice u obliku šatora, s užarenim pukotinama
    const bark = barkTextures();
    this.logMat = new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, color: 0x3a2c22, roughness: 1, emissive: 0xff5a10, emissiveMap: bark.normalMap, emissiveIntensity: 0.6 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const base = new THREE.Vector3(Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4);
      const top = new THREE.Vector3(Math.cos(a + 2) * 0.04, 0.72, Math.sin(a + 2) * 0.04);
      const dir = top.clone().sub(base);
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, dir.length(), 10), this.logMat);
      log.position.copy(base).add(top).multiplyScalar(0.5);
      log.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      log.castShadow = true;
      this.group.add(log);
    }

    // jezici plamena (tri plohe okrenute prema kameri)
    this.flames = [];
    for (let i = 0; i < 4; i++) {
      const w = 1.15 - i * 0.14, h = 1.95 - i * 0.22;
      const geo = new THREE.PlaneGeometry(w, h); geo.translate(0, h / 2, 0);
      const f = new THREE.Mesh(geo, flameMaterial(i * 1.7 + 0.3));
      f.position.set((r() - 0.5) * 0.14, 0.08, (r() - 0.5) * 0.14);
      f.renderOrder = 8;
      this.group.add(f);
      this.flames.push(f);
    }

    // svjetlo vatre
    this.light = new THREE.PointLight(0xff7a2e, 42, 22, 1.9);
    this.light.position.set(0, 0.85, 0);
    this.light.castShadow = false;
    this.group.add(this.light);

    // klupe od trupaca
    const benchBark = new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, roughness: 0.95, color: 0x8a7766 });
    const cut = new THREE.MeshStandardMaterial({ color: 0xb08a62, roughness: 0.8 });
    for (const a of [1.9, 4.4, 5.6]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.6, 16, 1, false), [benchBark, cut, cut]);
      b.rotation.z = Math.PI / 2; b.rotation.y = -a + Math.PI / 2;
      b.position.set(Math.cos(a) * 1.85, 0.2, Math.sin(a) * 1.85);
      b.castShadow = true; b.receiveShadow = true;
      this.group.add(b);
    }

    // iskre/žeravica koje se dižu
    this.makeEmbers();
    this.makeSmoke();
  }

  makeEmbers() {
    const N = 260;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) seed[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.emberMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, px: { value: 1 } },
      vertexShader: `attribute float seed; uniform float time, px; varying float vLife; varying float vSeed;
        void main(){
          float life = fract(time * (0.16 + seed * 0.14) + seed * 17.3);
          vLife = life; vSeed = seed;
          float ang = seed * 50.;
          float rad = 0.12 + life * life * (0.6 + seed * 1.2);
          vec3 p = vec3(cos(ang + life * 3.) * rad, 0.35 + life * (3.2 + seed * 3.5), sin(ang + life * 2.4) * rad);
          p.x += sin(life * 9. + seed * 30.) * 0.18 * life;
          p.z += cos(life * 7. + seed * 20.) * 0.18 * life;
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_PointSize = (1.6 + seed * 2.4) * px * (1. - life * .6) * (6. / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vLife; varying float vSeed;
        void main(){
          float d = length(gl_PointCoord - .5);
          float a = smoothstep(.5, .0, d);
          float flick = .6 + .4 * sin(vLife * 60. + vSeed * 90.);
          vec3 c = mix(vec3(1., .85, .5), vec3(1., .3, .03), vLife);
          gl_FragColor = vec4(c * 4. * flick, a * (1. - vLife) );
        }`,
    });
    const pts = new THREE.Points(g, this.emberMat);
    pts.frustumCulled = false; pts.renderOrder = 9;
    this.group.add(pts);
  }

  makeSmoke() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    this.smoke = [];
    for (let i = 0; i < 18; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x4a4846, transparent: true, depthWrite: false, opacity: 0 }));
      sp.userData.o = Math.random();
      sp.renderOrder = 7;
      this.group.add(sp);
      this.smoke.push(sp);
    }
  }

  update(time, camera) {
    // treperenje svjetla – nekoliko slojeva šuma
    const fl = 0.78 + Math.sin(time * 11.3) * 0.07 + Math.sin(time * 23.1 + 1.3) * 0.05 + Math.sin(time * 5.7) * 0.08 + (Math.random() - 0.5) * 0.06;
    this.light.intensity = 42 * fl;
    this.light.position.x = Math.sin(time * 3.1) * 0.06;
    this.light.position.z = Math.cos(time * 2.7) * 0.06;
    this.bedMat.emissiveIntensity = 2.2 + Math.sin(time * 2.1) * 0.5 + Math.sin(time * 5.3) * 0.3;
    this.logMat.emissiveIntensity = 0.5 + fl * 0.35;
    // plamen okrenut prema kameri (oko osi y)
    const cp = camera.position;
    this.flames.forEach((f, i) => {
      f.material.uniforms.time.value = time;
      f.material.uniforms.power.value = 0.85 + fl * 0.25;
      const wp = this.group.position;
      f.rotation.y = Math.atan2(cp.x - wp.x, cp.z - wp.z) + (i - 1.5) * 0.5;
    });
    this.emberMat.uniforms.time.value = time;
    this.smoke.forEach((sp) => {
      const life = (time * 0.07 + sp.userData.o) % 1;
      sp.position.set(Math.sin(life * 5 + sp.userData.o * 9) * 0.3 * life, 1.4 + life * 6.5, Math.cos(life * 4 + sp.userData.o * 7) * 0.3 * life);
      const sc = 0.6 + life * 3.6; sp.scale.set(sc, sc, sc);
      sp.material.opacity = Math.sin(life * Math.PI) * 0.07;
    });
  }

  setPixelRatio(px, h) { this.emberMat.uniforms.px.value = px * (h / 900); }
}

/* ---------------- iskre koje prate pokazivač (2D sloj) ---------------- */
export class CursorSparks {
  constructor(canvas, glowEl) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.glow = glowEl;
    this.p = [];
    this.mx = innerWidth / 2; this.my = innerHeight / 2; this.lx = this.mx; this.ly = this.my;
    this.gx = this.mx; this.gy = this.my;
    this.enabled = false;
    this.resize();
    addEventListener('resize', () => this.resize());
    addEventListener('pointermove', (e) => { this.mx = e.clientX; this.my = e.clientY; this.moved = true; });
  }
  resize() {
    this.dpr = Math.min(devicePixelRatio, 2);
    this.c.width = innerWidth * this.dpr; this.c.height = innerHeight * this.dpr;
  }
  emit(x, y, n, speed = 1, spread = 1) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.6 * spread;
      const v = (0.6 + Math.random() * 2.6) * speed;
      this.p.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6, life: 1, decay: 0.008 + Math.random() * 0.02, s: 0.6 + Math.random() * 1.8, w: Math.random() * 6.28 });
    }
  }
  burst(x, y) { this.emit(x, y, 220, 4.2, 1.25); }
  frame(dt) {
    const ctx = this.ctx, d = this.dpr;
    // trag iza pokazivača, ovisno o brzini
    const dx = this.mx - this.lx, dy = this.my - this.ly, sp = Math.hypot(dx, dy);
    if (this.enabled && this.moved && sp > 0.5) {
      const n = Math.min(10, Math.floor(sp / 7) + 1);
      for (let i = 0; i < n; i++) this.emit(this.lx + dx * (i / n), this.ly + dy * (i / n), 1, 0.6 + Math.min(2, sp / 40), 0.7);
    }
    this.lx = this.mx; this.ly = this.my; this.moved = false;
    // topli odsjaj prati pokazivač s malim kašnjenjem
    this.gx += (this.mx - this.gx) * 0.12; this.gy += (this.my - this.gy) * 0.12;
    this.glow.style.transform = `translate3d(${this.gx}px, ${this.gy}px, 0)`;

    // kad nema iskri, sloj se ne dira (ne troši vrijeme svaki kadar)
    if (!this.p.length) {
      if (!this.clean) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.c.width, this.c.height); this.clean = true; }
      return;
    }
    this.clean = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.c.width, this.c.height);
    ctx.globalCompositeOperation = 'lighter';
    const k = dt * 60;
    for (let i = this.p.length - 1; i >= 0; i--) {
      const q = this.p[i];
      q.w += 0.2 * k;
      q.vx += Math.sin(q.w) * 0.05 * k; q.vy -= 0.035 * k;      // uzgon
      q.vx *= 0.985; q.vy *= 0.985;
      const px = q.x, py = q.y;
      q.x += q.vx * k; q.y += q.vy * k;
      q.life -= q.decay * k;
      if (q.life <= 0) { this.p.splice(i, 1); continue; }
      const L = q.life;
      const r = 255, gr = 120 + 120 * L, b = 40 + 90 * L * L;
      ctx.strokeStyle = `rgba(${r},${gr | 0},${b | 0},${0.85 * L})`;
      ctx.lineWidth = q.s * d * (0.4 + L * 0.6);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px * d, py * d); ctx.lineTo(q.x * d, q.y * d); ctx.stroke();
      const rad = q.s * 5 * d * L;
      const g = ctx.createRadialGradient(q.x * d, q.y * d, 0, q.x * d, q.y * d, rad);
      g.addColorStop(0, `rgba(255,${gr | 0},80,${0.35 * L})`); g.addColorStop(1, 'rgba(255,80,10,0)');
      ctx.fillStyle = g; ctx.fillRect(q.x * d - rad, q.y * d - rad, rad * 2, rad * 2);
    }
    if (this.p.length > 900) this.p.splice(0, this.p.length - 900);
  }
}

/* ---------------- pucketanje vatre (Web Audio, bez datoteka) ---------------- */
export class FireAudio {
  start() {
    if (this.ctx) return;
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    this.amb = ctx.createGain(); this.amb.gain.value = 0; this.amb.connect(ctx.destination);
    this.forestLoop();
    // tutnjava: smeđi šum kroz niskopropusni filtar
    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    const rumble = ctx.createGain(); rumble.gain.value = 0.55;
    src.connect(lp).connect(rumble).connect(this.master); src.start();
    // šuštanje plamena
    const wb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), wd = wb.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    const ws = ctx.createBufferSource(); ws.buffer = wb; ws.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
    const hiss = ctx.createGain(); hiss.gain.value = 0.035;
    ws.connect(bp).connect(hiss).connect(this.master); ws.start();
    this.noise = wb;
    this.crackleLoop();
  }
  crackle(strength = 1) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1200 + Math.random() * 4200; f.Q.value = 1.5 + Math.random() * 4;
    const g = ctx.createGain(); const peak = (0.15 + Math.random() * 0.55) * strength;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.015 + Math.random() * 0.06);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 1.5, 0.12);
  }
  crackleLoop() {
    const next = () => {
      if (!this.ctx) return;
      const burst = Math.random() < 0.18 ? 2 + Math.floor(Math.random() * 5) : 1;
      for (let i = 0; i < burst; i++) setTimeout(() => this.crackle(burst > 1 ? 0.7 : 1), i * (12 + Math.random() * 40));
      setTimeout(next, 40 + Math.random() * Math.random() * 520);
    };
    next();
  }
  // huk vala vatre koji prelije kuću
  whoosh() {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(140, t); f.frequency.exponentialRampToValueAtTime(900, t + 2.2); f.frequency.exponentialRampToValueAtTime(220, t + 4.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 1.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.4);
    s.connect(f).connect(g).connect(this.master);
    s.start(t); s.stop(t + 4.6);
    for (let i = 0; i < 6; i++) setTimeout(() => this.crackle(0.6), 400 + Math.random() * 3000);
  }
  // noćna šuma: zrikavci i povremeni huk sove
  forestLoop() {
    const ctx = this.ctx;
    const chirp = () => {
      if (!this.ctx) return;
      const t = ctx.currentTime, f = 4100 + Math.random() * 500, n = 2 + Math.floor(Math.random() * 3);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; pan.connect(this.amb); }
      for (let i = 0; i < n; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f; const s = t + i * 0.055;
        g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.012 + Math.random() * 0.012, s + 0.008); g.gain.linearRampToValueAtTime(0, s + 0.036);
        o.connect(g).connect(pan || this.amb); o.start(s); o.stop(s + 0.05);
      }
      setTimeout(chirp, 260 + Math.random() * 700);
    };
    const owl = () => {
      if (!this.ctx) return;
      const t = ctx.currentTime;
      [0, 0.55, 0.85].forEach((d, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(i ? 345 : 360, t + d); o.frequency.linearRampToValueAtTime(325, t + d + 0.3);
        g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.05, t + d + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + d + (i ? 0.26 : 0.4));
        o.connect(g).connect(this.amb); o.start(t + d); o.stop(t + d + 0.5);
      });
      setTimeout(owl, 16000 + Math.random() * 22000);
    };
    chirp(); setTimeout(owl, 7000);
  }
  setLevel(v, on, inside = false) {
    if (!this.ctx) return;
    const target = on ? v : 0;
    this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    this.amb.gain.setTargetAtTime(on ? (inside ? 0.12 : 0.75) : 0, this.ctx.currentTime, 0.4);
  }
}
