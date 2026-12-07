// Staza, kućice, ognjište, kada i putanja kamere.
// Ignis (zadano): šuma u kojoj se vide četiri kućice → Ignis → krug oko njega → ulaz → kuhinja → tuš → krevet.
// Aqua (?kuca=aqua): dnevna šetnja oko i kroz Aquu.
import * as THREE from 'three';
import { AQUA, MULTI } from './theme.js';

export const EYE = 1.66;          // visina očiju na tlu
export const S = 1.2;             // mjerilo kućice: cijeli model je uvećan da prostor djeluje stvarno
export const FLOOR = 0.41;        // pod kućice u mjerama modela (prije uvećanja)
export const DOOR_X = -1.55;      // ulazna vrata u drvenoj oblozi (prednja strana, +z), u mjerama modela

// tlocrt kućice u mjerama modela: staklo na kraju (X0), cijeloj stražnjoj strani (-z) i u kutu tuša
export const HOUSE = { X0: -4.5, XW: 2.6, XT: 5.1, Z: 1.7, TOP: 3.12, BX: 1.0, CX: 0.3, DECK_Z0: -2.05, DECK_Z1: 2.75 };
// iste mjere u svijetu (uvećane) – za kameru, vrata i šumu
export const WORLD = { X0: -4.5 * S, XW: 2.6 * S, XT: 5.1 * S, Z: 1.7 * S, CX: 0.3 * S, DOOR_X: DOOR_X * S, FLOOR: FLOOR * S };
const DXW = WORLD.DOOR_X;

// Ignis: ognjište sprijeda desno, kada pred staklenim krajem.
// Aqua: nema ognjišta; kada je na platformi sprijeda desno, do nje vodi odvojak staze.
export const FIRE = AQUA ? new THREE.Vector3(999, 0, 999) : new THREE.Vector3(5.4, 0, 6.8);
export const TUB = AQUA ? new THREE.Vector3(6.2, 0, 7.2) : new THREE.Vector3(-9.6, 0, 1.2);
export const SWING = null;

// Četiri elementa uz stazu: Aria, Aqua i Terra stoje uz put, okrenute vratima prema njemu; Ignis je na kraju.
export const AQUA_SITE = { id: 'aqua', x: -36, z: 17, ry: Math.PI / 4 };
export const SITES = MULTI ? [
  { id: 'ignis', x: 0, z: 0, ry: 0 },
  { id: 'aria', x: -38.6, z: 50.5, ry: -2.476 },
  AQUA_SITE,
  { id: 'terra', x: -8.3, z: 24.4, ry: -2.367 },
] : [{ id: AQUA ? 'aqua' : 'ignis', x: 0, z: 0, ry: 0 }];

// pješačka staza (x, z) – vijuga između stabala do vrata zadnje kućice
export const PATH_XZ = [
  [-58, 50], [-50, 44], [-43, 38.5], [-36, 31.8], [-29.5, 27], [-24, 21.5], [-19, 17.5],
  [-14.6, 13.2], [-10.6, 9.9], [-6.8, 6.9], [-3.9, 5.7], [DXW, 4.75], [DXW, 3.95],
];
// odvojak do ognjišta (Ignis) ili do kade (Aqua)
export const FIRE_PATH_XZ = AQUA ? [[DXW, 4.75], [1.0, 5.9], [3.9, 6.7]] : [[DXW, 4.75], [1.3, 6.1], [3.9, 6.6]];
// odvojci do vrata ostalih kućica
export const EXTRA_PATHS = MULTI ? [
  [[-46, 40.9], [-42.9, 43.8], [-39.9, 46.0]],
  [[-29.5, 27], [-32.2, 24.2], [-34.4, 21.6]],
  [[-17, 15.55], [-13.3, 18.2], [-10.0, 20.0]],
] : [];

// udaljenost točke od najbliže platforme kućice
export function distToDecks(x, z) {
  let best = Infinity;
  for (const s of SITES) {
    const dx = x - s.x, dz = z - s.z, c = Math.cos(s.ry), sn = Math.sin(s.ry);
    const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
    best = Math.min(best, Math.hypot(Math.max(-4.9 * S - lx, 0, lx - 5.5 * S), Math.max(-2.05 * S - lz, 0, lz - 2.75 * S)));
  }
  return best;
}

const v = (x, y, z) => new THREE.Vector3(x, y, z);
const F = FLOOR * S + 1.62;                               // visina očiju u kući
const H = (x, y, z) => v(x * S, y * S, z * S);            // točka kuće (mjere modela → svijet)
const I = (x, z, dy = 0) => v(x * S, F + dy, z * S);      // položaj kamere u kući

