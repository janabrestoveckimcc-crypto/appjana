// Listopadna šuma u plavom satu: vitka zakrivljena debla, krošnje osvijetljene odozdo,
// staza s rasvjetom, tlo koje diše i žar koji treperi oko kuće.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, barkTextures, leafTexture, groundTextures, gravelTextures, glowTexture } from './textures.js';
import { PATH_XZ, FIRE_PATH_XZ, FIRE, TUB, SWING, HOUSE, EXTRA_PATHS, SITES, S, distToDecks } from './route.js';
import { DAY, MULTI, SUN_DIR } from './theme.js';
import { FX, FX_GLSL } from './fx.js';

/* ---------- zakrivljena cijev sa sužavanjem ---------- */
function taperedTube(curve, r0, r1, segs = 20, radial = 9, flare = 0, vScale = 1) {
  const frames = curve.computeFrenetFrames(segs, false);
  const pos = [], nor = [], uv = [], idx = [];
  const len = curve.getLength();
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, p);
    let r = r0 + (r1 - r0) * Math.pow(t, 0.8);
    if (flare) r *= 1 + flare * Math.exp(-t * len * 3.2);
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const wob = 1 + 0.06 * Math.sin(a * 3 + i * 0.7);
      n.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)).normalize();
      pos.push(p.x + n.x * r * wob, p.y + n.y * r * wob, p.z + n.z * r * wob);
      nor.push(n.x, n.y, n.z);
      uv.push((j / radial) * 2, (t * len) / (1.6 * vScale));
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/* ---------- jedna varijanta stabla ---------- */
function treeVariant(seed) {
  const r = rng(seed);
  const H = 17 + r() * 9;
  const R0 = 0.17 + r() * 0.16;
  const lean = new THREE.Vector3((r() - 0.5) * 2.2, 0, (r() - 0.5) * 2.2);
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const bend = Math.sin(t * Math.PI * (0.8 + r() * 0.6) + r()) * (0.4 + r() * 0.6);
    pts.push(new THREE.Vector3(lean.x * t * t + bend * 0.5, t * H, lean.z * t * t + bend * 0.35));
  }
  const trunk = new THREE.CatmullRomCurve3(pts);
  const geos = [taperedTube(trunk, R0, R0 * 0.18, 26, 10, 0.55)];
  const clusters = [];
  const nb = 6 + Math.floor(r() * 5);
  for (let b = 0; b < nb; b++) {
    const t = 0.4 + (b / nb) * 0.56 + r() * 0.04;
    const start = trunk.getPointAt(t);
    const ang = r() * Math.PI * 2;
    const out = 2.2 + r() * 4.2 * (1 - t * 0.4);
    const up = 1.6 + r() * 3.4;
    const mid = start.clone().add(new THREE.Vector3(Math.cos(ang) * out * 0.5, up * 0.6, Math.sin(ang) * out * 0.5));
    const end = start.clone().add(new THREE.Vector3(Math.cos(ang) * out, up, Math.sin(ang) * out));
    const bc = new THREE.CatmullRomCurve3([start, mid, end]);
    const br = R0 * (0.32 - t * 0.12);
    geos.push(taperedTube(bc, br, br * 0.25, 8, 6, 0, 0.6));
    for (let k = 0; k < 3; k++) {
      const q = bc.getPointAt(0.45 + k * 0.27);
      clusters.push([q.x, q.y + 0.4, q.z, 2.4 + r() * 1.8]);
    }
  }
  const top = trunk.getPointAt(1);
  for (let k = 0; k < 4; k++) {
    clusters.push([top.x + (r() - 0.5) * 3, top.y - 1.5 + r() * 2.5, top.z + (r() - 0.5) * 3, 2.6 + r() * 1.6]);
  }
  return { geo: mergeGeometries(geos), clusters, H };
}

