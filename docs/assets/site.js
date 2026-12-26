// Extras only. Without JavaScript every page, link and screenshot still works.
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function animate(change) {
  if (!document.startViewTransition || calm.matches) return void change();
  const transition = document.startViewTransition(change);
  pressThrough(transition);
  transition.ready.catch(() => { /* a quick second tap took over */ });
  return transition;
}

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
  pressThrough(transition);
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

// ---- Glass: the bright rim follows the pointer ----
if (matchMedia('(hover: hover)').matches && !calm.matches) {
  const lit = document.getElementsByClassName('glass');
  let pointer;
  addEventListener('pointermove', event => {
    // Once per frame is enough, and only where the glass can be seen.
    if (!pointer) requestAnimationFrame(() => {
      const places = [...lit].map(glass => [glass, glass.getBoundingClientRect()]);
      for (const [glass, box] of places) {
        if (!box.width || box.bottom < 0 || box.top > innerHeight) continue;
        const angle = Math.atan2(pointer.clientY - box.top - box.height / 2, pointer.clientX - box.left - box.width / 2);
        glass.style.setProperty('--light', `${Math.round(angle * 60 / Math.PI) * 3 + 90}deg`);
      }
      pointer = null;
    });
    pointer = event;
  }, { passive: true });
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
const resized = new ResizeObserver(entries => entries.forEach(({ target }) => target.isConnected && bend(target, target.dataset.lens)));
function bendBar() {
  if (!bends) return;
  document.querySelectorAll('.bar .glass:not([data-lens])').forEach(glass => {
    glass.dataset.lens = `lens-${glass.classList[0]}`;
    resized.observe(glass);
  });
}
bendBar();

// ---- Round glass buttons ----
const svg = path => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const shapes = { back: 'M15 4.5 7.5 12l7.5 7.5', next: 'M9 4.5l7.5 7.5L9 19.5', close: 'M6 6l12 12M18 6 6 18', pause: 'M8.5 6.500v11M15.500 6.500v11', play: 'M8.500 6.500l9 5.500-9 5.500Z' };
function roundButton(shape, label, action) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'round glass';
  button.setAttribute('aria-label', label);
  button.innerHTML = svg(shapes[shape]);
  button.addEventListener('click', action);
  return button;
}

