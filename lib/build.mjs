// JaskAi improves itself. The super admin writes a wish, or JaskAi picks one small improvement a day. A worker on GitHub Actions
// (.github/workflows/improve.yml, scripts/improve.mjs) then writes the code, runs every test in a sealed box and prepares the
// update. Every update then waits for a tap on Release. The owner can let updates of the page go live by themselves (Admin,
// Improve, "Release by itself", off by default). Changes to server code, where other people's private chats pass through, always wait.
// After a release the live app is checked, and a bad update is taken back at once. The newest one can also be taken back by hand.
//
// The worker needs no stored key. GitHub signs a pass for each run, and only a pass of this repository, its main branch and
// that one workflow is accepted here. The AI key stays on this server: the worker asks for each step through this file.
import { createPublicKey, verify, randomUUID } from 'node:crypto';
import { Bad, json, readJson, fail } from './http.mjs';
import { dbOn, col, bg, log } from './db.mjs';

const E = process.env, REPO = () => E.IMPROVE_REPO || 'Iam-Javed/jaskai', HOST = 'https://token.actions.githubusercontent.com', FLOW = '.github/workflows/improve.yml';
const MIN = 60_000, STEPS = 70, cut = (s, n) => String(s ?? '').replace(/\r/g, '').trim().slice(0, n);

/* ---------- the worker's pass ---------- */
let keys = { at: 0, list: [] };
async function keyFor(kid) {
  const has = () => keys.list.find(k => k.kid === kid); if ((!has() && Date.now() - keys.at > 30_000) || Date.now() - keys.at > 3_600_000) { const r = await fetch(HOST + '/.well-known/jwks', { signal: AbortSignal.timeout(8000) }); if (r.ok) keys = { at: Date.now(), list: (await r.json()).keys || [] }; } return has();
}
export async function pass(req) {
  const no = () => { throw new Bad(401, 'Not allowed.'); }, t = (req.headers.get('authorization') || '').replace(/^Bearer /, ''), [h, p, s] = t.split('.'); if (!s || t.length > 6000) no();
  let head, c; try { head = JSON.parse(Buffer.from(h, 'base64url')); c = JSON.parse(Buffer.from(p, 'base64url')); } catch { no(); } if (head.alg !== 'RS256') no();
  const k = await keyFor(String(head.kid)); if (!k || !verify('RSA-SHA256', Buffer.from(`${h}.${p}`), createPublicKey({ key: k, format: 'jwk' }), Buffer.from(s, 'base64url'))) no();
  const now = Date.now() / 1000, repo = REPO(); if (c.iss !== HOST || c.aud !== 'jaskai-improve' || !(c.exp > now - 30) || c.nbf > now + 60 || c.repository !== repo || c.ref !== 'refs/heads/main' || c.workflow_ref !== `${repo}/${FLOW}@refs/heads/main` || !['schedule', 'workflow_dispatch', 'push'].includes(c.event_name)) no(); return c;
}