function buildKeys() {
  const K = [];
  const add = (p, t, w = 1, chapter = null) => K.push({ p, t, w, chapter });

  // 1) šuma: stazom pokraj Arije, Aque i Terre
  add(v(-52.5, EYE, 45.8), v(-42, 1.9, 44.2), 1, 'suma');
  add(v(-47.2, EYE, 41.9), v(-39.5, 1.8, 49.2), 1.25, 'aria');
  add(v(-41.5, EYE, 37.3), v(-37, 1.7, 27), 1.1);
  add(v(-35.4, EYE, 31.3), v(-36, 1.7, 18.5), 1.3, 'aqua');
  add(v(-28.8, EYE, 26.3), v(-21, 1.8, 22.5), 1.1);
  add(v(-23.0, EYE, 20.6), v(-9.3, 1.8, 23.6), 1.3, 'terra');
  add(v(-17.4, EYE, 15.8), v(-4, 1.8, 3), 1.15, 'svjetlo');
  add(v(-12.9, EYE, 11.6), v(-3.2, 1.6, 1.4), 1.5);

  // 2) jedan krug oko Ignisa (elipsa)
  const rx = 13.2, rz = 10.9, a0 = THREE.MathUtils.degToRad(140);
  const steps = 13, last = steps - 1;
  for (let i = 0; i <= last; i++) {
    const a = a0 + (i / steps) * Math.PI * 2;
    const p = v(WORLD.CX + Math.cos(a) * rx, 0, 0.3 + Math.sin(a) * rz);
    const back = Math.max(0, -Math.sin(a));                     // stražnja, staklena strana – malo više
    p.y = EYE + 0.1 + back * 0.5;
    const t = v(WORLD.CX, 1.8, 0).lerp(p.clone().setY(1.5), 0.12);
    const flat = p.clone().setY(0);
    const nearFire = Math.max(0, 1 - flat.distanceTo(FIRE) / 7.5);
    t.lerp(v(FIRE.x - 1.2, 0.9, FIRE.z - 1.0), nearFire * 0.75);
    const nearTub = Math.max(0, 1 - flat.distanceTo(TUB) / 7.5);
    t.lerp(v(TUB.x + 1.6, 1.3, TUB.z - 0.2), nearTub * 0.9);
    let ch = null;
    if (i === 1) ch = 'kada';
    if (i === 3) ch = 'krug';
    if (i === 9) ch = 'vatra';
    add(p, t, i === 1 ? 1.5 : (i >= 9 && i <= 10 ? 1.25 : 0.82), ch);
  }

  // 3) prema vratima u drvenoj oblozi
  add(v(-3.9, EYE, 7.8), H(DOOR_X + 0.3, 1.7, 1.7), 1.3, 'prag');
  add(v(DXW - 0.05, EYE + 0.08, 5.9), H(DOOR_X, 1.8, 0), 1.6);
  add(I(DOOR_X, 2.5), H(DOOR_X + 0.3, 1.7, -1.4), 2.2);

  // 4) interijer: kuhinja → kupaonica s tušem → krevet uz staklo
  add(I(-1.4, -0.45), H(0.05, 1.45, 1.6), 2.6, 'unutra');
  add(I(-0.45, -0.1), H(2.2, 1.5, -0.2), 2.8);
  add(I(1.42, 0.3), H(2.05, 1.45, -1.5), 3.4, 'tus');
  add(I(1.62, 0.12), H(1.85, 1.4, 1.55), 3.4);
  add(I(0.2, -0.1), H(-3.0, 1.3, 0.2), 2.8);
  add(I(-1.2, -0.45, -0.02), H(-3.8, 1.2, 0.3), 2.6, 'pogled');
  add(I(-1.75, -0.75, -0.04), H(-4.7, 1.35, -0.5), 3.0);
  return K;
}

