import { ownWords } from './names.mjs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
export class Bad extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra; } }
export const json = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } });
export const hash = s => createHash('sha256').update(s).digest();
export async function readJson(req, max = 400_000) { // photos and the builder need more room
  let t; if (req.headers.get('x-gz') === '1') { try { t = gunzipSync(Buffer.from(await req.arrayBuffer()), { maxOutputLength: Math.max(1_600_000, max * 4) }).toString('utf8'); } catch { throw new Bad(400, 'That could not be unpacked, or it is too long.'); } } else t = await req.text(); // slow networks send it zipped
  if (t.length > max) throw new Bad(413, 'That is too long.');
  try { const v = JSON.parse(t); return v && typeof v === 'object' ? v : {}; } catch { throw new Bad(400, 'Invalid JSON.'); }
}
// Speech that was made small for a slow network (IMA ADPCM, see public/net.js) becomes an ordinary WAV again.
const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], TURN = [-1, -1, -1, -1, 2, 4, 6, 8];
export function unpack(buf) {
  const b = Buffer.from(buf), n = b.length > 4 ? Math.min(b.readUInt32LE(0), (b.length - 4) * 2) : 0; if (!n) throw new Bad(400, 'That recording is empty.'); const o = Buffer.alloc(44 + n * 2); o.write('RIFF', 0); o.writeUInt32LE(36 + n * 2, 4); o.write('WAVEfmt ', 8); o.writeUInt32LE(16, 16); o.writeUInt16LE(1, 20); o.writeUInt16LE(1, 22); o.writeUInt32LE(16000, 24); o.writeUInt32LE(32000, 28); o.writeUInt16LE(2, 32); o.writeUInt16LE(16, 34); o.write('data', 36); o.writeUInt32LE(n * 2, 40);
  let p = 0, x = 0; for (let i = 0; i < n; i++) { const c = b[4 + (i >> 1)] >> (i & 1 ? 4 : 0) & 15, s = STEP[x]; let v = s >> 3; if (c & 4) v += s; if (c & 2) v += s >> 1; if (c & 1) v += s >> 2; p = Math.max(-32768, Math.min(32767, c & 8 ? p - v : p + v)); x = Math.max(0, Math.min(88, x + TURN[c & 7])); o.writeInt16LE(p, 44 + i * 2); }
  return o.buffer.slice(o.byteOffset, o.byteOffset + o.length);
}
export const fail = e => { if (!(e instanceof Bad)) console.error(e); return json({ error: e instanceof Bad ? ownWords(e.message) : 'Server error. Check the logs.', ...(e instanceof Bad && e.extra) }, e instanceof Bad ? e.status : 500); };