/* ---------- what the super admin sees and decides ---------- */
const view = b => ({ id: b._id, wish: b.wish, by: b.by, alone: !!b.alone, state: b.state, step: b.step || '', at: b.at, title: b.title || '', summary: b.summary || '', version: b.version || '', files: b.files || [], why: b.why || '', url: b.sha && b.base ? `https://github.com/${REPO()}/compare/${b.base.slice(0, 12)}...${b.sha.slice(0, 12)}` : '' });
const daily = async () => (await (await col('settings')).findOne({ _id: 'improve' })) || {};
export async function list() { const s = await daily(); return { self: s.self !== false, auto: s.auto === 'yes', seen: s.seen || null, last: s.last || null, builds: (await (await col('builds')).find({}).sort({ at: -1 }).limit(25).toArray()).map(view) }; }
export async function wish(me, b) {
  const w = cut(b.wish, 1500); if (w.length < 8) throw new Bad(400, 'Write in a sentence what JaskAi should learn or change.'); const c = await col('builds'); if (await c.countDocuments({ state: 'queued' }) >= 5) throw new Bad(429, 'Five wishes are waiting already. Let JaskAi finish those first.');
  await c.insertOne({ _id: randomUUID().slice(0, 8), wish: w, by: 'you', state: 'queued', at: new Date(), upd: new Date(), calls: 0 }); bg(log('admin', me, { info: 'improvement asked: ' + w.slice(0, 120) })); return list();
}
const MOVE = { release: ['ready', 'releasing'], drop: [['queued', 'ready', 'failed'], 'dropped'], undo: ['live', 'undoing'], again: [['failed', 'dropped'], 'queued'] };
export async function decide(me, b) {
  const m = typeof b.what === 'string' && Object.hasOwn(MOVE, b.what) && MOVE[b.what]; if (!m || typeof b.id !== 'string') throw new Bad(400, 'Unknown request.'); const c = await col('builds');
  if (b.what === 'undo') { const last = await c.find({ state: { $in: ['live', 'releasing'] } }).sort({ released: -1 }).limit(1).next(); if (last?._id !== b.id) throw new Bad(409, 'Only the newest update can be taken back.'); }
  const r = await c.findOneAndUpdate({ _id: b.id, state: { $in: [m[0]].flat() } }, { $set: { state: m[1], upd: new Date(), step: '', why: '', ...(b.what === 'release' && { released: new Date() }), ...(b.what === 'again' && { calls: 0, by: 'you', at: new Date() }) } }); if (!r) throw new Bad(409, 'That one has already moved on. Reload the page.');
  bg(log('admin', me, { info: `improvement ${b.id}: ${b.what}` })); return list();
}
export async function self(me, b) { if (typeof b.on !== 'boolean') throw new Bad(400, 'Choose on or off.'); const k = b.what === 'auto' ? 'auto' : 'self'; await (await col('settings')).updateOne({ _id: 'improve' }, { $set: { [k]: k === 'auto' ? (b.on ? 'yes' : 'no') : b.on } }, { upsert: true }); bg(log('admin', me, { info: `${k === 'auto' ? 'release by itself' : 'daily self-improvement'} turned ${b.on ? 'on' : 'off'}` })); return list(); }

