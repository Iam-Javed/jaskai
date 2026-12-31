// Accounts, roles, privileges and daily limits.
//   super (P1)  one person, SUPER_ADMIN_EMAIL. Everything, no daily limit.
//   admin (P2)  all tabs and a daily limit. Cannot see other people.
//   user  (P3)  only the privileges the super admin switched on. A new account has none.
//   guest       not signed in: two typed questions, two spoken ones and two practice rounds, then an account is needed.
import { engineSet, engineHealth, engineWhy, MODES } from './engine.mjs';
import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash, createHmac, randomInt } from 'node:crypto';
import { promisify } from 'node:util';
import { Bad, json, hash, readJson, fail } from './http.mjs';
import { dbOn, col, bg, count, uncount, log, DAY, setSafe, sealOld, readLog } from './db.mjs';
import * as Apps from './connect.mjs';
import * as Jobs from './jobs.mjs';
import { openCode } from './links.mjs';
import * as Know from './know.mjs';
import * as Build from './build.mjs';
import * as Keys from './keys.mjs';
import * as Mcp from './mcp.mjs';
import * as Learn from './learn.mjs';

const E = process.env;
export const PERMS = ['ask', 'upload', 'meeting', 'practice', 'image', 'links', 'web', 'connect', 'agent', 'gpt', 'api'];
const TABS = ['ask', 'upload', 'meeting', 'practice']; // the others only add to Ask
const SUPER = (E.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
const GOOGLE = !!(E.GOOGLE_CLIENT_ID && E.GOOGLE_CLIENT_SECRET);
const SESSION = 30 * DAY, FALLBACK = { ai: 30, voice: 30, image: 3, call: 20 }, KINDS = Object.keys(FALLBACK);
const safeEq = (a, b) => timingSafeEqual(hash(String(a)), hash(String(b)));
const ip = req => (req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown').trim().slice(0, 45);

const master = createHash('sha256').update('jaskai:' + (E.AUTH_KEY || E.GOOGLE_CLIENT_SECRET || E.APP_PASSCODE || E.MONGODB_URI || '')).digest();
Apps.setKey(createHmac('sha256', master).update('connections:v1').digest());
setSafe({ seal: Apps.seal, unseal: Apps.unseal }); if (dbOn) bg(sealOld());
const sign = v => createHmac('sha256', master).update('sign:' + v).digest('base64url');

/* ---------- passwords ---------- */
const kdf = promisify(scrypt), COST = { N: 32768, r: 8, p: 1, maxmem: 67_108_864 };
async function makePass(p) { const salt = randomBytes(16); return `${salt.toString('base64')}.${(await kdf(p.normalize('NFKC'), salt, 32, COST)).toString('base64')}`; }
const DUMMY = `${randomBytes(16).toString('base64')}.${randomBytes(32).toString('base64')}`;
async function checkPass(p, saved) { const [salt, want] = (saved || DUMMY).split('.').map(x => Buffer.from(x, 'base64')); return timingSafeEqual(await kdf(p.normalize('NFKC'), salt, 32, COST), want) && !!saved; }
const goodPass = p => { if (typeof p !== 'string' || p.length < 10 || p.length > 200) throw new Bad(400, 'Use a password with at least 10 characters.'); return p; };

/* ---------- sessions: a random cookie, only its hash is stored ---------- */
const https = req => (req.headers.get('x-forwarded-proto') || new URL(req.url).protocol).startsWith('https');
const cookie = (req, name, v, age, path = '/') => `${name}=${v}; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=${age}${https(req) ? '; Secure' : ''}`;
const readCookie = (req, name) => (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1) || '';
const sid = t => hash(t).toString('hex');
async function openSession(req, u) {
  const t = randomBytes(32).toString('base64url'), now = Date.now();
  await (await col('sessions')).insertOne({ _id: sid(t), uid: u._id, at: new Date(now), seen: new Date(now), on: device(req), exp: new Date(now + SESSION) });
  return cookie(req, 'jaskai', t, SESSION / 1000);
}
const fresh = new Map(); // remembers who is asking for 20 s, so each question does not wait for the database
const forget = uid => { for (const [k, v] of fresh) if (v.u._id === uid) fresh.delete(k); };
const roleOf = u => u.role === 'super' ? (u.email === SUPER ? 'super' : 'user') : u.role === 'admin' ? 'admin' : 'user';

export async function who(req) {
  const t = readCookie(req, 'jaskai'); if (!t) return null; const id = sid(t), hit = fresh.get(id);
  if (hit && hit.until > Date.now()) return hit.u;
  const s = await (await col('sessions')).findOne({ _id: id }); if (!s || s.stage || s.exp < new Date()) return null; // stage: not a full sign-in
  const u = await (await col('users')).findOne({ _id: s.uid }); if (!u) return null;
  u.role = roleOf(u); u.sid = id; fresh.set(id, { u, until: Date.now() + 20_000 }); if (fresh.size > 500) fresh.delete(fresh.keys().next().value);
  if (!s.seen || Date.now() - s.seen > 300_000) bg((await col('sessions')).updateOne({ _id: id }, { $set: { seen: new Date(), on: device(req) } })); // which devices are in use
  if (!u.seenAt || Date.now() - u.seenAt > 300_000) { u.seenAt = new Date(); bg((await col('users')).updateOne({ _id: u._id }, { $set: { seenAt: u.seenAt } })); }
  return u;
}

/* ---------- guests: a small free trial without an account ---------- */
export const TRIAL = { text: 2, voice: 2, practice: 2 };
const EXTRA = { score: 2, clip: 14 }, PER_NETWORK = 12, ALL_GUESTS = 120; // a day. Many phones share one address, and clearing cookies must not give endless tries
const WHAT = { text: 'typed questions', voice: 'voice questions', practice: 'practice rounds', score: 'practice rounds', clip: 'voice questions' };
const network = req => { const a = ip(req); return sign('net:' + (a.includes(':') ? a.split(':').slice(0, 4).join(':') : a)).slice(0, 22); };
function guest(req) {
  const [id, sig] = readCookie(req, 'jaskai_guest').split('.'), known = !!sig && safeEq(sig, sign('guest:' + id)), net = network(req);
  return { _id: 'guest', guest: true, role: 'guest', perms: ['ask', 'practice'], known, net, gid: known ? id : 'net-' + net };
}
const signIn = m => new Bad(403, m, { signin: true });
const tried = async u => { const r = { text: 0, voice: 0, practice: 0 }; for (const c of await (await col('counters')).find({ _id: { $in: Object.keys(r).map(k => `guest:${u.gid}:${today()}:${k}`) } }).toArray()) r[c.what] = c.n; return r; };
async function trial(u, what) {
  await aiOpen(u); const day = today(), id = `guest:${u.gid}:${day}:${what}`, max = TRIAL[what] || EXTRA[what]; // new tries every day at midnight, India time
  if (what === 'clip' && u.speak && (await tried(u)).voice >= TRIAL.voice) throw signIn(`You have used your ${TRIAL.voice} free voice questions for today. Sign in, or come back after midnight.`);
  if (await count(id, 3 * DAY, { what }) > max) { bg(uncount(id)); throw signIn(`You have used your ${TRIAL[what] || 2} free ${WHAT[what]} for today. Sign in, or come back after midnight.`); }
  if (EXTRA[what]) return; u.spent = id;
  if (await count(`guestnet:${u.net}:${day}`, 2 * DAY) > PER_NETWORK || await count(`guestall:${day}`, 2 * DAY) > ALL_GUESTS) { refund(u); throw signIn('The free tries are used up for today. Sign in to continue.'); }
}
// The answer failed, so the person keeps that try.
export const refund = u => { if (u.guest && u.spent) { bg(uncount(u.spent)); u.spent = null; } };
export async function guestStart(req) { // for the first page load
  const u = guest(req), [used, app] = await Promise.all([tried(u), settings()]), left = Object.fromEntries(Object.entries(TRIAL).map(([k, n]) => [k, Math.max(0, n - used[k])]));
  const id = randomBytes(16).toString('base64url');
  return { u, user: { id: 'guest', guest: true, role: 'guest', name: '', email: '', perms: u.perms, limits: null, usage: { ai: 0, voice: 0, image: 0, call: 0 }, prefs: {}, paused: !app.ai, left }, cookies: [...(u.known ? [] : [cookie(req, 'jaskai_guest', id + '.' + sign('guest:' + id), 31_536_000)]), ...(readCookie(req, 'jaskai') ? [cookie(req, 'jaskai', '', 0)] : [])] }; // an ended sign-in is cleared
}

/* ---------- the gate every request goes through ---------- */
const LEGACY = { _id: 'owner', role: 'super', legacy: true, perms: [] };
function passcode(req) { // only until MONGODB_URI is set
  const want = E.APP_PASSCODE;
  if (!want) { if (E.VERCEL) throw new Bad(503, 'Setup needed: add MONGODB_URI in Vercel, then redeploy.'); return LEGACY; }
  let got = ''; try { got = decodeURIComponent(req.headers.get('x-passcode') || ''); } catch {}
  if (!safeEq(got, want)) throw new Bad(401, got ? 'Wrong passcode.' : 'Passcode needed.'); return LEGACY;
}
function sameSite(req) {
  const o = req.headers.get('origin'); if (!o || req.method === 'GET') return;
  let h = ''; try { h = new URL(o).host; } catch {} if (h !== (req.headers.get('x-forwarded-host') || req.headers.get('host'))) throw new Bad(403, 'Wrong origin.');
}
export async function gate(req, guests) {
  sameSite(req); if (!dbOn) return passcode(req);
  const u = await who(req); if (!u && guests && !readCookie(req, 'jaskai')) return guest(req); if (!u) throw new Bad(401, 'Please sign in.');
  if (u.blocked) throw new Bad(403, 'Your account is blocked. Contact the app owner.', { blocked: true }); return u;
}
const NAMES = { ask: 'Ask', upload: 'Recordings', meeting: 'Meeting', practice: 'Practice', image: 'Pictures', links: 'Links', web: 'Web search', connect: 'Connectors', agent: 'Agent and documents', gpt: 'Jask Max', api: 'API tokens' };
// GPT costs the owner money, so even an admin has it only when it is switched on.
export const can = (u, p) => u.role === 'super' || (u.role === 'admin' && p !== 'gpt') || (u.perms || []).includes(p);
export const need = (u, p) => { if (u.guest && !can(u, p)) throw signIn(`Sign in to use ${NAMES[p]}.`); if (!can(u, p)) throw new Bad(403, `You do not have access to ${NAMES[p]}. The app owner can switch it on.`, { perm: p }); };
export async function apiUser(o) { const u = { ...o, role: roleOf(o) }; if (u.blocked) throw new Bad(403, 'Your account is blocked. Contact the app owner.'); need(u, 'api'); return u; }
export const route = fn => async req => { try { return await fn(req, await gate(req)); } catch (e) { return fail(e); } };
export const openRoute = fn => async req => { try { return await fn(req, await gate(req, true)); } catch (e) { return fail(e); } }; // guests may come in too

/* ---------- daily limits, reset at midnight India time ---------- */
const today = () => new Date(Date.now() + 19_800_000).toISOString().slice(0, 10);
let app = { until: 0 }; // read again after 5 s, so the AI switch works almost at once on every server instance
async function settings() {
  if (app.until < Date.now()) { const s = await (await col('settings')).findOne({ _id: 'app' }); app = { limits: { ...FALLBACK, ...s?.limits }, ai: s?.ai !== false, engine: MODES.includes(s?.engine) ? s.engine : 'spare', until: Date.now() + 5000 }; }
  return app;
}
export const engineMode = async () => dbOn ? (await settings()).engine : MODES.includes(process.env.JASK_ENGINE_MODE) ? process.env.JASK_ENGINE_MODE : 'spare';
const getDefaults = async () => (await settings()).limits;
// The super admin's switch. Off: nobody else can spend AI tokens, portfolio visitors included.
const PAUSED = 'AI answers are turned off right now. Please try again later.';
export async function aiOpen(u) { if (dbOn && u?.role !== 'super' && !(await settings()).ai) throw new Bad(503, PAUSED, { paused: true }); }
const limitsOf = async u => u.role === 'super' ? null : { ...await getDefaults(), ...u.limits, ...(u.role === 'admin' && { call: null }) }; // null: no limit. Admins call and sing as much as they like
// The network broke and the same question comes again: it was counted already. Only a few times, and only for the same words.
async function repeated(u, once) { if (!once?.id) return false; const go = () => count(`once:${u.gid || u._id}:${hash(once.id).toString('base64url').slice(0, 22)}`, 3_600_000); if (!once.retry) { bg(go()); return false; } const n = await go(); return n > 1 && n < 9; }
export async function take(u, kind, what, once) { // kind: ai, voice, image or call (a voice call or a song). what: the part of the free trial it belongs to
  if (u.legacy) return; if (await repeated(u, once)) return aiOpen(u); if (u.guest) return trial(u, what); await aiOpen(u); const day = today(), id = `use:${u._id}:${day}:${kind}`, add = () => count(id, 3 * DAY, { uid: u._id, day, kind });
  if (u.role === 'super') return void bg(add());
  const max = (await limitsOf(u))[kind];
  if (max === null) return void bg(add());
  if (await add() > max) { bg(uncount(id)); throw new Bad(429, `You have used your ${max} ${{ ai: 'AI requests', voice: 'voice requests', image: 'pictures', call: 'voice calls and songs' }[kind]} for today. The limit resets at midnight, India time.`, { limit: kind }); }
}
// One call can need several lines (a long talk, another voice). The pass shows that it was counted already.
const passOf = (u, at) => `${at}.${sign(`call:${u._id}:${at}`)}`;
export const newPass = u => passOf(u, Date.now());
export const hasPass = (u, p) => { const at = parseInt(p, 10); return !u.guest && typeof p === 'string' && Date.now() - at < 7_200_000 && at <= Date.now() && safeEq(p, passOf(u, at)); };
// Nothing was delivered, so it does not count.
export const giveBack = (u, kind) => { if (!u.legacy && !u.guest) bg(uncount(`use:${u._id}:${today()}:${kind}`)); };
async function usage(uid) { const r = { ai: 0, voice: 0, image: 0, call: 0 }; for (const c of await (await col('counters')).find({ _id: { $in: KINDS.map(k => `use:${uid}:${today()}:${k}`) } }).toArray()) r[c.kind] = c.n; return r; }

export async function person(uid) { const d = await (await col('users')).findOne({ _id: uid }); return d && !d.blocked ? { ...d, role: roleOf(d) } : null; } // for work while nobody is there
export async function profile(u) {
  const [limits, used, app, tasks] = await Promise.all([limitsOf(u), usage(u._id), settings(), Jobs.fresh(u._id).catch(() => 0)]);
  return { id: u._id, email: u.email, name: u.name, role: u.role, perms: PERMS.filter(p => can(u, p)), limits, usage: used, hasPass: !!u.pass, google: !!u.google, prefs: u.prefs || {}, tasks, paused: u.role !== 'super' && !app.ai };
}
export const facts = () => ({ accounts: true, google: GOOGLE });

/* ---------- sign up and sign in ---------- */
const slow = async (key, max, min) => { if (await count(`try:${key}:${Math.floor(Date.now() / (min * 60_000))}`, 2 * min * 60_000) > max) throw new Bad(429, `Too many tries. Please wait ${min} minutes.`); };
const email = v => { v = typeof v === 'string' ? v.trim().toLowerCase() : ''; if (v.length > 120 || !/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/.test(v)) throw new Bad(400, 'That email does not look right.'); return v; };
const cleanName = v => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().slice(0, 60);
async function create(o) {
  const users = await col('users');
  if (o.role !== 'super' && await users.countDocuments({ role: 'user', perms: [], blocked: false }, { limit: 300 }) >= 300) throw new Bad(503, 'New accounts are paused right now. Please try later.');
  const u = { _id: randomUUID(), name: '', role: 'user', perms: [], limits: null, blocked: false, verified: false, createdAt: new Date(), prefs: {}, ...o };
  try { await users.insertOne(u); } catch (e) { if (e.code === 11000) throw new Bad(409, 'An account with this email already exists. Sign in instead.'); throw e; } return u;
}
const signedIn = async (req, u, extra = {}, ...cookies) => { const c = await openSession(req, u), r = json({ ok: true, user: await profile({ ...u, role: roleOf(u) }), ...extra }); for (const x of [c, ...cookies]) r.headers.append('set-cookie', x); return r; };

/* ---------- "Is this you?": a device that is already signed in says yes to a new one ---------- */
// The new device shows a number. The other device shows three, and the person taps the same one.
// Until then the new device holds only a ticket, which opens nothing.
const TICKET = 5 * 60_000, STEP = 'jaskai_wait', DEVICE = 'jaskai_device', IN_USE = 3 * DAY;
function device(req) {
  const a = req.headers.get('user-agent') || '', has = l => l.find(([k]) => a.includes(k))?.[1];
  return `${has([['Edg/', 'Edge'], ['OPR/', 'Opera'], ['SamsungBrowser', 'Samsung Internet'], ['Firefox/', 'Firefox'], ['CriOS', 'Chrome'], ['Chrome/', 'Chrome'], ['Safari/', 'Safari']]) || 'A browser'} on ${has([['Android', 'Android'], ['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Windows', 'Windows'], ['Mac OS', 'Mac'], ['CrOS', 'Chromebook'], ['Linux', 'Linux']]) || 'a device'}`;
}
const place = req => { try { return decodeURIComponent(req.headers.get('x-vercel-ip-city') || '').replace(/[^\p{L}\p{M} .'-]/gu, '').slice(0, 40); } catch { return ''; } };
const others = async u => (await col('sessions')).find({ uid: u._id, stage: { $exists: false }, exp: { $gt: new Date() }, seen: { $gt: new Date(Date.now() - IN_USE) } }).sort({ seen: -1 }).limit(3).toArray();
async function known(req, u) { const t = readCookie(req, DEVICE); return !!t && !!await (await col('sessions')).findOne({ _id: sid(t), uid: u._id, stage: 'device', exp: { $gt: new Date() } }); }
async function remember(req, u) { const t = randomBytes(32).toString('base64url'); await (await col('sessions')).insertOne({ _id: sid(t), uid: u._id, stage: 'device', exp: new Date(Date.now() + SESSION) }); return cookie(req, DEVICE, t, SESSION / 1000); }
async function ticket(req, u, via) { // null: nobody has to be asked
  if (await known(req, u) || !(await others(u)).length) return null; await slow('ask:' + u._id, 6, 15);
  const pick = new Set(); while (pick.size < 3) pick.add(randomInt(10, 100)); const choices = [...pick], t = randomBytes(32).toString('base64url');
  await (await col('sessions')).deleteMany({ uid: u._id, stage: 'wait' }); // only the newest request counts
  await (await col('sessions')).insertOne({ _id: sid(t), uid: u._id, stage: 'wait', pid: randomUUID(), via, choices, number: choices[randomInt(3)], on: device(req), place: place(req), at: new Date(), ok: null, exp: new Date(Date.now() + TICKET) });
  return cookie(req, STEP, t, TICKET / 1000);
}
async function holder(req) {
  const t = readCookie(req, STEP), s = t && await (await col('sessions')).findOne({ _id: sid(t), stage: 'wait', exp: { $gt: new Date() } }), u = s && await (await col('users')).findOne({ _id: s.uid });
  if (!u) throw new Bad(401, 'That took too long. Please sign in again.'); if (u.blocked) throw new Bad(403, 'Your account is blocked. Contact the app owner.'); return { s, u };
}
async function enter(req, u, via, ...more) { bg(log('signin', u, { ip: ip(req), info: via })); return signedIn(req, u, {}, ...more, await remember(req, u)); }
async function second(req, u, via) { // the password was right
  const c = await ticket(req, u, via); if (!c) return enter(req, u, via);
  const r = json({ ok: true, step: 'wait' }); r.headers.append('set-cookie', c); return r;
}

const DO = {
  async signup(req, b) {
    const from = ip(req), mail = email(b.email), pass = goodPass(b.password), name = cleanName(b.name); if (!name) throw new Bad(400, 'Please enter your name.');
    await slow('signup:' + from, 6, 60);
    // Nobody else may claim the owner's email: with a password it also needs the setup code (APP_PASSCODE).
    const boss = !!SUPER && mail === SUPER;
    if (boss) { await slow('claim', 10, 60); if (!E.APP_PASSCODE || !b.code || !safeEq(b.code, E.APP_PASSCODE)) throw new Bad(403, b.code ? 'That setup code is wrong.' : 'This is the owner’s email. Enter the setup code, or continue with Google.', { code: true }); }
    const u = await create({ email: mail, name, pass: await makePass(pass), ...(boss && { role: 'super', verified: true }) });
    bg(log('signup', u, { ip: from, info: 'password' })); return second(req, u, 'password');
  },
  async login(req, b) {
    const from = ip(req), mail = email(b.email); if (typeof b.password !== 'string' || !b.password || b.password.length > 200) throw new Bad(400, 'Enter your password.');
    await slow('ip:' + from, 40, 15); await slow('login:' + hash(mail + from).toString('hex').slice(0, 24), 8, 15); await slow('mail:' + hash(mail).toString('hex').slice(0, 24), 40, 15);
    const u = await (await col('users')).findOne({ email: mail });
    if (!await checkPass(b.password, u?.pass)) { bg(log('signin-failed', u, { ip: from })); throw new Bad(401, 'Wrong email or password.' + (GOOGLE ? ' You can also continue with Google.' : '')); }
    if (u.blocked) throw new Bad(403, 'Your account is blocked. Contact the app owner.');
    return second(req, u, 'password');
  },
  // The new device asks again and again until the other one has answered.
  async wait(req) {
    const { s, u } = await holder(req), sessions = await col('sessions');
    if (s.ok === false) { await sessions.deleteOne({ _id: s._id }); throw new Bad(403, 'The sign-in was refused on your other device.'); }
    if (s.ok !== true) return json({ number: s.number, google: s.via === 'Google', on: (await others(u)).map(x => x.on).filter((x, i, a) => x && a.indexOf(x) === i) });
    if (!(await sessions.deleteOne({ _id: s._id, ok: true })).deletedCount) throw new Bad(401, 'Please sign in again.');
    return enter(req, u, s.via + ', approved on another device', cookie(req, STEP, '', 0));
  },
  // The other device is lost or off. Google has already proved who this is, so the other devices are signed out instead.
  async instead(req) {
    const { s, u } = await holder(req); if (s.via !== 'Google' || s.ok === false) throw new Bad(403, 'Continue with Google to sign in without your other device.');
    await (await col('sessions')).deleteMany({ uid: u._id }); forget(u._id); return enter(req, u, 'Google, other devices signed out', cookie(req, STEP, '', 0));
  },
  // The signed-in device: is somebody waiting? And the answer.
  async asked(req) { const u = await gate(req), s = await (await col('sessions')).findOne({ uid: u._id, stage: 'wait', ok: null, exp: { $gt: new Date() } }); return json({ ask: s && { id: s.pid, choices: s.choices, on: s.on, place: s.place } }); },
  async answer(req, b) {
    const u = await gate(req), s = typeof b.id === 'string' && await (await col('sessions')).findOne({ pid: b.id, uid: u._id, stage: 'wait', ok: null, exp: { $gt: new Date() } }); if (!s) throw new Bad(404, 'That request has ended.');
    const ok = b.pick === s.number; await (await col('sessions')).updateOne({ _id: s._id, ok: null }, { $set: { ok } }); if (!ok) bg(log('signin-failed', u, { ip: ip(req), info: `${b.pick === false ? 'refused' : 'wrong number'}: ${s.on}` })); return json({ ok: true, yes: ok });
  },
  async logout(req) {
    const t = readCookie(req, 'jaskai'); if (t) { const id = sid(t); fresh.delete(id); await (await col('sessions')).deleteOne({ _id: id }); }
    const r = json({ ok: true }); r.headers.append('set-cookie', cookie(req, 'jaskai', '', 0)); return r;
  },
  async password(req, b) {
    const u = await gate(req), next = goodPass(b.next); await slow('pass:' + u._id, 8, 15);
    const now = await (await col('users')).findOne({ _id: u._id }); if (now.pass && !await checkPass(String(b.current || ''), now.pass)) throw new Bad(403, 'Your current password is wrong.');
    await (await col('users')).updateOne({ _id: u._id }, { $set: { pass: await makePass(next) } }); await (await col('sessions')).deleteMany({ uid: u._id, _id: { $ne: u.sid } }); forget(u._id);
    bg(log('password', u, { ip: ip(req), info: now.pass ? 'changed' : 'added' })); return json({ ok: true });
  },
  async prefs(req, b) {
    const u = await gate(req), p = b.prefs; if (!p || typeof p !== 'object' || JSON.stringify(p).length > 45_000) throw new Bad(400, 'Settings are too large.');
    const v = {}; for (const k of ['prov', 'len', 'lang', 'hear', 'terms', 'name', 'notes', 'pType', 'pAcc', 'pRate', 'mode']) if (typeof p[k] === 'string') v[k] = p[k].slice(0, 6000);
    for (const k of ['auto', 'web']) if (typeof p[k] === 'boolean') v[k] = p[k];
    if (Array.isArray(p.bots)) v.bots = p.bots.filter(b => typeof b?.name === 'string' && typeof b?.how === 'string').slice(0, 12).map(b => ({ id: String(b.id || '').slice(0, 24), name: b.name.slice(0, 40), how: b.how.slice(0, 2000) }));
    if (p.weak && typeof p.weak === 'object') v.weak = Object.entries(p.weak).slice(-40).filter(([, n]) => Number.isFinite(n)).map(([t, n]) => [t.slice(0, 60), n]);
    await (await col('users')).updateOne({ _id: u._id }, { $set: { prefs: v } }); return json({ ok: true });
  },
  async memory(req, b) { const u = await gate(req); if (['add', 'remove', 'clear', 'on', 'edit', 'drop'].some(k => k in b)) { await slow('memory:' + u._id, 120, 15); return json(await Learn.change(u._id, b)); } return json(await Learn.memory(u._id)); },
  async keys(req, b) { const u = await gate(req); need(u, 'api'); if ('make' in b || 'remove' in b) { await slow('keys:' + u._id, 20, 60); bg(log('token', u, { info: 'make' in b ? 'API token made' : 'API token removed' })); return json(await Keys.change(u._id, b)); } return json({ keys: await Keys.list(u._id) }); },
  async feedback(req, b) { const u = await gate(req); await slow('feedback:' + u._id, 40, 60); await Learn.feedback(b.good === true, b.q, b.a, b.why); return json({ ok: true }); },
  async export(req) { // everything this app holds about the person who asks
    const u = await gate(req); await slow('export:' + u._id, 5, 60); const all = async c => (await col(c)).find({ uid: u._id }).toArray();
    return json({ made: new Date(), account: { name: u.name, email: u.email, role: u.role, createdAt: u.createdAt, prefs: u.prefs || {} }, activity: (await all('logs')).map(readLog).map(({ _id, uid, exp, ...r }) => r), tasks: (await all('jobs')).map(Jobs.peek), remembered: await Learn.memory(u._id), documents: await Know.list(u._id), connectors: await Apps.list(u._id) });
  },
  async remove(req) {
    const u = await gate(req); if (u.role === 'super') throw new Bad(403, 'The owner account cannot be deleted here.'); await wipe(u._id);
    bg(log('account-deleted', null, { info: 'by the user' })); const r = json({ ok: true }); r.headers.append('set-cookie', cookie(req, 'jaskai', '', 0)); return r;
  },
};
async function wipe(uid) { forget(uid); Keys.forgetKeys(); await (await col('users')).deleteOne({ _id: uid }); for (const [c, f] of [['sessions', { uid }], ['logs', { uid }], ['counters', { uid }], ['connections', { uid }], ['memory', { uid }], ['docs', { uid }], ['jobs', { uid }], ['chunks', { uid }], ['apikeys', { uid }]]) await (await col(c)).deleteMany(f); }
export const auth = async req => {
  try { sameSite(req); if (!dbOn) throw new Bad(503, 'Accounts need MONGODB_URI in Vercel.'); const b = await readJson(req); if (typeof b.do !== 'string' || !Object.hasOwn(DO, b.do)) throw new Bad(400, 'Unknown request.'); return await DO[b.do](req, b); }
  catch (e) { return fail(e); }
};

/* ---------- Google sign-in (OpenID Connect, code flow with PKCE) ---------- */
const HOME = req => (E.APP_URL || (E.VERCEL_ENV === 'production' ? 'https://jaskai.vercel.app' : `${https(req) ? 'https' : 'http'}://${req.headers.get('x-forwarded-host') || req.headers.get('host')}`)).replace(/\/$/, '');
const go = (to, ...cookies) => { const h = new Headers({ location: to, 'cache-control': 'no-store' }); cookies.forEach(c => h.append('set-cookie', c)); return new Response(null, { status: 302, headers: h }); };
const inside = async req => { try { return !!await who(req); } catch { return false; } };
export const google = async req => {
  const home = HOME(req), url = new URL(req.url), q = url.searchParams, back = home + '/api/google', clear = cookie(req, 'jaskai_g', '', 0, '/api/google');
  try {
    if (!dbOn || !GOOGLE) return go(home + '/?signin=setup');
    if (!q.has('code') && !q.has('error')) {
      if ((req.headers.get('x-forwarded-host') || req.headers.get('host')) !== new URL(home).host) return go(back + url.search); // the cookie must belong to the address Google returns to
      const add = q.get('add') === 'calendar', u = add && await who(req); if (add && (!u || u.blocked || !can(u, 'connect'))) return go(home + '/?connect=no');
      const [state, nonce, verifier] = [0, 0, 0].map(() => randomBytes(32).toString('base64url'));
      const p = new URLSearchParams({ client_id: E.GOOGLE_CLIENT_ID, redirect_uri: back, response_type: 'code', scope: add ? 'openid email ' + Apps.CAL_SCOPE : 'openid email profile', state, nonce, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256', prompt: add ? 'consent' : 'select_account', ...(add && { access_type: 'offline' }) });
      return go('https://accounts.google.com/o/oauth2/v2/auth?' + p, cookie(req, 'jaskai_g', [state, nonce, verifier, ...(add ? [u._id] : [])].join('.'), 600, '/api/google'));
    }
    const [state, nonce, verifier, adding] = readCookie(req, 'jaskai_g').split('.');
    // An old return link opened again (Chrome does this for "Desktop site", Back or a restored tab): someone already signed in just goes in. Nothing is signed in here.
    if ((!verifier || !safeEq(state, q.get('state') || '')) && await inside(req)) return go(home + '/', clear);
    if (q.has('error')) return go(home + (adding ? '/?connect=cancelled' : '/?signin=cancelled'), clear);
    if (!verifier || !safeEq(state, q.get('state') || '')) return go(home + '/?signin=expired', clear);
    const r = await fetch(E.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(10_000), body: new URLSearchParams({ client_id: E.GOOGLE_CLIENT_ID, client_secret: E.GOOGLE_CLIENT_SECRET, code: q.get('code'), code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: back }) });
    const d = await r.json().catch(() => ({})); if (!r.ok || !d.id_token) { console.error('Google sign-in:', d.error || r.status); return go(home + '/?signin=failed', clear); }
    const c = JSON.parse(Buffer.from(d.id_token.split('.')[1], 'base64url')); // came straight from Google over HTTPS, so its claims are checked, not its signature
    if (!['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) || c.aud !== E.GOOGLE_CLIENT_ID || c.exp * 1000 < Date.now() || !safeEq(c.nonce, nonce) || typeof c.sub !== 'string') return go(home + '/?signin=failed', clear);
    if (adding) { // not a sign-in: Google Calendar is added to the account that is signed in now
      const u = await who(req); if (!u || u.blocked || u._id !== adding || !can(u, 'connect')) return go(home + '/?connect=no', clear);
      if (!d.refresh_token || !String(d.scope || '').split(' ').includes(Apps.CAL_SCOPE)) return go(home + '/?connect=scope', clear);
      await Apps.put(u._id, 'calendar', { refresh: d.refresh_token }, c.email || 'Google account'); bg(log('connect', u, { info: 'Google Calendar connected' })); return go(home + '/?connect=calendar', clear);
    }
    if (c.email_verified !== true) return go(home + '/?signin=unverified', clear);
    const mail = email(c.email), users = await col('users'), boss = !!SUPER && mail === SUPER;
    let u = await users.findOne({ google: c.sub }) || await users.findOne({ email: mail });
    if (!u) { await slow('signup:' + ip(req), 6, 60); u = await create({ email: mail, name: cleanName(c.name) || mail.split('@')[0], google: c.sub, verified: true, ...(boss && { role: 'super' }) }); bg(log('signup', u, { ip: ip(req), info: 'Google' })); }
    else {
      const set = { verified: true, google: c.sub, ...(boss && u.email === SUPER && { role: 'super' }) };
      // Someone may have made this account with a password without owning the email. Google proved the owner, so that password goes.
      if (!u.verified) { set.pass = null; await (await col('sessions')).deleteMany({ uid: u._id }); }
      await users.updateOne({ _id: u._id }, { $set: set }); Object.assign(u, set); forget(u._id);
    }
    if (u.blocked) return go(home + '/?signin=blocked', clear);
    const wait = await ticket(req, u, 'Google'); if (wait) return go(home + '/?signin=wait', clear, wait);
    bg(log('signin', u, { ip: ip(req), info: 'Google' })); return go(home + '/?signin=ok', clear, await openSession(req, u), await remember(req, u));
  } catch (e) { if (!(e instanceof Bad)) console.error(e); return go(home + '/?signin=' + (e.status === 429 ? 'slow' : e.status === 503 ? 'database' : 'failed'), clear); }
};

/* ---------- connected apps ---------- */
export const apps = route(async (req, u) => {
  const b = await readJson(req); if (!['docs', 'index', 'undoc', 'passages', 'tasks', 'repo'].includes(b.do)) need(u, 'connect'); // those ask for their own privilege below
  if (b.do === 'link') { await slow('connect:' + u._id, 12, 15); if (!['jira', 'bitbucket'].includes(b.app)) throw new Bad(400, 'Unknown app.'); await Apps.link(u._id, b.app, b); Apps.forgetRepos(u._id); bg(log('connect', u, { info: Apps.NAME[b.app] + ' connected' })); }
  else if (b.do === 'drop') { if (!Apps.KINDS.includes(b.app)) throw new Bad(400, 'Unknown app.'); await Apps.drop(u._id, b.app); Apps.forgetRepos(u._id); bg(log('connect', u, { info: Apps.NAME[b.app] + ' removed' })); }
  else if (b.do === 'choose') { if (!ATL.includes(b.app)) throw new Bad(400, 'Unknown app.'); await Apps.choose(u._id, b.app, String(b.name)); Apps.forgetRepos(u._id); }
  else if (b.do === 'whatsapp') { await slow('whatsapp:' + u._id, 60, 15); await Apps.whatsapp(u._id, b); }
  else if (b.do === 'docs' || b.do === 'index' || b.do === 'undoc') { need(u, 'agent'); if (b.do === 'undoc') await Know.drop(u._id, b.id); const progress = b.do === 'index' ? await Know.index(u._id, b.id) : undefined; return json({ docs: await Know.list(u._id), progress }); }
  else if (b.do === 'tasks') { need(u, 'ask'); await slow('tasks:' + u._id, 60, 15); if (b.save) { await slow('newtask:' + u._id, 12, 60); await Jobs.save(u._id, b.save); } if (b.drop) await Jobs.drop(u._id, b.drop); if (b.toggle) await Jobs.toggle(u._id, b.toggle); if (b.now) { await slow('nowtask:' + u._id, 4, 1440); await Jobs.now(u._id, b.now); } const read = b.read ? await Jobs.read(u._id, b.read) : undefined; return json({ tasks: await Jobs.list(u._id), read }); }
  else if (b.do === 'repo') { need(u, 'links'); await slow('repo:' + u._id, 15, 15); return json(await openCode(String(b.url || '').slice(0, 500))); }
  else if (b.do === 'passages') { need(u, 'agent'); await slow('passages:' + u._id, 60, 15); const q = String(b.q || '').trim().slice(0, 1000); return json(q ? (({ text, docs }) => ({ text, docs }))(await Know.find(u._id, q, { k: 4, room: 2600 })) : { text: '', docs: [] }); } // for a model on the person's own device: no AI is asked here
  else if (b.do === 'mcp') { await slow('mcp:' + u._id, 20, 15); const r = await Mcp.start(u._id, b, HOME(req)); if (r.done) { bg(log('connect', u, { info: r.done + ' connected' })); return json({ done: r.done, more: await Mcp.list(u._id) }); } const j = json({ to: r.to }); j.headers.append('set-cookie', cookie(req, 'jaskai_m', r.keep, 900, '/api/connect')); return j; }
  else if (b.do === 'unmcp') { await Mcp.drop(u._id, b.app); bg(log('connect', u, { info: 'An app was removed' })); }
  else if (b.do !== 'list') throw new Bad(400, 'Unknown request.');
  const click = ATL.filter(Apps.oneClick); return json({ apps: await Apps.list(u._id), google: GOOGLE, click, more: await Mcp.list(u._id), catalog: Mcp.CATALOG.map(({ id, name, what, key }) => ({ id, name, what, key })), ...(u.role === 'super' && click.length < 2 && { setup: HOME(req) + '/api/atlassian' }) });
});
export const appBack = async req => { // the person returns from an app's login page
  const home = HOME(req), end = r => go(`${home}/?connect=${r}`, cookie(req, 'jaskai_m', '', 0, '/api/connect')); try { const u = await who(req); if (!u || u.blocked || !can(u, 'connect')) return end('no'); const name = await Mcp.finish(u._id, new URL(req.url).searchParams, readCookie(req, 'jaskai_m'), home); bg(log('connect', u, { info: name + ' connected' })); return end('app'); }
  catch (e) { if (!(e instanceof Bad)) console.warn('App login:', e.message); return end(e instanceof Bad ? e.message === 'cancelled' ? 'atcancelled' : 'again' : 'appfailed'); }
};
export const documents = route(async (req, u) => { // a file, added to the person's own documents
  need(u, 'agent'); await slow('doc:' + u._id, 20, 60); if (+req.headers.get('content-length') > Know.LIMIT.bytes) throw new Bad(413, 'Files can be up to 4 MB.');
  let name = ''; try { name = decodeURIComponent(req.headers.get('x-name') || ''); } catch {} const r = await Know.add(u._id, name, await req.arrayBuffer()); bg(log('connect', u, { info: 'Document added' })); return json(r);
});

// One button for Jira and Bitbucket. They share one Atlassian login but are two services, so the person passes both in one go.
const ATL = ['jira', 'bitbucket'];
export const atlassian = async req => {
  const home = HOME(req), url = new URL(req.url), q = url.searchParams, back = home + '/api/atlassian', jar = (v, age) => cookie(req, 'jaskai_a', v, age, '/api/atlassian'), end = (what, ...c) => go(home + '/?connect=' + what, jar('', 0), ...c);
  try {
    if (!dbOn) return end('no');
    const step = (u, todo, done) => { const state = randomBytes(32).toString('base64url'); return go(Apps.askUrl(todo[0], back, state), jar([state, u._id, todo.join('-'), done.join('-')].join('.'), 900)); };
    if (!q.has('state')) {
      if ((req.headers.get('x-forwarded-host') || req.headers.get('host')) !== new URL(home).host) return go(back + url.search);
      const u = await who(req); if (!u || u.blocked || !can(u, 'connect')) return end('no'); const todo = ATL.filter(k => Apps.oneClick(k) && (!ATL.includes(q.get('only')) || q.get('only') === k)); return todo.length ? step(u, todo, []) : end('setup');
    }
    const [state, uid, list = '', got = ''] = readCookie(req, 'jaskai_a').split('.'), u = await who(req); if (!state || !uid || !safeEq(state, q.get('state')) || !u || u.blocked || u._id !== uid || !can(u, 'connect')) return end(u ? 'again' : 'no');
    const [kind, ...rest] = list.split('-').filter(k => ATL.includes(k)), done = got.split('-').filter(Boolean); if (!kind) return end('again');
    if (q.has('code')) try { await Apps.arrive(u._id, kind, q.get('code'), back); Apps.forgetRepos(u._id); done.push(kind); bg(log('connect', u, { info: Apps.NAME[kind] + ' connected' })); } catch (e) { console.error('Atlassian', kind, e.message); }
    return rest.length ? step(u, rest, done) : end(done.length === 2 ? 'atlassian' : done[0] || (q.has('error') ? 'atcancelled' : 'atfailed'));
  } catch (e) { console.error(e); return end('atfailed'); }
};

/* ---------- admin: only the super admin can see or change people ---------- */
const whole = (v, max) => { const n = Number(v); if (!Number.isInteger(n) || n < 0 || n > max) throw new Bad(400, `Limits must be whole numbers from 0 to ${max}.`); return n; };
const readLimits = l => ({ ai: whole(l?.ai, 5000), voice: whole(l?.voice, 5000), image: whole(l?.image ?? FALLBACK.image, 200), call: whole(l?.call ?? FALLBACK.call, 5000) });
const VIEW = {
  async overview(me) {
    const d = await (await import('./db.mjs')).db(), t = Date.now(), users = d.collection('users'), all = await users.find({}, { projection: { role: 1, perms: 1, blocked: 1, email: 1 } }).toArray(), ms = Date.now() - t;
    const used = { ai: 0, voice: 0, image: 0, call: 0 }; for (const c of await d.collection('counters').find({ day: today() }).toArray()) used[c.kind] += c.n;
    const guests = (await d.collection('counters').findOne({ _id: `guestall:${today()}` }))?.n || 0;
    let mb = null; try { const s = await d.stats(); mb = (s.dataSize + (s.indexSize || 0)) / 1048576; } catch {}
    return { users: all.length, waiting: all.filter(u => roleOf(u) === 'user' && !u.perms?.some(p => TABS.includes(p)) && !u.blocked).length, blocked: all.filter(u => u.blocked).length, used, guests, mb, ms, defaults: await getDefaults(), edit: me.role === 'super', ...(me.role === 'super' && { ai: (await settings()).ai }) };
  },
  async users(me) {
    const by = {}; for (const c of await (await col('counters')).find({ day: today() }).toArray()) (by[c.uid] ??= { ai: 0, voice: 0, image: 0, call: 0 })[c.kind] = c.n;
    const list = await (await col('users')).find({}, { projection: { pass: 0, prefs: 0 } }).sort({ createdAt: -1 }).limit(1000).toArray();
    return { edit: me.role === 'super', defaults: await getDefaults(), users: list.map(u => ({ id: u._id, email: u.email, name: u.name, role: roleOf(u), perms: u.perms || [], limits: u.limits, blocked: !!u.blocked, google: !!u.google, verified: !!u.verified, createdAt: u.createdAt, seenAt: u.seenAt || null, used: by[u._id] || { ai: 0, voice: 0, image: 0, call: 0 } })) };
  },
};
const CHANGE = {
  builds: () => Build.list(), build: (me, b) => Build.wish(me, b), decide: (me, b) => Build.decide(me, b), self: (me, b) => Build.self(me, b),
  async logs(me, b) {
    const f = {}; if (typeof b.uid === 'string') f.uid = b.uid; if (typeof b.kind === 'string' && b.kind) f.kind = b.kind; if (b.before) { const d = new Date(String(b.before)); if (!isNaN(d)) f.at = { $lt: d }; }
    const rows = await (await col('logs')).find(f).sort({ at: -1 }).limit(41).toArray();
    return { more: rows.length > 40, logs: rows.slice(0, 40).map(readLog).map(({ _id, exp, uid, ...r }) => ({ id: String(_id), ...r })) };
  },
  async save(me, b) {
    const u = await target(b.id), set = {};
    if (b.role !== undefined) { if (!['user', 'admin'].includes(b.role)) throw new Bad(400, 'Unknown role.'); set.role = b.role; }
    if (b.perms !== undefined) { if (!Array.isArray(b.perms) || !b.perms.every(p => PERMS.includes(p))) throw new Bad(400, 'Unknown privilege.'); set.perms = PERMS.filter(p => b.perms.includes(p)); }
    if (b.limits !== undefined) set.limits = b.limits === null ? null : readLimits(b.limits);
    if (b.blocked !== undefined) set.blocked = b.blocked === true;
    if (!Object.keys(set).length) throw new Bad(400, 'Nothing to change.');
    await (await col('users')).updateOne({ _id: u._id }, { $set: set }); if (set.blocked) await (await col('sessions')).deleteMany({ uid: u._id }); forget(u._id);
    bg(log('admin', me, { info: `${u.email}: ${Object.entries(set).map(([k, v]) => `${k} = ${Array.isArray(v) ? v.join(', ') || 'none' : v === null ? 'default' : typeof v === 'object' ? `${v.ai} AI, ${v.voice} voice, ${v.image} pictures, ${v.call} calls and songs` : v}`).join('; ')}` })); return { ok: true };
  },
  learning: () => Learn.notes(), rule: (me, b) => Learn.judge(b), drop: (me, b) => Learn.judge(b),
  async signout(me, b) { const u = await target(b.id); forget(u._id); await (await col('sessions')).deleteMany({ uid: u._id }); bg(log('admin', me, { info: `${u.email}: signed out everywhere` })); return { ok: true }; },
  async remove(me, b) { const u = await target(b.id); await wipe(u._id); bg(log('admin', me, { info: `${u.email}: account deleted` })); return { ok: true }; },
  async ai(me, b) {
    if (typeof b.on !== 'boolean') throw new Bad(400, 'Choose on or off.');
    await (await col('settings')).updateOne({ _id: 'app' }, { $set: { ai: b.on } }, { upsert: true }); app.until = 0;
    bg(log('admin', me, { info: `AI answers turned ${b.on ? 'on' : 'off'}` })); return { ok: true, ai: b.on };
  },
  // JaskAi's own engine: how it is doing, and when it answers. Independent mode starts only while the engine really works.
  async engine(me, b) {
    const h = engineSet ? await engineHealth(true) : null;
    if (b.mode !== undefined) {
      if (!MODES.includes(b.mode)) throw new Bad(400, 'Unknown choice.'); if (b.mode !== 'spare' && !engineSet) throw new Bad(409, 'Connect the engine first.'); if (b.mode === 'only' && !h) throw new Bad(409, 'The engine is not ready, so nobody would get an answer. ' + engineWhy());
      await (await col('settings')).updateOne({ _id: 'app' }, { $set: { engine: b.mode } }, { upsert: true }); app.until = 0; bg(log('admin', me, { info: `own engine = ${b.mode}` }));
    }
    const { ok, ...state } = h || {}; return { set: engineSet, mode: (await settings()).engine, on: !!h, why: h ? '' : engineWhy(), ...(h && { state }) };
  },
  async defaults(me, b) { const limits = readLimits(b.limits); await (await col('settings')).updateOne({ _id: 'app' }, { $set: { limits } }, { upsert: true }); app.until = 0; bg(log('admin', me, { info: `default limits = ${limits.ai} AI, ${limits.voice} voice, ${limits.image} pictures, ${limits.call} calls and songs` })); return { ok: true }; },
};
async function target(id) {
  const u = typeof id === 'string' && await (await col('users')).findOne({ _id: id }); if (!u) throw new Bad(404, 'That user no longer exists.');
  if (roleOf(u) === 'super') throw new Bad(403, 'The super admin cannot be changed.'); return u;
}
export const admin = route(async (req, me) => {
  if (!dbOn || me.role !== 'super') throw new Bad(404, 'Not found.'); // everyone else, admins included, learns nothing about other people
  const b = await readJson(req), k = String(b.do);
  if (Object.hasOwn(VIEW, k)) return json(await VIEW[k](me));
  if (!Object.hasOwn(CHANGE, k)) throw new Bad(400, 'Unknown request.');
  return json(await CHANGE[k](me, b));
});
