// Hot tub s jacuzzijem prema fotografijama s malavila.com: okrugla crna kada na drvenoj platformi,
// peć na drva s dimnjakom od inoksa, stepenice – i vodena para koja se diže u hladan zrak.
import * as THREE from 'three';
import { deckTexture, slatTexture, wispTexture, fabricTexture } from './textures.js';
import { TUB } from './route.js';
import { FX } from './fx.js';
import { AQUA, DAY } from './theme.js';
import { SWING } from './route.js';

export class HotTub {
  constructor(scene) {
    const g = this.group = new THREE.Group();
    g.position.copy(TUB);
    scene.add(g);
    this.envMats = [];
    const std = (o) => new THREE.MeshStandardMaterial(o);
    const black = std({ color: 0x0e0e0f, roughness: 0.45, metalness: 0.4 });
    const add = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };

    // platforma
    const deck = deckTexture(); deck.repeat.set(3.6 / 1.2, 3.2 / 1.2);
    const deckMat = std({ map: deck, roughness: 0.8, color: 0xa8917f });
    const dark = std({ color: 0x121212, roughness: 0.8 });
    const DY = 0.2;
    if (AQUA && SWING) {
      // duga platforma za kadu i ljuljačku, kao na fotografiji s weba
      deck.repeat.set(7.2 / 1.2, 3.5 / 1.2);
      add(new THREE.BoxGeometry(7.2, DY - 0.04, 3.5), [dark, dark, deckMat, dark, dark, dark], -1.45, (DY + 0.04) / 2, 0.1);
      this.addSwing(g, SWING.x - TUB.x, DY, SWING.z - TUB.z, std, black);
    } else {
      add(new THREE.BoxGeometry(3.7, DY - 0.04, 3.2), [dark, dark, deckMat, dark, dark, dark], 0.15, (DY + 0.04) / 2, 0);
    }

    // kada
    const R = 0.98, Ht = 0.95, top = DY + Ht;
    const slat = slatTexture(); slat.repeat.set(4, 1);
    const slatMat = std({ map: slat, roughness: 0.55, color: 0x8c8c8c });
    add(new THREE.CylinderGeometry(R, R, Ht, 64, 1, true), slatMat, 0, DY + Ht / 2, 0);
    add(new THREE.TorusGeometry(R - 0.03, 0.055, 12, 64), black, 0, top, 0).rotation.x = Math.PI / 2;
    for (const y of [DY + 0.12, top - 0.14]) add(new THREE.TorusGeometry(R + 0.005, 0.012, 6, 64), black, 0, y, 0, false).rotation.x = Math.PI / 2;
    const inner = add(new THREE.CylinderGeometry(R - 0.08, R - 0.08, 0.5, 48, 1, true),
      std({ color: 0x0a1516, roughness: 0.4, side: THREE.BackSide, emissive: 0x0b3a3a, emissiveIntensity: 0.6 }), 0, top - 0.25, 0, false);
    inner.receiveShadow = false;

    // voda: mjehurići, pjena i meko svjetlo ispod površine
    this.water = add(new THREE.CircleGeometry(R - 0.08, 64), new THREE.ShaderMaterial({
      uniforms: { time: FX.uTime },
      vertexShader: `varying vec2 vP; varying vec3 vW; void main(){ vP = position.xy / ${(R - 0.08).toFixed(2)}; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float time; varying vec2 vP; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++){ v += a*n(p); p *= 2.1; a *= .5; } return v; }
        void main(){
          float r = length(vP);
          // mlaznice na četiri strane
          float jets = 0.;
          for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708 + .6; jets += smoothstep(.55, 0., length(vP - vec2(cos(a), sin(a)) * .55)); }
          float f1 = fbm(vP * 4. + vec2(time * .7, -time * .5));
          float f2 = fbm(vP * 10. - vec2(time * 1.1, time * .8));
          float foam = smoothstep(.5, .78, f1 * .55 + f2 * .45 + jets * .2);
          vec3 deep = vec3(.012, .06, .065), lit = vec3(.09, .40, .40);
          vec3 col = mix(deep, lit, clamp((1. - r * r) * .75 + f1 * .3, 0., 1.));
          col = mix(col, vec3(.82, .93, .92), foam * .8);
          // odsjaj neba pod niskim kutom
          vec3 V = normalize(cameraPosition - vW);
          float fr = pow(1. - max(V.y, 0.), 4.);
          col += vec3(.03, .07, .2) * fr * (.6 + .4 * f2);
          gl_FragColor = vec4(col * 1.25, 1.);
        }`,
    }), 0, top - 0.11, 0, false);
    this.water.rotation.x = -Math.PI / 2;

