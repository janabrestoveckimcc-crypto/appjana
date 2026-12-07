import * as THREE from 'three';
import { Route, FIRE, WORLD, SITES } from './route.js';
import { buildForest } from './forest.js';
import { buildCabin } from './cabin.js';
import { FirePit, CursorSparks } from './fire.js';
import { HotTub } from './tub.js';
import { Water, WaterOverlay } from './water.js';
import { createPost } from './post.js';
import { FX } from './fx.js';
import { AQUA, OVERVIEW, MULTI, DAY, NAME, SUN_DIR, EMBED, MODE } from './theme.js';

const $ = (s) => document.querySelector(s);
const nextFrame = () => new Promise((r) => { requestAnimationFrame(() => r()); setTimeout(r, 40); });
const setLoad = (p) => { $('#loadPct').textContent = Math.round(p * (OVERVIEW ? 0.4 : 1)); };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Sav tekst je preuzet sa službenog weba malavila.com (hrvatska verzija).
const EL_AQUA = 'Mudrost elementa vode je da ona teče. Voda se kreće bez napora i preuzima oblik onoga što je sadrži.';
const EL_IGNIS = 'Element vatre, poznat po svojim transformativnim i pročišćujućim karakteristikama, simbolizira transformaciju i regeneraciju, sagorijevajući staro kako bi napravio mjesto za novo.';
const EL_ALL = 'Četiri male kuće stopljene su šumom i povezane stazom koja vijuga oko drveća. Aria, Ignis, Terra i Aqua gotovo nestaju u šumi odražavajući svoje okruženje.';
const CHAPTERS = OVERVIEW ? {
  suma: ['Četiri elementa', 'Četiri male kuće stopljene su šumom i povezane stazom koja vijuga oko drveća.'],
  aqua: ['Aqua', EL_AQUA],
  ignis: ['Ignis', EL_IGNIS],
} : AQUA ? {
  staza: ['Šetnje po selu i šumi', 'Prošećite kroz Stari Glog za 50-ak minuta ili krenite neistraženom stazom kroz šumu i uživajte u prekrasnoj prirodi satima.'],
  aqua: ['Aqua', 'Mudrost elementa vode je da ona teče. Voda se kreće bez napora i preuzima oblik onoga što je sadrži.'],
  kada: ['Hot tub i jacuzzi na otvorenom', 'Hot tub s jacuzzijem može se rezervirati tijekom vašeg boravka.'],
  terasa: ['Privatna terasa', 'Vanjski i unutarnji prostor za sjedenje'],
  odraz: ['Četiri elementa', 'Aria, Ignis, Terra i Aqua gotovo nestaju u šumi odražavajući svoje okruženje.'],
  krevet: ['Bračni krevet', 'Posteljina od 100% pamuka · Podno grijanje · Besplatan WiFi'],
  kuhinja: ['Kuhinja', 'Noćenje uključuje kolač dobrodošlice, besplatan čaj i kava, svježa voda u boci.'],
  tus: ['Kupaonica', 'Papuče i ogrtači · Sušilo za kosu · Toaletne potrepštine'],
  ptice: ['Promatranje ptica', 'Opustite se na svojoj terasi i samo pogledajte prema nebu.'],
} : {
  suma: ['Četiri elementa', 'Četiri male kuće stopljene su šumom i povezane stazom koja vijuga oko drveća.'],
  aria: ['Aria', 'Element zraka s kvalitetama lakoće, jasnoće i kretanja, simbolizira komunikaciju, dah i život.'],
  aqua: ['Aqua', EL_AQUA],
  terra: ['Terra', 'Element zemlje povezan je sa stabilnošću, podrškom, njegom, prehranjivanjem i obiljem.'],
  staza: ['Čarolija šume vas čeka', 'Dobro došli u šumsku čaroliju. Uživajte u smirenijem ritmu života.'],
  svjetlo: ['Dolazak u prirodu je dolazak kući.', 'Četiri male kuće stopljene su šumom i povezane stazom koja vijuga oko drveća.'],
  kada: ['Hot tub i jacuzzi na otvorenom', 'Hot tub s jacuzzijem može se rezervirati tijekom vašeg boravka.'],
  krug: ['Ignis', 'Element vatre, poznat po svojim transformativnim i pročišćujućim karakteristikama, simbolizira transformaciju i regeneraciju, sagorijevajući staro kako bi napravio mjesto za novo.'],
  vatra: ['Logorska vatra', 'Gosti Male Vile mogu se opustiti, ali i okrijepiti u šetnji šumom, vožnji biciklom, večerima uz logorsku vatru, čitanju i wellnessu ispod krošnja.'],
  prag: ['Privatna terasa', 'Opustite se na svojoj terasi i samo pogledajte prema nebu.'],
  unutra: ['Kuhinja', 'Štednjak i mikrovalna pećnica · Mini bar · Kava i čaj'],
  tus: ['Kupaonica', 'Papuče i ogrtači · Sušilo za kosu · Toaletne potrepštine'],
  pogled: ['Bračni krevet', 'Posteljina od 100% pamuka · Podno grijanje · Besplatan WiFi'],
};
const LEAD = OVERVIEW ? EL_ALL : AQUA
  ? 'Mudrost elementa vode je da ona teče. Voda se kreće bez napora i preuzima oblik onoga što je sadrži.'
  : 'Element vatre, poznat po svojim transformativnim i pročišćujućim karakteristikama, simbolizira transformaciju i regeneraciju, sagorijevajući staro kako bi napravio mjesto za novo.';