// ---- The stage on the home page: one app at a time ----
// The row scrolls by itself, like any other. This only keeps the bar of icons in step, marks the card in the middle, and
// goes on to the next app until someone takes over. How long an app stays is up to the animation in the stylesheet.
let lastApp;
function stage(show, signal) {
  const row = show.querySelector('.apps'), cards = [...row.children], strip = show.querySelector('.strip'), picks = [...strip.children];
  const middle = (part, box) => part.offsetLeft + part.offsetWidth / 2 - box.clientWidth / 2;
  let at = -1, going = false, landed;
  const mark = i => {
    if (i === at) return;
    at = i;
    cards.forEach((card, n) => card.firstElementChild.classList.toggle('on', n === i));
    picks.forEach((pick, n) => { if (n === i) pick.setAttribute('aria-current', 'true'); else pick.removeAttribute('aria-current'); });
    strip.scrollTo({ left: middle(picks[i], strip), behavior: calm.matches ? 'instant' : 'smooth' });
  };
  const nearest = () => cards.reduce((best, card, i) => Math.abs(middle(card, row) - row.scrollLeft) < Math.abs(middle(cards[best], row) - row.scrollLeft) ? i : best, 0);
  const land = () => { clearTimeout(landed); going = false; };
  const go = (i, behavior = calm.matches ? 'instant' : 'smooth') => {
    going = true;
    clearTimeout(landed);
    landed = setTimeout(land, 1600);
    row.scrollTo({ left: middle(cards[i], row), behavior });
  };

  // It plays by itself. The button stops it, and so does anyone who swipes, clicks or types.
  let button;
  const play = plays => {
    if (!button || plays === show.classList.contains('plays')) return;
    show.classList.toggle('plays', plays);
    button.setAttribute('aria-label', plays ? 'Pause' : 'Play');
    button.innerHTML = svg(shapes[plays ? 'pause' : 'play']);
  };
  if (!calm.matches && cards.length > 1) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'plays-button';
    button.addEventListener('click', () => play(!show.classList.contains('plays')));
    strip.after(button);
    play(true);
    strip.addEventListener('animationend', event => { if (event.animationName === 'runs') go((at + 1) % cards.length); });
    const seen = new IntersectionObserver(([entry]) => show.classList.toggle('waits-here', entry.intersectionRatio < .5), { threshold: [0, .5] });
    seen.observe(row);
    signal.addEventListener('abort', () => seen.disconnect());
  }

  let drawn;
  row.addEventListener('scroll', () => {
    if (!going) play(false);
    drawn ??= requestAnimationFrame(() => { drawn = null; mark(nearest()); });
  }, { passive: true });
  row.addEventListener('scrollend', land);
  strip.addEventListener('click', event => {
    const i = picks.indexOf(event.target.closest('.pick'));
    if (i < 0 || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    play(false);
    go(i);
  });
  strip.addEventListener('keydown', event => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!way) return;
    event.preventDefault();
    const i = Math.max(0, Math.min(cards.length - 1, picks.indexOf(document.activeElement) + way));
    play(false);
    picks[i].focus({ preventScroll: true });
    go(i);
  });
  // A neighbor at the side comes to the middle first. The card in the middle opens.
  row.addEventListener('click', event => {
    const i = cards.indexOf(event.target.closest('.apps > li'));
    if (i < 0 || i === at || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    play(false);
    go(i);
  });
  row.addEventListener('focusin', event => { if (event.target.matches(':focus-visible')) go(cards.indexOf(event.target.closest('.apps > li'))); });
  let width = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; go(at, 'instant'); } }, { signal });

  // Coming back from an app, its card is on the stage again.
  const start = Math.max(0, cards.findIndex(card => card.id === (location.hash.slice(1) || lastApp)));
  if (start) go(start, 'instant');
  mark(start);
  show.classList.add('live');
}

