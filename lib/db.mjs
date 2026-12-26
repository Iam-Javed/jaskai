// MongoDB. The database and its collections are created by the first write. Built to stay small:
// few connections, activity expires after 90 days, sessions and counters expire by themselves.
import { MongoClient } from 'mongodb';
import { attachDatabasePool, waitUntil } from '@vercel/functions';
import { Bad } from './http.mjs';

const URI = process.env.MONGODB_URI;
export const dbOn = !!URI;
export const DAY = 86_400_000, KEEP_LOGS = 90 * DAY;
let opening = null, client = null;

export const db = () => opening ??= (async () => {
  client = new MongoClient(URI, { appName: 'jaskai', maxPoolSize: 5, maxIdleTimeMS: 10_000, serverSelectionTimeoutMS: 6000 });
  attachDatabasePool(client); await client.connect();
  const d = client.db(process.env.MONGODB_DB || 'jaskai'), ttl = { expireAfterSeconds: 0 };
  await d.collection('users').createIndex({ email: 1 }, { unique: true }); // must exist: one account per email
  bg(d.collection('users').updateMany({ totp: { $exists: true } }, { $unset: { totp: '' } })); // v2.16.0 kept authenticator keys, which are no longer used
  bg(Promise.all([['users', { google: 1 }, { sparse: true }], ['sessions', { exp: 1 }, ttl], ['sessions', { uid: 1 }], ['counters', { exp: 1 }, ttl], ['counters', { day: 1 }], ['logs', { exp: 1 }, ttl], ['logs', { at: -1 }], ['logs', { uid: 1, at: -1 }], ['connections', { uid: 1 }], ['docs', { uid: 1 }], ['chunks', { uid: 1, doc: 1 }]]
    .map(([c, k, o]) => d.collection(c).createIndex(k, o).catch(e => console.warn('Index', c, e.codeName || e.message))))); // nobody waits for these
  return d;
})().catch(e => {
  opening = null; client?.close().catch(() => {}); console.error('Database:', e.name, String(e.message).replace(/mongodb(\+srv)?:\S+/g, '[uri]'));
  throw new Bad(503, 'The database cannot be reached. Check MONGODB_URI in Vercel and Network Access in Atlas.');
});
export const col = async name => (await db()).collection(name);
export const closeDb = () => client?.close();

// Work that may finish after the reply is sent.
export function bg(p) { p = Promise.resolve(p).catch(e => console.error('Background:', e.message)); try { waitUntil(p); } catch {} return p; }

// Adds one and returns the new total. One small document per counter; it removes itself.
export async function count(id, ms, extra = {}) {
  const c = await col('counters'), go = () => c.findOneAndUpdate({ _id: id }, { $inc: { n: 1 }, $setOnInsert: { ...extra, exp: new Date(Date.now() + ms) } }, { upsert: true, returnDocument: 'after' });
  try { return (await go()).n; } catch (e) { if (e.code === 11000) return (await go()).n; throw e; }
}
export const uncount = async id => (await col('counters')).updateOne({ _id: id }, { $inc: { n: -1 } });

const cut = (s, n) => typeof s === 'string' ? s.slice(0, n) : undefined;
export async function log(kind, user, { q, a, info, ip } = {}) {
  const at = new Date(), row = { at, kind, uid: user?._id ?? null, email: user?.email ?? null, q: cut(q, 2000), a: cut(a, 6000), info: cut(info, 300), ip, exp: new Date(+at + KEEP_LOGS) };
  for (const k in row) if (row[k] === undefined) delete row[k];
  await (await col('logs')).insertOne(row);
}
