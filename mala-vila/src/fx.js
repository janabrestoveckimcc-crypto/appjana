// Zajednički efekti: tanka linija svjetla koja pri dolasku prijeđe preko kuće
// (topla za vatru, hladna i svjetlucava za vodu).
import * as THREE from 'three';
import { AQUA, DAY } from './theme.js';

export const FX = {
  uFront: { value: -3 },   // visina fronte (m)
  uGlow: { value: 0 },     // jačina vala
  uTime: { value: 0 },
  uIgnite: { value: 0 },
  uRain: { value: 0 },     // jačina kiše (Aqua)
};

const WASH = AQUA
  ? `vec3 c = vec3(0.55, 0.82, 1.0);
     float shimmer = 0.6 + 0.4 * sin(w.x * 9. + w.z * 7. + t * 6.);
     return (c * lick * 0.5 * shimmer + vec3(0.85, 0.96, 1.0) * core * 1.3) * glow;`
  : `vec3 c = mix(vec3(1.0, 0.15, 0.01), vec3(1.0, 0.46, 0.08), lick * lick);
     return (c * lick * 0.16 + vec3(1.0, 0.62, 0.26) * core * 0.3) * glow;`;

export const FX_GLSL = `
float fxH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fxN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(fxH(i), fxH(i+vec2(1,0)), f.x), mix(fxH(i+vec2(0,1)), fxH(i+vec2(1,1)), f.x), f.y); }
float fxFbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++){ v += a*fxN(p); p *= 2.03; a *= .5; } return v; }
vec3 fxWash(vec3 w, float front, float glow, float t){
  if (glow < 0.002) return vec3(0.);
  float nz = fxFbm(vec2(w.x + w.z * 0.7, w.y * 0.6) * 1.3 + vec2(0., -t * 0.8));
  float h = w.y - front + (nz - 0.5) * 0.18;
  float lick = smoothstep(0.5, 0.0, abs(h));
  float core = smoothstep(0.1, 0.0, abs(h));
  ${WASH}
}`;

// boja užarenih bridova i iskri/kapljica uz frontu
export const EDGE_COLOR = AQUA ? 'vec3(0.7, 0.9, 1.0) * 1.6' : 'vec3(1.0, 0.5, 0.14) * 0.85';
export const SPARK_COLOR = AQUA ? 'vec3(0.8, 0.95, 1.0) * 2.2' : 'vec3(1., .5, .14) * 1.5';

// koliko svjetla neba ulazi u interijer (noću gotovo ništa, danju puno)
const HEMI_IN = DAY ? 'vec3( 0.62, 0.6, 0.56 )' : 'vec3( 0.16, 0.13, 0.1 )';

// Dodaje val standardnom materijalu. interior = prigušeno svjetlo neba.
export function patchFire(m, interior = false) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFront = FX.uFront; sh.uniforms.uGlow = FX.uGlow; sh.uniforms.uFxTime = FX.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFxW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFxW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    let fs = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vFxW; uniform float uFront, uGlow, uFxTime;\n${FX_GLSL}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += fxWash(vFxW, uFront, uGlow, uFxTime);');
    if (interior) {
      fs = fs.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(
        'getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )',
        `getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal ) * ${HEMI_IN}`));
    }
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => (interior ? 'fx-int' : 'fx-ext');
}
