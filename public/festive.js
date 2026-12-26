// The festival look: colours that change by themselves with the date in India, and once after signing in a show of light,
// flowers or fire with its own sound. The show (scenes.js) and the sound (sound.js) load only on a festival day.
import { $, hooks, opt } from './app.js';
import { byName, festivalOn } from './festivals.js';

/* ---------- each festival: button, link and the two glow colours ---------- */
const LOOK = {
  newyear: ['#5b46dc', '#b9aeff', '#4338ca', '#a16207'],
  sankranti: ['#b4470a', '#ffc178', '#b45309', '#0e7490'],
  republic: ['#1d4ed8', '#ffb067', '#c2570c', '#15803d'],
  holi: ['#b5179e', '#ff9be8', '#be185d', '#0891b2'],
  ugadi: ['#43700b', '#c5e86c', '#4d7c0f', '#b45309'],
  ramzan: ['#24569c', '#ffe08a', '#1e3a8a', '#0f766e'],
  eid: ['#0f766e', '#5eead4', '#0f766e', '#7c6a1c'],
  vishu: ['#8f5905', '#ffe06b', '#a16207', '#3f7d20'],
  rakhi: ['#be185d', '#ffa3cf', '#be185d', '#a16207'],
  janmashtami: ['#1d5fd1', '#8cc6ff', '#1e40af', '#0f766e'],
  onam: ['#b4470a', '#ffd479', '#a16207', '#3f7d20'],
  ganesh: ['#c0390b', '#ffb199', '#b93815', '#a16207'],
  navratri: ['#a21caf', '#f5a8ff', '#a21caf', '#c2570c'],
  dussehra: ['#b4470a', '#ffc178', '#b45309', '#9f1239'],
  diwali: ['#a84c06', '#ffd08a', '#b45309', '#7e22ce'],
  gurpurab: ['#1f5fbf', '#ffd479', '#1e40af', '#b45309'],
  christmas: ['#157a3c', '#93e6b0', '#14532d', '#9f1239'],
  independence: ['#1d4ed8', '#ffb067', '#c2570c', '#15803d'],
  bakrid: ['#0f766e', '#5eead4', '#0f766e', '#7c6a1c'],
};
const root = document.documentElement, bar = $('fest'), sky = $('sky'), calm = matchMedia('(prefers-reduced-motion:reduce)'), VARS = ['--blue', '--link', '--g1', '--g2'];
let shown = null, ending = 0, run = 0, scenes = null, sound = null; // shown: the festival on screen, null before the first check. run: counts shows, so a late one never starts
const VOICE = '#mic,#tab,#room,#next'; // never over your voice

// The show plays once for about 15 seconds, then makes room. Speaking, typing, asking or opening the menu ends it at once.
function endShow(now) { run++; clearTimeout(ending); if (bar.hidden) return; root.toggleAttribute('data-show', false); hello(''); ending = setTimeout(() => { bar.hidden = sky.hidden = true; scenes?.stop(); }, now ? 260 : 1000); }
// On the start page the festival wish takes the place of the greeting while the show plays.
let usual = '';
function hello(wish) { const h = $('hi'), name = h.textContent.match(/,\s*(.+)$/)?.[1]; if (wish) { usual ||= h.textContent; h.textContent = wish + (name ? ', ' + name : ''); } else if (usual) { h.textContent = usual; usual = ''; } else return; h.classList.remove('swapin'); void h.offsetWidth; h.classList.add('swapin'); }
const quiet = () => { endShow(true); sound?.hush(); };
async function show({ loud = true } = {}) {
  const id = shown?.id; if (!LOOK[id]) return; endShow(true); clearTimeout(ending); scenes?.stop(); const my = ++run; $('greet').textContent = shown.hi; hello(shown.hi); bar.hidden = sky.hidden = false;
  const box = sky.getBoundingClientRect(), up = $('comp').getBoundingClientRect(), floor = up.height && box.bottom - up.bottom < 40 ? Math.min(.3, Math.max(.05, (box.bottom - up.top + 14) / box.height)) : .05, top = 1 - (document.querySelector('.top').getBoundingClientRect().bottom - box.top + 12) / box.height; let playing = null;
  try { [scenes, sound] = await Promise.all([import('./scenes.js'), import('./sound.js')]); if (my !== run) return; if (loud) sound.prepare(id);
    if (!calm.matches) playing = await scenes.start(id, sky, { floor, top, ready: s => { root.toggleAttribute('data-show', true); if (loud) sound.play(id, { skip: VOICE, show: s }); }, done: () => { if (my === run) endShow(); } });
  } catch (e) { console.warn('festival show', e); } // an old device: the greeting and the tune still come
  if (my !== run) return scenes?.stop(); if (playing) return; requestAnimationFrame(() => root.toggleAttribute('data-show', true)); if (loud && sound) sound.play(id, { skip: VOICE }); ending = setTimeout(() => { if (my === run) endShow(); }, 6000);
}
$('comp').addEventListener('input', quiet); hooks.onAsk = quiet; $('menu').addEventListener('click', quiet);
addEventListener('pointerdown', e => { if (e.target.closest?.(VOICE)) quiet(); }, true);
addEventListener('visibilitychange', () => { if (document.hidden) sound?.hush(); });
$('greet').onclick = () => { sound?.hush(); show(); }; $('hi').addEventListener('click', () => { if (root.hasAttribute('data-show')) $('greet').onclick(); });
// Only right after signing in. ?festival=diwali also shows it once, to look at a festival early.
export function welcome() {
  let due = !!asked && !seen; seen = true; try { due ||= !!sessionStorage.getItem('jaskai-hello'); sessionStorage.removeItem('jaskai-hello'); } catch {}
  if (due && shown?.id) show({ loud: opt.mode !== 'meet' });
}
let seen = false;
function apply(f) {
  shown = f || {}; const c = LOOK[f?.id]; if (c) root.dataset.fest = f.id; else delete root.dataset.fest; endShow(true);
  VARS.forEach((v, i) => c ? root.style.setProperty(v, c[i]) : root.style.removeProperty(v));
}
const asked = byName(new URLSearchParams(location.search).get('festival')); // ?festival=diwali shows one early
const wanted = () => asked || festivalOn(); // only the calendar decides, so there is no setting
export function festive() {
  const f = wanted(); if (shown && shown.id === f?.id) return;
  if (shown && document.startViewTransition && !calm.matches && !document.hidden && !document.querySelector('dialog[open]')) document.startViewTransition(() => apply(f)); else apply(f);
}
festive();
setInterval(festive, 60_000); // a tab left open changes too
addEventListener('visibilitychange', () => { root.toggleAttribute('data-still', document.hidden); if (!document.hidden) festive(); });
