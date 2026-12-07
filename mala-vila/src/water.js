// Element vode (Aqua): lokve na stazi u kojima se zrcale krošnje, kratak ljetni pljusak pri dolasku,
// kapljice koje lete ekranom dok se scrolla i krugovi na vodi koji prate pokazivač.
import * as THREE from 'three';
import { FX } from './fx.js';
import { rng } from './textures.js';

/* ---------------- lokve ---------------- */
const PUDDLES = [
  [-14.4, 13.1, 1.25], [-11.8, 11.0, 0.95], [-9.3, 8.8, 1.35], [-6.1, 6.5, 0.9],
  [-3.9, 5.2, 1.15], [-1.5, 4.3, 0.85], [0.9, 4.9, 0.7], [-7.9, 9.6, 0.6],
];

export class Water {
  constructor(scene) {
    const r = rng(303);
    this.group = new THREE.Group();
    scene.add(this.group);

    this.puddleMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: { envMap: { value: null }, time: FX.uTime, rain: FX.uRain },
      vertexShader: `attribute float seed; varying vec2 vP; varying vec3 vW; varying float vSeed;
        void main(){ vP = uv * 2. - 1.; vSeed = seed; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform samplerCube envMap; uniform float time, rain; varying vec2 vP; varying vec3 vW; varying float vSeed;
        float h(float n){ return fract(sin(n * 127.1) * 43758.5453); }
        void main(){
          float r = length(vP);
          // nepravilan rub lokve
          float ang = atan(vP.y, vP.x);
          float rim = 0.86 + 0.1 * sin(ang * 3. + vSeed * 20.) + 0.05 * sin(ang * 7. + vSeed * 50.);
          float edge = smoothstep(rim, rim - 0.2, r);
          if (edge < 0.01) discard;
          // krugovi od kapi: uvijek poneka s lišća, a u pljusku puno njih
          vec2 n = vec2(0.);
          float amount = 0.35 + rain * 1.0;
          for (int k = 0; k < 6; k++) {
            float fk = float(k) + vSeed * 13.;
            float sp = 0.55 + h(fk) * 0.5;
            float ph = time * sp + h(fk + 3.);
            float age = fract(ph), id = floor(ph);
            vec2 c = (vec2(h(fk + id * 1.7), h(fk * 2.3 + id * 0.9)) - .5) * 1.3;
            float d = length(vP - c);
            float w = d - age * 0.75;
            float ring = sin(w * 46.) * exp(-w * w * 160.) * (1. - age) * step(float(k), 1.5 + rain * 5.);
            n += normalize(vP - c + 1e-4) * ring;
          }
          n += vec2(sin(vW.x * 9. + time * 1.3), cos(vW.z * 8. - time * 1.1)) * 0.012;   // lagani povjetarac
          vec3 N = normalize(vec3(n.x * 0.22 * amount, 1., n.y * 0.22 * amount));
          vec3 V = normalize(vW - cameraPosition);
          vec3 R = reflect(V, N);
          vec3 env = textureCube(envMap, R).rgb;
          float fr = 0.22 + 0.78 * pow(1. - max(dot(-V, N), 0.), 3.);
          vec3 mud = vec3(0.07, 0.065, 0.05);
          vec3 col = mix(mud, env, fr);
          gl_FragColor = vec4(col, edge * (0.72 + 0.26 * fr));
        }`,
    });
    PUDDLES.forEach(([x, z, s], i) => {
      const geo = new THREE.PlaneGeometry(2, 2);
      geo.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(4).fill(r() + i * 0.01), 1));
      const m = new THREE.Mesh(geo, this.puddleMat);
      m.rotation.x = -Math.PI / 2; m.rotation.z = r() * 6.28;
      m.position.set(x, 0.045, z); m.scale.set(s * (1.1 + r() * 0.4), s, 1);
      m.renderOrder = 2;
      this.group.add(m);
    });

    // pljusak: kratke crte koje padaju oko kamere
    const N = 800, pos = new Float32Array(N * 2 * 3), end = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const x = Math.random(), y = Math.random(), z = Math.random();
      for (let e = 0; e < 2; e++) { pos.set([x, y, z], (i * 2 + e) * 3); end[i * 2 + e] = e; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('end', new THREE.BufferAttribute(end, 1));
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { time: FX.uTime, rain: FX.uRain, cam: { value: new THREE.Vector3() } },
      vertexShader: `attribute float end; uniform float time, rain; uniform vec3 cam; varying float vA;
        void main(){
          vec3 box = vec3(22., 13., 22.);
          vec3 q = position;
          q.y = fract(q.y - time * (0.85 + fract(position.x * 7.3) * 0.5));
          vec3 w;
          w.xz = cam.xz + (fract(q.xz - cam.xz / box.xz) - 0.5) * box.xz;
          w.y = cam.y + (q.y - 0.42) * box.y + end * 0.26;
          w.x += end * 0.03;
          vA = rain * (0.22 + 0.4 * fract(position.z * 13.7)) * (1. - end * 0.6);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
        }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(0.9, 0.96, 1.0, vA * 0.55); }`,
    });
    this.rain = new THREE.LineSegments(geo, this.rainMat);
    this.rain.frustumCulled = false; this.rain.renderOrder = 10;
    this.group.add(this.rain);
  }

  setEnv(tex) { this.puddleMat.uniforms.envMap.value = tex; }

  update(cam) {
    this.rainMat.uniforms.cam.value.copy(cam);
  }
}