/* ---------- pomoćne udaljenosti ---------- */
function distToPolyline(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// udaljenost od platforme kuće
const DX0 = -4.9 * S, DX1 = (HOUSE.XT + 0.4) * S;
const distToDeck = (x, z) => (MULTI ? distToDecks(x, z) : Math.hypot(Math.max(DX0 - x, 0, x - DX1), Math.max(HOUSE.DECK_Z0 * S - z, 0, z - HOUSE.DECK_Z1 * S)));
const distToExtra = (x, z) => EXTRA_PATHS.reduce((m, p) => Math.min(m, distToPolyline(x, z, p)), Infinity);

const NIGHT_SKY = `varying vec3 vDir; uniform float time;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0., 1.);
          // pri tlu boja izmaglice, iznad krošanja večernje plavo
          vec3 horizon = vec3(0.159, 0.144, 0.254);
          vec3 mid = vec3(0.22, 0.30, 0.58);
          vec3 zen = vec3(0.06, 0.11, 0.34);
          vec3 c = mix(horizon, mid, smoothstep(0.02, 0.45, h));
          c = mix(c, zen, smoothstep(0.45, 1.0, h));
          // topli zalazak na strani sunca
          float w = pow(max(0., dot(normalize(d.xz + 1e-4), normalize(vec2(-0.6, -0.75)))), 3.) * (1. - smoothstep(0.0, 0.5, h));
          c += vec3(1.0, 0.45, 0.2) * w * 0.9;
          // prve zvijezde visoko iznad krošanja
          float st = 0.;
          for (int L = 0; L < 2; L++) {
            float fl = float(L);
            vec2 sp = d.xz / (d.y + 0.25) * mix(58., 124., fl) + fl * 17.;
            vec2 ic = floor(sp), fc = fract(sp) - .5;
            float rnd = h2(ic);
            float star = step(mix(0.9, 0.8, fl), rnd) * smoothstep(mix(0.11, 0.075, fl), 0.0, length(fc + (vec2(h2(ic + 3.1), h2(ic + 7.7)) - .5) * .6));
            st += star * mix(1.7, 0.75, fl) * (0.55 + 0.45 * sin(time * (1.2 + rnd * 3.) + rnd * 40.));
          }
          c += vec3(0.8, 0.87, 1.0) * st * smoothstep(0.3, 0.75, h) * 1.4;
          gl_FragColor = vec4(c, 1.);
        }`;

const DAY_SKY = `varying vec3 vDir; uniform float time; uniform vec3 sunDir;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a*n2(p); p *= 2.02; a *= .5; } return v; }
        void main(){
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0., 1.);
          vec3 horizon = vec3(0.62, 0.78, 0.86);
          vec3 zen = vec3(0.14, 0.4, 0.82);
          vec3 c = mix(horizon, zen, pow(h, 0.55));
          // meki oblaci koji polako putuju
          vec2 cp = d.xz / (d.y + 0.22) * 1.3 + time * 0.004;
          float cl = smoothstep(0.52, 0.8, fbm(cp * 1.6)) * smoothstep(0.02, 0.25, h);
          c = mix(c, vec3(1.0, 0.98, 0.95), cl * 0.8);
          // sunce
          float sd = max(0., dot(d, normalize(sunDir)));
          c += vec3(1.0, 0.9, 0.7) * (pow(sd, 400.) * 14. + pow(sd, 24.) * 0.45 + pow(sd, 4.) * 0.12);
          c = mix(vec3(0.5, 0.62, 0.55), c, smoothstep(-0.02, 0.06, d.y));
          gl_FragColor = vec4(c * 1.15, 1.);
        }`;

export function buildForest(scene, route) {
  const group = new THREE.Group();
  scene.add(group);
  const r = rng(7);

  /* ---------------- nebo (plavi sat, kao na fotografiji) ---------------- */
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(420, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { time: FX.uTime, sunDir: { value: SUN_DIR } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: DAY ? DAY_SKY : NIGHT_SKY,
    })
  );
  sky.renderOrder = -10;
  group.add(sky);

  /* ---------------- tlo ---------------- */
  const gt = groundTextures();
  const groundGeo = new THREE.PlaneGeometry(320, 320, 160, 160);
  groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i);
    const flat = Math.min(1, Math.max(0, ((MULTI ? distToDeck(x, z) + 6 : Math.hypot(x, z)) - 16) / 12)) * Math.min(1, Math.max(0, (distToExtra(x, z) - 1.5) / 3));
    const dPath = distToPolyline(x, z, PATH_XZ);
    const flatPath = Math.min(1, Math.max(0, (dPath - 1.5) / 3));
    gp.setY(i, (Math.sin(x * 0.09) * Math.cos(z * 0.07) * 0.16 + Math.sin(x * 0.31 + z * 0.23) * 0.05) * flat * flatPath);
  }
  groundGeo.computeVertexNormals();
  const uvs = groundGeo.attributes.uv;
  for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * 92, uvs.getY(i) * 92);
  const groundOpts = { map: gt.map, normalMap: gt.normalMap, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.96, color: DAY ? 0xd6c8ae : 0x8f8178 };
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial(groundOpts));
  ground.receiveShadow = true;
  group.add(ground);

  /* ---------------- tlo oko kuće: diše, a u pukotinama tinja žar ---------------- */
  const emberMask = (x, z) => {
    const d = distToDeck(x, z);
    return sstep(0.25, 1.5, d) * (1 - sstep(6.2, 8.4, d))
      * sstep(0.85, 1.7, distToPolyline(x, z, PATH_XZ)) * sstep(0.7, 1.4, distToPolyline(x, z, FIRE_PATH_XZ))
      * sstep(2.1, 2.9, Math.hypot(x - TUB.x, z - TUB.z)) * sstep(0.9, 1.9, Math.hypot(x - FIRE.x, z - FIRE.z));
  };
  const PW = 31.2, PD = 24, PSX = 104, PSZ = 80, PCX = 0.3;
  const patchGeo = new THREE.PlaneGeometry(PW, PD, PSX, PSZ);
  patchGeo.rotateX(-Math.PI / 2);
  patchGeo.translate(PCX, 0.006, 0);
  const pp = patchGeo.attributes.position, puv = patchGeo.attributes.uv;
  const aBreath = new Float32Array(pp.count), aDist = new Float32Array(pp.count);
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i), z = pp.getZ(i);
    aBreath[i] = emberMask(x, z); aDist[i] = distToDeck(x, z);
    puv.setXY(i, ((x + 160) / 320) * 92, ((-z + 160) / 320) * 92);
  }
  patchGeo.setAttribute('aBreath', new THREE.BufferAttribute(aBreath, 1));
  patchGeo.setAttribute('aDist', new THREE.BufferAttribute(aDist, 1));
  const patchMat = new THREE.MeshStandardMaterial({ ...groundOpts, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  patchMat.onBeforeCompile = (sh) => {
    sh.uniforms.uFxTime = FX.uTime; sh.uniforms.uIgnite = FX.uIgnite;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBreath; attribute float aDist; uniform float uFxTime; varying float vBreath; varying float vBw; varying float vDist; varying vec3 vGW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float bw = 0.5 + 0.5 * sin(aDist * 1.05 - uFxTime * 0.9);
        transformed.y += aBreath * bw * 0.035;
        vBreath = aBreath; vBw = bw; vDist = aDist; vGW = transformed;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uFxTime, uIgnite; varying float vBreath; varying float vBw; varying float vDist; varying vec3 vGW;\n${FX_GLSL}`);
  };
  const patch = new THREE.Mesh(patchGeo, patchMat);
  patch.receiveShadow = true; patch.renderOrder = 0;
  group.add(patch);

  // nekoliko točkica žara na tlu uz samu kućicu
  const dotMask = (x, z) => {
    const d = distToDeck(x, z);
    return sstep(0.15, 0.5, d) * (1 - (DAY ? sstep(4.5, 8.0, d) : sstep(1.6, 3.0, d))) * sstep(0.9, 1.5, distToPolyline(x, z, PATH_XZ))
      * sstep(2.1, 2.6, Math.hypot(x - TUB.x, z - TUB.z)) * sstep(1.2, 1.9, Math.hypot(x - FIRE.x, z - FIRE.z));
  };
  const NE = DAY ? 130 : 36, epos = new Float32Array(NE * 3), eseed = new Float32Array(NE);
  for (let i = 0, k = 0; i < NE && k < 20000; k++) {
    const x = PCX + (r() - 0.5) * (DAY ? 30 : 18), z = (r() - 0.5) * (DAY ? 23 : 11);
    if (r() > dotMask(x, z)) continue;
    epos.set([x, 0.045, z], i * 3); eseed[i] = r(); i++;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(epos, 3));
  emberGeo.setAttribute('seed', new THREE.BufferAttribute(eseed, 1));
  const emberMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uFxTime: FX.uTime, px: { value: 1 } },
    vertexShader: `attribute float seed; uniform float uFxTime, px; varying float vA; varying float vS;
      void main(){
        // sporo, nepravilno treperenje – kao žar koji tinja
        float fl = 0.5 + 0.5 * sin(uFxTime * (0.7 + seed * 1.6) + seed * 80.);
        fl = ${DAY ? 'pow(fl, 6.)' : '0.25 + 0.75 * fl * fl * (0.8 + 0.2 * sin(uFxTime * 9. + seed * 31.))'};
        vA = fl; vS = seed;
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        gl_PointSize = clamp((2.2 + seed * 2.6) * px * (7. / -mv.z), 1., 14. * px);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; varying float vS;
      void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d); a *= a;
        gl_FragColor = vec4(${DAY ? 'vec3(0.86, 0.97, 1.0) * 3.0' : 'mix(vec3(1., .3, .04), vec3(1., .58, .2), vS) * 2.2'} * a * vA, 1.); }`,
  });
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false; embers.renderOrder = 6;
  group.add(embers);

  /* ---------------- šljunčana staza s mekim rubom ---------------- */
  const gv = gravelTextures();
  const edge = document.createElement('canvas');
  edge.width = 256; edge.height = 4;
  const ectx = edge.getContext('2d');
  const eg = ectx.createLinearGradient(0, 0, 256, 0);
  eg.addColorStop(0, 'rgba(0,0,0,0)'); eg.addColorStop(0.22, '#fff'); eg.addColorStop(0.78, '#fff'); eg.addColorStop(1, 'rgba(0,0,0,0)');
  ectx.fillStyle = eg; ectx.fillRect(0, 0, 256, 4);
  const edgeTex = new THREE.CanvasTexture(edge);
  const ribbon = (xz, width, segs) => {
    const c = new THREE.CatmullRomCurve3(xz.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const pos = [], uv = [], uv2 = [], idx = [];
    const len = c.getLength();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, p = c.getPointAt(t), tg = c.getTangentAt(t);
      const side = new THREE.Vector3(-tg.z, 0, tg.x).normalize();
      const w = width * (0.92 + Math.sin(t * 40) * 0.08);
      for (const s of [-1, 1]) {
        pos.push(p.x + side.x * w * s * 0.5, 0.03, p.z + side.z * w * s * 0.5);
        uv.push((s + 1) * 0.5 * width / 1.6, (t * len) / 1.6);
        uv2.push((s + 1) * 0.5, 0);
      }
    }
    for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv2, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return { g, c };
  };
  const pathMat = new THREE.MeshStandardMaterial({
    map: gv.map, normalMap: gv.normalMap, roughness: 0.9, color: 0xc9bfb0,
    alphaMap: edgeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  pathMat.onBeforeCompile = (sh) => {
    // alphaMap čita drugi UV kanal (rub staze)
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphamap_fragment>', 'diffuseColor.a *= texture2D( alphaMap, vUv1 ).g;')
      .replace('#include <uv_pars_fragment>', '#include <uv_pars_fragment>\nvarying vec2 vUv1;');
    sh.vertexShader = sh.vertexShader.replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nattribute vec2 uv1; varying vec2 vUv1;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvUv1 = uv1;');
  };
  const main = ribbon(PATH_XZ, 1.55, 420);
  const branch = ribbon(FIRE_PATH_XZ, 1.1, 40);
  for (const rb of [main, branch, ...EXTRA_PATHS.map((p) => ribbon(p, 1.2, 40))]) {
    const m = new THREE.Mesh(rb.g, pathMat);
    m.renderOrder = 1; m.receiveShadow = true;
    group.add(m);
  }

  /* ---------------- stabla ---------------- */
  const bark = barkTextures();
  const barkMat = new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.95, color: 0xb0a698 });
  const variants = Array.from({ length: 9 }, (_, i) => treeVariant(100 + i * 17));

  // drveni rub staze, kao na noćnim fotografijama
  const pc = main.c;
  for (const side of [-0.86, 0.86]) {
    const pts = [];
    for (let i = 0; i <= 150; i++) {
      const t0 = MULTI ? 0.04 : 0.3, t = t0 + (i / 150) * (0.99 - t0), p = pc.getPointAt(t), tg = pc.getTangentAt(t);
      pts.push(new THREE.Vector3(p.x - tg.z * side, 0.045, p.z + tg.x * side));
    }
    const log = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 0.055, 6, false), barkMat);
    log.castShadow = true; log.receiveShadow = true;
    group.add(log);
  }

  const camPts = route.samples(900);
  const tooClose = (x, z, rad) => {
    for (const p of camPts) if ((p.x - x) ** 2 + (p.z - z) ** 2 < rad * rad) return true;
    return false;
  };
  const placed = [];
  const tryPlace = (x, z, minD) => {
    if (MULTI ? distToDeck(x, z) < 1.0 || distToExtra(x, z) < 1.4 : (Math.abs(x - 0.36) < 7.6 && z > -3.4 && z < 3.95)) return false;   // kuće, terase, trijem
    if (Math.hypot(x - FIRE.x, z - FIRE.z) < 3.4) return false;              // ognjište
    if (Math.hypot(x - TUB.x, z - TUB.z) < 2.8) return false;                // kada
    if (SWING && Math.hypot(x - SWING.x, z - SWING.z) < 2.7) return false;     // ljuljačka
    if (distToPolyline(x, z, PATH_XZ) < 1.6 || distToPolyline(x, z, FIRE_PATH_XZ) < 1.3) return false;
    if (tooClose(x, z, 1.25)) return false;
    for (const q of placed) if ((q.x - x) ** 2 + (q.z - z) ** 2 < minD * minD) return false;
    placed.push({ x, z });
    return true;
  };
  // ručno postavljena debla uz kuću – kao na fotografijama
  const UP = [[-7.4, 4.6], [3.6, -5.2], [9.2, 2.8]];
  [...UP, [-8.6, -4.2], [1.5, 4.3], [-1.0, -5.4], [9.6, -2.6], [-5.2, -5.0]].forEach(([x, z]) => tryPlace(x, z, 1.5));
  for (let k = 0; k < 9000 && placed.length < (MULTI ? 760 : 520); k++) {
    const p1 = r(), p2 = r();
    const cx = MULTI ? (p1 < 0.3 ? -42 : p1 < 0.55 ? -30 : p1 < 0.78 ? -16 : 0) : (p1 < 0.5 ? -16 : 0), cz = MULTI ? (p1 < 0.3 ? 40 : p1 < 0.55 ? 24 : p1 < 0.78 ? 16 : 0) : (p2 < 0.5 ? 14 : 0);
    const R = 8 + Math.pow(r(), 0.85) * 60;
    const a = r() * Math.PI * 2;
    tryPlace(cx + Math.cos(a) * R, cz + Math.sin(a) * R, 2.9);
  }

  const perVariant = variants.map(() => []);
  placed.forEach((p, i) => perVariant[i % variants.length].push(p));
  const leafMats = [leafTexture(5, 0), leafTexture(9, 20), leafTexture(13, -10)].map((map) => {
    const m = new THREE.MeshLambertMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, color: DAY ? 0xffffff : 0xc9d6b4 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uFxTime = FX.uTime;
      // lišće osvijetljeno odozdo toplim svjetlom kuće + lagani vjetar
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow; uniform float uFxTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vGlow = aGlow;
          #ifdef USE_INSTANCING
            float ph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.7;
            transformed.x += sin(uFxTime * 1.1 + ph) * 0.03;
            transformed.y += sin(uFxTime * 1.7 + ph * 1.3) * 0.02;
          #endif`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vGlow;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * ' + (DAY ? 'vec3(0.9, 1.0, 0.45)' : 'vec3(1.0, 0.86, 0.5)') + ';');
    };
    return m;
  });
  const leafLists = [[], [], []];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler();
  const trunks = [];
  const glowAt = (c) => {
    if (DAY) return 0.34;      // danju: sunce koje prosijava kroz lišće
    const hf = Math.exp(-Math.max(0, c.y - 5) / 12);
    const dh = Math.hypot(c.x - 0.3, c.z), df = Math.hypot(c.x - FIRE.x, c.z - FIRE.z), dt = Math.hypot(c.x - TUB.x, c.z - TUB.z);
    let others = 0;
    for (let i = 1; i < SITES.length; i++) others += 0.8 * Math.exp(-((Math.hypot(c.x - SITES[i].x, c.z - SITES[i].z) / 11) ** 2));
    return (1.15 * Math.exp(-((dh / 12.5) ** 2)) + 0.55 * Math.exp(-((df / 7) ** 2)) + 0.3 * Math.exp(-((dt / 6) ** 2)) + others) * hf;
  };
  variants.forEach((vt, vi) => {
    const list = perVariant[vi];
    if (!list.length) return;
    const im = new THREE.InstancedMesh(vt.geo, barkMat, list.length);
    im.castShadow = true; im.receiveShadow = true;
    list.forEach((p, i) => {
      const rot = r() * Math.PI * 2, sc = 0.85 + r() * 0.3;
      e.set(0, rot, 0); q.setFromEuler(e); s.set(sc, sc * (0.92 + r() * 0.16), sc);
      const base = new THREE.Matrix4().compose(new THREE.Vector3(p.x, -0.05, p.z), q, s);
      im.setMatrixAt(i, base);
      trunks.push({ x: p.x, z: p.z, r: 0.3 * sc });
      for (const [cx, cy, cz, size] of vt.clusters) {
        const center = new THREE.Vector3(cx, cy, cz).applyMatrix4(base);
        for (let c = 0; c < 3; c++) {
          e.set((r() - 0.5) * 1.2, r() * Math.PI, (r() - 0.5) * 1.2);
          q.setFromEuler(e);
          const sz = size * sc * (0.75 + r() * 0.5);
          s.set(sz, sz, sz);
          const pos = center.clone().add(new THREE.Vector3((r() - 0.5) * 1.2, (r() - 0.5) * 0.8, (r() - 0.5) * 1.2));
          m4.compose(pos, q, s);
          leafLists[Math.floor(r() * 3)].push({ m: m4.clone(), glow: glowAt(pos) * (0.7 + r() * 0.6) });
        }
      }
    });
    group.add(im);
  });
  const col = new THREE.Color();
  leafLists.forEach((list, li) => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const glow = new Float32Array(list.length);
    const im = new THREE.InstancedMesh(geo, leafMats[li], list.length);
    list.forEach((it, i) => {
      im.setMatrixAt(i, it.m);
      glow[i] = it.glow;
      if (DAY) col.setHSL(0.185 + r() * 0.07, 0.62 + r() * 0.2, 0.4 + r() * 0.16);
      else col.setHSL(0.2 + r() * 0.06, 0.45 + r() * 0.2, 0.32 + r() * 0.18);
      im.setColorAt(i, col);
    });
    geo.setAttribute('aGlow', new THREE.InstancedBufferAttribute(glow, 1));
    group.add(im);
  });

  /* ---------------- prizemno raslinje ---------------- */
  const shrubList = [];
  for (let k = 0; k < 3200 && shrubList.length < 1400; k++) {
    const x = (r() - 0.5) * 150 - 6, z = (r() - 0.5) * 150 + 6;
    if (distToDeck(x, z) < 1.4 || distToExtra(x, z) < 1.3) continue;
    if (distToPolyline(x, z, PATH_XZ) < 1.4 || Math.hypot(x - FIRE.x, z - FIRE.z) < 2.8 || Math.hypot(x - TUB.x, z - TUB.z) < 2.7) continue;
    if (tooClose(x, z, 0.9)) continue;
    const sz = 0.45 + Math.pow(r(), 2) * 1.5;
    const pos = new THREE.Vector3(x, sz * 0.42, z);
    const gl = glowAt(pos) * 0.35;
    for (const off of [0, Math.PI / 2]) {
      e.set((r() - 0.5) * 0.3, r() * Math.PI + off, (r() - 0.5) * 0.3); q.setFromEuler(e); s.set(sz, sz, sz);
      m4.compose(pos, q, s);
      shrubList.push({ m: m4.clone(), glow: gl });
    }
  }
  const shrubGeo = new THREE.PlaneGeometry(1, 1);
  const shrubGlow = new Float32Array(shrubList.length);
  const shrub = new THREE.InstancedMesh(shrubGeo, leafMats[1], shrubList.length);
  shrubList.forEach((it, i) => {
    shrub.setMatrixAt(i, it.m);
    shrubGlow[i] = it.glow;
    col.setHSL(0.2 + r() * 0.08, 0.35 + r() * 0.2, 0.22 + r() * 0.16);
    shrub.setColorAt(i, col);
  });
  shrubGeo.setAttribute('aGlow', new THREE.InstancedBufferAttribute(shrubGlow, 1));
  group.add(shrub);

  /* ---------------- rasvjeta staze (stupići) ---------------- */
  const pool = glowTexture('rgba(255,214,160,0.9)', 'rgba(255,170,90,0)');
  const poolMat = new THREE.MeshBasicMaterial({ map: pool, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.24, color: 0xffd9b0, fog: true });
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5, metalness: 0.6 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffd2a0, emissiveIntensity: DAY ? 0 : 7 });
  const nB = MULTI ? 12 : 6;
  for (let i = 0; i < nB; i++) {
    const t = (MULTI ? 0.1 : 0.4) + (i / (nB - 1)) * (MULTI ? 0.82 : 0.52);
    const p = pc.getPointAt(t), tg = pc.getTangentAt(t);
    const side = (i % 2 ? 1 : -1) * 1.15;
    const x = p.x - tg.z * side, z = p.z + tg.x * side;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.5, 12), bollardMat);
    b.position.set(x, 0.25, z); group.add(b);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12), lampMat);
    lamp.position.set(x, 0.43, z); group.add(lamp);
    if (!DAY && (i === nB - 1 || i === nB - 3)) {
      const L = new THREE.PointLight(0xffc690, 3.4, 9, 2);
      L.position.set(x, 0.5, z); group.add(L);
    }
  }

  /* ---------------- reflektori prema krošnjama (kao na noćnim fotografijama) ---------------- */
  UP.forEach(([x, z]) => {
    if (DAY || !placed.find((p) => Math.hypot(p.x - x, p.z - z) < 0.1)) return;
    const S = new THREE.SpotLight(0xffe6c4, 300, 34, 0.34, 0.9, 1.6);
    S.position.set(x + 1.1, 0.15, z + 0.9);
    S.target.position.set(x, 14, z);
    group.add(S, S.target);
  });

  /* ---------------- krijesnice ---------------- */
  const NF = 120, fpos = new Float32Array(NF * 3), fseed = new Float32Array(NF);
  for (let i = 0, k = 0; i < NF && k < 20000; k++) {
    const c = camPts[Math.floor(r() * camPts.length * 0.78)];
    const a = r() * Math.PI * 2, rad = 2.5 + r() * 13;
    const x = c.x + Math.cos(a) * rad, z = c.z + Math.sin(a) * rad;
    if (distToDeck(x, z) < 1.2) continue;
    fpos.set([x, 0.4 + r() * 2.6, z], i * 3); fseed[i] = r(); i++;
  }
  const flyGeo = new THREE.BufferGeometry();
  flyGeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
  flyGeo.setAttribute('seed', new THREE.BufferAttribute(fseed, 1));
  const flyMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uFxTime: FX.uTime, px: { value: 1 } },
    vertexShader: `attribute float seed; uniform float uFxTime, px; varying float vA;
      void main(){
        float t = uFxTime;
        vec3 p = position + vec3(sin(t * 0.31 + seed * 40.) + sin(t * 0.13 + seed * 9.) * 0.6, sin(t * 0.47 + seed * 20.) * 0.45, cos(t * 0.27 + seed * 30.) + cos(t * 0.11 + seed * 5.) * 0.6) * 0.9;
        vA = pow(max(0., sin(t * (0.5 + seed * 0.9) + seed * 50.)), 5.);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_PointSize = clamp(${DAY ? '2.0' : '3.4'} * px * (8. / -mv.z), 1., 9. * px);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d); a *= a;
      gl_FragColor = vec4(${DAY ? 'vec3(1.0, 0.95, 0.78) * 1.5' : 'vec3(0.72, 1.0, 0.32) * 2.6'} * a * vA, 1.); }`,
  });
  const flies = new THREE.Points(flyGeo, flyMat);
  flies.frustumCulled = false; flies.renderOrder = 6;
  group.add(flies);

  /* ---------------- niska izmaglica među deblima ---------------- */
  const mistTex = glowTexture('rgba(255,255,255,0.5)', 'rgba(255,255,255,0)');
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2, rad = 11 + r() * 30;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, color: DAY ? 0xfff3d6 : 0x6f8cc8, transparent: true, opacity: (DAY ? 0.02 : 0.05) + r() * 0.04, depthWrite: false }));
    sp.position.set(Math.cos(a) * rad - 6, 0.9 + r() * 0.5, Math.sin(a) * rad + 6);
    sp.scale.set(15 + r() * 10, 3 + r() * 1.6, 1);
    sp.renderOrder = 3;
    group.add(sp);
  }

  let gobo = null;
  /* ---------------- pjegavo sunce (dan): rijetke krpe lišća visoko gore bacaju sjenu, a između njih prolazi sunce ---------------- */
  if (DAY) {
    const NG = MULTI ? 2600 : 1500;
    gobo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: leafMats[0].map, alphaTest: 0.4, side: THREE.DoubleSide, colorWrite: false, depthWrite: false }), NG);
    const sunQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), SUN_DIR);
    for (let i = 0; i < NG; i++) {
      const sz = 2.2 + r() * 3.6;
      q.copy(sunQ).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), r() * 6.28));
      s.set(sz, sz, sz);
      const GC = MULTI ? [-24, 22, 116] : [-5, 5, 84];
      m4.compose(new THREE.Vector3(GC[0] + (r() - 0.5) * GC[2], 11 + r() * 6, GC[1] + (r() - 0.5) * GC[2]), q, s);
      gobo.setMatrixAt(i, m4);
    }
    gobo.castShadow = true; gobo.frustumCulled = false;
    group.add(gobo);
  }

  /* ---------------- zrake sunca kroz krošnje (dan) ---------------- */
  if (DAY) {
    const rc = document.createElement('canvas'); rc.width = 64; rc.height = 256;
    const rx = rc.getContext('2d');
    const gh = rx.createLinearGradient(0, 0, 64, 0);
    gh.addColorStop(0, 'rgba(255,255,255,0)'); gh.addColorStop(0.5, 'rgba(255,255,255,1)'); gh.addColorStop(1, 'rgba(255,255,255,0)');
    rx.fillStyle = gh; rx.fillRect(0, 0, 64, 256);
    rx.globalCompositeOperation = 'destination-in';
    const gv = rx.createLinearGradient(0, 0, 0, 256);
    gv.addColorStop(0, 'rgba(0,0,0,0)'); gv.addColorStop(0.25, 'rgba(0,0,0,1)'); gv.addColorStop(0.8, 'rgba(0,0,0,0.75)'); gv.addColorStop(1, 'rgba(0,0,0,0)');
    rx.fillStyle = gv; rx.fillRect(0, 0, 64, 256);
    const rayTex = new THREE.CanvasTexture(rc);
    const up = SUN_DIR.clone();
    for (let i = 0, k = 0; i < 20 && k < 400; k++) {
      const c = camPts[Math.floor(r() * camPts.length * 0.72)];
      const a = r() * Math.PI * 2, rad = 4 + r() * 13;
      const x = c.x + Math.cos(a) * rad, z = c.z + Math.sin(a) * rad;
      if (distToDeck(x, z) < 2.5 || tooClose(x, z, 2.2)) continue;
      const len = 30, w = 1.2 + r() * 3.2;
      const view = new THREE.Vector3(c.x - x, 0, c.z - z).normalize();
      const right = new THREE.Vector3().crossVectors(up, view).normalize();
      const normal = new THREE.Vector3().crossVectors(right, up).normalize();
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), new THREE.MeshBasicMaterial({
        map: rayTex, color: 0xfff0c4, transparent: true, opacity: 0.045 + r() * 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
      }));
      m.matrixAutoUpdate = false;
      m.matrix.makeBasis(right, up, normal).setPosition(new THREE.Vector3(x, 0, z).addScaledVector(up, len * 0.46));
      m.renderOrder = 4; m.frustumCulled = false;
      group.add(m); i++;
    }
  }

  return { group, trunks, sky, emberMat, flyMat, gobo };
}
