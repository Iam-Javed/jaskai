import { readCheck, readTests, drawCheck } from './check.js';
import { RATE, segmenter, openAudio, loadVoiceDetector } from './hear.js';
import { watch } from './privacy.js';
import { colour } from './paint.js';
import { net, onNet, mark, back, steady, isLost, lostError, squeeze, pack, solve, remembered, GONE } from './net.js';
export const $ = i => document.getElementById(i);
export const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
const uid = (() => { try { return localStorage.getItem('jaskai-user') || ''; } catch { return ''; } })();
export const KEY = 'voice-answers' + (uid && ':' + uid);
export const hooks = { onText: null, hold: false, status: '', onConfig: null, onOut: null, onSave: null }; // set by modes.js
const DEF = { mode: 'ask', name: '', notes: '', pType: 'scrum', pAcc: 'en-US', pRate: '0.9', weak: {}, hear: 'ai', terms: '', prov: '', len: 'short', lang: 'auto', auto: true, web: true, cover: false, agent: false, team: false, level: '', proj: '', deep: false, research: false, bot: '', bots: [], vg: 'female', pins: [], names: {}, fold: false, dev: '', devHas: [], devWhen: 'spare', devSpeed: {} };

/* ---------- saved on this device ---------- */
let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
export const opt = { ...DEF, ...saved.opt };
let code = saved.code || '';
let items = (saved.items || []).filter(x => x.st !== 'none').map(x => ({ ...x, c: x.c || x.id, ...(['run', 'wait'].includes(x.st) && ((x.st === 'wait' || x.hold) && !x.priv && Date.now() - parseInt(x.id, 10) < 86_400_000 ? { st: 'wait', hold: false } : { st: 'err', err: 'Interrupted by a page reload.' })) /* what waited for the network still goes out */ })); // c: the chat it belongs to
let chat = null; try { chat = sessionStorage.getItem('jaskai-chat'); if (!items.some(x => x.c === chat)) chat = null; } catch {} // null: a new, empty chat
// The open chat is kept whole. Of the other chats, the newest 200 questions.
let temp = false; // a temporary chat lives only in memory
export const isTemp = () => temp, setTemp = v => { temp = v; };
const kept = () => { const mine = items.filter(x => x.c === chat && !x.tmp).slice(-600), other = items.filter(x => x.c !== chat && !x.tmp).slice(-200), all = new Set([...other, ...mine]); return items.filter(x => all.has(x)); };
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ opt, code, items: kept() })); } catch { try { localStorage.setItem(KEY, JSON.stringify({ opt, code, items: kept().slice(-150) })); } catch {} } hooks.onSave?.(); };

let writing = false, ready = null;
export let cfg = null; let busy = false, ctl = null, live = false;
export const pill = () => { const s = net.lost ? 'busy' : live || hooks.status ? 'live' : busy || writing ? 'busy' : ''; $('pill').className = 'pill ' + s; $('pill').textContent = net.lost ? 'no internet' : hooks.status || { live: 'listening', busy: 'answering', '': 'ready' }[s]; $('mic').lastElementChild.textContent = live ? 'Listening…' : writing ? 'One moment…' : busy ? 'Answering…' : 'Tap to speak'; $('mic').title = $('mic').lastElementChild.textContent; document.body.toggleAttribute('data-live', live); };
let down = ''; // why the server cannot answer, if it cannot
export const say = (t, bad) => { if (!t && down) { t = down; bad = 1; } $('hear').textContent = t; $('hear').className = bad ? 'bad' : ''; };

/* ---------- server ---------- */
export async function api(path, init = {}) {
  let r; try { r = await fetch('/api/' + path, { ...init, headers: { ...init.headers, 'x-passcode': encodeURIComponent(code) } }); } catch (e) { if (isLost(e)) { mark(true); throw lostError(); } throw e; } mark(false);
  if (r.ok) return r;
  const j = await r.json().catch(() => ({})), e = Object.assign(Error(j.error || 'The server returned ' + r.status), { status: r.status }); if (j.paused) pause(true); if (j.signin) hooks.onTrial?.(e.message);
  if (r.status === 401 && path !== 'auth') { if (cfg?.accounts) hooks.onOut?.(); else lock(code ? e.message : ''); }
  throw e;
}
// The owner turned AI answers off. Say so, and look every 30 s if they are back.
let paused = false, look = 0;
function pause(v) {
  if (v === paused) return; paused = v; clearInterval(look); down = v ? 'AI answers are off right now.' : ''; say(v ? '' : 'AI answers are back on.');
  if (v) look = setInterval(async () => { if (document.hidden) return; try { const c = await (await api('config')).json(); if (c.user) pause(!!c.user.paused); } catch {} }, 30_000);
}
export const post = async (path, o, signal) => { const { body, headers } = await squeeze(JSON.stringify(o)); return api(path, { method: 'POST', signal, headers: { 'content-type': 'application/json', ...headers }, body }); };
onNet(lost => { pill(); if (lost) say(GONE + ' What you ask is kept and goes out by itself when it is back.'); else { say(''); if (!cfg) connect(); else pump(); } });
function lock(msg) { $('lockErr').textContent = msg; if (!$('lock').open) $('lock').showModal(); }
$('lock').addEventListener('cancel', e => e.preventDefault());
$('lockForm').onsubmit = e => { e.preventDefault(); code = $('code').value; $('code').value = ''; $('lock').close(); connect(); };
// The version and the AI models behind it, opened from the number next to the name.
function about() { if (!cfg?.models) return; $('aboutV').textContent = 'JaskAi ' + cfg.version; $('aboutL').replaceChildren(...cfg.models.map(m => { const li = el('li'); li.append(el('span', '', m.what), el('b', '', m.name)); return li; })); if (cfg.independent) $('aboutHow').textContent = 'Independent mode is on: open-weight models on JaskAi’s own computer answer, and no outside AI service is used.'; $('about').showModal(); }
$('ver').onclick = about; $('aboutX').onclick = () => $('about').close(); $('about').addEventListener('click', e => { if (e.target === $('about')) $('about').close(); });
export const allowed = p => !cfg?.user || cfg.user.perms.includes(p);
// The last answer of the server is kept, so a signed-in person sees the app at once. The server is asked at the same
// time, and it checks every request itself, so an old copy can never give more access.
const LAST = 'jaskai-config';
export const forget = () => { try { localStorage.removeItem(LAST); } catch {} };
const shapeOf = c => JSON.stringify({ ...c, user: c.user && { ...c.user, left: 0, usage: 0, limits: 0, prefs: 0, paused: 0 } });
function use(c) {
  hooks.onTasks?.(c.user?.tasks || 0); if (cfg && shapeOf(cfg) === shapeOf(c)) cfg = c; // nothing on screen changes
  else {
    if (c.accounts && hooks.onConfig?.(c) === false) { forget(); return; } cfg = c; save();
    if (!opt.chose || !cfg.providers.some(p => p.id === opt.prov)) opt.prov = cfg.providers[0]?.id || '';
    $('prov').replaceChildren(...cfg.providers.map(p => { const b = el('button', '', p.label); b.dataset.v = p.id; return b; }));
    $('provBox').hidden = cfg.providers.length < 2; $('up').hidden = false;
    segs(); say(cfg.providers.length ? '' : 'Setup needed: add GROQ_API_KEY (free), OPENAI_API_KEY or ANTHROPIC_API_KEY in Vercel, then redeploy.', 1);
  }
  $('ver').textContent = c.version || ''; $('ver').hidden = !c.version; hooks.onUse?.(c); hooks.onMode?.(); if (paused !== !!c.user?.paused) { if (c.user?.paused) pause(true); else pause(false); } pump();
}
// A phone in "Desktop site" mode pretends to be 980 wide, so everything is tiny. Keep the desktop layout, at a size people can read.
export const phone = () => matchMedia('(max-width:700px),(max-height:480px)').matches;
export function fit() { const w = innerWidth, real = Math.min(screen.width, w * Math.min(1, visualViewport?.scale || 1)), z = matchMedia('(pointer:coarse)').matches && w > 700 && real < 600 && real < w * .75 ? Math.min(1.300, w / real * .5) : 1; document.documentElement.style.setProperty('--z', z.toFixed(2)); const side = document.body.hasAttribute('data-fold') ? 0 : $('side').offsetWidth; document.body.toggleAttribute('data-slim', !phone() && w / z - side < 860); }
fit(); addEventListener('resize', fit);
export function boot() { // called once every part of the page is loaded
  try { const c = JSON.parse(localStorage.getItem(LAST)); if (c?.user?.id && c.user.id === uid && !cfg) use(c); } catch { forget(); }
}
// Free tries start again at midnight in India, also on a page that stayed open.
const indiaDay = () => Math.floor((Date.now() + 19_800_000) / 86_400_000); let day = indiaDay(); const newDay = () => { if (indiaDay() !== day) { day = indiaDay(); if (cfg?.user) connect(); } }; setInterval(newDay, 60_000); addEventListener('visibilitychange', () => { if (!document.hidden) newDay(); });
export async function connect() {
  try { const c = await (await api('config')).json(); down = ''; use(c); if (cfg === c && c.user) try { localStorage.setItem(LAST, JSON.stringify(c)); } catch {} } catch (e) {
    if ($('lock').open) return; // questions wait until the passcode is entered
    if (isLost(e)) return say(GONE + ' JaskAi connects by itself when it is back.'); // questions wait
    down = e.message; say('');
    for (const it of items) if (it.st === 'wait') { it.st = 'err'; it.err = down; } draw();
  }
}