    // stepenice
    add(new THREE.BoxGeometry(0.9, 0.3, 0.72), slatMat, -0.15, DY + 0.15, R + 0.36);
    add(new THREE.BoxGeometry(0.9, 0.3, 0.36), slatMat, -0.15, DY + 0.45, R + 0.18);
    // složeni ručnik na stepenici
    add(new THREE.BoxGeometry(0.34, 0.07, 0.24), std({ map: fabricTexture([244, 242, 236], 171, 0.07), roughness: 1 }), -0.35, DY + 0.335, R + 0.52);

    // peć na drva s dimnjakom od inoksa
    const SX = R + 0.5, SZ = -0.25;
    add(new THREE.BoxGeometry(0.62, 0.8, 0.6), slatMat, SX, DY + 0.4, SZ);
    add(new THREE.BoxGeometry(0.66, 0.04, 0.64), black, SX, DY + 0.82, SZ);
    this.doorMat = new THREE.MeshBasicMaterial({ color: 0xff7a28 });
    add(new THREE.PlaneGeometry(0.2, 0.12), this.doorMat, SX, DY + 0.42, SZ + 0.302, false);
    add(new THREE.BoxGeometry(0.26, 0.2, 0.01), black, SX, DY + 0.42, SZ + 0.3, false);
    const inox = std({ color: 0xc9cdd0, roughness: 0.28, metalness: 0.95, envMapIntensity: 2.4 });
    this.envMats.push(inox);
    add(new THREE.CylinderGeometry(0.07, 0.07, 1.9, 20), inox, SX, DY + 0.84 + 0.95, SZ - 0.1);
    add(new THREE.CylinderGeometry(0.11, 0.075, 0.08, 20), inox, SX, DY + 2.78, SZ - 0.1);
    add(new THREE.ConeGeometry(0.13, 0.08, 20), inox, SX, DY + 2.9, SZ - 0.1);
    this.chimTop = new THREE.Vector3(SX, DY + 2.95, SZ - 0.1);