/* ---------- what the worker asks ---------- */
const SELF = 'Choose one small improvement yourself and build it. Look at the README, the change list and the code first. Prefer, in this order: something that is wrong or confusing for a person using the app, accessibility, speed on a cheap phone, clearer words, a small useful feature. It must be safe, complete and easy to understand. Change only the page, which is the files in public/, so that it can go live by itself.';
async function next(b = {}) {
  const c = await col('builds'), now = new Date(); const old = new Date(now - 40 * MIN), HALT = 'The worker stopped in the middle. Tap Try again.';
  // GitHub sometimes takes its machine away in the middle of the work. Then the same idea is tried again, at most twice, instead of losing the day.
  await c.updateMany({ tries: { $not: { $gte: 2 } }, $or: [{ state: 'building', upd: { $lt: old } }, { state: 'failed', by: 'JaskAi', why: HALT, at: { $gt: new Date(now - 48 * 60 * MIN) } }] }, { $set: { state: 'queued', step: '', why: '', calls: 0, upd: now }, $inc: { tries: 1 } });
  await c.updateMany({ state: 'building', upd: { $lt: old } }, { $set: { state: 'failed', why: HALT } });
  await (await col('settings')).updateOne({ _id: 'improve' }, { $set: { seen: now } }, { upsert: true });
  const go = await c.findOne({ state: { $in: ['releasing', 'undoing'] } }, { sort: { upd: 1 } }); if (go) return { kind: go.state === 'releasing' ? 'release' : 'undo', id: go._id, sha: go.sha, base: go.base }; if (b.only === 'release') return { kind: 'none' };
  const take = () => c.findOneAndUpdate({ state: 'queued' }, { $set: { state: 'building', upd: now, step: 'Reading the code' } }, { sort: { at: 1 }, returnDocument: 'after' }); if (await c.countDocuments({ state: 'building' })) return { kind: 'none' };
  let job = await take(); if (!job) { const s = await daily(); if (s.self === false || now - (s.last || 0) < 23 * 60 * MIN || await c.countDocuments({ by: 'JaskAi', state: 'ready' })) return { kind: 'none' }; // one idea a day, and the next one waits until the last is decided
    await (await col('settings')).updateOne({ _id: 'improve' }, { $set: { last: now } }, { upsert: true }); await c.insertOne({ _id: randomUUID().slice(0, 8), wish: SELF, by: 'JaskAi', state: 'queued', at: now, upd: now, calls: 0 }); job = await take(); } if (!job) return { kind: 'none' };
  const before = await c.find({ title: { $exists: true }, _id: { $ne: job._id } }).sort({ at: -1 }).limit(15).toArray(); return { kind: 'build', id: job._id, wish: job.wish, before: before.map(x => `${x.title} (${{ dropped: 'not wanted', undone: 'taken back', live: 'live' }[x.state] || x.state})`) };
}
// What may go live without a tap: the page, the texts and new tests. Nothing that runs on the server.
export const pageOnly = files => files.length > 0 && files.every(f => /^(public\/[\w.-]+|test\/[\w.-]+|README\.md|CHANGELOG\.md|package(-lock)?\.json)$/.test(f.name));
const good = v => typeof v === 'string' && /^[0-9a-f]{40}$/.test(v);
const DO = {
  async next(b) { const j = await next(b), open = await (await col('builds')).find({ state: { $in: ['building', 'ready', 'releasing'] } }, { projection: { _id: 1 } }).toArray(); return { ...j, keep: open.map(x => x._id) }; },
  async think(b, coder) { // one step of writing code
    const c = await col('builds'), job = await c.findOneAndUpdate({ _id: String(b.id), state: 'building', calls: { $lt: STEPS } }, { $inc: { calls: 1 }, $set: { upd: new Date(), step: cut(b.step, 90) } }); if (!job) return { stop: true };
    if (typeof b.system !== 'string' || typeof b.user !== 'string' || !Array.isArray(b.tools) || b.system.length + b.user.length > 700_000) throw new Bad(400, 'Invalid step.'); return coder({ system: b.system, user: b.user, tools: b.tools });
  },
  async step(b) { const r = await (await col('builds')).updateOne({ _id: String(b.id), state: 'building' }, { $set: { upd: new Date(), step: cut(b.step, 90) } }); return { ok: !!r.matchedCount }; },
  async ready(b) {
    if (!good(b.sha) || !good(b.base)) throw new Bad(400, 'Invalid update.'); const files = (Array.isArray(b.files) ? b.files : []).slice(0, 40).map(f => ({ name: cut(f.name, 90), plus: +f.plus || 0, minus: +f.minus || 0 }));
    const s = await daily(), alone = s.auto === 'yes' && pageOnly(files), r = await (await col('builds')).updateOne({ _id: String(b.id), state: 'building' }, { $set: { state: alone ? 'releasing' : 'ready', ...(alone && { released: new Date(), alone: true }), step: '', upd: new Date(), sha: b.sha, base: b.base, title: cut(b.title, 140), summary: cut(b.summary, 900), version: cut(b.version, 20), files } }); return { ok: !!r.matchedCount, alone };
  },
  async failed(b) { await (await col('builds')).updateOne({ _id: String(b.id), state: 'building' }, { $set: { state: 'failed', step: '', upd: new Date(), why: cut(b.why, 400) || 'It did not work out.' } }); return { ok: true }; },
  async moved(b) { // a release or an undo has happened, or could not
    const c = await col('builds'), id = String(b.id), job = await c.findOne({ _id: id, state: { $in: ['releasing', 'undoing'] } }); if (!job) return { ok: false }; const rel = job.state === 'releasing';
    await c.updateOne({ _id: id }, { $set: b.ok === true ? { state: rel ? 'live' : 'undone', upd: new Date(), why: '' } : b.stale === true && rel ? { state: 'queued', upd: new Date(), calls: 0, why: 'The app changed in the meantime, so this is being built again.' } : { state: rel ? 'failed' : 'live', upd: new Date(), why: cut(b.why, 300) } }); return { ok: true };
  },
};
export async function work(req, coder) {
  try { if (!dbOn) throw new Bad(404, 'Not found.'); await pass(req); const b = await readJson(req, 1_500_000); if (typeof b.do !== 'string' || !Object.hasOwn(DO, b.do)) throw new Bad(400, 'Unknown request.'); return json(await DO[b.do](b, coder)); } catch (e) { return fail(e); }
}