// ---- What each page needs. It runs again for every page you go to ----
let leave = new AbortController();
function setUp(page) {
  leave = new AbortController();
  const { signal } = leave;

  // The large title shrinks into the bar.
  const title = page.querySelector('h1');
  if (title) {
    const seen = new IntersectionObserver(([entry]) => {
      document.body.classList.toggle('scrolled', !entry.isIntersecting && entry.boundingClientRect.top < 100);
    }, { rootMargin: '-40px 0px 0px' });
    seen.observe(title);
    signal.addEventListener('abort', () => seen.disconnect());
  }

  const show = page.querySelector('.show');
  if (show) stage(show, signal);
  // The first app's pictures load first, and those of the others once the page stands, so nobody meets an empty phone.
  const fetchRest = () => page.querySelectorAll('.tile .phone img').forEach(image => { if (image.getClientRects().length) image.loading = 'eager'; });
  if (document.readyState === 'complete') fetchRest(); else addEventListener('load', fetchRest, { signal });

  // Help, privacy and terms open at the app you come from. On a phone the chosen icon moves into view.
  const side = page.querySelector('.side');
  if (side) {
    const choice = lastApp && side.querySelector(`[value="${lastApp}"]`), strip = side.querySelector('.strip');
    const center = (behavior = 'smooth') => {
      const label = side.querySelector(':checked').closest('label');
      strip.scrollTo({ left: label.offsetLeft - strip.offsetLeft + label.offsetWidth / 2 - strip.clientWidth / 2, behavior: calm.matches ? 'instant' : behavior });
    };
    if (choice) { choice.checked = true; center('instant'); }
    side.addEventListener('change', () => center());
  }

  // The panel: phones that turn to the pointer.
  page.querySelectorAll('.panel').forEach(panel => {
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
  });

  // Water that can't be seen stands still.
  const water = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => target.classList.toggle('away', !isIntersecting)));
  page.querySelectorAll('.panel').forEach(panel => water.observe(panel));
  signal.addEventListener('abort', () => water.disconnect());

  // Cards spring up as you reach them, once.
  if (!calm.matches && 'IntersectionObserver' in window) {
    const arrivals = new IntersectionObserver(entries => entries.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return;
      arrivals.unobserve(target);
      target.classList.add('arrives');
      target.classList.remove('waits');
      target.addEventListener('transitionend', () => target.classList.remove('arrives'), { once: true });
    }), { rootMargin: '0px 0px -6% 0px' });
    page.querySelectorAll('.spotlight, .card, .desktop, .text .list, .split').forEach(card => {
      // What's on screen already stays as it is, so nothing flickers when the page opens.
      if (card.getBoundingClientRect().top < innerHeight) return;
      card.classList.add('waits');
      arrivals.observe(card);
    });
    // Printing and "find in page" need everything.
    addEventListener('beforeprint', () => page.querySelectorAll('.waits').forEach(card => card.classList.remove('waits')), { signal });
  }
  addEventListener('beforeprint', () => page.querySelectorAll('details').forEach(answer => { answer.open = true; }), { signal });

  // The Dock: icons near the pointer grow, like on a Mac, and the one you open hops.
  const dock = page.querySelector('.dock');
  if (dock && !calm.matches) {
    const icons = [...dock.querySelectorAll('label')];
    if (matchMedia('(hover: hover)').matches) {
      dock.addEventListener('pointermove', event => {
        dock.classList.add('near');
        const size = parseFloat(getComputedStyle(dock).height) * .78, places = icons.map(icon => { const box = icon.getBoundingClientRect(); return box.left + box.width / 2; });
        icons.forEach((icon, i) => {
          const far = Math.min(Math.abs(event.clientX - places[i]) / (size * 2.2), 1);
          icon.style.setProperty('--mag', (1 + .5 * Math.cos(far * Math.PI / 2) ** 2).toFixed(3));
        });
      }, { passive: true });
      dock.addEventListener('pointerleave', () => {
        dock.classList.remove('near');
        icons.forEach(icon => icon.style.removeProperty('--mag'));
      });
    }
    dock.addEventListener('change', event => {
      const image = event.target.closest('label').querySelector('img');
      image.classList.add('hops');
      image.addEventListener('animationend', () => image.classList.remove('hops'), { once: true });
    });
  }

  // The clock in the menu bar shows the visitor's time, with the hours the way their device writes them.
  const clock = page.querySelector('.clock');
  if (clock) {
    const { hourCycle } = new Intl.DateTimeFormat([], { hour: 'numeric' }).resolvedOptions();
    const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }), time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hourCycle });
    let next;
    const tick = () => {
      const now = new Date();
      clock.querySelector('.date').textContent = day.format(now).replace(',', '');
      clock.querySelector('.time').textContent = time.format(now);
      clearTimeout(next);
      next = setTimeout(tick, 60_000 - now % 60_000 + 20);
    };
    tick();
    // A page in the background may sleep past its minute.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); }, { signal });
    signal.addEventListener('abort', () => clearTimeout(next));
  }

  // Support: copy the address, for anyone without a mail app.
  const mail = page.querySelector('.text.support a[href^="mailto:"]');
  if (mail && navigator.clipboard) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy';
    button.textContent = 'Copy email address';
    mail.closest('p').after(button);
    button.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(mail.textContent.trim()); } catch { return void getSelection().selectAllChildren(mail); }
      showBanner('Copied');
    });
  }

  // Screenshots: arrows, and a large view.
  const gallery = page.querySelector('.gallery');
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
      arrows.classList.toggle('unused', left.disabled && right.disabled);  // Everything fits. The row keeps its height.
    };
    gallery.querySelectorAll('.shots').forEach(row => row.addEventListener('scroll', update, { passive: true }));
    gallery.addEventListener('change', event => { if (event.target.name !== 'device') return;
      const row = visible();
      row.classList.add('slides');
      row.addEventListener('animationend', event => { if (event.target === row) row.classList.remove('slides'); });
      update();
    });
    addEventListener('resize', update, { signal });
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
      picture.src = links[at].querySelector('img').currentSrc || links[at].href;  // The small copy, if it's already here.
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
    page.append(viewer);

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
}