/* ---------- asking ---------- */
export const chatText = new Map(); // a WhatsApp chat someone shared, for one conversation. Only in memory, never stored
// Something that is finished already comes into the chats: a scheduled result. And a question that brings settings of its own.
export function addDone(q, runs, name) { openChat(null); const id = Date.now() + '-task'; chat = id; for (const [i, r] of runs.slice().reverse().entries()) items.push({ id: i ? `${id}-${i}` : id, c: id, q: i || runs.length === 1 ? `${q}\n(${name && !q.startsWith(name.replace(/…$/, '')) ? name + ', ' : ''}${new Date(r.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })})` : `${q}\n(${new Date(r.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })})`, src: 'text', st: 'ok', a: r.a, by: r.by || '', cites: r.cites || null, sources: r.sources || null, chk: readCheck(r.check) }); save(); draw(true); toEnd(true); }
export function askWith(q, more) { openChat(null); const id = Date.now() + '-' + Math.random().toString(36).slice(2, 8); chat = id; items.push({ id, c: id, q, src: 'text', st: 'wait', a: '', ...more }); draw(true); pump(); }
export function shareChat(name, text) { openChat(null); const id = Date.now() + '-chat'; chat = id; chatText.set(id, text); const it = { id, c: id, q: `Read this WhatsApp chat (${name}). What is it about, and is anything waiting for me?`, st: 'wait', a: '', priv: true }; items.push(it); draw(true); pump(); }
// Without a network the question waits and is asked again by itself. Asking again is not counted twice.
const answer = (it, onText, signal, onImage) => { const id = it.id || Date.now() + '-' + Math.random().toString(36).slice(2, 8); let known = ''; return steady(go => known ? { text: known, image: null, sources: [], cut: false } : askOnce(it, onText, signal, onImage, id, go > 0), { signal, onHold: () => { known = solve(it.q); if (known) { it.by = 'Worked out on this device'; return true; } it.hold = true; it.step = GONE + ' This question is safe and goes out by itself when the network is back.'; const o = remembered(it.q, items.filter(x => x !== it)); it.old = o ? { q: o.q, a: o.a } : null; paint(it); save(); }, onBack: () => { it.hold = false; it.old = null; it.step = known ? '' : 'The network is back. Asking again…'; paint(it); } }); };
async function askOnce(it, onText, outer, onImage, id, retry) {
  const ac = new AbortController(), signal = ac.signal, stop = () => ac.abort(), cutOff = lost => lost && !it.dev && ac.abort(); if (outer.aborted) stop(); outer.addEventListener('abort', stop); let quiet = 0; const alive = () => { clearTimeout(quiet); quiet = setTimeout(stop, 75_000); }; alive(); offs.add(cutOff);
  const here = async () => { it.dev = true; const t = setInterval(alive, 20_000); try { return await hooks.device.answer(it, thread(it), onText, signal, s => { if (it.st === 'run') { it.step = s; paint(it); } }); } finally { clearInterval(t); delete it.dev; } };
  try { if (hooks.device?.first(it)) return await here(); return await askNow(it, onText, signal, onImage, id, retry, alive); } catch (e) { if (outer.aborted) throw e; if (!e.signin && !it.begun && hooks.device?.spare(it, isLost(e) || (signal.aborted && net.lost) ? { lost: true } : e) && !signal.aborted) return await here(); if (isLost(e) || signal.aborted) { if (!net.lost && signal.aborted) throw Error('The answer took too long. Tap Retry.'); throw lostError(); } throw e; } finally { clearTimeout(quiet); offs.delete(cutOff); outer.removeEventListener('abort', stop); }
}
const offs = new Set(); onNet(lost => { for (const f of offs) f(lost); });
// An answer that was cut off or stopped goes on where it ended: the part that is there travels along and the rest is added to it.
const GO_ON = 'Go on exactly where your last answer stopped. Do not repeat anything, do not start again and add no introduction. If a code block was open, continue inside it.';
// The chat up to this question, for a model on this device.
const thread = it => { const at = items.indexOf(it), past = (at < 0 ? items : items.slice(0, at)).filter(x => x.c === (it.c || chat) && x.st === 'ok').slice(-12).flatMap(x => [{ role: 'user', content: x.q }, { role: 'assistant', content: x.a }]); return it.more ? [...past, { role: 'user', content: it.q }, { role: 'assistant', content: it.more.slice(-3000) }, { role: 'user', content: GO_ON }] : [...past, { role: 'user', content: it.q }]; };
async function askNow(it, onText, signal, onImage, id, retry, alive) {
  const at = items.indexOf(it), mine = it.c || chat, past = (at < 0 ? items : items.slice(0, at)).filter(x => x.c === mine && x.st === 'ok').slice(cfg?.user?.guest ? -8 : -150).flatMap(x => [{ role: 'user', content: x.q }, { role: 'assistant', content: x.a }]); while (past.length && past.reduce((n, x) => n + x.content.length, 0) > (net.slow ? 30_000 : 280_000)) past.splice(0, 2);
  const near = (at < 0 ? items : items.slice(0, at)).filter(x => x.c === mine).slice(-2), seen = it.ph ? it : !it.res && !it.agent && !it.deep && it.q.length < 200 ? near.findLast(x => x.ph) : null, photos = seen ? await photosOf(seen) : undefined; // a photo stays in view for the next two questions
  const r = await post('ask', { photos: photos?.length ? photos : undefined, bot: it.bot, temp: it.tmp || undefined, research: !it.more && it.res || undefined, once: id, retry, provider: opt.prov, full: opt.len === 'full', spoken: !it.more && it.src === 'mic', web: opt.web, today: new Date().toDateString(), messages: it.more ? [...past, { role: 'user', content: it.q }, { role: 'assistant', content: it.more.slice(-24_000) }, { role: 'user', content: GO_ON }] : [...past, { role: 'user', content: it.q }], private: (at < 0 ? items : items.slice(0, at)).some(x => x.c === mine && x.priv) || undefined, chat: chatText.get(mine), agent: !it.more && it.agent || undefined, team: !it.more && it.team || undefined, level: it.lv || undefined, project: it.pj || undefined, compare: it.cmp || undefined, deep: !it.more && it.deep || undefined }, signal);
  let text = '', image = null, sources = [], cut = false, buf = '', done = false; const rd = r.body.getReader(), dec = new TextDecoder();
  for (;;) {
    let c; try { c = await rd.read(); } catch (e) { if (e.name === 'AbortError') throw e; mark(!navigator.onLine); throw lostError(); } alive(); if (c.done) break; buf += dec.decode(c.value, { stream: true }); let n;
    while ((n = buf.indexOf('\n')) >= 0) {
      const m = JSON.parse(buf.slice(0, n)); buf = buf.slice(n + 1);
      if (m.error) throw Error(m.error); if (m.step && it.st === 'run') { it.step = m.step; paint(it); } if (m.image && /^image\/(png|jpeg|webp)$/.test(m.image.type)) { image = { src: `data:${m.image.type};base64,${m.image.data}`, alt: String(m.image.alt || 'Picture') }; onImage?.(image); } if (m.text) { it.begun = true; onText(text += m.text); } if (m.sources) sources = m.sources; if (Array.isArray(m.cites)) it.cites = m.cites.filter(s => /^https?:\/\//.test(s?.url)).slice(0, 14).map(s => ({ url: s.url, title: String(s.title || s.url).slice(0, 120) })); if (m.private) it.priv = true; if (typeof m.by === 'string') it.by = m.by.slice(0, 40); if (m.trace) trace(it, m.trace); if (m.check) it.chk = readCheck(m.check); if (m.tests) { it.tests = readTests(m.tests); it.tres = null; } if (Array.isArray(m.docs)) it.docs = m.docs.slice(0, 6).map(String); if (Array.isArray(m.buttons)) it.btn = m.buttons.filter(b => /^https:\/\/(wa\.me|calendar\.google\.com)\//.test(b?.url)).slice(0, 3).map(b => ({ label: String(b.label).slice(0, 40), url: b.url })); if (m.cut) cut = true; if (m.done) done = true;
    }
  }
  if (!done) throw Object.assign(Error('The connection dropped before the answer finished.'), { lost: true });
  return { text, image, sources, cut };
}
// For voice mode: what was said becomes part of the chat.
export const isPrivate = () => items.some(x => x.c === chat && x.priv);
export const chatBot = () => hooks.bot?.();
export const pastTurns = () => items.filter(x => x.c === chat && x.st === 'ok').slice(-200).flatMap(x => [{ role: 'user', content: x.q }, { role: 'assistant', content: x.a }]);
const turn = (q, more) => { const id = Date.now() + '-' + Math.random().toString(36).slice(2, 8), it = { id, c: chat ??= id, q, src: 'mic', a: '', ...(temp && { tmp: true }), ...more }; items.push(it); draw(true); return it; };
export const note = (q, a, links) => { turn(q, { st: 'ok', a, src: '', links }); save(); }; // an answer that the app itself gives
export const spokenTurn = (q, a, links, by) => { turn(q || '(voice)', { st: 'ok', a, by, links: (links || []).filter(s => /^https?:\/\//.test(s?.url)).slice(0, 5) }); };
// Something that takes a moment and ends as an answer in the chat.
export async function job(q, step, work) { const it = turn(q, { st: 'run', step }), ac = ctl = new AbortController(); try { const r = await Promise.race([work(t => { it.step = t; paint(it); }, ac.signal), new Promise((_, no) => ac.signal.addEventListener('abort', () => no(Error('Stopped.'))))]); Object.assign(it, { a: r.text, links: (r.sources || []).filter(s => /^https?:\/\//.test(s?.url)).slice(0, 5), st: 'ok' }); } catch (e) { it.st = 'err'; it.err = e.message; } draw(); }
export async function converse(q, onText, signal) {
  const it = turn(q, { st: 'run', step: '' }); try { const r = await answer(it, t => { if ('NO_QUESTION'.startsWith(t.trim())) return; it.a = t; paint(it); onText(t); }, signal), t = r.text.trim(); if (!t || t === 'NO_QUESTION') { items = items.filter(x => x !== it); return ''; } Object.assign(it, { a: t, links: r.sources.filter(s => /^https?:\/\//.test(s.url)).slice(0, 5), st: 'ok' }); return t; }
  catch (e) { it.st = 'err'; it.err = signal.aborted ? 'Stopped.' : e.message; throw e; } finally { draw(); }
}
// Starts the answer before the 2 s pause is over. Thrown away if the person goes on speaking.
function prepare(q) {
  if (busy || opt.agent || opt.team || opt.proj || opt.deep || opt.research || temp || hooks.bot?.() || hooks.photos?.(true) || editing || cfg?.user?.guest || items.some(x => x.st === 'wait')) return; drop(); // a guest's tries are counted, so nothing is started early
  const ac = new AbortController(), p = ready = { q, ac, text: '', show: null };
  p.it = { q, src: 'mic' }; p.done = answer(p.it, t => { p.text = t; p.show?.(t); }, ac.signal); p.done.catch(() => {});
}
function drop() { ready?.ac.abort(); ready = null; }
let editing = ''; const extra = () => ({ ...(opt.level === 'quick' && { lv: 'quick' }), ...(opt.proj && !cfg?.user?.guest && { pj: opt.proj }), ...(hooks.bot?.() && { bot: hooks.bot() }), ...(temp && { tmp: true }), ...(opt.research && allowed('ask') && !cfg?.user?.guest && { res: true }) });
function add(q, src) { q = q.trim(); const ph = hooks.photos?.(); if (!q && ph) q = 'What is in this photo? Tell me what matters.'; if (!q) return; if (hooks.onText) return hooks.onText(q); if (!ph && (hooks.onSong?.(q) || hooks.onSing?.(q))) return; if (!allowed('ask')) { $('text').value = q; grow(); return say('Asking is locked for your account. The app owner can switch it on.', 1); }
  if (editing) { const i = items.findIndex(x => x.id === editing); editing = ''; if (i >= 0 && items[i].c === chat) { if (items.slice(i).some(x => x.c === chat && x.st === 'run')) ctl?.abort(); items = items.filter((x, k) => k < i || x.c !== chat); } }
  const id = Date.now() + '-' + Math.random().toString(36).slice(2, 8), it = { id, c: chat ??= id, q, src, st: 'wait', a: '', ...extra(), ...(ph && { ph: ph.length }), ...(opt.agent && allowed('agent') && !cfg?.user?.guest && { agent: true }), ...(opt.team && allowed('agent') && !cfg?.user?.guest && !ph && { team: true }), ...(opt.deep && !cfg?.user?.guest && { deep: true }) }; if (ph) keepPhotos(it, ph); items.push(it); hooks.onAsk?.(); draw(true); pump(); }
async function pump() {
  if (busy || !allowed('ask')) return; if (!cfg) { if (down) { down = ''; connect(); } return; } const it = items.find(x => x.st === 'wait'); if (!it) return;
  const more = it.more || ''; delete it.begun; busy = true; Object.assign(it, { st: 'run', step: '', a: more, err: '', cut: false, ...(!more && { links: [], cites: null, btn: null, docs: null, by: '', tr: null, chk: null, tests: null, tres: null, pic: '' }) }); const early = ready?.q === it.q && it.src === 'mic' ? ready : null; if (early) ready = null; else drop();
  const ac = ctl = early?.ac || new AbortController(); draw();
  let goal = '', queued = false; const frame = () => new Promise(requestAnimationFrame);
  // Text arrives in bursts. Each frame shows a share of what is waiting, so it flows and still keeps up.
  const flow = () => { const left = goal.length - it.a.length; if (it.st !== 'run' || left <= 0) { queued = false; return; } it.a = goal.slice(0, it.a.length + Math.max(2, Math.ceil(left / 7))); paint(it); requestAnimationFrame(flow); };
  try {
    const onText = t => {
      if ('NO_QUESTION'.startsWith(t.trim())) return; goal = more + t;
      if (lessMotion.matches || document.hidden) { it.a = goal; paint(it); } else if (!queued) { queued = true; requestAnimationFrame(flow); }
    };
    if (early) { early.show = onText; if (early.text) onText(early.text); }
    const r = await (early ? early.done : answer(it, onText, ac.signal, i => showPic(it, i)));
    for (let i = 0; i < 40 && queued && !document.hidden && !ac.signal.aborted; i++) await frame(); // let the last words flow in
    if (early) { it.btn = early.it.btn; it.priv = early.it.priv; it.docs = early.it.docs; it.by = early.it.by; }
    if (r.image && !pics.has(it.id)) showPic(it, r.image);
    if (r.text.trim() === 'NO_QUESTION') { items = items.filter(x => x !== it); if (!items.some(x => x.c === chat)) chat = null; say('I did not hear a question. Tap the microphone to try again.'); }
    else if (!r.text.trim()) throw Error('The AI returned an empty answer.');
    else Object.assign(it, { a: more ? more + (r.cut ? r.text : r.text.trimEnd()) : r.cut ? r.text.trimStart() : r.text.trim(), /* a cut-off answer keeps its last line break, so the rest fits on */ ...((!more || r.sources.length) && { links: r.sources.filter(s => /^https?:\/\//.test(s.url)).slice(0, 5) }), cut: r.cut, st: 'ok' }); delete it.more;
  } catch (e) { if (goal.length > it.a.length) it.a = goal; delete it.more; it.st = 'err'; it.err = ac.signal.aborted ? 'Stopped.' : e.message || 'Something went wrong.'; }
  busy = false; ctl = null; draw(); hooks.onDone?.(); if (!$('lock').open) pump();
}

/* ---------- pictures: kept in this browser only (IndexedDB), next to the question they belong to ---------- */
const shots = new Map(); // the photos a person added, in the same store as pictures
function keepPhotos(it, ph) { shots.set(it.id, ph); if (!it.tmp) onShelf('readwrite', s => s.put({ ph }, pkey(it.id) + '#p')); }
async function photosOf(it) { if (!shots.has(it.id)) { const x = await onShelf('readonly', s => s.get(pkey(it.id) + '#p')); shots.set(it.id, x?.ph || []); } return shots.get(it.id); }
const pics = new Map(), pkey = id => uid + '/' + id; // question id -> <img>, reused so it never flickers
let dbase; const shelf = () => dbase ??= new Promise((ok, no) => { const r = indexedDB.open('jaskai-pictures', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const onShelf = async (mode, f) => { try { const s = (await shelf()).transaction('p', mode).objectStore('p'), r = f(s); return await new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); } catch { return null; } };
function hang(it, i) { const m = el('img', 'pic'); m.alt = i.alt; m.src = i.src; m.onload = () => { if (near()) toEnd(); }; pics.set(it.id, m); return m; }
function showPic(it, i) { it.pic = i.alt; hang(it, i); paint(it); if (!it.tmp) onShelf('readwrite', s => s.put(i, pkey(it.id))); }
const unhang = id => { pics.delete(id); onShelf('readwrite', s => s.delete(pkey(id))); if (shots.delete(id) || true) onShelf('readwrite', s => s.delete(pkey(id) + '#p')); };
async function fetchPic(it) { if (pics.has(it.id)) return; pics.set(it.id, null); const i = await onShelf('readonly', s => s.get(pkey(it.id))); if (i) hang(it, i); else it.pic = ''; paint(it); }
// Pictures whose question is gone (only the last 150 are kept) are removed too.
onShelf('readonly', s => s.getAllKeys()).then(ks => { const have = new Set(items.map(x => pkey(x.id))); for (const k of ks || []) if (k.startsWith(uid + '/') && !have.has(k.replace(/#p$/, ''))) onShelf('readwrite', s => s.delete(k)); });
function download(it) { const src = pics.get(it.id)?.src; if (!src) return; const a = el('a'); a.href = src; a.download = (it.pic || 'picture').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50) + '.' + (src.match(/^data:image\/(\w+)/)?.[1] || 'png').replace('jpeg', 'jpg'); a.click(); }

/* ---------- drawing (keyed, so only new items animate) ---------- */
// A small chart of its own: bars or a line, with the numbers written on it, so it can be read without colours.
function drawChart(box, t) {
  let d; try { d = JSON.parse(t); } catch {} const v = (Array.isArray(d?.values) ? d.values : []).slice(0, 16).map(Number), L = (Array.isArray(d?.labels) ? d.labels : []).slice(0, 16).map(x => String(x).slice(0, 24)); if (v.length < 2 || v.length !== L.length || !v.every(Number.isFinite)) return box.remove();
  const unit = String(d.unit || '').slice(0, 8), show = n => n.toLocaleString('en-IN', { maximumFractionDigits: 2 }) + (unit === '%' ? '%' : unit && !/[₹$€£]/.test(unit) ? ' ' + unit : ''), money = n => (/[₹$€£]/.test(unit) ? (n < 0 ? '-' : '') + unit + show(Math.abs(n)) : show(n)), max = Math.max(...v, unit === '%' ? 100 : 0), min = Math.min(...v, 0), span = max - min || 1; box.append(el('figcaption', '', String(d.title || '').slice(0, 90)));
  if (d.type === 'line') { const N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg'), mk = (n, a, x) => { const e = s.appendChild(document.createElementNS(N, n)); for (const k in a) e.setAttribute(k, a[k]); if (x) e.textContent = x; }, X = i => 34 + i * 292 / (v.length - 1), lo = Math.min(...v), hi = Math.max(...v), Y = n => 130 - (n - lo) / (hi - lo || 1) * 95; s.setAttribute('viewBox', '0 0 360 170'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', L.map((x, i) => x + ': ' + money(v[i])).join(', ')); mk('polyline', { points: v.map((n, i) => X(i) + ',' + Y(n)).join(' ') }); const every = Math.ceil(v.length / 6); v.forEach((n, i) => { mk('circle', { cx: X(i), cy: Y(n), r: 4 }); if (i % every === 0 || i === v.length - 1) { mk('text', { x: X(i), y: Y(n) - 11 }, money(n)); mk('text', { x: X(i), y: 158, class: 'lab' }, L[i].slice(0, 9)); } }); return box.append(s); }
  const g = box.appendChild(el('div', 'bars')); v.forEach((n, i) => { const r = g.appendChild(el('div')), t = r.appendChild(el('div', 'track')), f = t.appendChild(el('i', n < 0 ? 'neg' : '')); r.prepend(el('span', '', L[i])); r.append(el('b', '', money(n))); f.style.width = Math.abs(n) / span * 100 + '%'; f.style.marginLeft = (min < 0 ? (n < 0 ? n - min : -min) / span * 100 : 0) + '%'; });
}
export function inline(p, s) { for (const m of s.split(/(\*\*[^*]+\*\*|`[^`]+`)/)) { if (/^\*\*.+\*\*$/.test(m)) inline(p.appendChild(el('b')), m.slice(2, -2)); else if (/^`.+`$/.test(m)) p.append(el('code', '', m.slice(1, -1))); else if (m) p.append(m); } return p; }
// At most three small links, one for each site.
function sites(links) { const m = new Map(); for (const x of links) try { const h = new URL(x.url).hostname.replace(/^(www|m|en)\./, ''); if (!m.has(h)) m.set(h, x); } catch {} return [...m].slice(0, 3); }
export function saveFile(data, type, name) { const a = el('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
// Code: its language, Copy, and for JavaScript and web pages a Run button. It runs in a sealed frame that has no
// network, no storage and no way to reach this app.
function codeBox(box, lang, name) {
  const w = box.appendChild(el('div', 'code')); w.dataset.lang = lang || ''; const h = w.appendChild(el('div', 'chead')), c = w.appendChild(el('pre')).appendChild(el('code')); h.append(el('span', '', name || lang || 'code')); const b = (t, f) => { const x = h.appendChild(el('button', '', t)); x.type = 'button'; x.onclick = () => f(x); return x; };
  if (/^(html|svg)$/.test(lang)) { b('Open', () => hooks.onOpen?.(c.textContent, lang)); b('Save', () => saveFile(c.textContent, lang === 'svg' ? 'image/svg+xml' : 'text/html', 'jaskai-app.' + lang)); }
  if (/^(js|javascript|html|svg)$/.test(lang)) b('Run', x => { const old = w.querySelector('iframe'); if (old) { old.remove(); x.textContent = 'Run'; return; } const f = el('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.title = 'Result'; f.src = '/run.html'; f.onload = () => f.contentWindow.postMessage({ kind: /html|svg/.test(lang) ? 'page' : 'js', code: c.textContent }, '*'); w.append(f); x.textContent = 'Close'; });
  b('Copy', async x => { try { await navigator.clipboard.writeText(c.textContent); x.textContent = 'Copied'; } catch { x.textContent = 'Blocked'; } setTimeout(() => { x.textContent = 'Copy'; }, 1500); }); return c;
}
// A meme of JaskAi's own: a situation, a face and a punchline. While it is still being written, what is there is shown.
function memeBox(box) { const c = box.appendChild(el('div', 'meme')), part = { top: el('p'), face: el('div', 'mface'), bottom: el('p') }; c.append(part.top, part.face, part.bottom); c.style.setProperty('--m', ['#5b2be0,#0a84ff', '#d6336c,#f76707', '#0b7285,#2b8a3e', '#862e9c,#d6336c'][box.closest('article')?.parentNode ? [...box.closest('article').parentNode.children].indexOf(box.closest('article')) % 4 : 0]); return { line(l) { const m = /^\s*(top|face|bottom)\s*:\s*(.*)$/i.exec(l); if (m) part[m[1].toLowerCase()].textContent = m[2].replace(/\*\*/g, '').slice(0, m[1].toLowerCase() === 'face' ? 12 : 140); } }; }
function md(box, src) {
  let list = null, pre = null, meme = null, chart = null, table = null;
  for (const l of src.split('\n')) {
    if (chart) { if (/^\s*```/.test(l)) { drawChart(chart.box, chart.t); chart = null; } else chart.t += l; continue; } if (!pre && !meme && /^\s*```\s*chart\b/i.test(l)) { list = table = null; chart = { box: box.appendChild(el('figure', 'chart')), t: '' }; continue; }
    if (!pre && !meme && /^\s*\|.*\|\s*$/.test(l)) { const c = l.trim().slice(1, -1).split('|').map(x => x.trim()); list = null; if (c.every(x => /^:?-{2,}:?$/.test(x))) continue; const head = !table; table ??= box.appendChild(el('div', 'tbl')).appendChild(el('table')); const tr = table.appendChild(el('tr')); for (const x of c) inline(tr.appendChild(el(head ? 'th' : 'td')), x); continue; } if (l.trim()) table = null;
    if (meme) { if (/^\s*```/.test(l)) meme = null; else meme.line(l); continue; } if (!pre && /^\s*```\s*meme\b/i.test(l)) { list = null; meme = memeBox(box); continue; }
    if (/^\s*```/.test(l)) { if (pre) pre = null; else { list = null; pre = codeBox(box, l.trim().slice(3).trim().toLowerCase().split(/\s/)[0], /\bfile=([\w./-]{1,80})/.exec(l)?.[1]); } continue; }
    if (pre) { pre.append((pre.textContent ? '\n' : '') + l); continue; }
    const m = l.match(/^\s*(?:([-*•])|(\d+)[.)])\s+(.*)/);
    if (m) { const t = m[1] ? 'UL' : 'OL'; if (list?.tagName !== t) { list = box.appendChild(el(t)); if (m[2]) list.start = +m[2]; } inline(list.appendChild(el('li')), m[3]); continue; }
    if (!l.trim()) continue; list = null; inline(box.appendChild(el('p')), l.replace(/^#+\s*/, ''));
  }
}
const rows = new Map(), arts = new Map(), out = $('out');
const lessMotion = matchMedia('(prefers-reduced-motion:reduce)');
let gliding = 0; const near = () => !!gliding || out.scrollHeight - out.scrollTop - out.clientHeight < 90;
// Glides to the newest line instead of jumping. Any touch or wheel hands control back at once.
function toEnd(jump) {
  if (jump || lessMotion.matches || document.hidden) { cancelAnimationFrame(gliding); gliding = 0; out.scrollTop = out.scrollHeight; return; }
  if (gliding) return; const step = () => { const d = out.scrollHeight - out.clientHeight - out.scrollTop; if (d < 1) { gliding = 0; return; } const was = out.scrollTop; out.scrollTop = was + Math.max(1, d * .2); gliding = out.scrollTop > was ? requestAnimationFrame(step) : 0; }; gliding = requestAnimationFrame(step);
}
for (const e of ['wheel', 'touchstart', 'pointerdown', 'keydown']) out.addEventListener(e, () => { cancelAnimationFrame(gliding); gliding = 0; }, { passive: true });
// What the agent did: its plan and every tool it used. Open while it works, folded when it is done.
function trace(it, t) { const r = it.tr ??= { plan: [], steps: [] }; if (Array.isArray(t.plan)) r.plan = t.plan.slice(0, 6).map(String); else if (t.end) r.end = t.end; else { const s = { id: t.id, label: String(t.label), what: String(t.what || ''), state: t.state }, i = r.steps.findIndex(x => x.id === t.id); if (i < 0) r.steps.push(s); else r.steps[i] = s; } paint(it); }
function work(it) {
  const r = it.tr, d = el('details', 'work'), run = it.st === 'run', n = r.steps.length; d.open = r.open ?? run; d.append(el('summary', '', run ? 'Working on it' : `${n} step${n === 1 ? '' : 's'}${r.end ? ` in ${r.end.secs} s` : ''}`)); d.firstChild.onclick = () => { r.open = !d.open; };
  if (r.plan.length) { const o = d.appendChild(el('ol', 'plan')); for (const p of r.plan) o.append(el('li', '', p)); } const u = d.appendChild(el('ul')); for (const s of r.steps) { const li = u.appendChild(el('li', s.state === 'run' && !run ? 'fail' : s.state)); li.append(el('b', '', s.label)); if (s.what) li.append(' ', el('span', '', s.what)); }
  if (r.end?.window) d.append(el('p', '', `${r.end.model} · read ${r.end.used.toLocaleString('en-IN')} of ${r.end.window.toLocaleString('en-IN')} tokens at most`)); return d;
}
function fill(it) {
  const a = arts.get(it.id); a.replaceChildren(el('p', 'q', it.q)); if (it.ph) { const w = el('div', 'shots'); a.prepend(w); const put = l => w.replaceChildren(...l.map((p, i) => { const m = el('img'); m.alt = `Your photo ${i + 1}`; m.src = `data:${p.type};base64,${p.data}`; return m; })); if (shots.has(it.id)) put(shots.get(it.id)); else photosOf(it).then(put); } const b = a.appendChild(el('div')); if (it.pic) { const m = pics.get(it.id); if (m) b.append(m); else fetchPic(it); } if (it.tr && (it.tr.steps.length || it.tr.plan.length)) b.append(work(it)); md(b, it.a);
  if (it.st === 'run') { const last = it.a && b.lastElementChild || b.appendChild(el('p', 'dim', it.step || '')); (last.lastElementChild?.matches('li,code') && !last.matches('p') ? last.lastElementChild : last).append(' ', el('i', it.a ? 'cur' : 'think')); }
  if (it.hold && it.old) { b.append(el('p', 'src', `Until then, your saved answer to “${it.old.q.slice(0, 90)}”:`)); const o = b.appendChild(el('div', 'old')); md(o, it.old.a); }
  if (it.st === 'wait') b.append(el('p', 'src', 'waiting…'));
  if (it.err) b.append(el('p', 'bad', it.err));
  if (it.cut) b.append(el('p', 'src', 'This answer hit the length limit.'));
  if (it.st !== 'run') for (const c of b.querySelectorAll('.code pre code')) colour(c, c.closest('.code').dataset.lang); // coloured once the code is complete
  if (it.links?.length) { const s = b.appendChild(el('div', 'src cites')); s.setAttribute('aria-label', 'Sources'); for (const [site, x] of sites(it.links)) { const k = el('a', '', site); k.href = x.url; k.title = x.title || x.url; k.target = '_blank'; k.rel = 'noopener noreferrer'; s.append(k); } }
  if (it.cites?.length && it.st !== 'run') { const d = b.appendChild(el('details', 'cited')), o = el('ol'); d.append(el('summary', '', `${it.cites.length} sources`), o); for (const x of it.cites) { const k = o.appendChild(el('li')).appendChild(el('a', '', x.title)); k.href = x.url; k.target = '_blank'; k.rel = 'noopener noreferrer'; } }
  if (it.st === 'ok') drawCheck(it, b);
  if (it.docs?.length && it.st !== 'run') b.append(el('p', 'src', 'From your documents: ' + it.docs.join(', ')));
  if (it.btn?.length && it.st !== 'run') { const s = b.appendChild(el('div', 'go2')); for (const x of it.btn) { const k = el('a', 'btn', x.label); k.href = x.url; k.target = '_blank'; k.rel = 'noopener noreferrer'; s.append(k); } }
  const act = a.appendChild(el('div', 'act')), bt = (t, f) => { const x = el('button', '', t); x.type = 'button'; x.onclick = () => f(x); act.append(x); };
  if (it.st === 'run') bt('Stop', () => ctl?.abort());
  if (it.st === 'ok') bt('Copy', async x => { try { await navigator.clipboard.writeText(it.a); x.textContent = 'Copied'; } catch { x.textContent = 'Copy blocked'; } setTimeout(() => { x.textContent = 'Copy'; }, 1500); });
  if (it.a && !it.res && !it.tr && (it.st === 'err' || it.st === 'ok' && it.cut)) bt('Continue', () => { it.more = it.a; it.st = 'wait'; it.err = ''; draw(); pump(); });
  if (it.st === 'ok') { hooks.answerTools?.(it, bt, b); }
  if ((it.st === 'ok' || it.st === 'err') && it.src !== '' && !it.ph) bt('Edit', () => { editing = it.id; $('text').value = it.q; grow(); $('text').focus(); say('Change your question and send it. What came after it is replaced.'); });
  if (it.st === 'ok' && !it.tmp && items.some(x => x.c === it.c && x !== it)) bt('Branch', () => branch(it));
  if (it.st === 'ok' && pics.get(it.id)) bt('Save picture', () => download(it));
  // Thumbs teach the app owner what to improve. A private chat has none, so nothing of it leaves.
  if (it.st === 'ok' && cfg?.accounts && !cfg.user.guest && !it.priv && !it.tr && !it.tmp) { if (it.fb) act.append(el('span', 'dim fbk', it.fb === 'up' ? 'Thanks 🙂' : 'Thanks, noted')); else for (const [t, l, v] of [['👍', 'Good answer', 'up'], ['👎', 'Not a good answer', 'down']]) { bt(t, () => { if (v === 'up') { it.fb = 'up'; save(); paint(it); post('auth', { do: 'feedback', good: true }).catch(() => {}); return; } const f = el('form', 'why'), i = f.appendChild(el('input')); i.placeholder = 'What should be better?'; i.maxLength = 240; i.setAttribute('aria-label', i.placeholder); f.append(el('button', 'btn', 'Send')); f.onsubmit = e => { e.preventDefault(); it.fb = 'down'; save(); paint(it); post('auth', { do: 'feedback', good: false, q: it.q, a: it.a.slice(0, 600), why: i.value.trim() || undefined }).catch(e => say(e.message, 1)); }; a.querySelector('.why')?.remove(); a.append(f); i.focus({ preventScroll: true }); }); act.lastChild.setAttribute('aria-label', l); act.lastChild.title = l; } }
  if (it.st === 'ok' || it.st === 'err') bt(it.st === 'ok' ? 'Ask again' : 'Retry', () => { it.st = 'wait'; delete it.more; it.a = it.err = it.pic = ''; pics.delete(it.id); it.links = []; draw(); pump(); });
  if (it.st === 'ok' && it.by) { const x = act.appendChild(el('button', 'by', it.by)); x.type = 'button'; x.title = 'The AI model that wrote this answer'; x.onclick = about; }
}
hooks.repaint = it => paint(it);
function paint(it) { const s = near(); if (arts.has(it.id)) fill(it); if (s) toEnd(); }
let first = true, wantedText = '';
const still = () => lessMotion.matches ? 0 : 160;
export function openChat(id) { chat = id; editing = ''; if (!id) temp = false; else temp = !!items.find(x => x.c === id)?.tmp; hooks.onChat?.(); try { id ? sessionStorage.setItem('jaskai-chat', id) : sessionStorage.removeItem('jaskai-chat'); } catch {} say(''); drop(); for (const [k, a] of arts) a.hidden = items.find(x => x.id === k)?.c !== chat; draw(true); toEnd(true); }
// A second chat that starts with everything up to this answer. The first one stays as it is.
function branch(it) {
  const upto = items.slice(0, items.indexOf(it) + 1).filter(x => x.c === it.c && x.st === 'ok'), at = Date.now(), id = at + '-branch', name = nameOf(it.c, upto[0]);
  items.push(...upto.map((x, i) => { const { ph, pic, fb, more, ...y } = structuredClone(x); return { ...y, id: i ? `${at + i}-${Math.random().toString(36).slice(2, 8)}` : id, c: id }; }));
  opt.names = { ...opt.names, [id]: `${name} (branch)`.slice(0, 80) }; if (chatText.has(it.c)) chatText.set(id, chatText.get(it.c)); openChat(id); say('This is a copy of the chat up to that answer. The first chat is unchanged.');
}
const nameOf = (id, first) => opt.names[id] || first?.q || 'Chat';
// The name is changed in place. Empty brings the first question back.
function rename(id, li, list) {
  const g = li.firstChild, i = el('input', 'rename'); i.value = nameOf(id, list[0]).slice(0, 80); i.maxLength = 80; i.setAttribute('aria-label', 'New name of the chat'); g.hidden = true; li.prepend(i); i.focus(); i.select(); let done = false;
  const end = keep => { if (done) return; done = true; const t = i.value.trim(); i.remove(); g.hidden = false; if (keep) { const { [id]: _, ...rest } = opt.names; opt.names = t && t !== list[0].q ? { ...rest, [id]: t } : rest; draw(); } }; i.onblur = () => end(true); i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true); } if (e.key === 'Escape') end(false); };
}
// The open chat as a Markdown file, which any editor can read.
export function saveChat() {
  const list = items.filter(x => x.c === chat && x.a); if (!list.length) return say('There is nothing to save yet.', 1); const name = nameOf(chat, list[0]).slice(0, 80), when = x => { const d = new Date(parseInt(x.id, 10)); return isNaN(d) ? '' : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }); };
  saveFile([`# ${name}\n`, ...list.map(x => `## ${x.q.replace(/\n+/g, ' ')}\n\n${[when(x), x.by].filter(Boolean).join(' · ')}\n\n${x.a}\n${(x.cites || x.links || []).map((s, i) => `\n${i + 1}. [${(s.title || s.url).replace(/[[\]]/g, '')}](${s.url})`).join('')}\n`)].join('\n'), 'text/markdown', (name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50) || 'chat') + '.md');
}
function removeChat(id, li) {
  if (items.some(x => x.c === id && x.st === 'run')) ctl?.abort();
  li.animate([{}, { opacity: 0, transform: 'translateX(-12px)' }], { duration: still(), easing: 'ease-in' }).onfinish = () => { items = items.filter(x => x.c !== id); delete opt.names[id]; if (chat === id) openChat(null); else draw(); };
}
const PEN = 'M4.500 19.500l1-4L16 5a1.800 1.800 0 0 1 2.600 0l.4.400a1.800 1.800 0 0 1 0 2.600L8.500 18.500zM14 7l3 3', PIN = 'M9 3.500h6l-.8 6 3.300 3.500H6.500l3.300-3.500zM12 13v7.500', BIN = 'M5 7h14M10 4h4M7 7l.8 12a1.500 1.500 0 0 0 1.500 1.400h5.400a1.500 1.500 0 0 0 1.500-1.400L17 7M10.500 11v5.500M13.500 11v5.500';
function icon(d) { const n = 'http://www.w3.org/2000/svg', s = document.createElementNS(n, 'svg'), p = document.createElementNS(n, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; }
// On a wide screen the message box waits in the middle and slides down with the first question.
function home(v) { if (document.body.hasAttribute('data-home') === v) return; const c = $('comp'), y = c.getBoundingClientRect().top; document.body.toggleAttribute('data-home', v); const d = (y - c.getBoundingClientRect().top) / (+getComputedStyle(document.documentElement).getPropertyValue('--z') || 1); if (Math.abs(d) > 4 && !lessMotion.matches && !first) c.animate([{ transform: `translate3d(0,${d}px,0)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.32,.72,0,1)' }); }
function draw(newest) {
  const s = newest || near(), ids = new Set(items.map(x => x.id)), chats = new Map(); for (const it of items) { const c = chats.get(it.c); if (c) c.push(it); else chats.set(it.c, [it]); }
  for (const [id, n] of arts) if (!ids.has(id)) { n.remove(); arts.delete(id); unhang(id); }
  for (const [id, n] of rows) if (!chats.has(id)) { n.remove(); rows.delete(id); }
  // The side list: one line for each chat, the latest first.
  const order = [...chats].sort((a, b) => opt.pins.includes(b[0]) - opt.pins.includes(a[0]) || items.indexOf(b[1].at(-1)) - items.indexOf(a[1].at(-1))); let shown = 0;
  order.forEach(([id, list], i) => {
    let li = rows.get(id);
    if (!li) { li = el('li'); rows.set(id, li); const g = el('button', 'pick'), d = el('button', 'del'), p = el('button', 'pin'), n = el('button', 'ren'); n.append(icon(PEN)); n.title = 'Rename'; n.onclick = () => rename(id, li, items.filter(x => x.c === id)); p.append(icon(PIN)); d.append(icon(BIN)); p.onclick = () => { opt.pins = opt.pins.includes(id) ? opt.pins.filter(x => x !== id) : [...opt.pins, id].slice(-50); draw(); }; g.onclick = () => { openChat(id); hooks.onPick?.(); }; d.setAttribute('aria-label', 'Delete chat: ' + list[0].q); d.onclick = () => removeChat(id, li); li.append(g, p, d, n); d.before(n); }
    const name = nameOf(id, list[0]), g = li.querySelector('.pick'), pin = li.querySelector('.pin'); if (g.textContent !== name) g.textContent = g.title = name; li.querySelector('.ren').setAttribute('aria-label', 'Rename chat: ' + name);
    const pinned = opt.pins.includes(id); li.classList.toggle('pinned', pinned); pin.title = pinned ? 'Unpin' : 'Pin to the top'; pin.setAttribute('aria-label', (pinned ? 'Unpin chat: ' : 'Pin chat: ') + name);
    if ($('list').children[i] !== li) $('list').insertBefore(li, $('list').children[i] || null);
    li.classList.toggle('on', id === chat); li.dataset.st = list.some(x => ['run', 'wait'].includes(x.st)) ? 'run' : list.at(-1).st; if (id === chat) g.setAttribute('aria-current', 'true'); else g.removeAttribute('aria-current');
    li.hidden = !!wantedText && !name.toLowerCase().includes(wantedText) && !list.some(x => (x.q + ' ' + x.a).toLowerCase().includes(wantedText)); shown += !li.hidden;
  });
  for (const it of items) {
    if (!arts.has(it.id)) { const a = el('article'); a.hidden = it.c !== chat; arts.set(it.id, a); out.append(a); }
    const sig = it.st + it.a.length + it.err; const a = arts.get(it.id); if (a.dataset.sig !== sig) { a.dataset.sig = sig; fill(it); }
  }
  $('none').hidden = !!shown; $('none').textContent = chats.size ? 'No chat matches that.' : 'Your questions will show here.'; $('clear').hidden = !chats.size; $('hello').hidden = !!chat && chats.has(chat); $('out').hidden = !$('hello').hidden; home(!$('hello').hidden);
  if (s) toEnd(first); first = false; pill(); save();
}

/* ---------- live voice ---------- */
let heard = '', unsure = false, timer = 0, stopFn = null;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function micUI(on) { live = on; $('mic').classList.toggle('live', on); pill(); }
function flush() { clearTimeout(timer); const t = heard.trim(); heard = ''; const check = unsure; unsure = false; if (!t) return; if (opt.auto && !hooks.hold && !check) add(t, 'mic'); else { $('text').value = ($('text').value + ' ' + t).trim(); grow(); } say(check ? 'I am not sure I heard that right. Check the words, then send.' : ''); if (live) stopFn?.(); }
const settle = ms => { clearTimeout(timer); timer = setTimeout(flush, ms); };
const SILENT = 'I did not hear anything. Tap to try again.';
function speech() {
  let on = true, fatal = ''; const r = new SR(); r.lang = opt.lang === 'auto' ? navigator.language || 'en-IN' : opt.lang; r.interimResults = true; r.continuous = !/Android/i.test(navigator.userAgent);
  r.onresult = e => {
    let p = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) heard = (heard + ' ' + t).trim(); else p += t; }
    say(heard + ' ' + p); settle(p ? 5000 : 1600);
  };
  r.onerror = e => {
    if (e.error === 'aborted') return; on = false; if (e.error === 'no-speech') return fatal = SILENT;
    if (e.error === 'service-not-allowed' && cfg?.transcribe) return fatal = 'clip';
    fatal = { 'not-allowed': 'Microphone is blocked. Allow it for this site in your browser settings, then try again.', 'service-not-allowed': 'Speech recognition is off on this device. On iPhone, turn on Dictation in Settings.', 'audio-capture': 'No microphone was found.', network: 'Speech recognition needs an internet connection.' }[e.error] || 'Speech recognition stopped: ' + e.error;
  };
  r.onend = () => { if (on) return setTimeout(() => { if (on) try { r.start(); } catch {} }, 200); micUI(false); flush(); if (fatal === 'clip') return clip(); if (fatal) say(fatal, fatal !== SILENT); };
  r.start(); micUI(true); say(''); stopFn = () => { on = false; r.stop(); };
}
// Accurate hearing: clips go to Whisper on the server, with a list of technical words.
const sttHeaders = use => ({ 'content-type': 'application/octet-stream', 'x-audio-ext': net.slow ? 'adpcm' : 'wav', 'x-use': use, 'x-lang': use === 'meeting' ? 'en' : opt.lang === 'auto' ? '' : opt.lang.slice(0, 2), 'x-terms': encodeURIComponent(opt.terms), ...(isPrivate() && { 'x-private': '1' }) });
export const listenTo = (pcm, use = '') => { const id = Math.random().toString(36).slice(2, 14); return steady(async go => { const headers = { ...sttHeaders(use), 'x-once': id, ...(go && { 'x-retry': '1' }) }; return (await api('transcribe', { method: 'POST', headers, body: headers['x-audio-ext'] === 'adpcm' ? pack(pcm) : wav(pcm) })).json(); }, { onHold: () => say(GONE + ' What you said is kept and is written down when it is back.') }); };
// One tap: listen, stop 2 s after the voice ends, answer. The text and the answer are prepared during that pause.
async function smart() {
  let s; try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }); } catch (e) { return say(e.name === 'NotFoundError' ? 'No microphone was found.' : 'Microphone is blocked. Allow it for this site in your browser settings, then try again.', 1); }
  const gap = hooks.hold ? 3000 : 2000; // practice replies have longer pauses
  let on = true, talking = false, open = 0, last = 0, idle = 0, end = 0, chain = Promise.resolve(), close; heard = ''; unsure = false;
  // Every pause sends everything said so far, not only the last few words: whole sentences are heard much better than pieces.
  let bits = [], size = 0; const texts = [], sure = []; clearTimeout(timer);
  const settled = () => {
    if (on) return; writing = open > 0; pill(); if (writing) return;
    if (!heard) { drop(); return say(SILENT); }
    flush(); // misheard words are worked out by the AI
  };
  const stop = quietly => { if (!on) return; on = false; clearTimeout(idle); clearTimeout(end); close(); micUI(false); $('mic').style.removeProperty('--lv'); if (!quietly) settled(); };
  const waitQuiet = () => { clearTimeout(idle); idle = setTimeout(() => { if (!talking && !open && !heard) stop(); }, 9000); };
  const seg = segmenter({ pause: 6, longest: 250,
    onLevel: (v, t, voice) => {
      if (!on) return; const now = performance.now(); if (voice) last = now; $('mic').style.setProperty('--lv', voice ? Math.min(1, v * 9).toFixed(2) : 0);
      if (t === talking) return; talking = t;
      if (t) { clearTimeout(end); clearTimeout(idle); drop(); say((heard + ' …').trim()); } else end = setTimeout(stop, Math.max(0, last + gap - now));
    },
    onClip: pcm => {
      if (size > RATE * 90) { bits = []; size = 0; texts.push(''); } if (!texts.length) texts.push(''); const g = texts.length - 1; bits.push(pcm); size += pcm.length;
      const all = new Float32Array(size); let at = 0; for (const b of bits) { all.set(b, at); at += b.length; }
      open++; say((heard + ' writing…').trim()); const job = listenTo(all, hooks.hold ? 'practice' : 'ask'); job.catch(() => {});
      chain = chain.then(async () => {
        try {
          const r = await job; open--; if (r.text) { texts[g] = r.text; sure[g] = r.sure !== false; heard = texts.join(' ').trim(); unsure = sure.includes(false); } say(heard);
          if (on && !heard && !talking) { clearTimeout(end); waitQuiet(); }
          if (on && heard && !unsure && !talking && !open && opt.auto && !hooks.hold) prepare(heard);
          settled();
        } catch (e) { open--; const was = on; stop(true); writing = false; pill(); drop(); if (was && SR) { say('Accurate hearing is not available now, so I switched to browser hearing. ' + e.message, 1); setTimeout(speech, 1500); } else say(e.message, 1); }
      });
    } });
  try { close = await openAudio(s, seg); } catch { s.getTracks().forEach(t => t.stop()); return SR ? speech() : clip(); }
  for (const p of ['transcribe', 'ask']) fetch('/api/' + p).catch(() => {}); // wakes the server while you speak
  stopFn = () => stop(); micUI(true); say(''); waitQuiet(); s.getAudioTracks()[0].onended = () => stop();
}
// Browsers without speech recognition: record a clip and transcribe it on the server.
async function clip() {
  let s; try { s = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return say('Microphone is blocked or missing. Allow it, then try again.', 1); }
  const m = new MediaRecorder(s), b = []; m.ondataavailable = e => b.push(e.data);
  m.onstop = () => { s.getTracks().forEach(t => t.stop()); micUI(false); recording(new File(b, 'your clip', { type: m.mimeType }), 'mic'); };
  m.start(); micUI(true); say('Recording. Tap again when you finish.'); stopFn = () => m.stop();
}
export const stopMic = () => { if (live) stopFn?.(); };
$('mic').onclick = () => { navigator.vibrate?.(8); if (live) return stopFn?.(); if (cfg?.transcribe && opt.hear === 'ai' && window.AudioWorkletNode) smart(); else if (SR) speech(); else if (cfg?.transcribe && window.MediaRecorder) clip(); else say('This browser has no speech recognition. Use Chrome, Edge or Safari.', 1); };

/* ---------- recordings: converted to 16 kHz mono and sent in parts, so any length up to 2 hours fits ---------- */
const PART = RATE * 120;
export function wav(pcm) {
  const b = new DataView(new ArrayBuffer(44 + pcm.length * 2)), str = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); b.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, RATE, true); b.setUint32(28, RATE * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); str(36, 'data'); b.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  return b.buffer;
}
function parts(pcm) { // cut at the quietest moment in the last 10 s of each part, so words stay whole
  const res = []; let at = 0; const w = RATE / 5;
  while (pcm.length - at > PART) { let best = at + PART, low = Infinity; for (let i = at + PART - RATE * 10; i + w <= at + PART; i += w) { let e = 0; for (let j = i; j < i + w; j += 8) e += Math.abs(pcm[j]); if (e < low) { low = e; best = i + w / 2; } } res.push(pcm.subarray(at, best)); at = best; }
  res.push(pcm.subarray(at)); return res;
}
async function recording(f, src) {
  say('Reading the recording…');
  try {
    if (f.size > 200e6) throw Error('That file is over 200 MB. Split it first.');
    let buf; const ac = new AudioContext({ sampleRate: RATE });
    try { buf = await ac.decodeAudioData(await f.arrayBuffer()); } catch { throw Error('This browser cannot read that file. Try MP3, M4A or WAV.'); } finally { ac.close(); }
    if (buf.duration > 7200) throw Error('That recording is over 2 hours. Split it first.');
    const pcm = new Float32Array(buf.length); for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) pcm[i] += d[i] / buf.numberOfChannels; }
    const ps = parts(pcm); let text = '';
    for (let i = 0; i < ps.length; i++) {
      if (ps.length > 1) say(`Transcribing part ${i + 1} of ${ps.length}…`); else say('Transcribing…');
      text += ' ' + (await listenTo(ps[i], src === 'mic' ? hooks.hold ? 'practice' : 'ask' : 'upload')).text;
    }
    text = text.trim(); if (!text) throw Error('No speech was found in that recording.');
    if (src === 'mic') { say(''); return add(text, 'mic'); }
    say('Finding the questions…'); const { questions } = await (await post('extract', { text, provider: opt.prov })).json();
    if (!questions.length) return say('No questions found. It said: ' + text.slice(0, 300));
    questions.forEach(q => add(q, 'file')); say(`${questions.length} question${questions.length > 1 ? 's' : ''} found in ${f.name}`);
  } catch (e) { say(e.message || 'Could not read the recording.', 1); }
}
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) recording(f, 'file'); };

/* ---------- controls ---------- */
hooks.grow = () => grow(); function grow() { const t = $('text'); t.style.height = '44px'; t.style.height = Math.min(t.scrollHeight, 116) + 'px'; const has = !!t.value.trim() || !!hooks.photos?.(true); $('send').disabled = !has; $('comp').classList.toggle('has', has); }
$('text').oninput = grow;
$('text').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('comp').requestSubmit(); } };
$('comp').onsubmit = e => { e.preventDefault(); const t = $('text').value; $('text').value = ''; grow(); add(t, 'typed'); };
let sureClear = 0;
$('clear').onclick = () => { const b = $('clear'); if (!sureClear) { b.textContent = 'Tap again to clear'; sureClear = setTimeout(() => { sureClear = 0; b.textContent = 'Clear all'; }, 4000); return; } clearTimeout(sureClear); sureClear = 0; b.textContent = 'Clear all'; ctl?.abort(); items = []; openChat(null); };
$('openFind').onclick = () => { const f = $('find'), on = f.hidden; f.hidden = !on; $('openFind').setAttribute('aria-pressed', on); if (on) f.focus(); else { f.value = wantedText = ''; draw(); } };
$('find').oninput = e => { wantedText = e.target.value.trim().toLowerCase(); draw(); };
// Slides the highlight of a segmented control to the chosen button.
export function thumb() { for (const s of document.querySelectorAll('.seg')) { const b = s.querySelector('[aria-pressed=true]'); if (b?.offsetWidth) { s.style.setProperty('--x', b.offsetLeft + 'px'); s.style.setProperty('--w', b.offsetWidth + 'px'); } } }
addEventListener('resize', thumb);
function segs() { $('provNote').hidden = opt.prov !== 'gemini'; $('hearBox').hidden = !cfg?.transcribe; $('webBox').hidden = cfg?.providers.find(p => p.id === opt.prov)?.web === false || !allowed('web'); for (const id of ['prov', 'len', 'hearBy']) for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === opt[id === 'hearBy' ? 'hear' : id]); thumb(); }
for (const id of ['prov', 'len']) $(id).onclick = e => { const v = e.target.dataset.v; if (v) { opt[id] = v; if (id === 'prov') opt.chose = true; segs(); save(); } };
$('hearBy').onclick = e => { const v = e.target.dataset.v; if (v) { stopMic(); opt.hear = v; segs(); save(); } };
$('terms').value = opt.terms; $('terms').oninput = e => { opt.terms = e.target.value; save(); };
$('lang').value = opt.lang; $('lang').onchange = e => { opt.lang = e.target.value; save(); };
watch(() => opt.cover); for (const id of ['auto', 'web', 'cover']) { $(id).checked = opt[id]; $(id).onchange = e => { opt[id] = e.target.checked; save(); }; }
$('openSet').onclick = () => { $('set').showModal(); thumb(); };
// Phones: pull the settings sheet down to close it.
let from = null, by = 0;
const calm = () => { $('set').classList.remove('drag'); $('set').style.removeProperty('--drag'); from = null; by = 0; };
$('set').addEventListener('touchstart', e => { from = phone() && $('set').scrollTop <= 0 && !e.target.closest('input,textarea,select,.seg') ? e.touches[0].clientY : null; by = 0; }, { passive: true });
$('set').addEventListener('touchmove', e => { if (from == null) return; by = Math.max(0, e.touches[0].clientY - from); if (by > 4) { e.preventDefault(); $('set').classList.add('drag'); $('set').style.setProperty('--drag', by + 'px'); } }, { passive: false });
$('set').addEventListener('touchend', () => { if (from == null) return; const shut = by > 110; $('set').classList.remove('drag'); if (shut) $('set').close(); setTimeout(calm, shut ? 500 : 0); });
addEventListener('keydown', e => { if (!(e.metaKey || e.ctrlKey) || document.querySelector('dialog[open]')) return; if (e.key === 'k') { e.preventDefault(); $('text').focus(); } if (e.key === ',') { e.preventDefault(); $('openSet').click(); } });
$('set').onclick = e => { if (e.target === $('set') || e.target.closest('[data-close]')) $('set').close(); };

// Phones: pull down from the top to refresh, like a browser. Off while listening or captioning.
let pullY = null, pullX = 0, pulled = 0;
const P = $('pull'), pullBack = () => { P.className = ''; P.style.transform = ''; P.style.opacity = ''; P.firstElementChild.style.transform = ''; pullY = null; pulled = 0; };
addEventListener('touchstart', e => {
  pullY = null; if (e.touches.length > 1 || live || hooks.status || P.className === 'go' || document.querySelector('dialog[open]') || e.target.closest('textarea,.comp,.side,#scrim,pre')) return;
  if ((e.target.closest('.out,.qs,.home')?.scrollTop || 0) <= 0) { pullY = e.touches[0].clientY; pullX = e.touches[0].clientX; }
}, { passive: true });
addEventListener('touchmove', e => {
  if (pullY == null) return; const d = e.touches[0].clientY - pullY, side = Math.abs(e.touches[0].clientX - pullX);
  if (!pulled && (d < -4 || side > Math.max(12, d))) { pullY = null; return; } if (d < 8) return;
  if (e.cancelable) e.preventDefault(); const was = pulled; pulled = Math.min(120, d * .5); // resists like a rubber band
  P.className = 'drag' + (pulled >= 64 ? ' ready' : ''); P.style.opacity = Math.min(1, pulled / 40); P.style.transform = `translateY(${pulled - 30}px)`; P.firstElementChild.style.transform = `rotate(${pulled * 4}deg)`;
  if (was < 64 && pulled >= 64) navigator.vibrate?.(8);
}, { passive: false });
const pullEnd = e => {
  if (pullY == null) return; if (pulled < 64 || e.type === 'touchcancel') return pullBack();
  pullY = null; P.className = 'go'; P.firstElementChild.style.transform = ''; P.style.transform = 'translateY(40px)'; save(); try { sessionStorage.setItem('draft', $('text').value); } catch {}
  const go = () => location.reload(), late = new Promise(f => setTimeout(f, 2500)); // also fetches a newer version, if there is one
  Promise.race([late, (async () => { const r = await navigator.serviceWorker?.getRegistration(); await r?.update(); const n = r?.installing; if (n) await new Promise(f => n.addEventListener('statechange', () => ['activated', 'redundant'].includes(n.state) && f())); })().catch(() => {})]).then(() => setTimeout(go, 300));
};
addEventListener('touchend', pullEnd); addEventListener('touchcancel', pullEnd);
try { $('text').value = sessionStorage.getItem('draft') || ''; sessionStorage.removeItem('draft'); grow(); } catch {}

segs(); draw(true); connect().then(() => { if (cfg?.transcribe && opt.hear === 'ai') setTimeout(() => loadVoiceDetector().catch(() => {}), 1500); }); // large, so after everything else
// Opens from the device next time. A new version is loaded when the app is in the background and nothing is going on.
if (navigator.serviceWorker && !/^(localhost|127\.)/.test(location.hostname) || navigator.serviceWorker && new URLSearchParams(location.search).has('sw')) {
  const calm = () => !busy && !live && !hooks.status && !$('dock').firstChild && !$('text').value && !document.querySelector('dialog[open]'); let fresh = false; const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('/sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { fresh = had; if (fresh && performance.now() < 15_000 && calm() && !document.querySelector('main article')) location.reload(); }); // just opened and nothing begun: the new version at once
  addEventListener('visibilitychange', () => { if (document.hidden && fresh && calm()) location.reload(); });
}
