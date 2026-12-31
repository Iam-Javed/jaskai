// Sign-in, the waiting screen, account settings and the admin panel. The server checks everything again.
import { text, call } from './greet.js';
import { allowed, $, el, hooks, opt, save, cfg, KEY, post, connect, boot, forget, say, thumb } from './app.js';
import { mode, TABS } from './modes.js';
import { festive, welcome } from './festive.js';
import './apps.js';
import './tools.js';
import { openKeys } from './keys.js';
import { improve, wishFor } from './improve.js';
import './agent.js';
import './song.js';
import './voice.js';
import { openMemory } from './memory.js';

const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del: k => { try { localStorage.removeItem(k); } catch {} } };
const auth = async b => (await post('auth', b)).json(), adm = async b => (await post('admin', b)).json();
const btn = (t, f, c = 'btn') => { const b = el('button', c, t); b.type = 'button'; b.onclick = () => f(b); return b; };
// A button that asks for a second tap before it does something that cannot be undone.
const sure = (t, ask, f) => btn(t, b => { if (b.dataset.sure) return f(b); b.dataset.sure = 1; b.textContent = ask; setTimeout(() => { delete b.dataset.sure; b.textContent = t; }, 4000); }, 'btn danger');
const PERM = { ask: ['Ask', 'Voice and typed questions, with live data: news, prices, weather, trains'], upload: ['Recordings', 'Upload a recording and get every question answered'], meeting: ['Meeting', 'Live captions and reply ideas'], practice: ['Practice', 'Scrum and interview practice'], image: ['Pictures', 'Make pictures and show maps when asked'], links: ['Links', 'Read web pages and public code links in questions'], web: ['Web search', 'Used only with Jask Max answers'], connect: ['Connectors', 'Their own Jira, Bitbucket, Google Calendar and WhatsApp messages'], agent: ['Agent and documents', 'Goals done in several steps, and answers from their own files'], gpt: ['Jask Max', 'Paid: every answer uses your OpenAI credit'], api: ['API tokens', 'Use JaskAi from their own programs. It spends your free limits'] };
const MAIN = ['ask', 'upload', 'meeting', 'practice']; // the other privileges only add to Ask
const ROLE = { super: 'P1 · Super admin', admin: 'P2 · Admin', user: 'P3 · User' };
const when = d => d ? new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'never';

