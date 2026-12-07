// Ignis prema fotografijama s malavila.com.
// Prednja strana (+z): drvena obloga, ulazna vrata s nadsvjetlom i dvije zidne svjetiljke.
// Stakleno: kraj kod kreveta (X0), cijela stražnja duga strana (-z) i kut tuša prema terasi.
// Unutra: krevet uz stakleni kraj, crni ormar, ulaz, kuhinja, stol uz staklo, kupaonica s tušem u staklenom kutu.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  claddingTextures, concreteTexture, deckTexture, fabricTexture, photoOak,
  marbleTexture, frostTexture, frostGlassTexture, tileTexture, wispTexture,
} from './textures.js';
import { FLOOR, DOOR_X, HOUSE, S } from './route.js';
import { FX, FX_GLSL, patchFire, EDGE_COLOR, SPARK_COLOR } from './fx.js';
import { AQUA, DAY } from './theme.js';

// 0 = kamera vani, 1 = kamera u kući (danju je staklo izvana zrcalo, a iznutra prozirno)
const GLASS_INSIDE = { value: 0 };

export function glassMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      envMap: { value: null }, tint: { value: new THREE.Color(0x0a100e) }, strength: { value: DAY ? 1.0 : 1.25 },
      mirror: { value: DAY ? 1 : 0 }, inside: GLASS_INSIDE,
      uFront: FX.uFront, uGlow: FX.uGlow, uFxTime: FX.uTime,
    },
    vertexShader: `varying vec3 vW; varying vec3 vN;
      void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform samplerCube envMap; uniform vec3 tint; uniform float strength, uFront, uGlow, uFxTime, mirror, inside; varying vec3 vW; varying vec3 vN;
      ${FX_GLSL}
      void main(){
        vec3 V = normalize(vW - cameraPosition); vec3 N = normalize(vN); if (dot(N, V) > 0.) N = -N;
        vec3 R = reflect(V, N);
        vec3 env = textureCube(envMap, R).rgb;
        float f = 0.05 + 0.95 * pow(1. - abs(dot(N, -V)), 4.);
        vec3 wash = fxWash(vW, uFront, uGlow, uFxTime) * 0.7;
        vec3 col = env * strength + tint + wash;
        float a = clamp(0.14 + f * 0.78 + dot(wash, vec3(0.3)), 0., 0.94);
        // dan: izvana zrcalo u kojem se odražava šuma, iznutra čisto staklo
        a = mix(a, mix(0.88 + f * 0.1, 0.06 + f * 0.45, inside), mirror);
        gl_FragColor = vec4(col, a);
      }`,
  });
}

