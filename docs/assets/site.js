// Extras only. Without JavaScript every page, link and screenshot still works.
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const animate = change => document.startViewTransition && !calm.matches ? document.startViewTransition(change) : void change();

// ---- Light, dark or automatic ----
const pageColors = { light: '#F3F4F6', dark: '#0B0C0E' };
const metas = [...document.querySelectorAll('meta[name=theme-color]')];
function applyTheme(theme) {
  if (theme === 'auto') delete root.dataset.theme; else root.dataset.theme = theme;
  metas.forEach((meta, i) => { meta.content = pageColors[theme] ?? Object.values(pageColors)[i]; });
}
const themes = [...document.querySelectorAll('input[name=theme]')];
function showTheme() {
  const theme = root.dataset.theme ?? 'auto';
  themes.forEach(input => { input.checked = input.value === theme; });
  applyTheme(theme);
}
showTheme();
themes.forEach(input => input.addEventListener('change', () => {
  try {
    if (input.value === 'auto') localStorage.removeItem('theme'); else localStorage.setItem('theme', input.value);
  } catch { /* storage is off: the choice lasts until the next page */ }
  revealTheme(input);
}));
let reveals = 0;
function revealTheme(input) {
  if (!document.startViewTransition || calm.matches) return applyTheme(input.value);
  const box = input.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const turn = ++reveals;
  root.classList.add('theming');
  const transition = document.startViewTransition(() => applyTheme(input.value));
  transition.ready.then(() => root.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
    { duration: 620, easing: 'cubic-bezier(.35, 0, .15, 1)', pseudoElement: '::view-transition-new(root)' }
  )).catch(() => { /* a newer choice took over */ });
  // A quick second tap cuts the first one short. Only the last one tidies up.
  transition.finished.finally(() => { if (turn === reveals) root.classList.remove('theming'); });
}
// Going back shows a page as it was left, so read the choice again.
addEventListener('pageshow', event => {
  if (!event.persisted) return;
  let theme = null;
  try { theme = localStorage.getItem('theme'); } catch { /* storage is off */ }
  if (theme) root.dataset.theme = theme; else delete root.dataset.theme;
  showTheme();
});

// ---- The large title shrinks into the bar ----
const title = document.querySelector('h1');
if (title) {
  new IntersectionObserver(([entry]) => {
    document.body.classList.toggle('scrolled', !entry.isIntersecting && entry.boundingClientRect.top < 100);
  }, { rootMargin: '-40px 0px 0px' }).observe(title);
}

// ---- Glass ----
const lit = document.querySelectorAll('.glass');
if (matchMedia('(hover: hover)').matches && !calm.matches) {
  addEventListener('pointermove', event => {
    for (const glass of lit) {
      const box = glass.getBoundingClientRect();
      const angle = Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2);
      glass.style.setProperty('--light', `${Math.round(angle * 180 / Math.PI + 90)}deg`);
    }
  }, { passive: true });
}

// ---- The panel: phones that turn to the pointer, and bubbles where you tap ----
document.querySelectorAll('.panel').forEach(panel => {
  const phones = panel.querySelector('.phones');
  if (phones && matchMedia('(hover: hover)').matches && !calm.matches) {
    panel.addEventListener('pointermove', event => {
      const box = panel.getBoundingClientRect();
      phones.classList.add('turning');
      phones.style.setProperty('--turn-y', `${(((event.clientX - box.left) / box.width - .5) * 12).toFixed(1)}deg`);
      phones.style.setProperty('--turn-x', `${((.5 - (event.clientY - box.top) / box.height) * 8).toFixed(1)}deg`);
    }, { passive: true });
    panel.addEventListener('pointerleave', () => phones.classList.remove('turning'));
  }
  if (panel.matches('a') || !panel.querySelector('.bubbles')) return;
  panel.addEventListener('click', event => {
    if (calm.matches) return;
    const box = panel.getBoundingClientRect();
    for (let i = 0; i < 9; i++) {
      const bubble = document.createElement('span'), size = 7 + Math.random() * 15, side = (Math.random() - .5) * 90;
      bubble.className = 'bubble';
      bubble.setAttribute('aria-hidden', 'true');
      bubble.style.setProperty('--size', `${size}px`);
      bubble.style.left = `${event.clientX - box.left - size / 2}px`;
      bubble.style.top = `${event.clientY - box.top - size / 2}px`;
      panel.append(bubble);
      bubble.animate([
        { transform: 'scale(.3)', opacity: 0 },
        { transform: `translate(${side * .7}px, ${-20 - Math.random() * 30}px)`, opacity: 1, offset: .3 },
        { transform: `translate(${side}px, ${-110 - Math.random() * 90}px)`, opacity: 0 }
      ], { duration: 1100 + Math.random() * 700, easing: 'cubic-bezier(.2, .7, .4, 1)' }).finished.finally(() => bubble.remove());
    }
  });
});