let banner, hideBanner;
function showBanner(text) {
  if (!banner) {
    banner = document.createElement('p');
    banner.className = 'banner glass';
    banner.setAttribute('role', 'status');
    document.body.append(banner);
    banner.getBoundingClientRect();
  }
  banner.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5"/></svg>';
  banner.append(text);
  banner.classList.add('shown');
  clearTimeout(hideBanner);
  hideBanner = setTimeout(() => banner.classList.remove('shown'), 2400);
}

// ---- Going to another page ----
// Only what's under the bar changes, like in an app: the bar stays, its mark slides, and the page moves beneath it.
// The other pages are fetched ahead, after this one's pictures, so nothing waits for the network. If anything fails, the link opens as usual.
const wide = matchMedia('(min-width: 760px)');
const spring = getComputedStyle(root).getPropertyValue('--smooth').trim();
const easing = CSS.supports('transition-timing-function', spring) ? spring : 'cubic-bezier(.2, .8, .2, 1)';
const version = document.querySelector('link[rel=stylesheet]').href;
const ready = new Map(), loading = new Map();
let shown = location.pathname, turn = 0, places = {};
try { places = JSON.parse(sessionStorage.getItem('places')) ?? {}; } catch { /* storage is off */ }

const isPage = url => url.origin === location.origin && url.pathname.endsWith('/');
function load(path, priority = 'high') {
  if (!loading.has(path)) {
    loading.set(path, fetch(path, { priority }).then(async answer => {
      if (!answer.ok || answer.redirected) throw new Error(path);
      ready.set(path, await answer.text());
    }).catch(error => { loading.delete(path); throw error; }));
  }
  return loading.get(path);
}
function loadAhead() {
  for (const link of document.querySelectorAll('a[href]')) {
    if (link.closest('.leaving, .gone')) continue;  // Their addresses belong to the page before.
    const url = new URL(link.href);
    if (isPage(url) && url.pathname !== shown) load(url.pathname, 'low').catch(() => {});
  }
}

const where = path => {
  const [app, tab = ''] = path.split('/').filter(Boolean);
  return { app, at: ['', 'support', 'privacy', 'terms'].indexOf(tab) };
};

// The title, address and icon that the browser shows, with addresses that don't depend on where we are.
function updateHead(next, url) {
  const parts = 'title, meta[name=description], meta[property^="og:"], link[rel=canonical], link[rel=icon], link[rel=apple-touch-icon]';
  document.head.querySelectorAll(parts).forEach(part => part.remove());
  next.head.querySelectorAll(parts).forEach(part => {
    if (part.hasAttribute('href')) part.setAttribute('href', new URL(part.getAttribute('href'), url));
    document.head.append(document.adoptNode(part));
  });
}