export function buildCabin(scene, loader, opts = {}) {
  const g = new THREE.Group();
  scene.add(g);
  const glassMats = [], envMats = [], lights = [], boxes = [];
  const { X0, XW, XT, Z, TOP, BX, DECK_Z0, DECK_Z1 } = HOUSE;

  /* ---------- materijali ---------- */
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const black = std({ color: 0x0d0d0e, roughness: 0.42, metalness: 0.55 });
  const blackMatte = std({ color: 0x141414, roughness: 0.75, metalness: 0.1 });
  const stone = std({ color: 0x0f0f10, roughness: 0.3, metalness: 0.1 });
  const anth = std({ color: 0x2b2c2e, roughness: 0.85 });
  const ceramic = std({ color: 0xf3f2ee, roughness: 0.22 });
  const chrome = std({ color: 0xd4d8da, roughness: 0.22, metalness: 0.95, envMapIntensity: 2.2 });
  envMats.push(chrome);
  const clad = claddingTextures();
  const oakTex = photoOak(loader);
  const marbleTex = marbleTexture();
  const tileTex = tileTexture();
  const cache = new Map();
  const cladMat = (w, h) => {
    const k = `c${w.toFixed(2)}${h.toFixed(2)}`;
    if (!cache.has(k)) {
      const m = clad.map.clone(), n = clad.normalMap.clone();
      m.repeat.set(w / 0.9, h / 1.8); n.repeat.copy(m.repeat); m.needsUpdate = n.needsUpdate = true;
      cache.set(k, std({ map: m, normalMap: n, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.8, color: DAY ? 0xcf9a6c : 0xe2b278, emissive: 0xffa55c, emissiveMap: m, emissiveIntensity: DAY ? 0 : 0.1 }));
    }
    return cache.get(k);
  };
  const oakMat = (w, h) => {
    const k = `o${w.toFixed(2)}${h.toFixed(2)}`;
    if (!cache.has(k)) {
      const m = oakTex.clone(); m.repeat.set(w / 1.3, h / 1.3); m.needsUpdate = true;
      cache.set(k, std({ map: m, roughness: 0.62, color: 0xf2e6d6 }));
    }
    return cache.get(k);
  };
  const marbleMat = (w, h) => {
    const k = `m${w.toFixed(2)}${h.toFixed(2)}`;
    if (!cache.has(k)) {
      const m = marbleTex.clone(); m.repeat.set(w / 1.4, h / 1.4); m.needsUpdate = true;
      cache.set(k, std({ map: m, roughness: 0.18, color: 0xffffff }));
    }
    return cache.get(k);
  };
  const tileMat = (w, h, color = 0xffffff) => {
    const k = `t${w.toFixed(2)}${h.toFixed(2)}${color}`;
    if (!cache.has(k)) {
      const m = tileTex.clone(); m.repeat.set(w / 0.6, h / 0.6); m.needsUpdate = true;
      cache.set(k, std({ map: m, roughness: 0.5, color }));
    }
    return cache.get(k);
  };
  const concrete = concreteTexture(); concrete.repeat.set((XW - X0) / 1.2, 3.3 / 1.2);
  const floorMat = std({ map: concrete, roughness: 0.55, color: 0xd9d7d2 });
  const deck = deckTexture(); deck.repeat.set(10.6 / 1.2, 4.8 / 1.2);
  const deckMat = std({ map: deck, roughness: 0.8, color: 0xc0a898 });
  // staklo tuša: mliječni film s prozirnim prugama – kroz njega se vidi šuma
  const frostSeeTex = frostGlassTexture();
  const frostSee = std({ map: frostSeeTex, transparent: true, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false, emissive: 0xfff2e0, emissiveIntensity: 0.05 });
  // mliječna vrata (kupaonica, ulaz)
  const frostTex = frostTexture();
  const frostMat = std({ map: frostTex, emissive: 0xfff0dc, emissiveMap: frostTex, emissiveIntensity: DAY ? 0.0 : 0.08, roughness: 0.3, transparent: true, opacity: 0.9, side: THREE.DoubleSide });

  const B = (x0, x1, y0, y1, z0, z1, mat, cast = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = cast; m.receiveShadow = true;
    g.add(m);
    if (Math.max(x1 - x0, y1 - y0, z1 - z0) >= 0.6) boxes.push(m);
    return m;
  };
  // zid s različitim materijalom na dvije strane (redoslijed lica: +x,-x,+y,-y,+z,-z)
  const wall = (x0, x1, y0, y1, z0, z1, inner, outer, axis, innerSign) => {
    const mats = [blackMatte, blackMatte, blackMatte, blackMatte, blackMatte, blackMatte];
    const iIn = axis === 'z' ? (innerSign > 0 ? 4 : 5) : (innerSign > 0 ? 0 : 1);
    const iOut = axis === 'z' ? (innerSign > 0 ? 5 : 4) : (innerSign > 0 ? 1 : 0);
    mats[iIn] = inner; mats[iOut] = outer;
    return B(x0, x1, y0, y1, z0, z1, mats);
  };
  const RB = (w, h, d, r, mat, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat);
    m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  const cyl = (r0, r1, h, mat, x, y, z, seg = 16) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat);
    m.position.set(x, y, z); m.castShadow = true; g.add(m); return m;
  };
  const post = (x, z) => B(x - 0.05, x + 0.05, 0.38, TOP, z - 0.05, z + 0.05, black);
  const H = TOP - 0.38;
  const gy = (0.44 + TOP) / 2, gh = TOP - 0.44;

  /* ---------- platforma: drveni pod terase i trijem pred ulazom ---------- */
  const deckTop = [blackMatte, blackMatte, deckMat, blackMatte, blackMatte, blackMatte];
  B(-4.9, XT + 0.4, 0.06, 0.38, DECK_Z0, DECK_Z1, deckTop);
  B(DOOR_X - 0.75, DOOR_X + 0.75, 0.02, 0.2, DECK_Z1, DECK_Z1 + 0.45, deckTop);
  const ao = document.createElement('canvas'); ao.width = ao.height = 128;
  const actx = ao.getContext('2d');
  const ag = actx.createRadialGradient(64, 64, 10, 64, 64, 64);
  ag.addColorStop(0, 'rgba(0,0,0,0.85)'); ag.addColorStop(1, 'rgba(0,0,0,0)');
  actx.fillStyle = ag; actx.fillRect(0, 0, 128, 128);
  const aoMesh = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 7.2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ao), transparent: true, depthWrite: false }));
  aoMesh.rotation.x = -Math.PI / 2; aoMesh.position.set(0.2, 0.075, 0.35); aoMesh.renderOrder = 3; g.add(aoMesh);

  /* ---------- pod, strop, krov ---------- */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(XW - X0 - 0.1, 2 * Z - 0.1), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set((X0 + XW) / 2, FLOOR, 0); floor.receiveShadow = true; g.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(XW - X0, 2 * Z), oakMat(XW - X0, 2 * Z));
  ceil.rotation.x = Math.PI / 2; ceil.position.set((X0 + XW) / 2, TOP - 0.01, 0); g.add(ceil);
  B(X0 - 0.06, XW + 0.06, TOP, TOP + 0.28, -Z - 0.08, Z + 0.08, black);

  /* ---------- terasa: otvoreni crni okvir ---------- */
  B(XW, XT + 0.06, TOP, TOP + 0.28, Z - 0.04, Z + 0.08, black);
  B(XW, XT + 0.06, TOP, TOP + 0.28, -Z - 0.08, -Z + 0.04, black);
  B(XT - 0.06, XT + 0.06, TOP, TOP + 0.28, -Z - 0.08, Z + 0.08, black);
  for (const z of [-Z, Z]) B(XT - 0.06, XT + 0.06, 0.38, TOP, z - 0.06, z + 0.06, black);

  /* ---------- prednji zid (+z): drvena obloga s ulaznim vratima ---------- */
  const dx0 = DOOR_X - 0.45, dx1 = DOOR_X + 0.45, dTop = 2.36, trTop = 2.86;
  wall(X0, dx0, 0.38, TOP, Z - 0.04, Z + 0.06, oakMat(dx0 - X0, H), cladMat(dx0 - X0, H), 'z', -1);
  wall(dx1, BX, 0.38, TOP, Z - 0.04, Z + 0.06, oakMat(BX - dx1, H), cladMat(BX - dx1, H), 'z', -1);
  wall(BX, XW, 0.38, TOP, Z - 0.04, Z + 0.06, anth, cladMat(XW - BX, H), 'z', -1);
  wall(dx0, dx1, trTop, TOP, Z - 0.04, Z + 0.06, oakMat(0.9, 0.3), cladMat(0.9, 0.3), 'z', -1);
  // crni okvir vrata i nadsvjetlo
  B(dx0 - 0.03, dx0 + 0.03, 0.4, trTop, Z - 0.05, Z + 0.07, black, false);
  B(dx1 - 0.03, dx1 + 0.03, 0.4, trTop, Z - 0.05, Z + 0.07, black, false);
  B(dx0, dx1, dTop, dTop + 0.06, Z - 0.05, Z + 0.07, black, false);
  B(dx0, dx1, trTop - 0.04, trTop + 0.02, Z - 0.05, Z + 0.07, black, false);
  const dgm = glassMaterial(); dgm.uniforms.tint.value.set(0x060808); glassMats.push(dgm);
  const transom = new THREE.Mesh(new THREE.PlaneGeometry(dx1 - dx0 - 0.06, trTop - dTop - 0.1), dgm); transom.renderOrder = 5;
  transom.position.set(DOOR_X, (dTop + trTop) / 2 + 0.01, Z + 0.01); g.add(transom);
  // zid prema terasi: puni dio s oblogom (kut tuša je staklen)
  const SZ = -0.55;                                   // rub tuš-zone
  wall(XW - 0.04, XW + 0.06, 0.38, TOP, SZ, Z, anth, cladMat(Z - SZ, H), 'x', -1);

  /* ---------- staklo: kraj, cijela stražnja strana i kut tuša ---------- */
  const gm = glassMaterial(); glassMats.push(gm);
  const pane = (w, h, x, y, z, ry, mat = gm) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 5; g.add(m); return m;
  };
  pane(2 * Z - 0.08, gh, X0, gy, 0, Math.PI / 2);                         // kraj kod kreveta
  pane(BX - X0 - 0.06, gh, (X0 + BX) / 2, gy, -Z, 0);                     // stražnja strana sobe
  pane(XW - BX - 0.06, gh, (BX + XW) / 2, gy, -Z, 0, frostSee);           // kupaonica – stražnja strana
  pane(SZ + Z - 0.04, gh, XW, gy, (SZ - Z) / 2, Math.PI / 2, frostSee);   // kut tuša prema terasi
  if (AQUA) pane(2 * Z - 0.12, gh, XT, gy, 0, Math.PI / 2);                // zrcalna stijena na kraju terase
  for (const x of [X0, -3.12, -1.75, -0.38, BX, (BX + XW) / 2, XW]) post(x, -Z);
  post(X0, Z); post(X0, 0); post(XW, Z); post(XW, SZ);
  B(X0 - 0.05, XW + 0.05, 0.36, 0.44, -Z - 0.05, -Z + 0.05, black);
  B(X0 - 0.05, X0 + 0.05, 0.36, 0.44, -Z, Z, black);
  B(XW - 0.05, XW + 0.05, 0.36, 0.44, -Z, SZ, black);

  /* ---------- ulazna vrata (otvaraju se prema unutra) ---------- */
  const door = new THREE.Group();
  door.position.set(dx0 + 0.03, 0, Z + 0.01);
  const dw = dx1 - dx0 - 0.06;
  const dB = (x0, x1, y0, y1, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.05), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); m.castShadow = true; door.add(m);
  };
  dB(0, dw, 0.4, 0.5, black); dB(0, dw, dTop - 0.08, dTop, black); dB(0, 0.07, 0.4, dTop, black); dB(dw - 0.07, dw, 0.4, dTop, black);
  const dg = new THREE.Mesh(new THREE.PlaneGeometry(dw - 0.14, dTop - 0.58), dgm); dg.position.set(dw / 2, (dTop + 0.5) / 2, 0); dg.renderOrder = 5; door.add(dg);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.06), black); handle.position.set(dw - 0.12, 1.4, 0.05); door.add(handle);
  g.add(door);

  /* ================= KUPAONICA ================= */
  // pregradni zid od hrasta s otvorom za klizna vrata
  const BZ0 = -0.45, BZ1 = 0.45;
  wall(BX - 0.04, BX + 0.04, FLOOR, TOP, -Z + 0.05, BZ0, anth, oakMat(1.2, H), 'x', 1);
  wall(BX - 0.04, BX + 0.04, FLOOR, TOP, BZ1, Z - 0.05, anth, oakMat(1.2, H), 'x', 1);
  wall(BX - 0.04, BX + 0.04, 2.5, TOP, BZ0, BZ1, anth, oakMat(0.9, 0.6), 'x', 1);
  for (const z of [BZ0, BZ1]) B(BX - 0.05, BX + 0.05, FLOOR, 2.5, z - 0.015, z + 0.015, black, false);
  B(BX - 0.05, BX + 0.05, 2.5, 2.53, BZ0, BZ1, black, false);
  const bathDoor = new THREE.Group();
  const bdPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 2.1), frostMat);
  bdPanel.rotation.y = -Math.PI / 2; bdPanel.position.set(0, FLOOR + 1.05, 0); bathDoor.add(bdPanel);
  const bdHandle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.03), black); bdHandle.position.set(-0.03, FLOOR + 1.05, -0.38); bathDoor.add(bdHandle);
  bathDoor.position.set(BX + 0.06, 0, 0);
  g.add(bathDoor);

  // tuš u staklenom kutu: mramor na pregradnom zidu, staklena stijena, kišna glava, ručni tuš
  B(BX + 0.04, BX + 0.065, FLOOR, TOP - 0.02, -Z + 0.04, SZ, marbleMat(1.1, 2.7), false);
  const showerFloor = new THREE.Mesh(new THREE.PlaneGeometry(XW - BX - 0.1, SZ + Z - 0.04), tileMat(1.5, 1.1, 0x9c9c9c));
  showerFloor.rotation.x = -Math.PI / 2; showerFloor.position.set((BX + XW) / 2, FLOOR + 0.004, (SZ - Z) / 2 + 0.02); showerFloor.receiveShadow = true; g.add(showerFloor);
  B(1.45, 2.15, FLOOR + 0.004, FLOOR + 0.008, -1.52, -1.46, black, false);     // linijski odvod
  const screenMat = std({ color: 0xd6e6e2, roughness: 0.03, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(XW - 1.78 - 0.05, 2.1), screenMat);
  screen.position.set((1.78 + XW - 0.05) / 2, FLOOR + 1.05, SZ); screen.renderOrder = 6; g.add(screen);
  B(1.78, XW - 0.05, FLOOR + 2.1, FLOOR + 2.13, SZ - 0.012, SZ + 0.012, black, false);
  const RAIN = new THREE.Vector3(1.86, 2.7, -1.12);
  cyl(0.012, 0.012, TOP - 0.02 - RAIN.y, chrome, RAIN.x, (TOP - 0.02 + RAIN.y) / 2, RAIN.z, 8);
  cyl(0.17, 0.17, 0.02, chrome, RAIN.x, RAIN.y, RAIN.z, 32);
  cyl(0.011, 0.011, 0.8, chrome, BX + 0.13, 1.75, -0.92, 10);                  // šipka ručnog tuša
  const hs = cyl(0.02, 0.028, 0.2, chrome, BX + 0.17, 2.08, -0.92, 12); hs.rotation.z = -0.9;
  const mixer = cyl(0.065, 0.065, 0.03, chrome, BX + 0.085, 1.45, -1.22, 24); mixer.rotation.z = Math.PI / 2;
  B(BX + 0.08, BX + 0.14, 1.44, 1.46, -1.27, -1.17, chrome, false);

  // kiša iz tuša: kratke crte koje padaju
  const NR = 110, rainTop = RAIN.y - 0.01, rainH = rainTop - FLOOR;
  const rp = new Float32Array(NR * 2 * 3), rs = new Float32Array(NR * 2 * 2);
  for (let i = 0; i < NR; i++) {
    const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * 0.16, ph = Math.random();
    for (let e = 0; e < 2; e++) {
      rp.set([RAIN.x + Math.cos(a) * rr, 0, RAIN.z + Math.sin(a) * rr], (i * 2 + e) * 3);
      rs.set([ph, e], (i * 2 + e) * 2);
    }
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
  rainGeo.setAttribute('seed', new THREE.BufferAttribute(rs, 2));
  const rain = new THREE.LineSegments(rainGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: FX.uTime, top: { value: rainTop }, h: { value: rainH } },
    vertexShader: `attribute vec2 seed; uniform float time, top, h; varying float vA;
      void main(){
        float f = fract(seed.x + time * (1.7 + fract(seed.x * 7.3) * 0.5));
        vec3 p = position; p.y = top - f * h - seed.y * 0.1;
        p.x += f * f * (fract(seed.x * 13.1) - 0.5) * 0.1; p.z += f * f * (fract(seed.x * 29.7) - 0.5) * 0.1;
        vA = 0.5 + 0.5 * fract(seed.x * 3.7);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(1.0, 0.95, 0.88) * 0.13 * vA, 1.); }`,
  }));
  rain.frustumCulled = false; rain.renderOrder = 7; g.add(rain);
  const steamTex = wispTexture(151);
  const steam = [];
  for (let i = 0; i < 7; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, color: 0xfff0e0, transparent: true, opacity: 0, depthWrite: false, rotation: Math.random() * 6 }));
    sp.userData.o = i / 7 + Math.random() * 0.05; sp.renderOrder = 8; g.add(sp); steam.push(sp);
  }

  // WC: tamna keramika, crna tipka, viseća školjka
  B(XW - 0.2, XW - 0.04, FLOOR, 1.56, -0.2, 1.02, tileMat(1.2, 1.15, 0x8f9092));
  B(XW - 0.215, XW - 0.2, 1.3, 1.42, 0.5, 0.74, std({ color: 0x050505, roughness: 0.08, metalness: 0.3 }), false);
  RB(0.5, 0.3, 0.36, 0.09, ceramic, XW - 0.2 - 0.25, FLOOR + 0.42, 0.62);
  RB(0.46, 0.03, 0.35, 0.012, ceramic, XW - 0.2 - 0.25, FLOOR + 0.585, 0.62);

  // umivaonik na crnom okviru, crna slavina, okruglo ogledalo
  const VX = 1.72, VZ = 1.42;
  B(VX - 0.34, VX + 0.34, 1.18, 1.205, VZ - 0.22, Z - 0.06, black);
  B(VX - 0.34, VX + 0.34, 0.74, 0.76, VZ - 0.2, Z - 0.06, black, false);
  for (const x of [VX - 0.34, VX + 0.31]) for (const z of [VZ - 0.22, Z - 0.09]) B(x, x + 0.03, FLOOR, 1.18, z, z + 0.03, black, false);
  RB(0.6, 0.13, 0.38, 0.03, ceramic, VX, 1.27, VZ);
  const bowl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.28), std({ color: 0xdedcd6, roughness: 0.3 }));
  bowl.rotation.x = -Math.PI / 2; bowl.position.set(VX, 1.337, VZ - 0.01); g.add(bowl);
  cyl(0.02, 0.022, 0.3, black, VX, 1.48, VZ + 0.15, 14);
  B(VX - 0.014, VX + 0.014, 1.6, 1.63, VZ - 0.02, VZ + 0.16, black, false);
  cyl(0.035, 0.03, 0.09, std({ color: 0x8a8580, roughness: 0.9 }), VX - 0.2, 0.805, VZ + 0.08, 8);
  cyl(0.035, 0.03, 0.09, std({ color: 0x8a8580, roughness: 0.9 }), VX - 0.1, 0.805, VZ + 0.12, 8);
  RB(0.3, 0.1, 0.22, 0.03, std({ map: fabricTexture([240, 238, 232], 161, 0.06), roughness: 1 }), VX + 0.12, 0.81, VZ + 0.06);
  const mirrorMat = std({ color: 0xbfc6c8, roughness: 0.03, metalness: 1, envMapIntensity: 1.2 });
  envMats.push(mirrorMat);
  const mring = new THREE.Mesh(new THREE.CircleGeometry(0.315, 48), black);
  mring.rotation.y = Math.PI; mring.position.set(VX, 2.02, Z - 0.045); g.add(mring);
  const mirror = new THREE.Mesh(new THREE.CircleGeometry(0.3, 48), mirrorMat);
  mirror.rotation.y = Math.PI; mirror.position.set(VX, 2.02, Z - 0.05); g.add(mirror);

  // ljestve od bambusa s ručnicima
  const bamboo = std({ color: 0xb98a4e, roughness: 0.6 });
  const towel = std({ map: fabricTexture([244, 242, 236], 163, 0.07), roughness: 1 });
  const ladder = new THREE.Group();
  ladder.position.set(XW - 0.36, FLOOR, 1.36); ladder.rotation.z = -0.13;
  for (const z of [-0.2, 0.2]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.95, 8), bamboo); r.position.set(0, 0.975, z); ladder.add(r); }
  for (const y of [0.45, 0.9, 1.35, 1.78]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.44, 8), bamboo); r.rotation.x = Math.PI / 2; r.position.set(0, y, 0); ladder.add(r); }
  for (const [y, h] of [[1.1, 0.52], [1.6, 0.36]]) { const t = new THREE.Mesh(new RoundedBoxGeometry(0.05, h, 0.32, 3, 0.02), towel); t.position.set(-0.01, y, 0); ladder.add(t); }
  ladder.traverse((o) => { o.castShadow = true; });
  g.add(ladder);

  /* ---------- kuhinja uz prednji zid, između ulaza i kupaonice ---------- */
  const KX0 = -0.95, KX1 = 0.9, KZ = 1.05, KW = Z - 0.06;
  B(KX0, KX1, FLOOR, 1.29, KZ, KW, blackMatte);
  B(KX0 - 0.02, KX1, 1.29, 1.33, KZ - 0.03, KW, stone);
  B(KX0, KX1, 2.05, 2.75, 1.3, KW, AQUA ? std({ color: 0xe6e3dc, roughness: 0.6 }) : blackMatte);
  for (const x of [-0.33, 0.28]) B(x - 0.003, x + 0.003, FLOOR + 0.02, 1.27, KZ - 0.01, KZ, black, false);
  B(KX0 + 0.02, KX1 - 0.02, FLOOR, FLOOR + 0.08, KZ + 0.04, KZ + 0.05, black, false);
  const led = new THREE.Mesh(new THREE.PlaneGeometry(KX1 - KX0 - 0.1, 0.025), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc68a).multiplyScalar(2.6) }));
  led.rotation.x = Math.PI / 2; led.position.set((KX0 + KX1) / 2, 2.04, 1.36); g.add(led);
  const washTex = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 128;
    const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,200,140,1)'); gr.addColorStop(1, 'rgba(255,170,100,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 4, 128); return new THREE.CanvasTexture(c);
  })();
  const wash = new THREE.Mesh(new THREE.PlaneGeometry(KX1 - KX0, 0.72), new THREE.MeshBasicMaterial({ map: washTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.2 }));
  wash.rotation.y = Math.PI; wash.position.set((KX0 + KX1) / 2, 1.69, Z - 0.047); g.add(wash);
  B(-0.75, -0.2, 1.331, 1.336, 1.12, 1.55, std({ color: 0x050505, roughness: 0.12 }), false);    // ploča za kuhanje
  B(0.25, 0.7, 1.325, 1.334, 1.15, 1.55, std({ color: 0x080808, roughness: 0.5 }), false);       // sudoper
  B(0.46, 0.49, 1.33, 1.62, 1.57, 1.6, black); B(0.46, 0.49, 1.6, 1.63, 1.36, 1.6, black);        // slavina
  cyl(0.075, 0.09, 0.2, black, -0.08, 1.43, 1.46, 20);                                             // kuhalo
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.17), std({ color: 0xf2f0ea, roughness: 0.6 }));
  card.rotation.y = Math.PI; card.rotation.x = 0.12; card.position.set(0.12, 1.42, 1.585); g.add(card);
  for (const x of [-0.42, -0.31]) cyl(0.035, 0.03, 0.07, ceramic, x, 1.365, 1.5, 12);
  // crni nadgradni reflektori iznad kuhinje
  for (const x of [-0.35, 0.3]) cyl(0.045, 0.045, 0.1, black, x, TOP - 0.06, 0.85, 14);

  /* ---------- crni ormar uz krevet ---------- */
  B(-2.55, -2.1, FLOOR, TOP, 0.98, Z - 0.06, blackMatte);

  /* ---------- krevet uz stakleni kraj, uzglavlje na zidu od hrasta ---------- */
  const linen = std({ map: fabricTexture([238, 236, 230], 71, 0.05), roughness: 0.95 });
  const knit = std({ map: fabricTexture(AQUA ? [172, 96, 62] : [120, 116, 110], 73, 0.25), roughness: 1 });
  const uph = std({ map: fabricTexture([62, 62, 64], 75, 0.12), roughness: 0.95 });
  const bx0 = -4.3, bx1 = -2.62, bzH = Z - 0.07, bzF = -0.42, bcx = (bx0 + bx1) / 2;
  B(bx0, bx1, FLOOR, 0.72, bzF, bzH - 0.12, uph);
  for (let i = 0; i < 3; i++) B(bx0 - 0.04, bx1 + 0.04, 0.6 + i * 0.32, 0.9 + i * 0.32, bzH - 0.12, bzH, uph);
  RB(bx1 - bx0 - 0.04, 0.24, bzH - 0.14 - bzF, 0.05, linen, bcx, 0.84, (bzF + bzH - 0.12) / 2);
  RB(bx1 - bx0 + 0.08, 0.1, 1.4, 0.05, linen, bcx, 0.98, bzF + 0.7);
  RB(bx1 - bx0 + 0.12, 0.06, 0.62, 0.03, knit, bcx, 1.04, bzF + 0.3);
  RB(0.66, 0.17, 0.42, 0.08, linen, bx0 + 0.43, 1.06, bzH - 0.4, 0.04);
  RB(0.66, 0.17, 0.42, 0.08, linen, bx1 - 0.43, 1.06, bzH - 0.4, -0.05);
  RB(0.42, 0.15, 0.3, 0.07, std({ color: 0x9a7a52, roughness: 0.9 }), bcx, 1.09, bzH - 0.66, 0.1);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 2.1), std({ map: fabricTexture([70, 66, 62], 77, 0.3), roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(-1.9, FLOOR + 0.006, -0.25); rug.receiveShadow = true; g.add(rug);
  for (const x of [-2.02, -1.9]) RB(0.09, 0.04, 0.24, 0.018, linen, x, FLOOR + 0.03, -1.0, 0.08);   // papuče

  /* ---------- zidne svjetiljke ---------- */
  const coneTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 128, 2, 32, 128, 120);
    gr.addColorStop(0, 'rgba(255,214,160,1)'); gr.addColorStop(0.5, 'rgba(255,180,110,0.25)'); gr.addColorStop(1, 'rgba(255,160,90,0)');
    x.filter = 'blur(5px)'; x.fillStyle = gr; x.beginPath(); x.moveTo(27, 126); x.lineTo(6, 4); x.lineTo(58, 4); x.lineTo(37, 126); x.fill();
    return new THREE.CanvasTexture(c);
  })();
  const coneMat = new THREE.MeshBasicMaterial({ map: coneTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: DAY ? 0.18 : 0.8 });
  const coneMatOut = new THREE.MeshBasicMaterial({ map: coneTex, color: 0xffa860, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: DAY ? 0.0 : 0.7 });
  const sconce = (x, y, z, normal, intensity = 0, big = false) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.08), black);
    s.position.set(x, y, z).addScaledVector(normal, 0.04); g.add(s);
    const w = big ? 1.5 : 0.5, h = big ? 1.5 : 0.75;
    for (const dir of [1, -1]) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(w, h), big ? coneMatOut : coneMat);
      c.position.set(x, y + dir * (h / 2 + 0.07), z).addScaledVector(normal, 0.012);
      c.lookAt(c.position.clone().add(normal));
      if (dir < 0) c.rotateZ(Math.PI);
      c.renderOrder = 4; g.add(c);
    }
    if (intensity > 0) {
      const L = new THREE.PointLight(0xffb873, intensity * (DAY ? 0.0 : 1), 7, 2);
      L.position.set(x, y, z).addScaledVector(normal, 0.35); g.add(L); lights.push(L);
    }
  };
  const nZ = new THREE.Vector3(0, 0, 1), nZin = new THREE.Vector3(0, 0, -1), nX = new THREE.Vector3(1, 0, 0);
  // iznad uzglavlja
  sconce(bx0 + 0.12, 1.78, Z - 0.045, nZin);
  sconce(bx1 - 0.1, 1.78, Z - 0.045, nZin);
  const bedL = new THREE.PointLight(0xffb873, DAY ? 0.7 : 1.9, 4.5, 2); bedL.position.set(bcx, 1.78, Z - 0.42); g.add(bedL); lights.push(bedL);
  // vanjske svjetiljke lijevo i desno od ulaza – široki topli snopovi po oblozi, kao na noćnim fotografijama
  sconce(-3.15, 2.15, Z + 0.065, nZ, 6, true);
  sconce(0.35, 2.15, Z + 0.065, nZ, 6, true);
  sconce(XW + 0.065, 2.15, 0.6, nX, 0, true);

  /* ---------- okrugli stol i stolice uz staklo ---------- */
  const oakSolid = std({ map: oakTex, roughness: 0.5, color: 0xe8c9a0 });
  const TX = 0.2, TZ = -1.12;
  const tbl = cyl(0.42, 0.42, 0.035, oakSolid, TX, 1.16, TZ, 40); tbl.receiveShadow = true;
  for (let i = 0; i < 3; i++) {                       // tri kose crne noge
    const a = i * 2.094 + 0.4;
    const leg = cyl(AQUA ? 0.022 : 0.016, AQUA ? 0.016 : 0.016, 0.78, AQUA ? oakSolid : black, TX + Math.cos(a) * 0.17, 0.78, TZ + Math.sin(a) * 0.17, 8);
    leg.rotation.z = -Math.cos(a) * 0.3; leg.rotation.x = Math.sin(a) * 0.3;
  }
  const mat2 = std({ map: fabricTexture([46, 40, 34], 191, 0.35), roughness: 1 });
  for (const [px, pz, ry] of [[TX - 0.2, TZ - 0.02, 0], [TX + 0.2, TZ + 0.04, 0]]) {
    RB(0.3, 0.008, 0.22, 0.003, mat2, px, 1.182, pz, ry);
    cyl(0.1, 0.075, 0.012, std({ color: 0x1c1c1e, roughness: 0.3 }), px, 1.193, pz, 24);
    cyl(0.03, 0.022, 0.09, std({ color: 0xdfe8e8, roughness: 0.05, transparent: true, opacity: 0.35 }), px, 1.23, pz + 0.16, 12);
  }
  const velvet = std({ color: AQUA ? 0x5c5a59 : 0x6b5d54, roughness: 0.92, side: THREE.DoubleSide });
  const chair = (x, z, ry) => {
    const c = new THREE.Group(); c.position.set(x, FLOOR, z); c.rotation.y = ry;
    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.08, 0.46, 3, 0.03), velvet); seat.position.y = 0.48; c.add(seat);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.32, 24, 1, true, Math.PI * 0.65, Math.PI * 0.7), velvet);
    back.position.set(0, 0.72, 0.06); back.rotation.y = Math.PI; c.add(back);
    for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.46, 6), black); l.position.set(lx, 0.23, lz); c.add(l);
    }
    c.traverse((o) => { o.castShadow = true; });
    g.add(c);
  };
  chair(TX - 0.62, TZ - 0.02, -Math.PI / 2 + 0.15);      // naslon prema krevetu
  chair(TX + 0.5, TZ + 0.12, Math.PI / 2 - 0.2);         // naslon prema kupaonici
  if (AQUA) {                                              // ovčje krzno prebačeno preko naslona
    const fur = std({ map: fabricTexture([236, 230, 218], 201, 0.5), roughness: 1 });
    RB(0.2, 0.5, 0.46, 0.09, fur, TX - 0.62 - 0.24, FLOOR + 0.78, TZ - 0.02, 0.15);
    RB(0.2, 0.5, 0.46, 0.09, fur, TX + 0.5 + 0.24, FLOOR + 0.78, TZ + 0.12, -0.2);
  }

  /* ---------- zavjese od lana skupljene uz stupove ---------- */
  const curtainMat = std({ map: fabricTexture(AQUA ? [132, 108, 90] : [176, 164, 150], 79, 0.12), roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.96 });
  const curtain = (w, x, z, ry) => {
    const geo = new THREE.PlaneGeometry(w, TOP - FLOOR - 0.05, 48, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / w) * Math.PI * 7) * 0.045);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, curtainMat); m.position.set(x, (FLOOR + TOP) / 2, z); m.rotation.y = ry; m.castShadow = true; g.add(m);
  };
  curtain(0.45, X0 + 0.14, Z - 0.32, Math.PI / 2);
  curtain(0.45, X0 + 0.32, -Z + 0.14, 0);
  curtain(0.4, -1.75, -Z + 0.14, 0);
  curtain(0.45, BX - 0.3, -Z + 0.14, 0);

  /* ---------- stropna rasvjeta ---------- */
  const dlMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd7a8).multiplyScalar(DAY ? 2.2 : 8) });
  for (const [x, z] of [[-3.5, -0.7], [-3.4, 0.7], [-1.8, -0.9], [-0.6, -0.7], [0.3, 0.1], [-1.5, 0.5], [1.8, -1.0], [1.8, 0.8]]) {
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), dlMat);
    d.rotation.x = Math.PI / 2; d.position.set(x, TOP - 0.015, z); g.add(d);
  }
  const ceilLight = (x, z, I, c = 0xffbf80, dist = 9) => { const L = new THREE.PointLight(DAY ? 0xfff1dd : c, I * (DAY ? 0.75 : 1.8), DAY ? dist : dist * 1.3, 2); L.position.set(x, TOP - 0.35, z); g.add(L); lights.push(L); };
  ceilLight(-3.0, -0.2, 5.5);
  ceilLight(-0.3, 0.3, 3.4);
  ceilLight(1.8, 0.0, 2.4, 0xffd9b0, 5);

  /* ---------- svjetlo koje kroz staklo pada na šumsko tlo ---------- */
  const spill = (x, y, z, tx, tz, I) => {
    const S = new THREE.SpotLight(0xffb36c, I, 16, 0.95, 1, 1.7);
    S.position.set(x, y, z); S.target.position.set(tx, 0, tz);
    S.castShadow = true; S.shadow.mapSize.set(1024, 1024); S.shadow.bias = -0.0008; S.shadow.radius = 6;
    S.shadow.camera.near = 0.3; S.shadow.camera.far = 18;
    g.add(S, S.target); lights.push(S);
  };
  if (!DAY) {
    spill(-3.9, 2.85, 0.0, -9, 0, 36);
    spill(-2.45, 2.85, -1.2, -2.45, -7.5, 34);
  }

  /* ---------- namještaj na terasi ---------- */
  const sling = std({ color: 0x2a2d2f, roughness: 0.7 });
  const tchair = (x, z, ry) => {
    const c = new THREE.Group(); c.position.set(x, 0.38, z); c.rotation.y = ry;
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.02, 0.5), sling); s1.position.y = 0.44; s1.rotation.x = -0.08; c.add(s1);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.6, 0.02), sling); s2.position.set(0, 0.76, 0.26); s2.rotation.x = -0.18; c.add(s2);
    for (const lx of [-0.28, 0.28]) {
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.55), black); a.position.set(lx, 0.64, 0.02); c.add(a);
      for (const lz of [-0.22, 0.24]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.64, 0.03), black); l.position.set(lx, 0.32, lz); c.add(l); }
    }
    c.traverse((o) => { o.castShadow = true; });
    g.add(c);
  };
  tchair(3.6, 0.75, Math.PI);
  tchair(4.35, -0.5, -Math.PI / 2 - 0.3);
  cyl(0.33, 0.33, 0.02, black, 3.85, 1.08, 0.0, 30);
  cyl(0.025, 0.025, 0.7, black, 3.85, 0.73, 0.0, 8);

  /* ---------- tanka topla linija koja pri dolasku prijeđe preko kuće ---------- */
  const exterior = new Set([deckMat, sling, black]);
  cache.forEach((m, k) => { if (k[0] === 'c') exterior.add(m); });
  const patched = new Set();
  g.traverse((o) => {
    if (!o.isMesh) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
      if (!m.isMeshStandardMaterial || patched.has(m)) return;
      patched.add(m);
      patchFire(m, !exterior.has(m));
    });
  });

  g.updateMatrixWorld(true);
  const ep = [];
  const tv = new THREE.Vector3();
  boxes.forEach((m) => {
    const e = new THREE.EdgesGeometry(m.geometry);
    const a = e.attributes.position;
    for (let i = 0; i < a.count; i++) { tv.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); ep.push(tv.x, tv.y, tv.z); }
    e.dispose();
  });
  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
  const edges = new THREE.LineSegments(edgeGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uFront: FX.uFront, uGlow: FX.uGlow, uFxTime: FX.uTime },
    vertexShader: `varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uFront, uGlow, uFxTime; varying vec3 vW;
      void main(){
        float h = vW.y - uFront;
        float a = smoothstep(0.35, 0.0, h) * exp(min(h, 0.) * 1.6);
        float fl = 0.7 + 0.3 * sin(uFxTime * 21. + vW.x * 7. + vW.z * 5.);
        gl_FragColor = vec4(${EDGE_COLOR} * a * uGlow * (0.85 + 0.15 * fl), 1.);
      }`,
  }));
  edges.frustumCulled = false; edges.renderOrder = 9; g.add(edges);

  // nekoliko iskri uz frontu
  const NS = 50, sp = new Float32Array(NS * 3), ss = new Float32Array(NS);
  for (let i = 0; i < NS; i++) {
    const LX = XT - X0, t = Math.random() * 2 * (LX + 2 * Z);
    let x, z;
    if (t < LX) { x = X0 + t; z = Z + 0.15; } else if (t < LX + 2 * Z) { x = XT + 0.15; z = Z - (t - LX); }
    else if (t < 2 * LX + 2 * Z) { x = XT - (t - LX - 2 * Z); z = -Z - 0.15; } else { x = X0 - 0.15; z = -Z + (t - 2 * LX - 2 * Z); }
    sp.set([x, 0, z], i * 3); ss[i] = Math.random();
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  sparkGeo.setAttribute('seed', new THREE.BufferAttribute(ss, 1));
  const sparkMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uFront: FX.uFront, uGlow: FX.uGlow, uFxTime: FX.uTime, px: { value: 1 } },
    vertexShader: `attribute float seed; uniform float uFront, uGlow, uFxTime, px; varying float vA;
      void main(){
        float life = fract(seed * 13.7 + uFxTime * (0.45 + seed * 0.6));
        vec3 p = position;
        p.y = max(0.1, uFront - 0.3 + life * (1.2 + seed * 1.6));
        p.x += sin(life * 8. + seed * 40.) * 0.18; p.z += cos(life * 6. + seed * 30.) * 0.18;
        vA = (1. - life) * uGlow;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_PointSize = (1.6 + seed * 2.) * px * (1. - life * .5) * (7. / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d);
      gl_FragColor = vec4(${SPARK_COLOR} * a * vA, 1.); }`,
  });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false; sparks.renderOrder = 9; g.add(sparks);

  /* ---------- Aqua: plavi rub koji teče oko obrisa kućice kao voda ---------- */
  // boja ruba po elementu: vatra crvena, voda plava, zemlja zelena, zrak sivkast
  const OUTLINE = { ignis: [0xff0a04, 0xff2a10], aqua: [0x004dff, 0x33b8ff], terra: [0x12a83a, 0x86f56a], aria: [0x8d98a8, 0xe2e9f2] };
  const oc = OUTLINE[opts.outline] || OUTLINE.aqua;
  let outlineMat = null;
  if (AQUA || opts.outline) {
    const yb = 0.36, yt = TOP + 0.3, o = 0.07;
    const xa = X0 - o, xb = XT + o, za = -Z - o - 0.03, zb = Z + o + 0.03;
    const loops = [
      [[xa, yt, za], [xb, yt, za], [xb, yt, zb], [xa, yt, zb], [xa, yt, za]],      // rub krova
      [[xa, yb, za], [xb, yb, za], [xb, yb, zb], [xa, yb, zb], [xa, yb, za]],      // rub poda
      [[xa, yb, za], [xa, yt, za]], [[xa, yb, zb], [xa, yt, zb]],                    // uglovi
      [[xb, yb, za], [xb, yt, za]], [[xb, yb, zb], [xb, yt, zb]],
      [[XW, yb, za], [XW, yt, za]], [[XW, yb, zb], [XW, yt, zb]],
    ];
    const pos = [], nor = [], uu = [], idx = [];
    const RAD = 0.028, SEG = 8;
    let u0 = 0;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3();
    loops.forEach((loop) => {
      for (let k = 0; k < loop.length - 1; k++) {
        a.fromArray(loop[k]); b.fromArray(loop[k + 1]); d.subVectors(b, a);
        const L = d.length(); d.normalize();
        n1.set(0, 1, 0); if (Math.abs(d.y) > 0.9) n1.set(1, 0, 0);
        n1.cross(d).normalize(); n2.crossVectors(d, n1);
        const steps = Math.max(2, Math.ceil(L / 0.25));
        const base = pos.length / 3;
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          for (let j = 0; j <= SEG; j++) {
            const ang = (j / SEG) * Math.PI * 2, cx = Math.cos(ang), sy = Math.sin(ang);
            const nx = n1.x * cx + n2.x * sy, ny = n1.y * cx + n2.y * sy, nz = n1.z * cx + n2.z * sy;
            pos.push(a.x + d.x * L * t + nx * RAD, a.y + d.y * L * t + ny * RAD, a.z + d.z * L * t + nz * RAD);
            nor.push(nx, ny, nz); uu.push(u0 + L * t);
          }
        }
        for (let i = 0; i < steps; i++) for (let j = 0; j < SEG; j++) {
          const p0 = base + i * (SEG + 1) + j, p1 = p0 + SEG + 1;
          idx.push(p0, p1, p0 + 1, p1, p1 + 1, p0 + 1);
        }
        u0 += L;
      }
      u0 += 1.7;
    });
    const og = new THREE.BufferGeometry();
    og.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    og.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    og.setAttribute('aU', new THREE.Float32BufferAttribute(uu, 1));
    og.setIndex(idx);
    const outline = new THREE.Mesh(og, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { time: FX.uTime, glow: FX.uGlow, rain: FX.uRain, base: { value: opts.outline ? 0.1 : 0.55 }, strength: { value: opts.outline ? ({ aria: 0.8, ignis: 0.9 }[opts.outline] || 1.1) : 1 },
        colA: { value: new THREE.Color(oc[0]) }, colB: { value: new THREE.Color(oc[1]) } },
      vertexShader: `attribute float aU; uniform float time; varying float vU; varying vec3 vN; varying vec3 vV;
        void main(){
          vU = aU;
          // rub se lagano mreška i deblja kako val prolazi
          float swell = 0.5 + 0.5 * sin(aU * 2.1 - time * 2.6);
          vec3 p = position + normal * (0.012 * swell + 0.006 * sin(aU * 9. + time * 4.));
          vec4 w = modelMatrix * vec4(p, 1.);
          vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `uniform float time, glow, rain, strength, base; uniform vec3 colA, colB; varying float vU; varying vec3 vN; varying vec3 vV;
        void main(){
          float flow = 0.5 + 0.5 * sin(vU * 2.1 - time * 2.6);
          float flow2 = 0.5 + 0.5 * sin(vU * 5.7 + time * 1.4);
          float wave = pow(flow, 3.) * 0.85 + flow2 * 0.2;
          float glint = pow(max(0., sin(vU * 27. - time * 8.)), 14.);
          vec3 col = mix(colA, colB, wave);
          float rimL = 0.55 + 0.45 * pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.);
          float k = (base + wave * 1.5 + glint * 1.2) * rimL * (1.0 + glow * 1.5 + rain * 0.5);
          gl_FragColor = vec4(col * k * 0.85 * strength, 1.);
        }`,
    }));
    outline.frustumCulled = false; outline.renderOrder = 9;
    outlineMat = outline.material;
    g.add(outline);
  }

  /* ---------- animacija ---------- */
  const update = (time, cam) => {
    // klizna vrata kupaonice
    const cx = cam.x / S, cz = cam.z / S;      // kamera u mjerama modela
    const d = Math.hypot(cx - BX, cz);
    const inRoom = cx > X0 && cx < XW && Math.abs(cz) < Z ? 1 : 0;
    const near = cx > X0 - 0.2 && cx < XW + 0.2 && cz > -Z - 0.2 && cz < Z + 0.9 ? 1 : 0;
    GLASS_INSIDE.value += (near - GLASS_INSIDE.value) * 0.08;
    const open = THREE.MathUtils.smoothstep(2.3 - d, 0, 1.2) * inRoom;
    bathDoor.position.z += (open * 0.97 - bathDoor.position.z) * 0.12;
    // para u tušu
    steam.forEach((s) => {
      const life = (time * 0.11 + s.userData.o) % 1;
      s.position.set(RAIN.x + Math.sin(life * 5 + s.userData.o * 20) * 0.22, FLOOR + 0.25 + life * 2.2, RAIN.z + Math.cos(life * 4 + s.userData.o * 13) * 0.18 + life * 0.3);
      const sc = 0.45 + life * 1.0; s.scale.set(sc, sc, sc);
      s.material.opacity = Math.sin(life * Math.PI) * 0.1;
    });
  };

  // u zajedničkoj šumi u kuće se ne ulazi, pa unutarnja svjetla nisu potrebna
  if (opts.noLights || opts.lite) lights.forEach((l) => { l.removeFromParent(); if (l.target) l.target.removeFromParent(); });
  // kućica koja se vidi samo izdaleka: jedno toplo svjetlo iznutra umjesto cijele rasvjete
  if (opts.lite) {
    const L = new THREE.PointLight(0xffbf80, 9, 11, 2);
    L.position.set(-1.6, TOP - 0.55, 0); g.add(L);
  }
  // cijeli model je uvećan: prostor iznutra i kućica izvana djeluju stvarnije
  g.scale.setScalar(S);

  return { group: g, glassMats, envMats, door, lights, update, sparkMat, outlineMat };
}