/* ---------- start: decide which screen to show ---------- */
let open = false, poll = 0;
const face = b => { for (const x of ['signBox', 'waitBox']) if ($(x).hidden === (x === b)) { $(x).hidden = x !== b; if (x === b && $('auth').open && !matchMedia('(prefers-reduced-motion:reduce)').matches) $(x).animate([{ opacity: 0, transform: `translate3d(${b === 'signBox' ? -40 : 40}px,0,0)` }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.32,.72,0,1)' }); } $('auth').scrollTop = 0; };
function showAuth(why = '', must = true) { $('aWhy').textContent = why; $('aLater').hidden = must; open = true; if (!$('auth').open) $('auth').showModal(); thumb(); }
$('auth').addEventListener('cancel', e => { e.preventDefault(); if (!$('aLater').hidden && !$('signBox').hidden) $('aLater').click(); });
$('auth').addEventListener('close', () => { if (open) $('auth').showModal(); });
const hideAuth = () => { open = false; if ($('auth').open) $('auth').close(); };
// Someone else is using the page now: it starts again with their chats, behind a soft fade.
function swap() { hideAuth(); document.body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' }); setTimeout(afresh, 300); }
// Opens the app at its own address. A tab that came from Google would otherwise go back to Google's used link when it is reopened.
let leaving = false, late = false; const afresh = () => { leaving = true; location.replace('/'); };
hooks.onOut = () => { forget(); face('signBox'); showAuth('Please sign in again.', false); };
// Guests: a few free tries, then an account is needed.
let first = true; const leftOver = () => Object.values(cfg?.user?.left || {}).some(n => n > 0);
hooks.onTrial = why => { if (!cfg?.user?.guest) return; face('signBox'); pick('signup'); showAuth(why, false); connect(); };
$('aLater').onclick = () => { hideAuth(); if (!cfg?.user?.guest || !cfg) connect(); }; $('signTop').onclick = () => { face('signBox'); pick('login'); showAuth('', !leftOver()); };
const ROLES = { super: 'Super admin', admin: 'Admin', user: 'Signed in' };
function me(u) { const n = u.guest ? 'Guest' : (u.name || u.email || '').trim(); $('meName').textContent = n; $('meRole').textContent = u.guest ? 'Not signed in' : ROLES[u.role] || ''; $('meDot').textContent = n.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase(); }
hooks.onUse = c => {
  if (c.user) me(c.user);
  const g = !!c.user?.guest, l = c.user?.left; $('signTop').hidden = !g; $('trial').hidden = !g; if (!g) return;
  $('trial').textContent = `Free today: ${l.text} text · ${l.voice} voice · ${l.practice} practice`;
  const none = !Object.values(l).some(x => x > 0); if (none) $('trial').textContent = 'Free tries used. Sign in to continue.'; $('aLater').hidden = none;
  if (none && first) { face('signBox'); pick('signup'); setTimeout(() => showAuth('You have used all your free tries. Create an account or sign in to continue.', true)); } first = false; // after the last try its answer stays readable; the next try, or the next visit, asks for an account
};
hooks.onDone = () => { if (cfg?.user?.guest) connect(); };

// Each person's history and settings are kept apart on this device. What was asked as a guest moves into a new account.
function enter(u) {
  if (store.get('jaskai-user') === u.id) return false;
  const key = 'voice-answers:' + u.id; if (!store.get(key)) { const old = JSON.parse(store.get('voice-answers') || '{}'), prefs = { ...u.prefs }; if (Array.isArray(prefs.weak)) prefs.weak = Object.fromEntries(prefs.weak); store.set(key, JSON.stringify({ items: old.items || [], opt: { ...old.opt, ...prefs } })); }
  store.del('voice-answers'); return store.set('jaskai-user', u.id);
}
hooks.onConfig = c => {
  $('goog').hidden = $('orLine').hidden = !c.google; const u = c.user;
  if (!u) { if (c.blocked) $('aErr').textContent = 'Your account is blocked. Contact the app owner.'; face('signBox'); showAuth(); return false; }
  if (u.guest) { if (store.get('jaskai-user')) { store.del('jaskai-user'); swap(); return false; } clearInterval(poll); setTimeout(ready); if (late) { late = false; showAuth('', false); } return true; }
  if (enter(u)) { swap(); return false; }
  clearInterval(poll); if (!u.perms.some(p => MAIN.includes(p))) poll = setInterval(() => { if (!document.hidden) connect(); }, 30_000); // everything is locked: look by itself until the owner switches something on
  if (late) { late = false; $('aErr').textContent = ''; } hideAuth(); setTimeout(ready); setTimeout(look, 800); return true;
};
function ready() {
  if (leaving) return;
  $('modes').lastElementChild.hidden = !TABS.admin(); $('hi').textContent = call(cfg.user.name);
  mode(opt.mode); festive(); welcome(); account(); sent = shape();
}

/* ---------- sign in and create account ---------- */
let which = 'login'; const hello = () => { try { sessionStorage.setItem('jaskai-hello', 1); } catch {} }; // the festival tune is due
const pick = v => { which = v; for (const b of $('which').children) b.setAttribute('aria-pressed', b.dataset.v === v); const up = v === 'signup'; for (const x of document.querySelectorAll('[data-up]')) x.hidden = !up; $('aName').required = up; $('aPass').autocomplete = up ? 'new-password' : 'current-password'; $('aPass').placeholder = up ? 'At least 10 characters' : ''; $('aGo').textContent = up ? 'Create account' : 'Sign in'; $('codeBox').hidden = true; $('aErr').textContent = ''; thumb(); };
$('which').onclick = e => { if (e.target.dataset.v) pick(e.target.dataset.v); };
$('authForm').onsubmit = async e => {
  e.preventDefault(); $('aGo').disabled = true; $('aErr').textContent = '';
  try {
    const r = await fetch('/api/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ do: which, email: $('aMail').value, password: $('aPass').value, name: $('aName').value, code: $('aCode').value }) }), j = await r.json().catch(() => ({}));
    if (r.ok) { $('aPass').value = $('aCode').value = ''; if (j.step) await second(); else { hello(); await connect(); } } else { $('aErr').textContent = j.error || 'Something went wrong.'; if (j.code) { $('codeBox').hidden = false; $('aCode').focus(); } }
  } catch { $('aErr').textContent = 'Cannot reach the server. Check your connection.'; }
  $('aGo').disabled = false;
};
/* ---------- "Is this you?" ---------- */
// This device is new: show a number until the other device has answered.
let turn = 0;
async function second() {
  const me = ++turn; let viaGoogle = false; face('waitBox'); $('wNum').classList.remove('yes'); $('wNum').textContent = '··'; $('wText').textContent = ''; $('wErr').textContent = ''; showAuth('', true);
  $('wLost').onclick = async () => { if (!viaGoogle) { $('wErr').textContent = 'Go back and choose Continue with Google. Or ask the app owner to sign you out everywhere.'; return; } turn++; try { await auth({ do: 'instead' }); hello(); await connect(); } catch (e) { stop(e); } };
  const stop = e => { turn++; face('signBox'); $('aErr').textContent = e.message; };
  while (me === turn) {
    try {
      const s = await auth({ do: 'wait' }); if (me !== turn) return; if (s.user) { turn++; $('wNum').classList.add('yes'); $('wText').textContent = 'Approved. Welcome back.'; navigator.vibrate?.(12); await new Promise(f => setTimeout(f, 650)); hello(); return viaGoogle ? afresh() : void await connect(); }
      viaGoogle = s.google; $('wNum').textContent = s.number; $('wText').textContent = `Open JaskAi where you are signed in${s.on.length ? ` (${s.on.join(', ')})` : ''} and tap this number.`; $('wLost').textContent = viaGoogle ? 'I can’t use that device. Sign in and sign it out' : 'I can’t use that device';
    } catch (e) { if (me === turn && e.message !== 'Failed to fetch') return stop(e); }
    await new Promise(f => setTimeout(f, 2000));
  }
}
$('wBack').onclick = () => { turn++; face('signBox'); $('aErr').textContent = ''; showAuth('', !leftOver()); };
// This device is signed in: is a new one waiting? It looks while someone is using the page.
let asking = '', touched = Date.now(), looked = 0;
async function look() {
  if (document.hidden || !cfg?.user || cfg.user.guest || cfg.user.legacy || Date.now() - looked < 2000) return; looked = Date.now(); let a; try { a = (await auth({ do: 'asked' })).ask; } catch { return; }
  if (!a) { asking = ''; if ($('you').open) $('you').close(); return; } if (a.id === asking) return; asking = a.id;
  $('yWho').textContent = a.on + (a.place ? ', near ' + a.place : ''); let sent = false; const send = async (pick, b) => { if (sent) return; sent = true; try { const r = await auth({ do: 'answer', id: a.id, pick }); if (b) { b.classList.add(r.yes ? 'yes' : 'no'); $('yPick').classList.add('done'); navigator.vibrate?.(12); await new Promise(f => setTimeout(f, 600)); } $('you').close(); say(r.yes ? 'Approved. The other device is signing in.' : pick === false ? 'Blocked. If someone knows your password, change it in Settings.' : 'Wrong number, so it was blocked. Try signing in there again.', !r.yes); } catch (e) { $('you').close(); say(e.message, 1); } };
  $('yPick').classList.remove('done'); $('yPick').replaceChildren(...a.choices.map(n => btn(String(n), b => send(n, b), ''))); $('yNo').onclick = () => send(false); navigator.vibrate?.(60); if (!$('you').open) $('you').showModal();
}
setInterval(() => { if (Date.now() - touched < 300_000) look(); }, 6000); for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { const idle = Date.now() - touched > 300_000; touched = Date.now(); if (idle) look(); }, { passive: true }); addEventListener('focus', () => { touched = Date.now(); look(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden) { touched = Date.now(); look(); } });
/* ---------- a different line under the greeting every time ---------- */
const LINES = ['What’s on your mind?', 'Where shall we start?', 'Ask me anything.', 'What are we solving today?', 'Got a question? Just say it.', 'How can I help?', 'What are you curious about?', 'Ready when you are.', 'What would you like to learn?', 'Let’s figure it out together.', 'Tell me what you need.', 'What’s next?', 'Stuck on something?', 'Let’s get things done.', 'Big or small, ask away.', 'What’s the plan today?'];
export function line() { const last = +store.get('jaskai-line'); let i; do i = Math.floor(Math.random() * LINES.length); while (i === last); store.set('jaskai-line', i); $('hiSub').textContent = LINES[i]; }
$('hi').textContent = text(); setInterval(() => { const t = text(); if ($('hi').textContent !== t) $('hi').textContent = t; }, 60_000); // at once, so nothing jumps when the server answers
line(); for (const b of ['newChat', 'newTop']) $(b).addEventListener('click', line);
const SAY = { setup: 'Google sign-in is not set up yet.', cancelled: 'Google sign-in was cancelled.', expired: 'That took too long. Please try again.', failed: 'Google sign-in did not work. Please try again.', unverified: 'Google has not verified that email.', blocked: 'Your account is blocked. Contact the app owner.', slow: 'Too many tries. Please wait a while.', database: 'The database cannot be reached right now.' };
const back = new URLSearchParams(location.search).get('signin'); if (back) { history.replaceState(null, '', '/'); if (back === 'ok') { hello(); afresh(); } if (back === 'wait') setTimeout(second); if (Object.hasOwn(SAY, back)) { $('aErr').textContent = SAY[back]; late = true; } }
async function leave() { try { await auth({ do: 'logout' }); } catch {} store.del(KEY); store.del('jaskai-user'); call(''); forget(); location.reload(); }

/* ---------- settings follow the account ---------- */
let sent = '', later = 0;
const shape = () => { const { prov, len, lang, hear, terms, name, notes, pType, pAcc, pRate, mode, auto, web, weak, bots } = opt; return JSON.stringify({ prov, len, lang, hear, terms, name, notes, pType, pAcc, pRate, mode, auto, web, weak, bots }); };
hooks.onSave = () => { if (!cfg?.user || cfg.user.guest || !sent || shape() === sent) return; clearTimeout(later); later = setTimeout(() => { const s = shape(); post('auth', { do: 'prefs', prefs: JSON.parse(s) }).then(() => { sent = s; }, () => {}); }, 2500); };

/* ---------- account section in Settings ---------- */
function account() {
  const u = cfg.user, box = $('acct'); box.hidden = false; box.replaceChildren(); if (u.guest) { const g = el('div', 'group'); const gs = el('span', '', 'You are not signed in'); gs.append(el('small', '', 'Questions are saved for 90 days, and the app owner can see them')); g.append(gs, btn('Sign in', () => { $('set').close(); $('signTop').click(); })); return box.append(g); }
  const row = (a, b, small) => { const r = el('div', 'group'), s = el('span', '', a); if (small) s.append(el('small', '', small)); r.append(s); if (b) r.append(b); box.append(r); return r; };
  row(u.name, el('span', 'badge ' + u.role, ROLE[u.role]), u.email);
  const lim = k => u.limits && u.limits[k] != null ? `${Math.min(u.usage[k], u.limits[k])} of ${u.limits[k]}` : `${u.usage[k] || 0}, no daily limit`;
  row('Used today', el('span', 'dim num', `AI ${lim('ai')} · Voice ${lim('voice')} · Pictures ${lim('image')}`)); row('Calls and songs today', el('span', 'dim num', lim('call')));
  const f = el('form', 'group col'), old = el('input'), nw = el('input'), msg = el('p', 'dim'), go = el('button', 'btn', u.hasPass ? 'Change password' : 'Set password');
  for (const [i, ph, ac] of [[old, 'Current password', 'current-password'], [nw, 'New password, at least 10 characters', 'new-password']]) { i.type = 'password'; i.placeholder = i.ariaLabel = ph; i.autocomplete = ac; i.required = true; i.maxLength = 200; }
  if (u.hasPass) f.append(old); f.append(nw, msg, go); msg.setAttribute('role', 'status'); f.prepend(el('span', '', 'Password'));
  f.onsubmit = async e => { e.preventDefault(); go.disabled = true; try { await auth({ do: 'password', current: old.value, next: nw.value }); u.hasPass = true; account(); say('Password saved. Other devices were signed out.'); $('set').close(); } catch (x) { msg.textContent = x.message; msg.className = 'bad'; } go.disabled = false; };
  box.append(f); const end = el('div', 'group ends'); end.append(btn(allowed('api') ? 'API tokens' : 'API tokens 🔒', () => { $('set').close(); openKeys(); })); end.append(btn('What JaskAi remembers', () => { $('set').close(); openMemory(); }), btn('Download my data', async b => { try { const d = await auth({ do: 'export' }), a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })); a.download = 'jaskai-my-data.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); b.textContent = 'Downloaded'; } catch (x) { say(x.message, 1); $('set').close(); } }), btn('Sign out', leave)); if (u.role !== 'super') end.append(sure('Delete my account', 'Tap again to delete', async () => { try { await auth({ do: 'remove' }); leave(); } catch (x) { say(x.message, 1); } })); box.append(end);
}
$('openSet').addEventListener('click', async () => { if (!cfg?.user) return; try { const c = await (await fetch('/api/config')).json(); if (c.user) { cfg.user.usage = c.user.usage; cfg.user.limits = c.user.limits; account(); } } catch {} });

/* ---------- admin panel ---------- */
let data = null, page = 'overview', chosen = '';
const A = $('aout'), show = v => { document.body.dataset.adm = v; };
hooks.onMode = m => { if (m === 'admin' && cfg?.user?.role === 'super') { show('list'); load(); } };
const head = (t, sub) => { const h = el('div', 'ah'), b = btn('‹ Back', () => show('list'), 'link back'), d = el('div'); d.append(el('h2', '', t)); if (sub) d.append(el('p', 'dim', sub)); h.append(b, d); return h; };
const fail = e => { A.replaceChildren(head('Something went wrong'), el('p', 'bad', e.message), btn('Try again', load)); };
async function load() { try { data = await adm({ do: 'users' }); people(); await render(); } catch (e) { fail(e); } }
const waiting = u => u.role === 'user' && !u.perms.some(p => MAIN.includes(p)) && !u.blocked;
function people() {
  const q = $('afind').value.trim().toLowerCase(), rank = u => waiting(u) ? 0 : { super: 1, admin: 2, user: 3 }[u.role];
  const list = data.users.filter(u => (u.name + ' ' + u.email).toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b));
  $('people').replaceChildren(...list.map(u => { const li = el('li', page === 'user' && chosen === u.id ? 'on' : ''), b = btn('', () => { page = 'user'; chosen = u.id; people(); render(); show('detail'); }, 'pick'), t = el('span', 'who'); t.append(el('b', '', u.name), el('small', '', u.email)); b.append(el('span', 'face', (u.name || '?')[0].toUpperCase()), t, el('span', 'badge ' + (u.blocked ? 'off' : waiting(u) ? 'wait' : u.role), u.blocked ? 'Blocked' : waiting(u) ? 'Waiting' : ROLE[u.role].slice(0, 2))); li.append(b); return li; }));
  if (!list.length) $('people').append(el('li', 'none', 'Nobody found.'));
  for (const b of $('anav').children) b.setAttribute('aria-pressed', page === b.dataset.p);
}
$('afind').oninput = () => data && people();
$('anav').onclick = e => { const p = e.target.dataset.p; if (!p) return; page = p; if (data) people(); render(); show('detail'); };
const render = () => ({ overview, logs, user, learning, improve: () => improve({ A, adm, head, btn, section, toggle, on: () => page === 'improve' && document.body.dataset.mode === 'admin' }) })[page]().catch(fail);

function numbers(v, edit, saveIt, admin) { // the limit boxes
  const w = el('div', 'nums'), ins = {}; for (const [k, t] of [['ai', 'AI requests a day'], ['voice', 'Voice requests a day'], ['image', 'Pictures a day'], ...(admin ? [] : [['call', 'Voice calls and songs a day']])]) { const l = el('label', '', t), i = ins[k] = el('input'); i.type = 'number'; i.min = 0; i.max = k === 'image' ? 200 : 5000; i.step = 1; i.inputMode = 'numeric'; i.value = v[k]; i.disabled = !edit; i.onchange = () => { const n = { ...v, ...Object.fromEntries(Object.entries(ins).map(([k, i]) => [k, +i.value])) }; if (Object.values(ins).every(i => i.value !== '' && i.checkValidity())) saveIt(n); }; l.append(i); w.append(l); } return w;
}
const toggle = (t, small, on, edit, f) => { const l = el('label', 'group'), s = el('span', '', t), i = el('input', 'sw'); if (small) s.append(el('small', '', small)); i.type = 'checkbox'; i.checked = on; i.disabled = !edit; i.onchange = () => f(i.checked); l.append(s, i); return l; };
const section = (t, ...c) => { const s = el('section', 'sec'); s.append(el('h3', '', t), ...c); return s; };

// What people wish for and complain about, without names. A note becomes a rule for everybody only when the owner says so.
async function learning() {
  const err = el('p', 'bad', ''), wrap = el('div'), own = el('form', 'ruleform'), inp = own.appendChild(el('input')); err.setAttribute('role', 'status'); inp.placeholder = 'Teach a rule for everyone'; inp.setAttribute('aria-label', inp.placeholder); inp.maxLength = 240; own.append(el('button', 'btn', 'Teach'));
  const run = async b => { err.textContent = ''; try { draw(await adm(b)); return true; } catch (e) { err.textContent = e.message; } }; own.onsubmit = async e => { e.preventDefault(); if (inp.value.trim() && await run({ do: 'rule', text: inp.value })) inp.value = ''; };
  const draw = d => { if (page !== 'learning') return; const rules = d.notes.filter(x => x.rule), fresh = d.notes.filter(x => !x.rule), row = x => { const r = el('div', 'row'); r.append(el('p', '', x.t), el('small', '', [x.kind === 'wish' ? 'Wish' : x.kind === 'wrong' ? 'Problem' : 'Your rule', x.n > 1 ? `${x.n} times` : '', when(x.at)].filter(Boolean).join(' · '))); if (x.q) r.append(el('p', 'q', x.q)); const w = r.appendChild(el('div', 'two2')); w.append(x.rule ? btn('Stop using', () => run({ do: 'rule', id: x.id, on: false })) : btn('Make it a rule', () => run({ do: 'rule', id: x.id, on: true })), ...(x.rule ? [] : [btn('Build this', () => { wishFor(x.t); page = 'improve'; people(); render(); })]), sure('Delete', 'Tap again to delete', () => run({ do: 'drop', id: x.id }))); return r; };
    const list = l => { const b = el('div', 'rows'); b.append(...l.map(row)); if (!l.length) b.append(el('p', 'dim', 'Nothing yet.')); return b; }, copyAll = btn('Copy for development', async b => { try { await navigator.clipboard.writeText('What people want from JaskAi:\n' + fresh.map(x => `- [${x.kind === 'wish' ? 'wish' : 'problem'}${x.n > 1 ? `, ${x.n} times` : ''}] ${x.t}`).join('\n')); b.textContent = 'Copied'; } catch { b.textContent = 'Blocked'; } setTimeout(() => { b.textContent = 'Copy for development'; }, 1500); });
    wrap.replaceChildren(section(`Rules in use (${rules.length} of 25)`, el('p', 'dim', 'Every answer and voice call follows these.'), own, list(rules)), section('What people want', el('p', 'dim', `Collected from chats and thumbs, without names. Thumbs up ${d.good}, thumbs down ${d.bad}.`), ...(fresh.length ? [copyAll] : []), list(fresh))); };
  A.replaceChildren(head('Learning', 'What JaskAi learned from its users'), err, wrap); draw(await adm({ do: 'learning' }));
}
// JaskAi's own engine: is it there, how fast is it, and when does it answer. Real numbers from the engine itself.
const MODE = { spare: ['Spare', 'It answers only when all free services are busy.'], first: ['First', 'It answers normal questions whenever it is free. The free services help when it is off or slow.'], only: ['Independent', 'Only your own engine answers. No outside AI service gets anything. Voice calls, pictures and spoken questions stop, and without the engine there are no answers, on the portfolio too.'] };
function engineBox() {
  const box = section('JaskAi’s own engine'), body = box.appendChild(el('div')), err = box.appendChild(el('p', 'bad', '')); err.setAttribute('role', 'status'); const one = (n, v) => { const d = el('div'); d.append(el('b', '', v), el('span', '', n)); return d; }, sec = ms => ms == null ? 'none yet' : (ms / 1000).toFixed(1) + ' s';
  const draw = o => {
    if (!o.set) return body.replaceChildren(el('p', 'dim', 'Not connected. Start the engine on a computer of yours, then add JASK_ENGINE_URL and JASK_ENGINE_KEY in Vercel. The steps are in engine/README.md. Until then the free services answer as before.'));
    const parts = [el('p', o.on ? 'dim' : 'bad', o.on ? 'Running.' : 'Not running. ' + o.why)]; if (o.state) { const s = o.state, g = el('div', 'engine'), have = Object.entries(s.roles); g.append(one('Model', [...new Set(have.map(x => x[1]))].join(', ')), one('Roles ready', have.map(x => x[0]).join(', ')), one('Working now, waiting', `${s.active}, ${s.waiting}`), one('First word, middle value', sec(s.first)), one('Speed', s.speed == null ? 'none yet' : s.speed.toFixed(1) + ' tokens/s'), one('Way there and back', s.trip + ' ms'), one('Answered, failed', `${s.done}, ${s.failed}`), one('Processor', `${s.cpu}% of ${s.cores}`), one('Memory in use', `${(s.ram.total - s.ram.free).toFixed(1)} of ${s.ram.total.toFixed(1)} GB`), ...(s.gpu ? [one('Graphics card', `${s.gpu.load}%, ${s.gpu.used.toFixed(1)} of ${s.gpu.total.toFixed(1)} GB`)] : [])); parts.push(g); }
    const seg = el('div', 'seg'); for (const [k, [n]] of Object.entries(MODE)) { const b = k === 'only' && o.mode !== 'only' ? sure(n, 'Tap again to switch', () => set(k)) : btn(n, () => set(k), ''); b.className = ''; b.setAttribute('aria-pressed', o.mode === k); seg.append(b); } parts.push(seg, el('p', 'dim', MODE[o.mode][1]), btn('Check again', () => set())); body.replaceChildren(...parts);
  }, set = async mode => { err.textContent = ''; try { draw(await adm({ do: 'engine', mode })); } catch (e) { err.textContent = e.message; } }; body.append(el('p', 'dim', 'Checking…')); set(); return box;
}
async function overview() {
  const o = await adm({ do: 'overview' }); if (page !== 'overview') return; const cards = el('div', 'cards'), note = el('p', 'dim', ''); note.setAttribute('role', 'status');
  for (const [k, v] of [['People', o.users], ['Waiting for access', o.waiting], ['Blocked', o.blocked], ['AI requests today', o.used.ai], ['Voice requests today', o.used.voice], ['Calls and songs today', o.used.call], ['Pictures today', o.used.image], ['Free tries today', o.guests], ['Database used', o.mb == null ? 'n/a' : (o.mb < 1 ? o.mb.toFixed(2) : o.mb.toFixed(1)) + ' MB']]) { const c = el('div', 'stat'); c.append(el('b', '', String(v)), el('span', '', k)); cards.append(c); }
  const sw = []; if (o.edit) { // only the super admin gets this switch
    const st = el('p', o.ai ? 'dim' : 'bad'); st.setAttribute('role', 'status'); const tell = on => { st.className = on ? 'dim' : 'bad'; st.textContent = on ? 'On. Everyone with access gets answers.' : 'Off. Users, admins and portfolio visitors get no AI answers and use no tokens. You can still ask.'; }; tell(o.ai);
    const t = toggle('AI answers', 'Turn off to save tokens. It takes effect within a few seconds.', o.ai, true, async on => { const i = t.querySelector('input'); i.disabled = true; try { await adm({ do: 'ai', on }); tell(on); } catch (e) { i.checked = !on; st.className = 'bad'; st.textContent = e.message; } i.disabled = false; });
    const s = section('AI', t, st); s.style.marginBottom = '20px'; const own = engineBox(); own.style.marginBottom = '20px'; sw.push(s, own);
  }
  A.replaceChildren(head('Overview', 'Only you, the super admin, can see this page'), ...sw, cards,
    section('Default daily limits', el('p', 'dim', 'For admins and users without their own limit. The super admin has none, and admins have no limit on calls and songs.'), numbers(o.defaults, o.edit, async l => { try { await adm({ do: 'defaults', limits: l }); note.className = 'dim'; note.textContent = 'Saved.'; data.defaults = l; } catch (e) { note.className = 'bad'; note.textContent = e.message; } }), note),
    section('Priorities', ...Object.entries({ super: 'Everything, no daily limit, the only one who can see or change people.', admin: 'All tabs with a daily limit, but calls and songs without one. Cannot see other people.', user: 'Only the privileges you switch on. New accounts start with none.' }).map(([r, t]) => { const g = el('div', 'group'), s = el('span', '', t); g.append(s, el('span', 'badge ' + r, ROLE[r])); return g; })),
    el('p', 'dim', `Database reply time: ${o.ms} ms. Activity is deleted after 90 days.`));
  A.scrollTop = 0;
}
async function user() {
  const u = data.users.find(x => x.id === chosen); if (!u) { page = 'overview'; people(); return overview(); }
  const edit = data.edit && u.role !== 'super', msg = el('p', 'dim note'); msg.setAttribute('role', 'status');
  const put = async (ch, redraw) => { const was = { role: u.role, perms: u.perms, limits: u.limits, blocked: u.blocked }; Object.assign(u, ch); try { await adm({ do: 'save', id: u.id, ...ch }); msg.className = 'dim note'; msg.textContent = 'Saved'; people(); if (redraw) draw(); } catch (e) { Object.assign(u, was); draw(); msg.className = 'bad note'; msg.textContent = e.message; } };
  const draw = () => {
    const h = head(u.name, u.email), top = A.scrollTop; h.append(el('span', 'badge ' + (u.blocked ? 'off' : u.role), u.blocked ? 'Blocked' : ROLE[u.role]));
    const parts = [h, el('p', 'dim', `Joined ${when(u.createdAt)}. Last seen ${when(u.seenAt)}. ${u.google ? 'Uses Google sign-in.' : u.verified ? '' : 'Email not verified.'}`), msg];
    if (!data.edit) parts.push(el('p', 'dim', 'View only.'));
    if (u.role !== 'super') {
      const seg = el('div', 'seg'); for (const r of ['user', 'admin']) { const b = btn(r === 'user' ? 'User' : 'Admin', () => { if (u.role !== r) put({ role: r }, true); }, ''); b.disabled = !edit; b.setAttribute('aria-pressed', u.role === r); seg.append(b); }
      const rr = el('div', 'group'), rs = el('span', '', 'Role'); rs.append(el('small', '', 'Admins get all tabs. They cannot see other people')); rr.append(rs, seg); parts.push(section('Role', rr));
      const all = u.role === 'admin', ks = Object.keys(PERM), ps = ks.map(k => toggle(PERM[k][0], PERM[k][1], all && k !== 'gpt' || u.perms.includes(k), edit && (!all || k === 'gpt'), on => put({ perms: ks.filter(x => x === k ? on : u.perms.includes(x)) })));
      const sec = section('Privileges', ...ps); if (all) sec.append(el('p', 'dim', 'Admins have all of these, except Jask Max, which you switch on.')); else if (edit) { const w = el('div', 'two2'); w.append(btn('Allow all free', () => put({ perms: ks.filter(k => k !== 'gpt' || u.perms.includes(k)) }, true)), btn('Remove all', () => put({ perms: [] }, true))); sec.append(w); } parts.push(sec);
      const own = !!u.limits, lim = { ...data.defaults, ...u.limits }; parts.push(section('Daily limits', el('p', 'dim', `Used today: ${u.used.ai} AI, ${u.used.voice} voice, ${u.used.image} pictures, ${u.used.call} calls and songs${u.role === 'admin' ? ' (no limit on these for an admin)' : ''}.`), toggle('Use the default limits', `${data.defaults.ai} AI and ${data.defaults.voice} voice requests, ${data.defaults.image} pictures${all ? '' : `, ${data.defaults.call} calls and songs`}`, !own, edit, on => put({ limits: on ? null : { ...data.defaults } }, true)), numbers(lim, edit && own, l => put({ limits: l }), all)));
    } else parts.push(section('Access', el('p', 'dim', `Everything, with no daily limit. Used today: ${u.used.ai} AI, ${u.used.voice} voice, ${u.used.image} pictures, ${u.used.call} calls and songs${u.role === 'admin' ? ' (no limit on these for an admin)' : ''}.`)));
    if (data.edit) { const w = el('div', 'two2'); w.append(btn('See activity', () => { page = 'logs'; filter = { uid: u.id, name: u.name, kind: '' }; people(); render(); })); if (edit) w.append(btn('Sign out everywhere', async b => { try { await adm({ do: 'signout', id: u.id }); b.textContent = 'Signed out'; } catch (e) { msg.className = 'bad note'; msg.textContent = e.message; } }), u.blocked ? btn('Unblock', () => put({ blocked: false }, true)) : sure('Block', 'Tap again to block', () => put({ blocked: true }, true)), sure('Delete account', 'Tap again to delete', async () => { try { await adm({ do: 'remove', id: u.id }); page = 'overview'; await load(); show('list'); } catch (e) { msg.className = 'bad note'; msg.textContent = e.message; } })); parts.push(section('Actions', w)); }
    A.replaceChildren(...parts); A.scrollTop = top; thumb();
  };
  draw(); A.scrollTop = 0;
}
let filter = { uid: '', name: '', kind: '' };
const KIND = { ask: 'Asked a question', recording: 'Uploaded a recording', meeting: 'Used Meeting', practice: 'Practised', signin: 'Signed in', 'signin-failed': 'Failed sign-in', signup: 'Created an account', password: 'Password', admin: 'Admin change', connect: 'Connected apps', visitor: 'Portfolio visitor', api: 'Used the API', token: 'API token', 'account-deleted': 'Account deleted' };
async function logs() {
  const box = el('div', 'rows'), sel = el('select'), bar = el('div', 'group'); sel.setAttribute('aria-label', 'Show'); for (const [k, t] of [['', 'Everything'], ...Object.entries(KIND)]) { const o = el('option', '', t); o.value = k; sel.append(o); } sel.value = filter.kind; sel.onchange = () => { filter.kind = sel.value; render(); };
  bar.append(sel); if (filter.uid) bar.append(btn('Show everyone', () => { filter = { uid: '', name: '', kind: filter.kind }; render(); })); A.replaceChildren(head('Activity', filter.uid ? 'Only ' + filter.name : 'Everyone, newest first'), bar, box); A.scrollTop = 0; const mine = filter;
  const more = async before => {
    const r = await adm({ do: 'logs', before, uid: filter.uid || undefined, kind: filter.kind || undefined }); if (page !== 'logs' || mine !== filter || !box.isConnected) return;
    for (const x of r.logs) { const d = el(x.q || x.a ? 'details' : 'div', 'row'), s = el(x.q || x.a ? 'summary' : 'div', 'line'), m = el('span'); m.append(el('b', '', KIND[x.kind] || x.kind), el('small', '', [x.email || (x.kind === 'visitor' || ['ask', 'practice'].includes(x.kind) ? 'not signed in' : 'unknown'), when(x.at), x.ip].filter(Boolean).join(' · '))); s.append(m); d.append(s); const t = x.info || x.q; if (t) s.append(el('span', 'peek', t)); if (x.q) d.append(el('p', 'q', x.q)); if (x.a) d.append(el('p', 'a', x.a.replaceAll('**', ''))); box.append(d); }
    if (!box.children.length) box.append(el('p', 'dim', 'Nothing yet.')); if (r.more) box.append(btn('Show more', b => { b.remove(); more(r.logs.at(-1).at).catch(fail); }));
  }; await more();
}
boot();