// Aqua: druga šetnja – krug u suprotnom smjeru (prvo kada, pa terasa, zrcalna stražnja strana i stakleni kraj),
// unutra najprije krevet, zatim kuhinja i tuš, a kraj je za stolom uz staklo s pogledom na šumu.
function buildKeysAqua() {
  const K = [];
  const add = (p, t, w = 1, chapter = null) => K.push({ p, t, w, chapter });

  add(v(-22.6, EYE, 20.4), v(-12, 1.9, 11), 1, 'staza');
  add(v(-17.2, EYE, 15.6), v(-4, 1.8, 3), 1.1);
  add(v(-12.9, EYE, 11.6), v(-2.0, 1.6, 1.6), 1.5, 'aqua');

  const rx = 13.2, rz = 10.9, a0 = THREE.MathUtils.degToRad(125);
  const steps = 13, last = 12;
  for (let i = 0; i <= last; i++) {
    const a = a0 - (i / steps) * Math.PI * 2;
    const p = v(WORLD.CX + Math.cos(a) * rx, 0, 0.3 + Math.sin(a) * rz);
    const back = Math.max(0, -Math.sin(a));
    p.y = EYE + 0.05 + back * 0.35 - (i === 1 ? 0.35 : 0);       // kod lokve na stazi malo niže
    const t = v(WORLD.CX, 1.7, 0).lerp(p.clone().setY(1.5), 0.1);
    const nearTub = Math.max(0, 1 - p.clone().setY(0).distanceTo(TUB) / 7.5);
    t.lerp(v(TUB.x - 1.4, 1.1, TUB.z - 0.4), nearTub * 0.9);
    let ch = null;
    if (i === 2) ch = 'kada';
    if (i === 5) ch = 'terasa';
    if (i === 8) ch = 'odraz';
    add(p, t, i === 2 || i === 3 ? 1.5 : (i >= 7 && i <= 9 ? 1.0 : 0.8), ch);
  }

  add(v(-3.9, EYE, 7.8), H(DOOR_X + 0.3, 1.7, 1.7), 1.3);
  add(v(DXW - 0.05, EYE + 0.08, 5.9), H(DOOR_X, 1.8, 0), 1.6);
  add(I(DOOR_X, 2.5), H(DOOR_X - 0.4, 1.6, -1.4), 2.2);

  add(I(-1.35, -0.25), H(-3.9, 1.1, 0.7), 2.6, 'krevet');
  add(I(-1.95, -0.9, -0.03), H(-4.8, 1.3, -0.3), 2.8);
  add(I(-1.2, -0.5), H(0.05, 1.45, 1.6), 2.8, 'kuhinja');
  add(I(-0.45, -0.1), H(2.2, 1.5, -0.2), 2.8);
  add(I(1.42, 0.3), H(2.05, 1.45, -1.5), 3.4, 'tus');
  add(I(1.55, 0.2), H(1.85, 1.4, 1.55), 3.0);
  add(I(0.15, 0.0), H(0.2, 1.3, -2.6), 2.8);
  add(I(-0.8, -0.2, -0.02), H(0.5, 1.15, -3.4), 2.6, 'ptice');
  return K;
}

export const KEYS = AQUA ? buildKeysAqua() : buildKeys();

export class Route {
  constructor() {
    this.pos = new THREE.CatmullRomCurve3(KEYS.map((k) => k.p), false, 'centripetal', 0.5);
    this.tgt = new THREE.CatmullRomCurve3(KEYS.map((k) => k.t), false, 'centripetal', 0.5);
    // trajanje dionice = duljina × težina (interijer sporije, šuma ujednačeno)
    const n = KEYS.length - 1;
    const d = [];
    for (let i = 0; i < n; i++) {
      const len = KEYS[i].p.distanceTo(KEYS[i + 1].p) + KEYS[i].t.distanceTo(KEYS[i + 1].t) * 0.25;
      d.push(Math.max(1.2, len) * KEYS[i].w);
    }
    const total = d.reduce((a, b) => a + b, 0);
    this.cum = [0];
    d.forEach((x) => this.cum.push(this.cum[this.cum.length - 1] + x / total));
    this.n = n;
    // nagibi za monotonu kubičnu interpolaciju (napredak → položaj na ruti): brzina se mijenja postupno
    const dk = [];
    for (let i = 0; i < n; i++) dk.push(1 / (this.cum[i + 1] - this.cum[i]));
    this.m = [dk[0]];
    for (let i = 1; i < n; i++) this.m.push((2 * dk[i - 1] * dk[i]) / (dk[i - 1] + dk[i]));
    this.m.push(dk[n - 1]);
    this.chapters = [];
    KEYS.forEach((k, i) => k.chapter && this.chapters.push({ id: k.chapter, at: this.cum[i] }));
  }
  // napredak 0..1 → parametar krivulje
  t(s) {
    s = THREE.MathUtils.clamp(s, 0, 1);
    let i = 0;
    while (i < this.n - 1 && s > this.cum[i + 1]) i++;
    const h = this.cum[i + 1] - this.cum[i], u = (s - this.cum[i]) / h, u2 = u * u, u3 = u2 * u;
    const y = i * (2 * u3 - 3 * u2 + 1) + h * this.m[i] * (u3 - 2 * u2 + u) + (i + 1) * (3 * u2 - 2 * u3) + h * this.m[i + 1] * (u3 - u2);
    return Math.min(1, Math.max(0, y / this.n));
  }
  sample(s, outP, outT) {
    const t = this.t(s);
    this.pos.getPoint(t, outP);
    this.tgt.getPoint(t, outT);
  }
  // sve točke kamere (za izbjegavanje stabala)
  samples(count = 600) {
    return this.pos.getPoints(count);
  }
}