/* ---------------- 2D sloj: kapljice u letu i krugovi na vodi ---------------- */
export class WaterOverlay {
  constructor(canvas, glowEl) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.glow = glowEl;
    this.drops = []; this.rings = [];
    this.mx = innerWidth / 2; this.my = innerHeight / 2; this.lx = this.mx; this.ly = this.my;
    this.gx = this.mx; this.gy = this.my; this.acc = 0;
    this.enabled = false;
    this.resize();
    addEventListener('resize', () => this.resize());
    addEventListener('pointermove', (e) => { this.mx = e.clientX; this.my = e.clientY; this.moved = true; });
  }
  resize() {
    this.dpr = Math.min(devicePixelRatio, 2);
    this.c.width = innerWidth * this.dpr; this.c.height = innerHeight * this.dpr;
  }
  drop(x, y, vx, vy, s) {
    this.drops.push({ x, y, vx, vy, s, life: 1, decay: 0.009 + Math.random() * 0.016 });
  }
  ring(x, y, max, a = 0.5) { this.rings.push({ x, y, r: 2, max, a }); }
  // prskanje pri kliku na gumb
  burst(x, y) {
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 9;
      this.drop(x, y, Math.cos(a) * v, Math.sin(a) * v - 3, 1.5 + Math.random() * 4.5);
    }
    for (let i = 0; i < 4; i++) setTimeout(() => this.ring(x, y, 120 + i * 90, 0.6), i * 140);
  }
  // kapljice koje lete svuda dok se scrolla; px = pomak u ovom kadru, dir = smjer
  kick(px, dir) {
    if (!this.enabled) return;
    this.acc += Math.min(px, 160) / 11;
    const cx = innerWidth / 2, cy = innerHeight / 2;
    while (this.acc >= 1 && this.drops.length < 420) {
      this.acc -= 1;
      const x = Math.random() * innerWidth, y = Math.random() * innerHeight;
      // razlijeću se od sredine prema van, kao da prolazimo kroz njih
      const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy) + 1;
      const v = (1.5 + Math.random() * 5.5) * (0.6 + Math.min(px, 120) / 60);
      this.drop(x, y, (dx / l) * v * dir + (Math.random() - 0.5) * 1.5, (dy / l) * v * dir - 1.2 + (Math.random() - 0.5) * 1.5, 1.2 + Math.pow(Math.random(), 2) * 5.5);
    }
  }
  frame(dt) {
    const ctx = this.ctx, d = this.dpr, k = dt * 60;
    // krugovi na vodi iza pokazivača
    const dx = this.mx - this.lx, dy = this.my - this.ly, sp = Math.hypot(dx, dy);
    if (this.enabled && this.moved && sp > 0.5) {
      this.trail = (this.trail || 0) + sp;
      if (this.trail > 34) { this.trail = 0; this.ring(this.mx, this.my, 22 + Math.min(40, sp * 1.2), 0.42); }
    }
    this.lx = this.mx; this.ly = this.my; this.moved = false;
    this.gx += (this.mx - this.gx) * 0.12; this.gy += (this.my - this.gy) * 0.12;
    this.glow.style.transform = `translate3d(${this.gx}px, ${this.gy}px, 0)`;

    // kad nema kapljica ni krugova, sloj se ne dira (ne troši vrijeme svaki kadar)
    if (!this.drops.length && !this.rings.length) {
      if (!this.clean) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.c.width, this.c.height); this.clean = true; }
      return;
    }
    this.clean = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.c.width, this.c.height);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const q = this.rings[i];
      q.r += (q.max - q.r) * 0.055 * k + 0.25 * k;
      const t = q.r / q.max;
      if (t >= 0.98) { this.rings.splice(i, 1); continue; }
      const a = q.a * (1 - t) * (1 - t);
      ctx.lineWidth = (1.6 - t) * d;
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.beginPath(); ctx.arc(q.x * d, q.y * d, q.r * d, 0, 6.2832); ctx.stroke();
      ctx.strokeStyle = `rgba(30,80,100,${a * 0.35})`;
      ctx.beginPath(); ctx.arc(q.x * d, q.y * d, (q.r + 1.6) * d, 0, 6.2832); ctx.stroke();
    }
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const q = this.drops[i];
      q.vy += 0.16 * k; q.vx *= 0.992; q.vy *= 0.992;
      q.x += q.vx * k; q.y += q.vy * k;
      q.life -= q.decay * k;
      if (q.life <= 0 || q.y > innerHeight + 30) { this.drops.splice(i, 1); continue; }
      const L = Math.min(1, q.life * 1.6), s = q.s * d, x = q.x * d, y = q.y * d;
      const v = Math.hypot(q.vx, q.vy) + 0.001, ux = q.vx / v, uy = q.vy / v;
      // kap izdužena u smjeru leta
      const len = Math.min(3.2, 1 + v * 0.22);
      ctx.save();
      ctx.translate(x, y); ctx.rotate(Math.atan2(uy, ux));
      ctx.beginPath(); ctx.ellipse(0, 0, s * len, s, 0, 0, 6.2832);
      ctx.fillStyle = `rgba(214,240,252,${0.42 * L})`; ctx.fill();
      ctx.lineWidth = 0.8 * d; ctx.strokeStyle = `rgba(255,255,255,${0.7 * L})`; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(s * len * 0.35, -s * 0.3, s * 0.32, s * 0.22, 0, 0, 6.2832);
      ctx.fillStyle = `rgba(255,255,255,${0.9 * L})`; ctx.fill();
      ctx.beginPath(); ctx.ellipse(-s * len * 0.2, s * 0.35, s * len * 0.6, s * 0.3, 0, 0, 6.2832);
      ctx.fillStyle = `rgba(20,70,95,${0.16 * L})`; ctx.fill();
      ctx.restore();
    }
  }
}