// What's in the bar on both pages stays. The rest fades in or out.
function updateBar(next) {
  const bar = document.querySelector('.bar'), calmly = { duration: calm.matches ? 0 : 220, easing: 'ease-out' };
  for (const name of ['.back', '.bar-title', '.tabs']) {
    const old = bar.querySelector(`${name}:not(.gone)`), fresh = next.querySelector(`.bar ${name}`);
    if (old && fresh && name !== '.bar-title') {
      const links = [...fresh.querySelectorAll('a')];
      if (fresh.matches('a')) old.setAttribute('href', fresh.getAttribute('href'));
      old.querySelectorAll('a').forEach((link, i) => {
        link.setAttribute('href', links[i].getAttribute('href'));
        link.toggleAttribute('aria-current', false);
        if (links[i].hasAttribute('aria-current')) link.setAttribute('aria-current', 'page');
      });
      continue;
    }
    if (old) {
      old.classList.add('gone');
      old.inert = true;
      old.animate({ opacity: 0 }, { ...calmly, fill: 'forwards' }).finished.finally(() => old.remove());
    }
    if (fresh) {
      const part = document.adoptNode(fresh);
      name === '.back' ? bar.prepend(part) : bar.querySelector('.theme').before(part);
      if (name !== '.bar-title') part.animate({ opacity: [0, 1] }, calmly);
    }
  }
  bendBar();
}

// Each app's drawing goes on from where it was, so you don't see one turn into another. What's new has settled already.
function drawings(page) {
  const all = new Map();
  for (const panel of page.querySelectorAll('.panel')) {
    const app = [...panel.classList].find(name => name.startsWith('app-'));
    panel.querySelector('.art')?.getAnimations?.({ subtree: true }).forEach((animation, i) => all.set(`${app} ${i} ${animation.animationName}`, animation));
  }
  return all;
}
function carryOn(times, page) {
  drawings(page).forEach((animation, part) => {
    if (times.get(part) != null) animation.currentTime = times.get(part);
    else if (/settles|rises$/.test(animation.animationName)) animation.finish();
  });
}

function replacePage(next, url, y) {
  const old = document.querySelector('.page:not(.leaving)'), page = document.adoptNode(next.querySelector('.page'));
  const times = new Map([...drawings(old)].map(([part, animation]) => [part, animation.currentTime]));
  leave.abort();
  lastApp = where(shown).app ?? lastApp;
  root.classList.remove('fresh');
  shown = url.pathname;
  updateHead(next, url);
  updateBar(next);
  document.body.className = next.body.className;
  return { old, page, show() {
    const go = () => scrollTo({ top: y, behavior: 'instant' });
    go();
    carryOn(times, page);
    setUp(page);
    // Setting up adds a few buttons, which makes the page a little longer.
    go();
  } };
}

// The new page takes its place, and the old one stays behind it, where it was, until the moves are done.
function changePlaces(next, url, y) {
  const last = document.querySelector('.page:not(.leaving)'), from = getComputedStyle(last), top = last.getBoundingClientRect().top;
  const start = { transform: from.transform, opacity: from.opacity };
  // Parts that follow the scroll position keep the place they had.
  last.getAnimations({ subtree: true }).forEach(animation => {
    if (animation.timeline === document.timeline) return;
    try { animation.commitStyles(); animation.cancel(); animation.effect.target.style.animation = 'none'; } catch { /* not drawn */ }
  });
  document.querySelectorAll('.page.leaving').forEach(page => page.remove());
  const { old, page, show } = replacePage(next, url, y), mine = ++turn;
  root.classList.remove('growing');
  root.classList.add('moving');
  old.classList.add('leaving');
  old.inert = true;
  old.querySelector('#main')?.removeAttribute('id');
  old.style.top = `${top}px`;
  old.before(page);
  show();
  return { old, page, start, until(moves) {
    Promise.allSettled(moves.map(move => move.finished)).then(() => {
      old.remove();
      if (mine === turn) root.classList.remove('moving', 'growing');
    });
  } };
}