// ---- Cards spring up as you reach them, once ----
if (!calm.matches && 'IntersectionObserver' in window) {
  const arrivals = new IntersectionObserver(entries => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    arrivals.unobserve(target);
    target.classList.add('arrives');
    target.classList.remove('waits');
    target.addEventListener('transitionend', () => target.classList.remove('arrives'), { once: true });
  }), { rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('.spotlight, .card, .text .list, .help .list').forEach(card => {
    // What's on screen already stays as it is, so nothing flickers when the page opens.
    if (card.getBoundingClientRect().top < innerHeight) return;
    card.classList.add('waits');
    arrivals.observe(card);
  });
  // Printing and "find in page" need everything.
  addEventListener('beforeprint', () => document.querySelectorAll('.waits').forEach(card => card.classList.remove('waits')));
}

// ---- Support: copy the address, for anyone without a mail app ----
const mail = document.querySelector('.text.support a[href^="mailto:"]');
if (mail && navigator.clipboard) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy';
  button.textContent = 'Copy email address';
  mail.closest('p').after(button);
  const banner = document.createElement('p');
  banner.className = 'banner glass';
  banner.setAttribute('role', 'status');
  document.body.append(banner);
  let hide;
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(mail.textContent.trim()); } catch { return void getSelection().selectAllChildren(mail); }
    banner.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5"/></svg>Copied';
    banner.classList.add('shown');
    clearTimeout(hide);
    hide = setTimeout(() => banner.classList.remove('shown'), 2400);
  });
}

