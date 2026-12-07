// Dva načina iste stranice, bira se adresom:
//   (bez dodatka)  šetnja šumom u kojoj se vide četiri kućice, do zadnje – Ignisa (vatra, sumrak) – i kroz nju
//   ?kuca=aqua     Aqua (voda, dan)
import * as THREE from 'three';

const q = new URLSearchParams(location.search).get('kuca');
export const MODE = q === 'aqua' ? 'aqua' : 'ignis';
export const AQUA = MODE === 'aqua';
export const MULTI = !AQUA;        // šuma s četiri kućice
export const OVERVIEW = false;     // raniji način sa zasebnom zajedničkom šumom više se ne koristi
export const EMBED = false;
export const DAY = AQUA;
export const NAME = AQUA ? 'Aqua' : 'Ignis';

// smjer iz kojeg sja sunce (dan) – slijeva, na stakleni kraj i koso po drvenoj oblozi
export const SUN_DIR = new THREE.Vector3(-0.6, 0.76, 0.24).normalize();