// Between an app's tabs. On a phone one page pushes the other aside, like in iOS. On a wide screen that would be a long
// way to go, so there the page moves only a little and fades.
function slide(next, url, y, way) {
  const { old, page, start, until } = changePlaces(next, url, y);
  const far = wide.matches ? 56 : innerWidth;
  const moves = wide.matches ? [
    old.animate([start, { transform: `translateX(${-way * 28}px)`, opacity: 0 }], { duration: 150, easing: 'ease-out', fill: 'forwards' }),
    page.animate({ transform: [`translateX(${way * far}px)`, 'none'] }, { duration: 520, easing, fill: 'backwards' }),
    page.animate({ opacity: [0, 1] }, { duration: 240, delay: 50, easing: 'ease-out', fill: 'backwards' })
  ] : [
    old.animate([start, { transform: `translateX(${-way * far * .3}px)`, opacity: .6 }], { duration: 520, easing, fill: 'forwards' }),
    page.animate({ transform: [`translateX(${way * far}px)`, 'none'] }, { duration: 520, easing, fill: 'backwards' })
  ];
  until(moves);
}

// Between the list and an app, the app's card grows into the top of its page. It's the real card that moves, not a
// picture of it, so nothing has to be drawn twice. The rest fades in around it.
function grow(next, url, y) {
  const look = `.panel.app-${where(shown).app ?? where(url.pathname).app}`;
  const seen = box => box && box.bottom > 0 && box.top < innerHeight && box.right > innerWidth * .2 && box.left < innerWidth * .8;
  const card = document.querySelector(`.page:not(.leaving) ${look}`), a = card?.getBoundingClientRect();
  // Under the pointer the phones are lifted and turned.
  const phones = card?.matches('a:hover') && card.querySelector('.phones'), tilt = phones && phones.style.cssText, turning = phones && phones.classList.contains('turning');
  const { old, page, start, until } = changePlaces(next, url, y);
  const panel = page.querySelector(look), b = panel?.getBoundingClientRect();
  const moves = [old.animate([start, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' })];
  const arrive = part => moves.push(
    part.animate({ opacity: [0, 1] }, { duration: 280, delay: 60, easing: 'ease-out', fill: 'backwards' }),
    part.animate({ transform: ['translateY(22px)', 'none'] }, { duration: 520, easing, fill: 'backwards' }));
  root.classList.add('growing');
  if (seen(a) && seen(b)) {
    const size = a.width / b.width, timing = { duration: 520, easing };
    // The card and the top of the page are laid out differently. A copy of the card's words and phones fades out while
    // the new ones fade in, and only the color and the drawing grow.
    const ghost = document.createElement('div');
    ghost.className = 'holder ghost';
    ghost.inert = true;
    ghost.style.cssText = `left: ${a.left}px; top: ${a.top}px; width: ${a.width}px; height: ${a.height}px`;
    // The address is the new page's by now, so the copy keeps the pictures that are already loaded and leads nowhere.
    const copy = card.cloneNode(true), pictures = card.querySelectorAll('img');
    copy.querySelectorAll('source').forEach(source => source.remove());
    copy.querySelectorAll('img').forEach((picture, i) => { picture.src = pictures[i].currentSrc; });
    [copy, ...copy.querySelectorAll('[href]')].forEach(part => part.removeAttribute('href'));
    ghost.append(copy);
    document.body.append(ghost);
    ghost.animate({ opacity: [1, 0] }, { duration: 170, easing: 'ease-out', fill: 'forwards' }).finished.finally(() => ghost.remove());
    panel.querySelectorAll(':scope > .words, :scope > .phones').forEach(part => moves.push(part.animate({ opacity: [0, 1] }, { duration: 260, delay: 110, easing: 'ease-out', fill: 'backwards' })));
    card.style.visibility = 'hidden';
    panel.style.transformOrigin = '0 0';
    moves.push(panel.animate({ transform: [`translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${size})`, 'none'] }, timing));
    if (Math.abs(a.height / size - b.height) > 1) moves.push(panel.animate({ height: [`${a.height / size}px`, `${b.height}px`] }, timing));
    const others = [...page.querySelectorAll('main > *, .apps > *, .picks, footer')].filter(part => !part.contains(panel));
    others.filter(part => seen(part.getBoundingClientRect())).forEach(arrive);
    const landing = phones && page.querySelector('div.panel .phones');
    if (landing) {
      landing.style.cssText = tilt;
      landing.classList.add('lifted');
      landing.classList.toggle('turning', turning);
      [...landing.children].forEach(phone => { phone.style.transition = 'none'; phone.getBoundingClientRect(); phone.style.transition = ''; });
      landing.classList.remove('lifted', 'turning');
    }
  } else arrive(page);
  until(moves);
}

async function open(url, { y = 0, quiet = false, remember }) {
  const path = url.pathname, mine = open.last = {};
  const now = where(shown), then = where(path), tabs = now.app && now.app === then.app;
  // The mark under the tabs answers the tap at once, even when the page still has to come.
  if (tabs) document.querySelectorAll('.tabs a').forEach((tab, i) => {
    tab.toggleAttribute('aria-current', false);
    if (i === then.at) tab.setAttribute('aria-current', 'page');
  });
  if (!ready.has(path)) {
    try { await load(path); } catch { return void location.assign(url); }
    if (mine !== open.last) return;
  }
  const next = new DOMParser().parseFromString(ready.get(path), 'text/html');
  // A new version of the site is online: start afresh.
  if (!next.querySelector('.page') || new URL(next.querySelector('link[rel=stylesheet]').getAttribute('href'), url).href !== version) return void location.assign(url);
  remember?.();
  if (quiet || calm.matches) {
    const { old, page, show } = replacePage(next, url, y);
    old.replaceWith(page);
    show();
  } else if (tabs) slide(next, url, y, Math.sign(then.at - now.at) || 1);
  // The same page of another app: side by side, like the tabs.
  else if (now.app && then.app && then.at > 0) slide(next, url, y, 1);
  else grow(next, url, y);
  document.getElementById('main').focus({ preventScroll: true });
  loadAhead();
}

// Each place in the history has a key, and the key remembers how far that page was scrolled.
const newKey = () => Math.random().toString(36).slice(2);
let key = history.state?.key ?? newKey();
history.replaceState({ key }, '');
addEventListener('click', event => {
  const link = event.target.closest?.('a[href]');
  if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download')) return;
  const url = new URL(link.href);
  if (!isPage(url) || url.hash) return;
  event.preventDefault();
  // The tab you're on takes you to the top, as in iOS.
  if (url.pathname === shown) return void scrollTo({ top: 0, behavior: calm.matches ? 'instant' : 'smooth' });
  open(url, { remember() {
    history.scrollRestoration = 'manual';
    places[key] = scrollY;
    key = newKey();
    history.pushState({ key }, '', url);
  } });
});
addEventListener('popstate', event => {
  if (!event.state?.key) { key = newKey(); history.replaceState({ key }, ''); return; }
  if (event.state.key === key) return;
  places[key] = scrollY;
  key = event.state.key;
  if (location.pathname === shown) return;
  // After a swipe the browser has already shown the way back, so moving again would show it twice.
  open(new URL(location.href), { y: places[key] ?? 0, quiet: event.hasUAVisualTransition });
});
addEventListener('pagehide', () => {
  history.scrollRestoration = 'auto';
  places[key] = scrollY;
  try { sessionStorage.setItem('places', JSON.stringify(places)); } catch { /* storage is off */ }
});
addEventListener('pageshow', event => { if (event.persisted) history.scrollRestoration = 'manual'; });

// The icon's address is relative, and the page's own address changes on the way to another page.
document.querySelectorAll('link[rel~=icon], link[rel=apple-touch-icon]').forEach(link => { link.href = link.href; });
setUp(document.querySelector('.page'));
setTimeout(() => root.classList.remove('fresh'), 1800);
const whenIdle = () => ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(loadAhead);
if (document.readyState === 'complete') whenIdle(); else addEventListener('load', whenIdle, { once: true });