const PHOTOS = OVERVIEW ? ['Aqua', 'Ignis-at-night', 'Aqua-4', 'Terrace-header', 'Aqua-3', 'Ignis-7'] : AQUA
  ? ['Aqua', 'Aqua-4', 'Aqua-3', 'Aqua-2', 'Aqua-at-night']
  : ['Ignis-at-night', 'Ignis-10', 'Terrace-header', 'Ignis-7', 'Ignis-9', 'Ignis-2', 'Ignis-4'];

// oznaka iznad naslova: u šumi ime imanja u boji elementa kućice o kojoj tekst govori, kod Ignisa „Ignis"
const KICKER = (AQUA || OVERVIEW) ? {} : {
  suma: ['Mala Vila', '#f3e8d6'], aria: ['Mala Vila', '#dfe7f0'], aqua: ['Mala Vila', '#86ccff'], terra: ['Mala Vila', '#93e68c'],
  staza: ['Mala Vila', '#f3e8d6'], svjetlo: ['Mala Vila', '#f3e8d6'],
};
function setKicker(id) {
  const k = KICKER[id];
  $('#chKicker').textContent = k ? k[0] : NAME;
  if (k) $('#chapter').style.setProperty('--k', k[1]); else $('#chapter').style.removeProperty('--k');
}

function applyThemeText() {
  document.body.classList.toggle('aqua', AQUA);
  document.body.classList.toggle('suma', OVERVIEW);
  document.body.classList.toggle('embed', EMBED);
  document.title = OVERVIEW ? 'Mala Vila' : `${NAME} · Mala Vila`;
  $('#startLabel').textContent = `Walk through ${NAME}`;
  $('#bookLabel').textContent = `Rezerviraj ${NAME}`;
  setKicker(Object.keys(CHAPTERS)[0]);
  $('#infoName').textContent = OVERVIEW ? 'Četiri elementa' : NAME;
  $('#infoLead').textContent = LEAD;
  const first = Object.values(CHAPTERS)[0];
  $('#chTitle').textContent = first[0];
  $('#chText').textContent = first[1];
}

