// JaskAi's own tokens. A person makes one in Settings and uses JaskAi from their own program, in the format most AI tools speak:
// POST /v1/chat/completions with "Authorization: Bearer jsk_...". The keys of the services behind it stay on this server.
// Only a fingerprint of a token is stored, so it is shown once and cannot be read back, not even by the owner.
import { randomBytes, createHash } from 'node:crypto';
import { Bad } from './http.mjs';
import { col, count, bg } from './db.mjs';
const print = t => createHash('sha256').update('jaskai-token:' + t).digest('hex'), MAX = 5, seen = new Map();
export const bearer = req => (/^Bearer (jsk_[A-Za-z0-9_-]{43})$/.exec(req.headers.get('authorization') || '') || [])[1] || '';
export const forgetKeys = () => seen.clear();
export const list = async uid => (await (await col('apikeys')).find({ uid }).sort({ at: -1 }).toArray()).map(k => ({ id: k.id, name: k.name, end: k.end, at: k.at, used: k.used || null }));
export async function change(uid, b) {
  const c = await col('apikeys'); let token;
  if (b.make !== undefined) { const name = String(b.make || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'My token'; if (await c.countDocuments({ uid }) >= MAX) throw new Bad(400, `You can have ${MAX} tokens. Remove one first.`); token = 'jsk_' + randomBytes(32).toString('base64url'); await c.insertOne({ _id: print(token), id: randomBytes(6).toString('hex'), uid, name, end: token.slice(-4), at: new Date() }); }
  if (typeof b.remove === 'string') { await c.deleteOne({ uid, id: b.remove }); seen.clear(); }
  return { keys: await list(uid), ...(token && { token }) };
}
// Whose token is it? Remembered for 15 s, so a request does not wait for the database. A removed token stops within that time.
export async function owner(req) {
  const t = bearer(req); if (!t) throw new Bad(401, 'This JaskAi token is not valid.'); const id = print(t), hit = seen.get(id); if (hit && hit.until > Date.now()) return hit.u;
  const k = await (await col('apikeys')).findOne({ _id: id }), u = k && await (await col('users')).findOne({ _id: k.uid }); if (!u) throw new Bad(401, 'This JaskAi token is not valid.');
  if (!k.used || Date.now() - k.used > 300_000) bg((await col('apikeys')).updateOne({ _id: id }, { $set: { used: new Date() } })); seen.set(id, { u, until: Date.now() + 15_000 }); if (seen.size > 500) seen.delete(seen.keys().next().value); return u;
}
export const pace = async u => { if (await count(`api:${u._id}:${Math.floor(Date.now() / 60_000)}`, 180_000) > 20) throw new Bad(429, 'Too many requests. 20 a minute are possible.'); };
// The usual shape of these requests, checked. Pictures and tools are not part of it.
export function readCall(b) {
  const m = b.messages; if (!Array.isArray(m) || !m.length || m.length > 100 || !m.every(x => ['system', 'developer', 'user', 'assistant'].includes(x?.role) && (typeof x.content === 'string' || Array.isArray(x.content) && x.content.every(p => p?.type === 'text' && typeof p.text === 'string')))) throw new Bad(400, 'messages must be a list of { role, content } with text.');
  const all = m.map(x => ({ role: x.role, content: typeof x.content === 'string' ? x.content : x.content.map(p => p.text).join('\n') })), messages = all.filter(x => ['user', 'assistant'].includes(x.role) && x.content); if (messages.at(-1)?.role !== 'user') throw new Bad(400, 'The last message must be from the user.'); if (JSON.stringify(all).length > 100_000) throw new Bad(413, 'That is too long. 100,000 characters are possible.');
  const swift = /swift/i.test(String(b.model || '')); return { system: all.filter(x => !['user', 'assistant'].includes(x.role)).map(x => x.content).join('\n\n').slice(0, 20_000), messages, swift, stream: b.stream === true };
}
