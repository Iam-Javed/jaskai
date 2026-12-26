// Sign-in, the waiting screen, account settings and the admin panel. The server checks everything again.
import { $, el, hooks, opt, save, cfg, KEY, post, connect, boot, forget, say, thumb } from './app.js';
import { mode, TABS } from './modes.js';
import { festive, welcome } from './festive.js';

const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del: k => { try { localStorage.removeItem(k); } catch {} } };
const auth = async b => (await post('auth', b)).json(), adm = async b => (await post('admin', b)).json();
const btn = (t, f, c = 'btn') => { const b = el('button', c, t); b.type = 'button'; b.onclick = () => f(b); return b; };
// A button that asks for a second tap before it does something that cannot be undone.
const sure = (t, ask, f) => btn(t, b => { if (b.dataset.sure) return f(b); b.dataset.sure = 1; b.textContent = ask; setTimeout(() => { delete b.dataset.sure; b.textContent = t; }, 4000); }, 'btn danger');
const PERM = { ask: ['Ask', 'Voice and typed questions, with live data: news, prices, weather, trains'], upload: ['Recordings', 'Upload a recording and get every question answered'], meeting: ['Meeting', 'Live captions and reply ideas'], practice: ['Practice', 'Scrum and interview practice'], image: ['Pictures', 'Make pictures and show maps when asked'], links: ['Links', 'Read web pages and public code links in questions'], web: ['Web search', 'Used only with Claude or GPT answers'], gpt: ['GPT Instant', 'Paid: every answer uses your OpenAI credit'] };
const MAIN = ['ask', 'upload', 'meeting', 'practice']; // the other privileges only add to Ask
const ROLE = { super: 'P1 · Super admin', admin: 'P2 · Admin', user: 'P3 · User' };
const when = d => d ? new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'never';