async function init() {
  applyThemeText();
  // uvijek kreni od početka staze, i nakon ponovnog učitavanja stranice
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  document.body.classList.add('locked');
  scrollTo(0, 0);

  /* ---------- renderer, scena, kamera ---------- */
  const canvas = $('#scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  // razlučivost iscrtavanja: najviše oko 2,4 milijuna točaka na početku, pa se po potrebi još spušta
  let pixelRatio = Math.min(devicePixelRatio, 1.5, Math.max(0.75, Math.sqrt(2.4e6 / (innerWidth * innerHeight))));
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = DAY ? 1.0 : 1.35;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.05, 600);

  if (DAY) {
    // sunčan dan u šumi: toplo sunce kroz krošnje, plavo nebo, zelenkasta izmaglica u daljini
    scene.fog = new THREE.FogExp2(0xc4d6b4, 0.0058);
    scene.add(new THREE.HemisphereLight(0xd6e8ff, 0x8a7d52, 1.75));
    const sun = new THREE.DirectionalLight(0xfff0d2, 7.0);
    const center = OVERVIEW ? new THREE.Vector3(-24, 0, 22) : new THREE.Vector3(-5, 0, 5);
    const ext = OVERVIEW ? 60 : 36;
    sun.position.copy(center).addScaledVector(SUN_DIR, 90);
    sun.target.position.copy(center);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    const sc = sun.shadow.camera;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 10; sc.far = 220;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.5;
    scene.add(sun, sun.target);
  } else {
    // plavi sat
    // zlatni sat: nisko toplo sunce kroz stabla, duge sjene po tlu, kućice već svijetle iznutra
    scene.fog = new THREE.FogExp2(0x6f6a8a, 0.009);
    scene.add(new THREE.HemisphereLight(0x7f95dd, 0x6a5038, 2.6));
    const sun = new THREE.DirectionalLight(0xffa866, 6);
    const center = new THREE.Vector3(-20, 0, 25), ext = 64;
    sun.position.set(center.x - 0.6 * 110, 0.36 * 110, center.z - 0.75 * 110);
    sun.target.position.copy(center);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    const sc = sun.shadow.camera;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 10; sc.far = 260;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.5;
    scene.add(sun, sun.target);
  }

  setLoad(8); await nextFrame();
  const route = new Route();
  const manager = new THREE.LoadingManager();
  const loader = new THREE.TextureLoader(manager);

  const forest = buildForest(scene, route);
  setLoad(46); await nextFrame();
  const cabin = buildCabin(scene, loader, MULTI ? { outline: 'ignis' } : {});
  // zajednička šuma: druga kućica (Aqua) stoji uz stazu, okrenuta vratima prema njoj
  let cabin2 = null;
  const cabins = [cabin];
  // šuma s četiri elementa: Aria, Aqua i Terra stoje uz stazu i svijetle iznutra
  for (let i = 1; i < SITES.length; i++) {
    const c = buildCabin(scene, loader, { lite: true, outline: SITES[i].id });
    c.group.position.set(SITES[i].x, 0, SITES[i].z);
    c.group.rotation.y = SITES[i].ry;
    cabins.push(c);
    await nextFrame();
  }
  setLoad(66); await nextFrame();
  const fire = AQUA ? null : new FirePit(scene);
  const tub = new HotTub(scene);
  const water = AQUA ? new Water(scene) : null;
  setLoad(80); await nextFrame();

  // danju se sjene sunca izračunaju jednom (šuma miruje), pa šetnja ostaje glatka
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;

  // odraz šume u staklu, metalu i lokvama – snimka okoline bez kuće
  await new Promise((res) => { manager.onLoad = res; setTimeout(res, 2500); });
  const cubeRT = new THREE.WebGLCubeRenderTarget(DAY ? 1024 : 512, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.2, 300, cubeRT);
  cubeCam.position.set(-3.5, 1.9, 0.5);
  cabins.forEach((c) => { c.group.visible = false; });
  if (water) water.group.visible = false;
  if (fire) fire.update(0, camera);
  tub.update(0);
  cubeCam.update(renderer, scene);
  cabins.forEach((c) => { c.group.visible = true; });
  if (water) { water.group.visible = true; water.setEnv(cubeRT.texture); }
  cabins.forEach((c) => c.glassMats.forEach((m) => { m.uniforms.envMap.value = cubeRT.texture; }));
  [...cabins.flatMap((c) => c.envMats), ...tub.envMats].forEach((m) => { m.envMap = cubeRT.texture; m.needsUpdate = true; });
  renderer.shadowMap.needsUpdate = true;
  setLoad(92); await nextFrame();

  const { composer, bloom, final } = createPost(renderer, scene, camera);
  if (DAY) { bloom.threshold = 1.25; bloom.strength = 0.32; bloom.radius = 0.7; }

  // zagrij shadere
  const P = new THREE.Vector3(), T = new THREE.Vector3();
  route.sample(0, P, T); camera.position.copy(P); camera.lookAt(T);
  renderer.compile(scene, camera);
  composer.render();
  // zagrijavanje: po jedan kadar s više mjesta na ruti, da se sve teksture i sjenčanja pripreme
  // unaprijed i da tijekom šetnje nema zastoja kad nešto prvi put uđe u kadar
  for (const p of [0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.8, 0.88, 0.94, 1, 0]) {
    route.sample(p, P, T); camera.position.copy(P); camera.lookAt(T); camera.updateMatrixWorld();
    FX.uGlow.value = p > 0 && p < 0.3 ? 0.5 : 0; FX.uRain.value = p > 0 && p < 0.3 ? 0.5 : 0;
    composer.render();
    await nextFrame();
  }
  FX.uGlow.value = 0; FX.uRain.value = 0;
  // sjene su izračunate: nevidljive krošnje za sjenu više se ne iscrtavaju
  if (forest.gobo) forest.gobo.visible = false;
  setLoad(100);
  await nextFrame();

  // zajednička šuma: obje šetnje učitaju se unaprijed u pozadini, pa je prijelaz u kućicu trenutan
  const frames = {};
  if (OVERVIEW) {
    for (const [i, id] of ['ignis', 'aqua'].entries()) {
      const f = document.createElement('iframe');
      f.className = 'house-frame'; f.title = id; f.src = `?kuca=${id}&embed=1`;
      document.body.appendChild(f);
      frames[id] = f;
      await new Promise((res) => {
        const on = (e) => {
          if (e.data && e.data.src === 'mv' && e.data.type === 'ready' && e.data.id === id) { removeEventListener('message', on); res(); }
        };
        addEventListener('message', on);
        setTimeout(res, 120000);
      });
      $('#loadPct').textContent = 40 + (i + 1) * 30;
      await nextFrame();
    }
  }
  $('#loader').classList.add('done');

  /* ---------- UI ---------- */
  const overlay = AQUA ? new WaterOverlay($('#sparks'), $('#glow')) : new CursorSparks($('#sparks'), $('#glow'));
  let started = false;
  let introAmt = 1;

  const dots = $('#dots');
  route.chapters.forEach((c) => {
    const b = document.createElement('button');
    b.dataset.label = CHAPTERS[c.id][0];
    b.setAttribute('aria-label', CHAPTERS[c.id][0]);
    b.onclick = () => goTo(c.at + 0.001);
    dots.appendChild(b);
  });
  const gallery = $('#gallery');
  PHOTOS.forEach((n) => {
    const a = document.createElement('a'); a.href = `assets/photos/${n}.jpg`; a.target = '_blank';
    const img = document.createElement('img'); img.src = `assets/thumbs/${n}.jpg`; img.alt = `${NAME}, Mala Vila`; img.loading = 'lazy';
    a.appendChild(img); gallery.appendChild(a);
  });
  $('#infoBtn').onclick = () => $('#info').classList.add('open');
  $('#infoClose').onclick = () => $('#info').classList.remove('open');

  const maxScroll = () => document.documentElement.scrollHeight - innerHeight;
  const goTo = (p) => scrollTo({ top: p * maxScroll(), behavior: 'instant' });

  let autoWalk = 0;
  $('#ignisBtn').addEventListener('click', (e) => {
    if (started) return;
    started = true;
    const r = e.currentTarget.getBoundingClientRect();
    if (!OVERVIEW) overlay.burst(r.left + r.width / 2, r.top + r.height / 2);
    $('#intro').classList.add('gone');
    document.body.classList.remove('locked');
    scrollTo(0, 0); progress = 0; target = 0; lastScrollY = 0; pVel = 0;
    document.body.classList.add('walking');
    overlay.enabled = !OVERVIEW;
    autoWalk = 0.03;      // prvih nekoliko koraka samo od sebe
  });

  let holdDir = 0, holdT = 0;
  const nextChapter = (dir) => {
    const list = route.chapters.map((c) => c.at).concat([1]);
    let tg = dir > 0 ? list.find((a) => a > progress + 0.004) : [...list].reverse().find((a) => a < progress - 0.004);
    if (tg === undefined) tg = dir > 0 ? 1 : 0;
    goTo(tg + (dir > 0 ? 0.001 : 0));
  };
  const hold = (btn, dir) => {
    btn.addEventListener('pointerdown', () => { holdDir = dir; holdT = performance.now(); });
    btn.addEventListener('pointerup', () => { if (performance.now() - holdT < 260) nextChapter(dir); holdDir = 0; });
    btn.addEventListener('pointerleave', () => { holdDir = 0; });
  };
  hold($('#fwdBtn'), 1);
  hold($('#backBtn'), -1);

  // pogled mišem: blagi pomak + povlačenje
  let mx = 0.5, my = 0.5, dragging = false, dragYaw = 0, dragPitch = 0, lastX = 0, lastY = 0;
  let yaw = 0, pitch = 0;
  addEventListener('pointermove', (e) => {
    mx = e.clientX / innerWidth; my = e.clientY / innerHeight;
    if (dragging) {
      dragYaw += (e.clientX - lastX) * 0.0042;
      dragPitch += (e.clientY - lastY) * 0.0032;
      dragYaw = THREE.MathUtils.clamp(dragYaw, -1.3, 1.3);
      dragPitch = THREE.MathUtils.clamp(dragPitch, -0.5, 0.45);
      lastX = e.clientX; lastY = e.clientY;
    }
  });
  addEventListener('pointerdown', (e) => {
    const t = e.target;
    if (e.pointerType === 'mouse' && (t === canvas || t === document.documentElement || t === document.body || t.id === 'track')) {
      dragging = true; lastX = e.clientX; lastY = e.clientY; document.body.style.cursor = 'grabbing';
    }
  });
  addEventListener('pointerup', () => { dragging = false; document.body.style.cursor = ''; });

  /* ---------- zajednička šuma: klik na kućicu ili njezinu oznaku vodi u njezinu šetnju ---------- */
  let picks = [], hover = null, leaving = false;
  // Klik na kućicu: kamera odšeta stazom do mjesta s kojeg kreće šetnja te kućice,
  // a slika se pritom pretopi u njezinu (već učitanu) šetnju. Nema učitavanja ni reza.
  let glide = null, inHouse = null, active = !EMBED;
  const GATE = OVERVIEW ? {
    ignis: { at: route.cum[5], P: new THREE.Vector3(-22.6, 1.66, 20.4), T: new THREE.Vector3(-12, 1.9, 11) },
    aqua: { at: route.cum[2], P: new THREE.Vector3(-36.9, 1.66, 34.3), T: new THREE.Vector3(-36.3, 1.5, 19.5) },
  } : {};
  const go = (id) => {
    if (leaving || !frames[id]) return;
    leaving = true; hover = null;
    document.body.classList.remove('pick');
    document.body.classList.add('moving');
    const g = GATE[id];
    glide = { id, g, from: progress, t: 0, dur: THREE.MathUtils.clamp(Math.abs(g.at - progress) * 8, 1.8, 3.6), faded: false };
  };
  if (OVERVIEW) {
    addEventListener('message', (e) => {
      const d = e.data;
      if (!d || d.src !== 'mv' || d.type !== 'exit' || !inHouse) return;
      // povratak u šumu: šuma se opet iscrtava, a šetnja kućice se pretopi natrag
      const f = frames[inHouse];
      inHouse = null; glide = null; leaving = false;
      active = true; last = performance.now(); requestAnimationFrame(frame);
      f.classList.remove('show');
      setTimeout(() => f.contentWindow.postMessage({ src: 'mv', type: 'leave' }, '*'), 1600);
      document.body.classList.remove('moving');
      window.focus();
    });
  }
  if (OVERVIEW) {
    const mk = (id, cab, name, sub) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.9, 4.6), new THREE.MeshBasicMaterial({ visible: false }));
      box.position.set(0.3, 1.9, 0.2); cab.group.add(box);
      const el = document.createElement('button');
      el.className = `house-tag house-tag--${id}`;
      el.innerHTML = `<b>${name}</b><small>${sub}</small>`;
      el.onclick = () => go(id);
      document.body.appendChild(el);
      return { id, box, cab, el, k: 0.22, anchor: new THREE.Vector3(0.3, 4.3, 0) };
    };
    picks = [mk('ignis', cabin, 'Ignis', 'vatra'), mk('aqua', cabin2, 'Aqua', 'voda')];
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    let downX = 0, downY = 0;
    const onUi = (e) => e.target.closest && e.target.closest('button, a, aside');
    const pickAt = (e) => {
      ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(picks.map((p) => p.box))[0];
      return hit ? picks.find((p) => p.box === hit.object) : null;
    };
    addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
    addEventListener('pointermove', (e) => {
      hover = started && !leaving && !onUi(e) ? pickAt(e) : null;
      document.body.classList.toggle('pick', !!hover);
    });
    addEventListener('click', (e) => {
      if (!started || onUi(e) || Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const p = pickAt(e);
      if (p) go(p.id);
    });
    // na kraju šetnje ostaju samo dva gumba: Aqua i Ignis
    const out = $('#outro');
    out.innerHTML = '';
    for (const [id, name] of [['aqua', 'Aqua'], ['ignis', 'Ignis']]) {
      const b = document.createElement('button');
      b.className = `el el--ignis el--solo el--${id}`;
      b.innerHTML = `<span class="el-ring"></span><span>Walk through ${name}</span>`;
      b.onclick = () => go(id);
      out.appendChild(b);
    }
  }

  /* ---------- oznake iznad četiri kućice ---------- */
  const ELEMENT = { ignis: 'vatra', aria: 'zrak', aqua: 'voda', terra: 'zemlja' };
  const tags = MULTI ? SITES.map((st, i) => {
    const el = document.createElement('div');
    el.className = `house-tag house-tag--${st.id}`;
    el.innerHTML = `<b>${st.id[0].toUpperCase() + st.id.slice(1)}</b><small>${ELEMENT[st.id]}</small>`;
    document.body.appendChild(el);
    return { el, cab: cabins[i], anchor: new THREE.Vector3(0.3, 4.5, 0), on: false };
  }) : [];

  /* ---------- petlja ---------- */
  let progress = 0, target = 0, last = performance.now(), time = 0, lastScrollY = 0, pVel = 0;
  // meko praćenje scrolla: bez naglog kretanja i zaustavljanja
  const follow = (cur, tgt, smoothTime, dt) => {
    const om = 2 / smoothTime, x = om * dt, ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = cur - tgt, tmpv = (pVel + om * change) * dt;
    pVel = (pVel - om * tmpv) * ex;
    return tgt + (change + tmpv) * ex;
  };
  let stepPhase = 0, walkAmt = 0, chapterId = null;
  let washOn = false, washT = 0;
  let endShown = false;
  const prevP = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const UPV = new THREE.Vector3(0, 1, 0);
  const fireTop = FIRE.clone().setY(1.2);
  let frameCount = 0, manual = false, fakeNow = 0, qT = 0, qN = 0, qHold = 0, qSlow = 0;

  function setChapter(id) {
    if (id === chapterId) return;
    chapterId = id;
    const el = $('#chapter');
    el.classList.add('swap');
    setTimeout(() => {
      setKicker(id);
      $('#chTitle').textContent = CHAPTERS[id][0];
      $('#chText').textContent = CHAPTERS[id][1];
      el.classList.remove('swap');
    }, 380);
    [...dots.children].forEach((b, i) => b.classList.toggle('on', route.chapters[i].id === id));
  }

  function frame(now) {
    const rawDt = now - last;
    const dt = Math.min(0.05, Math.max(0, rawDt / 1000)); last = now; time += dt;
    FX.uTime.value = time;

    // automatsko pokretanje i držanje gumba
    if (autoWalk > 0) { const step = Math.min(autoWalk, dt * 0.012); autoWalk -= step; scrollBy(0, step * maxScroll()); }
    if (holdDir && performance.now() - holdT > 260) scrollBy(0, holdDir * dt * maxScroll() * 0.022);

    if (glide) {
      // šetnja do kućice ne ovisi o scrollu
      glide.t += dt;
      const u = Math.min(1, glide.t / glide.dur), e = u * u * (3 - 2 * u);
      progress = glide.from + (glide.g.at - glide.from) * e;
      if (!glide.faded && u > 0.6) {
        glide.faded = true;
        frames[glide.id].classList.add('show');
        frames[glide.id].contentWindow.postMessage({ src: 'mv', type: 'enter' }, '*');
      }
      if (glide.t > glide.dur + 1.7 && !inHouse) {
        // pretapanje je gotovo: šuma miruje dok smo u kućici
        inHouse = glide.id; active = false;
        goTo(glide.g.at); target = progress = glide.g.at; pVel = 0; lastScrollY = scrollY;
        frames[glide.id].contentWindow.focus();
      }
    } else {
      target = started ? THREE.MathUtils.clamp(scrollY / Math.max(1, maxScroll()), 0, 1) : 0;
      progress = follow(progress, target, 0.5, dt);
      if (Math.abs(target - progress) < 1e-5 && Math.abs(pVel) < 1e-5) progress = target;
    }

    // Aqua: kapljice lete ekranom dok se scrolla
    const dScroll = scrollY - lastScrollY; lastScrollY = scrollY;
    if (AQUA && started && Math.abs(dScroll) > 0.5 && Math.abs(dScroll) < 4000) overlay.kick(Math.abs(dScroll), Math.sign(dScroll));

    // završni kadar šetnje: sučelje se makne i ostane samo jedan gumb
    const ending = started && progress > 0.992;
    if (ending !== endShown) { endShown = ending; document.body.classList.toggle('ended', endShown); }
    route.sample(progress, P, T);
    if (glide) {
      // zadnji dio šetnje poravna pogled točno s prvim kadrom šetnje kućice
      const b = smooth(0.35, 1, glide.t / glide.dur);
      P.lerp(glide.g.P, b); T.lerp(glide.g.T, b);
    }
    const moved = P.distanceTo(prevP); prevP.copy(P);
    const speed = moved / Math.max(dt, 1e-4);
    walkAmt += (THREE.MathUtils.clamp(speed / 1.4, 0, 1) - walkAmt) * (1 - Math.exp(-dt * 4));
    stepPhase += Math.min(moved, 0.2) * (Math.PI * 2 / 1.5);
    // bez poskakivanja u hodu: pri brzom scrollu ono postaje podrhtavanje
    const bob = 0, sway = 0;

    // uvod: kamera lagano diše na početku staze
    const idle = started ? 0 : 1;
    camera.position.set(P.x + Math.sin(time * 0.3) * 0.08 * idle, P.y + bob + Math.sin(time * 0.5) * 0.03 * idle, P.z);
    camera.lookAt(T);
    camera.translateX(sway);

    if (!dragging) { dragYaw *= Math.exp(-dt * 0.9); dragPitch *= Math.exp(-dt * 0.9); }
    const tYaw = -(mx - 0.5) * 0.22 * (started ? 1 : 0.4) - dragYaw;
    const tPitch = -(my - 0.5) * 0.12 * (started ? 1 : 0.4) - dragPitch;
    yaw += (tYaw - yaw) * (1 - Math.exp(-dt * 3));
    pitch += (tPitch - pitch) * (1 - Math.exp(-dt * 3));
    camera.rotateOnWorldAxis(UPV, yaw);
    camera.rotateX(pitch);
    const cp = camera.position;
    const inside = cp.x > WORLD.X0 && cp.x < WORLD.XW && Math.abs(cp.z) < WORLD.Z;

    // ulazna vrata se otvaraju dok prilazimo
    const dDoor = Math.hypot(cp.x - WORLD.DOOR_X, cp.z - WORLD.Z);
    if (!OVERVIEW) cabin.door.rotation.y = smooth(0, 2.2, 4.4 - dDoor) * 1.5;

    // dolazak: tanka linija svjetla prijeđe preko kuće (Ignis topla, Aqua hladna uz kratak pljusak)
    const dHouse = Math.hypot(cp.x - WORLD.CX, cp.z);
    if (!OVERVIEW && started && !washOn && !endShown && progress < (MULTI ? 0.55 : 0.35) && dHouse < 16.5) { washOn = true; washT = 0; }
    if (washOn && progress < 0.02) washOn = false;
    if (washOn) washT += dt;
    const w = washOn ? washT / 4.2 : 2;
    FX.uFront.value = -1.4 + smooth(0, 1, w) * 6.8;
    FX.uGlow.value = washOn ? smooth(0, 0.12, w) * (1 - smooth(0.75, 1.25, w)) : 0;
    if (AQUA) {
      // ljetni pljusak: krene pri dolasku, traje desetak sekundi i stane; pod krovom ga nema
      const rainT = washOn && !inside ? smooth(0, 2.5, washT) * (1 - smooth(11, 17, washT)) : 0;
      FX.uRain.value += (rainT - FX.uRain.value) * (1 - Math.exp(-dt * 2));
      water.update(cp);
    }

    // u kući je kut pogleda malo širi, pa prostor djeluje prostranije
    const fovT = inside ? 66 : 58;
    if (Math.abs(camera.fov - fovT) > 0.02) { camera.fov += (fovT - camera.fov) * (1 - Math.exp(-dt * 2.2)); camera.updateProjectionMatrix(); }

    for (const tg of tags) {
      tmp.copy(tg.anchor); tg.cab.group.localToWorld(tmp);
      const dist = tmp.distanceTo(cp);
      tmp.project(camera);
      const on = started && !endShown && !inside && tmp.z < 1 && Math.abs(tmp.x) < 1.02 && Math.abs(tmp.y) < 1.02 && dist > 11 && dist < 58;
      if (on !== tg.on) { tg.on = on; tg.el.style.opacity = on ? 1 : 0; }
      if (on) tg.el.style.transform = `translate(-50%, -100%) translate(${((tmp.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px)`;
    }

    if (fire) fire.update(time, camera);
    tub.update(time);
    if (!OVERVIEW) cabin.update(time, cp);

    // zajednička šuma: oznake iznad kućica i obrub koji se pali pod pokazivačem
    if (OVERVIEW) {
      for (const p of picks) {
        p.k += ((hover === p ? 1 : 0.16) - p.k) * (1 - Math.exp(-dt * 6));
        p.cab.outlineMat.uniforms.strength.value = p.k * 2.6;
        tmp.copy(p.anchor); p.cab.group.localToWorld(tmp);
        const dist = tmp.distanceTo(cp);
        tmp.project(camera);
        const on = started && !leaving && !endShown && tmp.z < 1 && Math.abs(tmp.x) < 1.02 && Math.abs(tmp.y) < 1.02 && dist < 62;
        p.el.style.opacity = on ? 1 : 0;
        p.el.style.pointerEvents = on ? 'auto' : 'none';
        p.el.style.transform = `translate(-50%, -100%) translate(${((tmp.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((-tmp.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px)`;
        p.el.classList.toggle('on', hover === p);
      }
    }

    // toplinsko titranje iznad vatre (samo Ignis)
    if (fire) {
      const dFire = cp.distanceTo(FIRE);
      tmp.copy(fireTop).project(camera);
      const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.3 && Math.abs(tmp.y) < 1.3 ? 1 : 0;
      final.uniforms.heatPos.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5 - 0.05);
      final.uniforms.heatAmt.value = vis * THREE.MathUtils.clamp(1.2 - dFire / 22, 0, 1);
      final.uniforms.heatSize.value = THREE.MathUtils.clamp(2.2 / dFire, 0.04, 0.5);
    }
    final.uniforms.time.value = time;
    introAmt += ((started ? 0 : 1) - introAmt) * (1 - Math.exp(-dt * 1.4));
    final.uniforms.intro.value = introAmt * (DAY ? 0.12 : 0.25);
    final.uniforms.fade.value *= Math.exp(-dt * 1.8);

    // UI
    if (started) {
      let id = route.chapters[0].id;
      for (const c of route.chapters) if (progress >= c.at - 0.002) id = c.id;
      setChapter(id);
      $('#progress i').style.width = `${progress * 100}%`;
      $('#outro').classList.toggle('show', endShown);
    }

    overlay.frame(dt);
    composer.render();

    // prilagodba razlučivosti: ako kadrovi kasne, razlučivost iscrtavanja se postupno spušta
    frameCount++;
    if (rawDt > 150 || manual) { qT = 0; qN = 0; qSlow = 0; } else { qT += rawDt; qN++; }
    if (qT >= 1300) {
      const f = (qN * 1000) / qT; qT = 0; qN = 0;
      // tek dva spora mjerenja zaredom spuštaju razlučivost (jedan zastoj ili skriveni prozor ne smiju)
      qSlow = f < 50 && !document.hidden ? qSlow + 1 : 0;
      if (qSlow >= 2 && pixelRatio > 0.6 && now > qHold && !glide) {
        pixelRatio = Math.max(0.6, pixelRatio * 0.82);
        renderer.setPixelRatio(pixelRatio); resize();
        qHold = now + 2600; qSlow = 0;
      }
    }
    if (active && !manual) requestAnimationFrame(frame);
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(innerWidth, innerHeight);
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    final.uniforms.res.value.set(s.x, s.y);
    const px = renderer.getPixelRatio() * (innerHeight / 900);
    if (fire) fire.setPixelRatio(renderer.getPixelRatio(), innerHeight);
    cabin.sparkMat.uniforms.px.value = px;
    forest.emberMat.uniforms.px.value = px; forest.flyMat.uniforms.px.value = px;
  }
  addEventListener('resize', resize);
  resize();
  if (EMBED) {
    // ugrađena šetnja: čeka u pozadini i kreće tek kad je zajednička šuma pozove
    const startAt = AQUA ? route.chapters.find((c) => c.id === 'aqua').at : 0;
    const say = (type) => parent.postMessage({ src: 'mv', type, id: MODE }, '*');
    addEventListener('message', (e) => {
      const d = e.data;
      if (!d || d.src !== 'mv') return;
      if (d.type === 'enter') {
        started = true;
        $('#intro').classList.add('gone');
        document.body.classList.remove('locked', 'ended');
        document.body.classList.add('walking');
        goTo(startAt); progress = target = startAt; pVel = 0; lastScrollY = scrollY;
        washOn = false; washT = 0; FX.uRain.value = 0; endShown = false; introAmt = 0;
        overlay.enabled = true;
        final.uniforms.fade.value = 0;
        if (!active) { active = true; last = performance.now(); requestAnimationFrame(frame); }
      }
      if (d.type === 'leave') active = false;
    });
    $('.brand').addEventListener('click', (e) => { e.preventDefault(); say('exit'); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') say('exit'); });
    say('ready');
  } else {
    final.uniforms.fade.value = 1;
    requestAnimationFrame(frame);
  }

  // za provjeru u pregledniku
  window.__ignis = {
    route, camera, goTo, FX, renderer, scene, composer, bloom, forest, cabins,
    setProgress: (p) => { goTo(p); progress = p; pVel = 0; },
    go, state: () => ({ inHouse, active, gliding: !!glide, progress, started }),
    // ručno odvrti n kadrova (za provjeru kad preglednik ne iscrtava)
    tick: (n = 1, ms = 33) => { manual = true; for (let i = 0; i < n; i++) { fakeNow = (fakeNow || last) + ms; frame(fakeNow); } manual = false; },
    wash: () => { washOn = true; washT = 0; },
    fps: () => frameCount, quality: () => +pixelRatio.toFixed(2),
  };
}

init().catch((e) => {
  console.error(e);
  $('.loader-label').textContent = e.message;
});
