import { createHash } from 'node:crypto';
export class Bad extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }
export const json = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } });
export const hash = s => createHash('sha256').update(s).digest();
export async function readJson(req) {
  const t = await req.text(); if (t.length > 400_000) throw new Bad(413, 'That is too long.');
  try { const v = JSON.parse(t); return v && typeof v === 'object' ? v : {}; } catch { throw new Bad(400, 'Invalid JSON.'); }
}
export const fail = e => { if (!(e instanceof Bad)) console.error(e); return json({ error: e instanceof Bad ? e.message : 'Server error. Check the logs.', ...(e instanceof Bad && e.extra) }, e instanceof Bad ? e.status : 500); };