// Chromium can bend what's behind the glass, like a lens. Other browsers keep the blur from the stylesheet.
const bends = 'userAgentData' in navigator && !matchMedia('(prefers-reduced-transparency: reduce)').matches;
function bend(glass, id) {
  const { offsetWidth: w, offsetHeight: h } = glass;
  if (!w || !h) return;
  const r = h / 2, edge = h * .16;
  const map = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs>
    <linearGradient id="x" x1="1" x2="0"><stop stop-color="#f00"/><stop offset="1" stop-color="#000"/></linearGradient>
    <linearGradient id="y" x1="0" x2="0" y1="1" y2="0"><stop stop-color="#00f"/><stop offset="1" stop-color="#000"/></linearGradient></defs>
    <rect width="${w}" height="${h}" rx="${r}" fill="url(#x)"/>
    <rect width="${w}" height="${h}" rx="${r}" fill="url(#y)" style="mix-blend-mode:screen"/>
    <rect x="${edge}" y="${edge}" width="${w - 2 * edge}" height="${h - 2 * edge}" rx="${r - edge}" fill="#808080" style="filter:blur(${edge * .6}px)"/></svg>`;
  let holder = document.getElementById('lenses');
  if (!holder) {
    document.body.insertAdjacentHTML('beforeend', '<svg id="lenses" width="0" height="0" aria-hidden="true"></svg>');
    holder = document.getElementById('lenses');
    holder.style.position = 'absolute';
  }
  document.getElementById(id)?.remove();
  holder.insertAdjacentHTML('beforeend', `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
    <feImage href="data:image/svg+xml,${encodeURIComponent(map)}" x="0" y="0" width="${w}" height="${h}" result="map"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="${-h * .7}" xChannelSelector="R" yChannelSelector="B"/></filter>`);
  glass.style.backdropFilter = `url(#${id}) blur(5px) saturate(1.7)`;
}
if (bends) {
  const resized = new ResizeObserver(entries => entries.forEach(({ target }) => bend(target, target.dataset.lens)));
  document.querySelectorAll('.bar .glass').forEach((glass, i) => {
    glass.dataset.lens = `lens-${i}`;
    resized.observe(glass);
  });
}

// ---- Screenshots: arrows, and a large view ----
const svg = path => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const shapes = { back: 'M15 4.5 7.5 12l7.5 7.5', next: 'M9 4.5l7.5 7.5L9 19.5', close: 'M6 6l12 12M18 6 6 18' };
function roundButton(shape, label, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'round glass';
  button.setAttribute('aria-label', label);
  button.innerHTML = svg(shapes[shape]);
  button.addEventListener('click', action);
  return button;
}

const gallery = document.querySelector('.gallery');
if (gallery) {
  const visible = () => [...gallery.querySelectorAll('.shots')].find(row => row.offsetParent);
  const arrows = document.createElement('div');
  arrows.className = 'arrows';
  const move = way => visible().scrollBy({ left: way * visible().clientWidth * .7, behavior: calm.matches ? 'auto' : 'smooth' });
  const left = roundButton('back', 'Previous screenshots', () => move(-1));
  const right = roundButton('next', 'More screenshots', () => move(1));
  arrows.append(left, right);
  gallery.append(arrows);
  const update = () => {
    const row = visible();
    left.disabled = row.scrollLeft < 8;
    right.disabled = row.scrollLeft + row.clientWidth > row.scrollWidth - 8;
  };
  gallery.querySelectorAll('.shots').forEach(row => row.addEventListener('scroll', update, { passive: true }));
  gallery.addEventListener('change', event => { if (event.target.name !== 'device') return;
    const row = visible();
    row.classList.add('slides');
    row.addEventListener('animationend', event => { if (event.target === row) row.classList.remove('slides'); });
    update();
  });
  addEventListener('resize', update);
  update();
  // Pointing at a device already fetches its pictures, so they're there after the click.
  gallery.addEventListener('pointerover', event => {
    const device = event.target.closest('label')?.querySelector('input').value;
    gallery.querySelectorAll(`.shots[data-device="${device}"] img`).forEach(image => { image.loading = 'eager'; });
  });

  const viewer = document.createElement('dialog');
  viewer.className = 'viewer';
  viewer.setAttribute('aria-label', 'Screenshot');
  const picture = document.createElement('img');
  const tools = document.createElement('div');
  tools.className = 'tools';
  let links = [], at = 0;
  const show = index => {
    at = (index + links.length) % links.length;
    picture.src = links[at].href;
    picture.alt = links[at].querySelector('img').alt;
  };
  const thumbnail = () => links[at].querySelector('img');
  const zoom = change => {
    // The picture keeps its name on both sides of the change, so it grows out of its place and back.
    const opening = !viewer.open;
    (opening ? thumbnail() : picture).style.viewTransitionName = 'shot';
    const transition = animate(() => {
      change();
      (opening ? thumbnail() : picture).style.viewTransitionName = '';
      (opening ? picture : thumbnail()).style.viewTransitionName = 'shot';
    });
    const clean = () => { picture.style.viewTransitionName = thumbnail().style.viewTransitionName = ''; };
    transition ? transition.finished.finally(clean) : clean();
  };
  const close = () => zoom(() => viewer.close());
  tools.append(
    roundButton('back', 'Previous', () => show(at - 1)),
    roundButton('close', 'Close', close),
    roundButton('next', 'Next', () => show(at + 1)));
  viewer.append(picture, tools);
  document.body.append(viewer);

  gallery.addEventListener('click', event => {
    const link = event.target.closest('.shots a');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    links = [...link.closest('.shots').querySelectorAll('a')];
    show(links.indexOf(link));
    picture.decode().catch(() => {}).then(() => zoom(() => viewer.showModal()));
  });
  viewer.addEventListener('cancel', event => { event.preventDefault(); close(); });
  viewer.addEventListener('click', event => { if (event.target === viewer) close(); });
  viewer.addEventListener('close', () => thumbnail().closest('a').focus());
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') show(at - 1);
    if (event.key === 'ArrowRight') show(at + 1);
  });
}
