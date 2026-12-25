// The festival look: colours, a garland under the title bar and a few slow falling shapes. Changes by itself with the date in India.
// Everything that moves uses only transform and opacity, so the browser animates it apart from the page's own work.
import { $, el, hooks, opt, save } from './app.js';
import { byName, festivalOn } from './festivals.js';
import { SCENE, flying, standing } from './scenes.js';

/* ---------- small drawings, 24 x 34, hanging from the top ---------- */
const str = (y, c = '#fff6') => `<path d="M12 0v${y}" stroke="${c}"/>`;
const petals = (c, n, r, cy) => Array.from({ length: n }, (_, i) => `<ellipse cx="12" cy="${cy - r}" rx="${r * .55}" ry="${r}" fill="${c}" transform="rotate(${i * 360 / n} 12 ${cy})"/>`).join('');
const ART = {
  bulb: c => `<path d="M9.500 3h5v5h-5z" fill="#6b7280"/><path d="M12 7c5 4 6 9 5 13-1 4-3 6-5 7-2-1-4-3-5-7-1-4 0-9 5-13z" fill="${c}"/><path d="M9.500 13c-.8 2-1 4-.5 6" stroke="#fff" stroke-width="1.600" opacity=".7"/>`,
  star: c => `${str(8)}<path d="M12 7l2.700 6.400 6.900.6-5.200 4.500 1.600 6.800L12 21.700l-6 3.600 1.600-6.800L2.400 14l6.900-.6z" fill="${c}"/>`,
  kite: (c, d) => `<path d="M12 1l9 11-9 13-9-13z" fill="${c}"/><path d="M12 1v24l9-13z" fill="${d}"/><path d="M12 25c-3 2 3 4 0 8" stroke="${d}" stroke-width="1.500"/>`,
  flag: c => `<path d="M2 0h20l-10 24z" fill="${c}"/>`,
  drop: c => `<circle cx="12" cy="12" r="8" fill="${c}"/><circle cx="20" cy="21" r="2.600" fill="${c}"/><circle cx="4" cy="22" r="3.400" fill="${c}"/><circle cx="12" cy="28" r="2" fill="${c}"/><circle cx="9" cy="9" r="2" fill="#fff" opacity=".45"/>`,
  leaf: c => `<path d="M12 0c7 8 7 20 0 32C5 20 5 8 12 0z" fill="${c}"/><path d="M12 3v25" stroke="#0004"/>`,
  flower: (c, d) => `${petals(c, 8, 5.500, 13)}<circle cx="12" cy="13" r="3.600" fill="${d}"/>`,
  lantern: (c, d) => `${str(5)}<path d="M8 5h8l1 3H7z" fill="${d}"/><path d="M6 8h12l1.500 9L16 26H8l-3.500-9z" fill="${c}"/><path d="M12 11c3 3 3 7 0 11-3-4-3-8 0-11z" fill="#fff3c4"/><path d="M9 26h6l-1 3h-4z" fill="${d}"/><path d="M12 29v4" stroke="${d}"/>`,
  moon: c => `${str(7)}<path d="M17 24A9.500 9.500 0 1 1 15.500 6.500 8 8 0 1 0 17 24z" fill="${c}"/><path d="M17.500 11l1 2.300 2.500.2-1.900 1.600.6 2.500-2.200-1.300-2.200 1.300.6-2.500-1.900-1.600 2.500-.2z" fill="${c}"/>`,
  diya: (c, d) => `<path d="M12 4c4 5 4 8 2 11h-4c-2-3-2-6 2-11z" fill="#ffd45e"/><path d="M12 9c1.500 2 1.500 4 .5 6h-1c-1-2-1-4 .5-6z" fill="#fff"/><path d="M1 16h22c-1 7-5 11-11 11S2 23 1 16z" fill="${c}"/><path d="M4 19h16" stroke="${d}" stroke-width="2" stroke-dasharray="2 2"/>`,
  rakhi: (c, d) => `<path d="M0 13h24" stroke="${d}" stroke-width="2.500"/>${petals(c, 10, 5, 13)}<circle cx="12" cy="13" r="4.500" fill="${d}"/><circle cx="12" cy="13" r="2" fill="#fff"/>`,
  feather: () => `<path d="M12 33V14" stroke="#7bc96f" stroke-width="1.500"/><path d="M12 0c9 7 9 19 0 26C3 19 3 7 12 0z" fill="#1f9d6b"/><ellipse cx="12" cy="12" rx="5.500" ry="7.500" fill="#e0b13a"/><ellipse cx="12" cy="13" rx="4" ry="5.500" fill="#19b5c9"/><ellipse cx="12" cy="14" rx="2.300" ry="3.200" fill="#1e2f9c"/>`,
  modak: c => `<path d="M12 2c2 6 9 10 9 17 0 5-4 7-9 7s-9-2-9-7C3 12 10 8 12 2z" fill="${c}"/><path d="M12 5v20M12 5c-3 6-5 11-4 19M12 5c3 6 5 11 4 19" stroke="#0002"/>`,
  sticks: (c, d) => `<path d="M4 3l16 24" stroke="${c}" stroke-width="4"/><path d="M20 3L4 27" stroke="${d}" stroke-width="4"/><path d="M8 9l2 3M14 18l2 3M16 9l-2 3M10 18l-2 3" stroke="#fff" stroke-width="4"/>`,
};
const img = (kind, ...c) => { const i = new Image(); i.alt = ''; i.draggable = false; i.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 34" fill="none" stroke-linecap="round">${ART[kind](...c)}</svg>`); return i; };

/* ---------- each festival: button, link and glow colours, garland, falling shapes ---------- */
const TRI = { c: ['#1d4ed8', '#ffb067', '#c2570c', '#15803d'], hang: [['flag', '#ff9933'], ['flag', '#f8fafc'], ['flag', '#2aa84a']], fall: [['leaf', '#ff9933'], ['leaf', '#ffffff'], ['leaf', '#2aa84a']] };
const MOON = { c: ['#0f766e', '#5eead4', '#0f766e', '#7c6a1c'], hang: [['lantern', '#0d9488', '#e0b13a'], ['star', '#ffd76a'], ['moon', '#ffe9a8'], ['star', '#ffd76a']], fall: [['star', '#ffe9a8']] };
const LOOK = {
  newyear: { c: ['#5b46dc', '#b9aeff', '#4338ca', '#a16207'], hang: [['star', '#ffd76a'], ['bulb', '#a78bfa'], ['star', '#f8fafc'], ['bulb', '#38bdf8']], fall: [['star', '#ffd76a'], ['star', '#a78bfa']] },
  sankranti: { c: ['#b4470a', '#ffc178', '#b45309', '#0e7490'], hang: [['kite', '#f43f5e', '#fb923c'], ['leaf', '#4d9a2a'], ['kite', '#22b8cf', '#1971c2'], ['leaf', '#4d9a2a']], fall: [['kite', '#f43f5e', '#fb923c'], ['kite', '#22b8cf', '#1971c2'], ['kite', '#facc15', '#65a30d']], up: 1 },
  republic: TRI, independence: TRI,
  holi: { c: ['#b5179e', '#ff9be8', '#be185d', '#0891b2'], hang: [['drop', '#ff4d9d'], ['drop', '#ffd23f'], ['drop', '#3bceac'], ['drop', '#8a5cf6'], ['drop', '#ff8c42']], fall: [['drop', '#ff4d9d'], ['drop', '#ffd23f'], ['drop', '#3bceac'], ['drop', '#8a5cf6']] },
  ugadi: { c: ['#43700b', '#c5e86c', '#4d7c0f', '#b45309'], hang: [['leaf', '#4d9a2a'], ['leaf', '#6cb33f'], ['flower', '#ffa41b', '#e8590c']], fall: [['leaf', '#6cb33f'], ['flower', '#ffa41b', '#e8590c']] },
  ramzan: { c: ['#24569c', '#ffe08a', '#1e3a8a', '#0f766e'], hang: [['moon', '#ffe9a8'], ['star', '#ffd76a'], ['lantern', '#2f6fc4', '#e0b13a'], ['star', '#f8fafc']], fall: [['star', '#ffe9a8'], ['star', '#bcd4ff']] },
  eid: MOON, bakrid: MOON,
  vishu: { c: ['#8f5905', '#ffe06b', '#a16207', '#3f7d20'], hang: [['flower', '#ffd43b', '#f08c00'], ['leaf', '#6cb33f'], ['flower', '#ffd43b', '#f08c00']], fall: [['flower', '#ffd43b', '#f08c00']] },
  rakhi: { c: ['#be185d', '#ffa3cf', '#be185d', '#a16207'], hang: [['rakhi', '#ff5c9e', '#ffd43b'], ['star', '#ffd76a'], ['rakhi', '#b06cff', '#ffa41b'], ['star', '#ffd76a']], fall: [['flower', '#ff8cc0', '#ffd43b']] },
  janmashtami: { c: ['#1d5fd1', '#8cc6ff', '#1e40af', '#0f766e'], hang: [['feather'], ['flower', '#ffd43b', '#f08c00'], ['feather']], fall: [['feather']] },
  onam: { c: ['#b4470a', '#ffd479', '#a16207', '#3f7d20'], hang: [['flower', '#ffa41b', '#e03131'], ['flower', '#ffd43b', '#e8590c'], ['flower', '#f8f0fc', '#ffa41b'], ['leaf', '#4d9a2a']], fall: [['flower', '#ffa41b', '#e03131'], ['flower', '#f8f0fc', '#ffa41b']] },
  ganesh: { c: ['#c0390b', '#ffb199', '#b93815', '#a16207'], hang: [['flower', '#f03e3e', '#ffd43b'], ['leaf', '#4d9a2a'], ['modak', '#ffe8b8'], ['leaf', '#4d9a2a']], fall: [['flower', '#f03e3e', '#ffd43b'], ['flower', '#ffa41b', '#e8590c']] },
  navratri: { c: ['#a21caf', '#f5a8ff', '#a21caf', '#c2570c'], hang: [['sticks', '#f03e3e', '#ffd43b'], ['flower', '#ffa41b', '#e8590c'], ['sticks', '#22b8cf', '#f783ac'], ['flower', '#ffa41b', '#e8590c']], fall: [['flower', '#ffa41b', '#e8590c'], ['flower', '#f783ac', '#ffd43b']] },
  dussehra: { c: ['#b4470a', '#ffc178', '#b45309', '#9f1239'], hang: [['flower', '#ffa41b', '#e8590c'], ['leaf', '#4d9a2a'], ['flower', '#ffd43b', '#e8590c']], fall: [['leaf', '#e0b13a'], ['flower', '#ffa41b', '#e8590c']] },
  diwali: { c: ['#a84c06', '#ffd08a', '#b45309', '#7e22ce'], hang: [['diya', '#c2570c', '#ffd43b'], ['star', '#ffd76a'], ['lantern', '#d6336c', '#ffd43b'], ['star', '#ffd76a']], fall: [['star', '#ffd76a'], ['star', '#ffb067']], up: 1 },
  gurpurab: { c: ['#1f5fbf', '#ffd479', '#1e40af', '#b45309'], hang: [['diya', '#c2570c', '#ffd43b'], ['star', '#ffe9a8'], ['flower', '#ffa41b', '#e8590c'], ['star', '#ffe9a8']], fall: [['star', '#ffe9a8']] },
  christmas: { c: ['#157a3c', '#93e6b0', '#14532d', '#9f1239'], hang: [['bulb', '#ff5a52'], ['bulb', '#ffd43b'], ['bulb', '#38d973'], ['bulb', '#4dabf7']], fall: 'snow' },
};

/* ---------- drawing ---------- */
const root = document.documentElement, bar = $('fest'), sky = $('sky'), calm = matchMedia('(prefers-reduced-motion:reduce)');
let shown = null, width = 0; // shown: the festival on screen, null before the first check
const VARS = ['--blue', '--link', '--g1', '--g2'];
function garland() { // two swags of hanging pieces, one on each side of the greeting
  const l = LOOK[shown?.id]; if (!l) return; let k = 0;
  for (const side of bar.querySelectorAll('.swag')) {
    const w = side.clientWidth, loops = Math.max(1, Math.round(w / 190)), lw = w / loops, per = Math.max(3, Math.round(lw / 34)), f = document.createDocumentFragment();
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); line.setAttribute('viewBox', `0 0 ${w} 12`); line.setAttribute('width', w); line.setAttribute('height', 12);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M0 1' + Array.from({ length: loops }, (_, i) => `Q${(i + .5) * lw} 17 ${(i + 1) * lw} 1`).join('')); line.append(p); f.append(line);
    for (let i = 0; i < loops; i++) for (let j = 0; j < per; j++) { const t = (j + .5) / per, x = img(...l.hang[k % l.hang.length]); x.style.left = (i + t) * lw - 9 + 'px'; x.style.top = 1 + 32 * t * (1 - t) - 1 + 'px'; x.style.animationDelay = -(k % 7) * .43 + 's'; f.append(x); k++; }
    side.replaceChildren(f);
  }
  width = bar.clientWidth;
}
function falling() {
  sky.replaceChildren(); const l = LOOK[shown?.id]; if (!l || calm.matches) return;
  const n = Math.min(innerWidth < 700 ? 9 : 16, (navigator.deviceMemory || 8) < 4 ? 6 : 16), r = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < n; i++) {
    const o = el('i', l.up ? 'up' : ''), snow = l.fall === 'snow', z = snow ? r(4, 9) : r(12, 20), s = o.style, t = r(16, 30);
    o.append(snow ? el('b') : img(...l.fall[i % l.fall.length])); s.left = (i + r(.1, .9)) * 100 / n + '%'; s.width = z + 'px'; s.height = (snow ? z : z * 34 / 24) + 'px'; s.setProperty('--dx', r(-60, 60) + 'px'); s.setProperty('--turn', snow ? 0 : r(-200, 200) + 'deg'); s.setProperty('--o', r(.3, .7).toFixed(2)); s.animationDuration = t + 's'; s.animationDelay = -r(0, t) + 's'; sky.append(o);
  }
}
// The decorations: garland, falling shapes, something flying past and a small scene. They show once after signing in,
// for as long as the flight takes, then make room. Speaking, typing or asking ends them at once. Only the colours stay.
const fly = $('fly'), craft = fly.firstElementChild, corner = $('scene'); let ending = 0;
const parts = [bar, sky, fly, corner];
function endShow(now) { clearTimeout(ending); if (bar.hidden && corner.hidden) return; root.toggleAttribute('data-show', false); ending = setTimeout(() => { for (const p of parts) p.hidden = true; fly.classList.remove('pass'); sky.replaceChildren(); bar.querySelectorAll('.swag').forEach(s => s.replaceChildren()); }, now ? 250 : 900); }
function show() {
  const s = SCENE[shown?.id]; if (!s) return; clearTimeout(ending); for (const p of parts) p.hidden = false; $('greet').textContent = shown.hi;
  craft.firstElementChild.src = flying(s[0]); fly.classList.toggle('low', s[1] === 'low'); corner.src = standing(s[2]); garland(); falling();
  fly.classList.remove('pass'); requestAnimationFrame(() => { root.toggleAttribute('data-show', true); void craft.offsetWidth; if (!calm.matches) fly.classList.add('pass'); }); ending = setTimeout(endShow, calm.matches ? 5000 : 11_500);
}
$('comp').addEventListener('input', () => endShow(true)); hooks.onAsk = () => endShow(true); $('menu').addEventListener('click', () => endShow(true));
/* ---------- the tune ---------- */
const VOICE = '#mic,#tab,#room,#next'; let music = null; // sound.js is loaded only when a tune is due
const tune = async () => { music ??= await import('./sound.js'); return music; };
addEventListener('pointerdown', e => { if (e.target.closest?.(VOICE)) { music?.hush(); endShow(true); } }, true); // never over your voice
addEventListener('visibilitychange', () => { if (document.hidden) music?.hush(); });
const play = async o => { const id = shown?.id, m = await tune(); if (id && id === shown?.id) m.play(id, o); };
$('greet').onclick = () => play();
$('festAgain').onclick = () => { $('set').close(); show(); if (opt.song !== false) play(); };
// Only right after signing in. ?festival=diwali also shows it once, to look at a festival early.
export function welcome() {
  let due = !!asked && !seen; seen = true; try { due ||= !!sessionStorage.getItem('jaskai-hello'); sessionStorage.removeItem('jaskai-hello'); } catch {}
  if (!due || !shown?.id) return; show(); if (opt.song !== false && opt.mode !== 'meet') play({ skip: VOICE });
}
let seen = false;
function apply(f) {
  shown = f || {}; const l = LOOK[f?.id]; root.toggleAttribute('data-fest', !!l); $('againBox').hidden = !l; endShow(true);
  VARS.forEach((v, i) => l ? root.style.setProperty(v, l.c[i]) : root.style.removeProperty(v));
}
const asked = byName(new URLSearchParams(location.search).get('festival')); // ?festival=diwali shows one early
const wanted = () => opt.fest === false ? null : asked || festivalOn();
export function festive() {
  const f = wanted(); if (shown && shown.id === f?.id) return;
  if (shown && document.startViewTransition && !calm.matches && !document.hidden && !document.querySelector('dialog[open]')) document.startViewTransition(() => apply(f)); else apply(f);
}
festive();
setInterval(festive, 600_000); // a tab left open changes too
addEventListener('visibilitychange', () => { root.toggleAttribute('data-still', document.hidden); if (!document.hidden) festive(); });
let again = 0; new ResizeObserver(() => { if (bar.hidden || bar.clientWidth === width) return; cancelAnimationFrame(again); again = requestAnimationFrame(garland); }).observe(bar);
const sw = $('festOn'); sw.checked = opt.fest !== false; sw.onchange = () => { opt.fest = sw.checked; save(); festive(); if (!opt.fest) music?.hush(); };
const so = $('songOn'); so.checked = opt.song !== false; so.onchange = () => { opt.song = so.checked; save(); if (!opt.song) music?.hush(); };