    // lanterne sa svijećom
    const glass = std({ color: 0xffe2b8, roughness: 0.2, transparent: true, opacity: 0.25 });
    const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb45a).multiplyScalar(5) });
    this.lanternLights = [];
    for (const [x, z, s] of [[-1.35, 1.15, 1], [-1.05, 1.35, 0.72]]) {
      add(new THREE.BoxGeometry(0.2 * s, 0.03, 0.2 * s), black, x, DY + 0.015, z);
      add(new THREE.BoxGeometry(0.17 * s, 0.3 * s, 0.17 * s), glass, x, DY + 0.03 + 0.15 * s, z, false);
      add(new THREE.BoxGeometry(0.2 * s, 0.03, 0.2 * s), black, x, DY + 0.045 + 0.3 * s, z);
      add(new THREE.SphereGeometry(0.03 * s, 8, 8), flame, x, DY + 0.12 * s, z, false);
    }
    this.light = new THREE.PointLight(0xffb070, DAY ? 0 : 3.4, 7.5, 2);
    this.light.position.set(-1.2, DY + 0.5, 1.25);
    g.add(this.light);

    // vodena para
    const tex = [wispTexture(181), wispTexture(187)];
    this.steam = [];
    for (let i = 0; i < 34; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex[i % 2], color: 0xcfd6da, transparent: true, opacity: 0, depthWrite: false, rotation: Math.random() * 6.28 }));
      sp.userData = { o: Math.random(), a: Math.random() * 6.28, r: Math.sqrt(Math.random()) * 0.75, sp: 0.75 + Math.random() * 0.5 };
      sp.renderOrder = 7;
      g.add(sp);
      this.steam.push(sp);
    }
    // tanak dim iz dimnjaka
    this.smoke = [];
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex[0], color: 0x8a8c92, transparent: true, opacity: 0, depthWrite: false, rotation: Math.random() * 6.28 }));
      sp.userData = { o: i / 8 };
      sp.renderOrder = 7; g.add(sp); this.smoke.push(sp);
    }
    this.top = top;
  }

  // vrtna ljuljačka s nadstrešnicom, okrenuta prema kući
  addSwing(g, x, y, z, std, black) {
    const s = new THREE.Group(); s.position.set(x, y, z); s.rotation.y = Math.PI;
    const canvasMat = std({ color: 0xcfc6b4, roughness: 0.95, side: THREE.DoubleSide });
    const cushion = std({ color: 0xbdb3a0, roughness: 1 });
    const rod = (ax, ay, az, bx, by, bz, r = 0.022) => {
      const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz), d = b.clone().sub(a);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), black);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      m.castShadow = true; s.add(m); return m;
    };
    const TOPY = 1.95;
    for (const sx of [-1.12, 1.12]) { rod(sx, 0, -0.8, sx, TOPY, 0); rod(sx, 0, 0.8, sx, TOPY, 0); rod(sx, 0.02, -0.8, sx, 0.02, 0.8, 0.018); }
    rod(-1.12, TOPY, 0, 1.12, TOPY, 0, 0.026);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.025, 1.35), canvasMat);
    roof.position.set(0, TOPY + 0.12, 0.05); roof.rotation.x = -0.1; roof.castShadow = true; s.add(roof);
    // sjedalo visi s gornje grede i lagano se njiše
    const seat = this.swingSeat = new THREE.Group(); seat.position.set(0, TOPY, 0); s.add(seat);
    const part = (w, h, d, mat, px, py, pz, rx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(px, py, pz); m.rotation.x = rx; m.castShadow = true; seat.add(m); };
    part(1.9, 0.05, 0.62, black, 0, -1.42, 0);
    part(1.84, 0.12, 0.58, cushion, 0, -1.34, 0);
    part(1.84, 0.5, 0.12, cushion, 0, -1.05, -0.3, -0.18);
    for (const sx of [-0.95, 0.95]) for (const sz of [-0.26, 0.26]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.4, 6), black); m.position.set(sx, -0.7, sz); seat.add(m);
    }
    g.add(s);
  }

  update(time) {
    const fl = 0.82 + Math.sin(time * 9.1) * 0.08 + Math.sin(time * 17.3 + 1.0) * 0.06;
    this.light.intensity = (DAY ? 0 : 3.4) * fl;
    if (this.swingSeat) this.swingSeat.rotation.x = Math.sin(time * 0.9) * 0.035;
    this.doorMat.color.setRGB(1.8 * fl, 0.75 * fl, 0.2 * fl);
    for (const sp of this.steam) {
      const u = sp.userData;
      const life = (time * 0.085 * u.sp + u.o) % 1;
      const wind = life * life;
      sp.position.set(
        Math.cos(u.a) * u.r * (1 + life * 0.8) + wind * 1.1 + Math.sin(time * 0.6 + u.a * 3) * 0.12 * life,
        this.top - 0.05 + life * 3.6,
        Math.sin(u.a) * u.r * (1 + life * 0.8) - wind * 0.5 + Math.cos(time * 0.5 + u.a * 2) * 0.12 * life);
      const sc = 0.55 + life * 2.0; sp.scale.set(sc, sc * 1.25, sc);
      sp.material.rotation += 0.0015 * (u.a > 3.14 ? 1 : -1);
      sp.material.opacity = Math.pow(Math.sin(Math.min(1, life * 1.15) * Math.PI), 0.8) * 0.1;
    }
    for (const sp of this.smoke) {
      const life = (time * 0.07 + sp.userData.o) % 1;
      sp.position.set(this.chimTop.x + life * life * 1.4, this.chimTop.y + life * 3.2, this.chimTop.z - life * life * 0.6);
      const sc = 0.25 + life * 1.5; sp.scale.set(sc, sc, sc);
      sp.material.opacity = Math.sin(life * Math.PI) * 0.12;
    }
  }
}
