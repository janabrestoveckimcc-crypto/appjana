// Filmska obrada: bloom, toplinsko titranje iznad vatre, vinjeta, zrno.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) },
    heatPos: { value: new THREE.Vector2(-9, -9) }, heatAmt: { value: 0 }, heatSize: { value: 0.2 },
    fade: { value: 0 }, intro: { value: 1 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float time, heatAmt, heatSize, fade, intro; uniform vec2 res, heatPos; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
    void main(){
      vec2 uv = vUv;
      // toplinsko titranje: stupac iznad ognjišta
      vec2 asp = vec2(res.x / res.y, 1.);
      vec2 d = (uv - heatPos) * asp;
      float col = exp(-pow(d.x / (heatSize * .55), 2.)) * smoothstep(-heatSize * .2, heatSize * .6, d.y) * exp(-max(d.y, 0.) / (heatSize * 2.6));
      float m = col * heatAmt;
      vec2 off = vec2(n(uv * 38. + vec2(0., -time * 3.1)) - .5, n(uv * 31. + vec2(4., -time * 2.4)) - .5) * .012 * m;
      uv += off;
      // lagana kromatska aberacija prema rubovima
      vec2 cc = uv - .5; float r2 = dot(cc, cc);
      vec3 c;
      c.r = texture2D(tDiffuse, uv + cc * r2 * .006).r;
      c.g = texture2D(tDiffuse, uv).g;
      c.b = texture2D(tDiffuse, uv - cc * r2 * .006).b;
      // vinjeta i zrno
      float vig = smoothstep(.95, .25, length(cc * vec2(1.05, 1.2)));
      c *= mix(.62, 1., vig);
      float g = h(vUv * res + fract(time * 7.13) * 100.) - .5;
      c += g * .028;
      // uvod: zatamnjeno i blago desaturirano
      float l = dot(c, vec3(.299, .587, .114));
      c = mix(c, vec3(l) * .55, intro * .55);
      c *= 1. - fade;
      gl_FragColor = vec4(c, 1.);
    }`,
};

export function createPost(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 2 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.55, 0.65, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const final = new ShaderPass(FinalShader);
  composer.addPass(final);
  return { composer, bloom, final };
}
