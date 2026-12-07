// Zajedničko zaglavlje za naslovnicu i podstranice: „Mala Jana" lijevo, „Meni" desno.
// Meni je tanka ploča s desne strane; kad se prijeđe preko stavke, lijevo izroni pregled tog rada.
import { REFS } from './refs.js';

const home = new URL('./', import.meta.url);
const url = (p) => new URL(p, home).pathname;
const path = location.pathname.replace(/index\.html$/, '');
const here = REFS.find((r) => path.endsWith(`/radovi/${r.slug}/`));
const orbit = path.endsWith('/mala-jana/');
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const back = here ? url('./') + '#' + here.slug : url('./');

const head = document.createElement('header');
head.className = 'mj-head';
head.innerHTML = `<a class="mj-logo" href="${back}">Mala Jana</a>
  ${here ? `<span class="mj-here">${esc(here.name)}</span>` : ''}
  <button class="mj-btn" type="button" aria-expanded="false" aria-controls="mjMenu"><span>Meni</span><i aria-hidden="true"></i></button>`;

// stavke: „Reference" (sve reference u orbiti), pa redom svi radovi; u galeriju vraća logo
const pages = [
  { name: 'Reference', note: 'Sve u orbiti', href: url('mala-jana/'), cur: orbit, img: url('mala-jana/jana.jpg'), pos: '62% 42%' },
];
const works = REFS.map((r, i) => ({ name: r.name, num: String(i + 1).padStart(2, '0'), href: url(`radovi/${r.slug}/`), cur: r === here, img: url(`works/${r.poster}`) }));
const all = [...pages, ...works];
const row = (it, i) => `<li><a class="mj-row" href="${it.href}" style="--i:${i}" data-i="${i}"${it.cur ? ' aria-current="page"' : ''}>
  <span>${it.num || ''}</span><b>${esc(it.name)}</b>${it.note ? `<em>${esc(it.note)}</em>` : '<i aria-hidden="true">↗</i>'}</a></li>`;

const menu = document.createElement('nav');
menu.className = 'mj-menu'; menu.id = 'mjMenu'; menu.setAttribute('aria-label', 'Meni');
menu.innerHTML = `<div class="mj-scrim"></div>
  <div class="mj-peek" aria-hidden="true">${all.map((it, i) => it.img ? `<img data-i="${i}" data-src="${it.img}" alt=""${it.pos ? ` style="object-position:${it.pos}"` : ''}>` : '').join('')}</div>
  <div class="mj-sheet">
    <ul>${pages.map(row).join('')}</ul>
    <p class="mj-label" style="--i:${pages.length}"><span>Radovi</span><span>${String(works.length).padStart(2, '0')}</span></p>
    <ol>${works.map((it, i) => row(it, i + pages.length)).join('')}</ol>
    ${here ? `<a class="mj-out" href="${esc(here.url)}" target="_blank" rel="noopener" style="--i:${all.length}">Otvori ${esc(here.name)} u novoj kartici ↗</a>` : ''}
  </div>`;

document.body.prepend(head, menu);

const root = document.documentElement, btn = head.querySelector('.mj-btn'), label = btn.querySelector('span');
const peek = menu.querySelector('.mj-peek'), imgs = [...peek.querySelectorAll('img')];
const set = (on) => {
  root.classList.toggle('mj-open', on);
  btn.setAttribute('aria-expanded', on); label.textContent = on ? 'Zatvori' : 'Meni';
  menu.inert = !on;
  if (on) imgs.forEach((im) => { if (!im.src) im.src = im.dataset.src; }); else show(-1);
};
const show = (i) => {                      // pregled rada uz stavku na kojoj je pokazivač
  let any = false;
  imgs.forEach((im) => { const on = +im.dataset.i === i; im.classList.toggle('on', on); any = any || on; });
  peek.classList.toggle('on', any);
};
set(false);
btn.addEventListener('click', () => set(!root.classList.contains('mj-open')));
addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
menu.addEventListener('click', (e) => { if (e.target.classList.contains('mj-scrim') || e.target.closest('a')) set(false); });
menu.querySelectorAll('.mj-row').forEach((a) => {
  a.addEventListener('pointerenter', () => show(+a.dataset.i)); a.addEventListener('focus', () => show(+a.dataset.i));
  a.addEventListener('pointerleave', () => show(-1)); a.addEventListener('blur', () => show(-1));
});
menu.addEventListener('pointermove', (e) => {   // pregled se jedva primjetno miče za pokazivačem
  if (e.pointerType !== 'mouse') return;
  peek.style.setProperty('--px', ((e.clientX / innerWidth - .5) * 22).toFixed(1) + 'px');
  peek.style.setProperty('--py', ((e.clientY / innerHeight - .5) * 30).toFixed(1) + 'px');
});

// odlazak na drugu stranicu portfolija (meni, logo, bilo koja poveznica): stranica se prvo utiša, pa se tek onda otvori sljedeća
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
addEventListener('click', (e) => {
  const a = e.target.closest ? e.target.closest('a[href]') : null;
  if (!a || CALM || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
  const to = new URL(a.href, location.href);
  if (to.origin !== location.origin || (to.pathname === location.pathname && to.search === location.search)) return;
  e.preventDefault();
  root.classList.add('mj-leave');
  setTimeout(() => { location.href = to.href; }, 300);
});
const frame = document.querySelector('.frame iframe.wait');          // ako se web u okviru ne javi, ipak ga pokaži
if (frame) setTimeout(() => frame.classList.remove('wait'), 7000);
addEventListener('pageshow', () => { set(false); root.classList.remove('mj-leave'); });