/* ---------- start: decide which screen to show ---------- */
let open = false, poll = 0;
const face = b => { for (const x of ['signBox', 'stepBox', 'codesBox']) $(x).hidden = x !== b; $('auth').scrollTop = 0; };
function showAuth(why = '', must = true) { $('aWhy').textContent = why; $('aLater').hidden = must; open = true; if (!$('auth').open) $('auth').showModal(); thumb(); }
$('auth').addEventListener('cancel', e => { e.preventDefault(); if (!$('aLater').hidden && !$('signBox').hidden) $('aLater').click(); });
$('auth').addEventListener('close', () => { if (open) $('auth').showModal(); });
const hideAuth = () => { open = false; if ($('auth').open) $('auth').close(); };
hooks.onOut = () => { forget(); face('signBox'); showAuth('Please sign in again.', false); };
// Guests: a few free tries, then an account is needed.
let first = true; const leftOver = () => Object.values(cfg?.user?.left || {}).some(n => n > 0);
hooks.onTrial = why => { if (!cfg?.user?.guest) return; face('signBox'); pick('signup'); showAuth(why, false); connect(); };
$('aLater').onclick = () => { hideAuth(); if (!cfg?.user?.guest || !cfg) connect(); }; $('signTop').onclick = () => { face('signBox'); pick('login'); showAuth('', !leftOver()); };
hooks.onUse = c => {
  const g = !!c.user?.guest, l = c.user?.left; $('signTop').hidden = !g; $('trial').hidden = !g; if (!g) return; const n = (k, a, b) => `${k} ${k === 1 ? a : b}`;
  $('trial').textContent = `Free to try: ${n(l.text, 'typed question', 'typed questions')}, ${n(l.voice, 'voice question', 'voice questions')} and ${n(l.practice, 'practice round', 'practice rounds')} left. Questions are saved for 90 days and the app owner can see them.`;
  const none = !Object.values(l).some(x => x > 0); if (none) $('trial').textContent = 'You have used your free tries. Sign in to continue.'; $('aLater').hidden = none;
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
  if (u.guest) { if (store.get('jaskai-user')) { store.del('jaskai-user'); location.reload(); return false; } clearInterval(poll); setTimeout(ready); return true; }
  if (enter(u)) { location.reload(); return false; }
  clearInterval(poll); if (!u.perms.some(p => MAIN.includes(p))) poll = setInterval(() => { if (!document.hidden) connect(); }, 30_000); // everything is locked: look by itself until the owner switches something on
  hideAuth(); setTimeout(ready); return true;
};
function ready() {
  $('modes').lastElementChild.hidden = !TABS.admin(); const h = new Date().getHours(), first = (cfg.user.name || '').trim().split(/\s+/)[0]; $('hi').textContent = `Good ${h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening'}${first ? ', ' + first : ''}`;
  mode(opt.mode); $('festOn').checked = opt.fest !== false; $('songOn').checked = opt.song !== false; festive(); welcome(); account(); sent = shape();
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
/* ---------- the second step: Google Authenticator ---------- */
let words = false; const plain = () => { words = false; $('sCode').value = ''; $('sCode').inputMode = 'numeric'; $('sCode').parentElement.className = 'six'; $('sCode').parentElement.firstChild.data = '6-digit code'; $('sLost').textContent = 'Lost your phone? Use a backup code'; };
async function second() {
  face('stepBox'); plain(); $('sErr').textContent = ''; $('sNew').hidden = true; $('sTitle').textContent = 'One moment…'; $('sText').textContent = ''; showAuth('', true);
  try {
    const s = await auth({ do: 'step' }), fresh = s.step === 'setup'; $('sNew').hidden = !fresh; $('sLost').hidden = fresh;
    $('sTitle').textContent = fresh ? 'Set up Google Authenticator' : 'Enter your code'; $('sText').textContent = fresh ? 'Install Google Authenticator on your phone, add JaskAi, then enter the code it shows. It keeps your account safe.' : 'Open Google Authenticator and enter the code for JaskAi.';
    if (fresh) { $('sQr').src = s.qr; $('sOpen').href = s.uri; $('sKey').textContent = s.key.replace(/(.{4})/g, '$1 ').trim(); } if (innerWidth > 700) $('sCode').focus();
  } catch (e) { face('signBox'); $('aErr').textContent = e.message; }
}
$('sKey').onclick = async () => { const t = $('sKey').textContent; try { await navigator.clipboard.writeText(t.replace(/\s/g, '')); $('sKey').textContent = 'Copied'; } catch { $('sKey').textContent = 'Copy blocked'; } setTimeout(() => { $('sKey').textContent = t; }, 1200); };
$('sLost').onclick = () => { if (words) return plain(); words = true; $('sCode').value = ''; $('sCode').inputMode = 'text'; $('sCode').parentElement.className = 'six word'; $('sCode').parentElement.firstChild.data = 'Backup code'; $('sLost').textContent = 'Use the 6-digit code'; $('sErr').textContent = 'No backup codes left? Ask the app owner to reset your authenticator.'; $('sCode').focus(); };
$('sBack').onclick = () => { face('signBox'); $('aErr').textContent = ''; showAuth('', !leftOver()); };
$('sCode').oninput = () => { if (!words && /^\d{6}$/.test($('sCode').value.replace(/\s/g, ''))) $('stepBox').requestSubmit(); };
let sending = false;
$('stepBox').onsubmit = async e => {
  e.preventDefault(); if (sending) return; sending = true; $('sGo').disabled = true; $('sErr').textContent = '';
  try {
    const j = await auth({ do: 'verify', code: $('sCode').value, remember: $('sKeep').checked }); $('sCode').value = '';
    if (j.step) await second(); else if (j.codes) { $('cList').textContent = j.codes.join('\n'); face('codesBox'); } else { hello(); await connect(); }
  } catch (x) { $('sErr').textContent = x.message; $('sCode').value = ''; if (/sign in again/i.test(x.message)) { face('signBox'); $('aErr').textContent = x.message; } }
  sending = false; $('sGo').disabled = false;
};
$('cCopy').onclick = async () => { try { await navigator.clipboard.writeText($('cList').textContent); $('cCopy').textContent = 'Copied'; } catch { $('cCopy').textContent = 'Copy blocked'; } };
$('cDone').onclick = async () => { $('cList').textContent = ''; hello(); await connect(); };
const SAY = { setup: 'Google sign-in is not set up yet.', cancelled: 'Google sign-in was cancelled.', expired: 'That took too long. Please try again.', failed: 'Google sign-in did not work. Please try again.', unverified: 'Google has not verified that email.', blocked: 'Your account is blocked. Contact the app owner.', slow: 'Too many tries. Please wait a while.', database: 'The database cannot be reached right now.' };
const back = new URLSearchParams(location.search).get('signin'); if (back) { if (back === 'ok') hello(); history.replaceState(null, '', '/'); if (back === 'step') setTimeout(second); if (Object.hasOwn(SAY, back)) { $('aErr').textContent = SAY[back]; setTimeout(() => showAuth('', false)); } }
async function leave() { try { await auth({ do: 'logout' }); } catch {} store.del(KEY); store.del('jaskai-user'); forget(); location.reload(); }

/* ---------- settings follow the account ---------- */
let sent = '', later = 0;
const shape = () => { const { prov, len, lang, hear, terms, name, notes, pType, pAcc, pRate, mode, auto, web, fest, song, weak } = opt; return JSON.stringify({ prov, len, lang, hear, terms, name, notes, pType, pAcc, pRate, mode, auto, web, fest, song, weak }); };
hooks.onSave = () => { if (!cfg?.user || cfg.user.guest || !sent || shape() === sent) return; clearTimeout(later); later = setTimeout(() => { const s = shape(); post('auth', { do: 'prefs', prefs: JSON.parse(s) }).then(() => { sent = s; }, () => {}); }, 2500); };

/* ---------- account section in Settings ---------- */
function account() {
  const u = cfg.user, box = $('acct'); box.hidden = false; box.replaceChildren(); if (u.guest) { const g = el('div', 'group'); g.append(el('span', '', 'You are not signed in'), btn('Sign in', () => { $('set').close(); $('signTop').click(); })); return box.append(g); }
  const row = (a, b, small) => { const r = el('div', 'group'), s = el('span', '', a); if (small) s.append(el('small', '', small)); r.append(s); if (b) r.append(b); box.append(r); return r; };
  row(u.name, el('span', 'badge ' + u.role, ROLE[u.role]), u.email);
  const lim = k => u.limits ? `${Math.min(u.usage[k], u.limits[k])} of ${u.limits[k]}` : `${u.usage[k]}, no daily limit`;
  row('Google Authenticator', el('span', 'dim', u.twofa ? 'On' : 'At your next sign-in'));
  row('Used today', el('span', 'dim num', `AI ${lim('ai')} · Voice ${lim('voice')} · Pictures ${lim('image')}`));
  const f = el('form', 'group col'), old = el('input'), nw = el('input'), msg = el('p', 'dim'), go = el('button', 'btn', u.hasPass ? 'Change password' : 'Set password');
  for (const [i, ph, ac] of [[old, 'Current password', 'current-password'], [nw, 'New password, at least 10 characters', 'new-password']]) { i.type = 'password'; i.placeholder = i.ariaLabel = ph; i.autocomplete = ac; i.required = true; i.maxLength = 200; }
  if (u.hasPass) f.append(old); f.append(nw, msg, go); msg.setAttribute('role', 'status'); f.prepend(el('span', '', 'Password'));
  f.onsubmit = async e => { e.preventDefault(); go.disabled = true; try { await auth({ do: 'password', current: old.value, next: nw.value }); u.hasPass = true; account(); say('Password saved. Other devices were signed out.'); $('set').close(); } catch (x) { msg.textContent = x.message; msg.className = 'bad'; } go.disabled = false; };
  box.append(f); const end = el('div', 'group ends'); end.append(btn('Sign out', leave)); if (u.role !== 'super') end.append(sure('Delete my account', 'Tap again to delete', async () => { try { await auth({ do: 'remove' }); leave(); } catch (x) { say(x.message, 1); } })); box.append(end);
}
$('openSet').addEventListener('click', async () => { if (!cfg?.user) return; try { const c = await (await fetch('/api/config')).json(); if (c.user) { cfg.user.usage = c.user.usage; cfg.user.limits = c.user.limits; account(); } } catch {} });

/* ---------- admin panel ---------- */
let data = null, page = 'overview', chosen = '';
const A = $('aout'), phone = () => innerWidth <= 700, show = v => { document.body.dataset.adm = v; };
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
const render = () => ({ overview, logs, user })[page]().catch(fail);

function numbers(v, edit, saveIt) { // the limit boxes
  const w = el('div', 'nums'), ins = {}; for (const [k, t] of [['ai', 'AI requests a day'], ['voice', 'Voice requests a day'], ['image', 'Pictures a day']]) { const l = el('label', '', t), i = ins[k] = el('input'); i.type = 'number'; i.min = 0; i.max = k === 'image' ? 200 : 5000; i.step = 1; i.inputMode = 'numeric'; i.value = v[k]; i.disabled = !edit; i.onchange = () => { const n = Object.fromEntries(Object.entries(ins).map(([k, i]) => [k, +i.value])); if (Object.values(ins).every(i => i.value !== '' && i.checkValidity())) saveIt(n); }; l.append(i); w.append(l); } return w;
}
const toggle = (t, small, on, edit, f) => { const l = el('label', 'group'), s = el('span', '', t), i = el('input', 'sw'); if (small) s.append(el('small', '', small)); i.type = 'checkbox'; i.checked = on; i.disabled = !edit; i.onchange = () => f(i.checked); l.append(s, i); return l; };
const section = (t, ...c) => { const s = el('section', 'sec'); s.append(el('h3', '', t), ...c); return s; };

async function overview() {
  const o = await adm({ do: 'overview' }); if (page !== 'overview') return; const cards = el('div', 'cards'), note = el('p', 'dim', ''); note.setAttribute('role', 'status');
  for (const [k, v] of [['People', o.users], ['Waiting for access', o.waiting], ['Blocked', o.blocked], ['AI requests today', o.used.ai], ['Voice requests today', o.used.voice], ['Pictures today', o.used.image], ['Free tries today', o.guests], ['Database used', o.mb == null ? 'n/a' : (o.mb < 1 ? o.mb.toFixed(2) : o.mb.toFixed(1)) + ' MB']]) { const c = el('div', 'stat'); c.append(el('b', '', String(v)), el('span', '', k)); cards.append(c); }
  const sw = []; if (o.edit) { // only the super admin gets this switch
    const st = el('p', o.ai ? 'dim' : 'bad'); st.setAttribute('role', 'status'); const tell = on => { st.className = on ? 'dim' : 'bad'; st.textContent = on ? 'On. Everyone with access gets answers.' : 'Off. Users, admins and portfolio visitors get no AI answers and use no tokens. You can still ask.'; }; tell(o.ai);
    const t = toggle('AI answers', 'Turn off to save tokens. It takes effect within a few seconds.', o.ai, true, async on => { const i = t.querySelector('input'); i.disabled = true; try { await adm({ do: 'ai', on }); tell(on); } catch (e) { i.checked = !on; st.className = 'bad'; st.textContent = e.message; } i.disabled = false; });
    const s = section('AI', t, st); s.style.marginBottom = '20px'; sw.push(s);
  }
  A.replaceChildren(head('Overview', 'Only you, the super admin, can see this page'), ...sw, cards,
    section('Default daily limits', el('p', 'dim', 'For admins and users without their own limit. The super admin has none.'), numbers(o.defaults, o.edit, async l => { try { await adm({ do: 'defaults', limits: l }); note.className = 'dim'; note.textContent = 'Saved.'; data.defaults = l; } catch (e) { note.className = 'bad'; note.textContent = e.message; } }), note),
    section('Priorities', ...Object.entries({ super: 'Everything, no daily limit, the only one who can see or change people.', admin: 'All tabs with a daily limit. Cannot see other people.', user: 'Only the privileges you switch on. New accounts start with none.' }).map(([r, t]) => { const g = el('div', 'group'), s = el('span', '', t); g.append(s, el('span', 'badge ' + r, ROLE[r])); return g; })),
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
      const sec = section('Privileges', ...ps); if (all) sec.append(el('p', 'dim', 'Admins have all of these, except GPT Instant, which you switch on.')); else if (edit) { const w = el('div', 'two2'); w.append(btn('Allow all free', () => put({ perms: ks.filter(k => k !== 'gpt' || u.perms.includes(k)) }, true)), btn('Remove all', () => put({ perms: [] }, true))); sec.append(w); } parts.push(sec);
      const own = !!u.limits, lim = { ...data.defaults, ...u.limits }; parts.push(section('Daily limits', el('p', 'dim', `Used today: ${u.used.ai} AI, ${u.used.voice} voice, ${u.used.image} pictures.`), toggle('Use the default limits', `${data.defaults.ai} AI and ${data.defaults.voice} voice requests, ${data.defaults.image} pictures`, !own, edit, on => put({ limits: on ? null : { ...data.defaults } }, true)), numbers(lim, edit && own, l => put({ limits: l }))));
    } else parts.push(section('Access', el('p', 'dim', `Everything, with no daily limit. Used today: ${u.used.ai} AI, ${u.used.voice} voice, ${u.used.image} pictures.`)));
    if (data.edit) { const w = el('div', 'two2'); w.append(btn('See activity', () => { page = 'logs'; filter = { uid: u.id, name: u.name, kind: '' }; people(); render(); })); if (edit) w.append(btn('Sign out everywhere', async b => { try { await adm({ do: 'signout', id: u.id }); b.textContent = 'Signed out'; } catch (e) { msg.className = 'bad note'; msg.textContent = e.message; } }), u.blocked ? btn('Unblock', () => put({ blocked: false }, true)) : sure('Block', 'Tap again to block', () => put({ blocked: true }, true)), ...(u.twofa ? [sure('Reset authenticator', 'Tap again to reset', async b => { try { await adm({ do: 'authenticator', id: u.id }); u.twofa = false; b.remove(); msg.className = 'dim note'; msg.textContent = 'Reset. They set it up again at the next sign-in.'; } catch (e) { msg.className = 'bad note'; msg.textContent = e.message; } })] : []), sure('Delete account', 'Tap again to delete', async () => { try { await adm({ do: 'remove', id: u.id }); page = 'overview'; await load(); show('list'); } catch (e) { msg.className = 'bad note'; msg.textContent = e.message; } })); parts.push(section('Actions', w)); }
    A.replaceChildren(...parts); A.scrollTop = top; thumb();
  };
  draw(); A.scrollTop = 0;
}
let filter = { uid: '', name: '', kind: '' };
const KIND = { ask: 'Asked a question', recording: 'Uploaded a recording', meeting: 'Used Meeting', practice: 'Practised', signin: 'Signed in', 'signin-failed': 'Failed sign-in', signup: 'Created an account', password: 'Password', admin: 'Admin change', visitor: 'Portfolio visitor', 'account-deleted': 'Account deleted' };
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
