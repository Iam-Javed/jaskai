// Scheduled tasks: a question or a research that JaskAi does by itself, at one of four times a day, and keeps the result for the
// person. Vercel's free plan can wake the app once a day per entry in vercel.json, somewhere within the hour, so the times are
// shown as "about". A wake-up only does work that is due and claims it first, so an extra or a repeated call changes nothing.
import { randomUUID } from 'node:crypto';
import { Bad } from './http.mjs';
import { col } from './db.mjs';
import { seal, unseal } from './connect.mjs';
export const SLOTS = { morning: 1, midday: 7, evening: 12, night: 15 }; // hours in UTC: about 7, 1, 6 and 9 o'clock in India. vercel.json has the same four
export const LIMIT = { each: 3, all: 60, keep: 5, unseen: 7, tries: 3 };
const line = (t, n) => String(t ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n), open = j => { try { return unseal(j.box, 'job:' + j._id); } catch { return { name: 'Cannot be read any more', q: '', runs: [] }; } }, close = (id, o) => seal(o, 'job:' + id);
// The next time after a moment. All four hours fall on the same date in India as in UTC, so the weekday is right too.
export function nextAt({ slot, days, dow }, after = Date.now()) { const d = new Date(after); for (let i = 0; i < 9; i++) { const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + i, SLOTS[slot]), w = new Date(t).getUTCDay(); if (t > after && (days === 'daily' || days === 'weekdays' && w > 0 && w < 6 || days === 'weekly' && w === dow)) return new Date(t); } }
const show = j => { const o = open(j); return { id: j._id, name: o.name, q: o.q, kind: j.kind, slot: j.slot, days: j.days, dow: j.dow, on: j.on, why: j.why || '', next: j.on ? j.next : null, fresh: j.fresh || 0, last: o.runs.at(-1)?.at || null, busy: !!j.lock && j.lock > new Date() }; };
export const list = async uid => (await (await col('jobs')).find({ uid }).sort({ at: 1 }).toArray()).map(show);
export const fresh = async uid => (await (await col('jobs')).find({ uid, fresh: { $gt: 0 } }, { projection: { fresh: 1 } }).toArray()).reduce((n, j) => n + j.fresh, 0);
export async function save(uid, b) {
  const c = await col('jobs'), q = String(b.q ?? '').trim().slice(0, 1500); if (q.length < 5) throw new Bad(400, 'Write what JaskAi should do.'); if (!Object.hasOwn(SLOTS, b.slot) || !['daily', 'weekdays', 'weekly'].includes(b.days) || !['ask', 'research'].includes(b.kind)) throw new Bad(400, 'Choose a time.'); const dow = b.days === 'weekly' ? +b.dow : null; if (dow !== null && !(Number.isInteger(dow) && dow >= 0 && dow < 7)) throw new Bad(400, 'Choose a day.');
  if (b.kind === 'research' && b.days !== 'weekly') throw new Bad(400, 'A research can run once a week. A question can run every day.'); // one research is about eight AI calls, and the free limits are shared by everybody
  if (await c.countDocuments({ uid }) >= LIMIT.each) throw new Bad(409, `You can have ${LIMIT.each} scheduled tasks. Delete one first.`); if (await c.estimatedDocumentCount() >= LIMIT.all) throw new Bad(507, 'All places for scheduled tasks are taken right now.');
  const id = randomUUID(), j = { slot: b.slot, days: b.days, dow }; await c.insertOne({ _id: id, uid, ...j, kind: b.kind, on: true, next: nextAt(j), at: new Date(), fresh: 0, tries: 0, box: close(id, { name: line(b.name, 60) || line(q, 48), q, runs: [] }) });
}
const mine = async (uid, id) => { const j = await (await col('jobs')).findOne({ _id: String(id), uid }); if (!j) throw new Bad(404, 'That task is gone.'); return j; };
export const drop = async (uid, id) => { await (await col('jobs')).deleteOne({ _id: String(id), uid }); };
export async function toggle(uid, id) { const j = await mine(uid, id); await (await col('jobs')).updateOne({ _id: j._id, uid }, { $set: { on: !j.on, why: '', tries: 0, ...(!j.on && { next: nextAt(j) }) } }); }
export async function now(uid, id) { const j = await mine(uid, id); if (j.lock && j.lock > new Date()) throw new Bad(409, 'It is running already.'); await (await col('jobs')).updateOne({ _id: j._id, uid }, { $set: { next: new Date(Date.now() - 1000), on: true, why: '', tries: 0 } }); }
export const peek = j => { const o = open(j); return { name: o.name, q: o.q, days: j.days, slot: j.slot, runs: o.runs }; }; // for the file with a person's own data
export async function read(uid, id) { const j = await mine(uid, id), o = open(j); await (await col('jobs')).updateOne({ _id: j._id, uid }, { $set: { fresh: 0 } }); return { name: o.name, q: o.q, runs: o.runs.slice().reverse() }; }

/* ---------- doing what is due ---------- */
const claim = async (c, uid) => c.findOneAndUpdate({ on: true, next: { $lte: new Date() }, $or: [{ lock: { $exists: false } }, { lock: { $lt: new Date() } }], ...(uid && { uid }) }, { $set: { lock: new Date(Date.now() + 6 * 60_000) }, $inc: { tries: 1 } }, { sort: { next: 1 }, returnDocument: 'after' });
// person(uid) gives the user, or null when the account is gone or blocked. work({ u, q, kind, last }) gives { a, cites, ... }.
export async function due({ person, work, uid = '', budget = 170_000 }) {
  const t0 = Date.now(), c = await col('jobs'); let did = 0; while (Date.now() - t0 < budget) {
    const j = await claim(c, uid); if (!j) break; const o = open(j), stop = (why, on = false) => c.updateOne({ _id: j._id }, { $set: { on, why, next: nextAt(j), tries: 0 }, $unset: { lock: '' } }); if (!o.q) { await stop('It cannot be read any more. Delete it and make it again.'); continue; }
    if ((j.fresh || 0) >= LIMIT.unseen) { await stop(`Paused, because ${LIMIT.unseen} results were not opened.`); continue; } // nobody reads it, so it does not use up what others need
    try { const u = await person(j.uid); if (!u) { await stop('The account cannot use it right now.'); continue; } const r = await work({ u, q: o.q, kind: j.kind, last: o.runs.at(-1) || null }); if (!r?.a?.trim()) throw new Error('empty');
      await c.updateOne({ _id: j._id }, { $set: { box: close(j._id, { ...o, runs: [...o.runs, { at: Date.now(), ...r, a: r.a.slice(0, 20_000) }].slice(-LIMIT.keep) }), next: nextAt(j), tries: 0, why: '' }, $inc: { fresh: 1 }, $unset: { lock: '' } }); did++;
    } catch (e) { console.warn('Task:', e.message); if (e instanceof Bad && [403, 429].includes(e.status)) await stop(e.message, true); else if (j.tries >= LIMIT.tries) await stop('It failed three times. It tries again at the next time.', true); else { await c.updateOne({ _id: j._id }, { $unset: { lock: '' } }); break; } } // a short trouble: the next wake-up tries it again
  } return did;
}
