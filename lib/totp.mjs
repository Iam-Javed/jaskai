// Google Authenticator codes (RFC 6238: SHA-1, 6 digits, 30 seconds), backup codes, and the encryption of saved keys.
import { createHmac, createHash, createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from 'node:crypto';
import QR from 'qrcode';
const E = process.env, ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const master = () => createHash('sha256').update('jaskai:' + (E.AUTH_KEY || E.GOOGLE_CLIENT_SECRET || E.APP_PASSCODE || E.MONGODB_URI || '')).digest();
export const sign = v => createHmac('sha256', master()).update('sign:' + v).digest('base64url');

export function base32(b) { let bits = 0, v = 0, s = ''; for (const x of b) { v = v << 8 | x; bits += 8; while (bits >= 5) { bits -= 5; s += ABC[v >>> bits & 31]; v &= (1 << bits) - 1; } } return bits ? s + ABC[v << 5 - bits & 31] : s; }
export function unbase32(s) { let bits = 0, v = 0; const out = []; for (const c of s) { v = v << 5 | ABC.indexOf(c); bits += 5; if (bits >= 8) { bits -= 8; out.push(v >>> bits & 255); v &= (1 << bits) - 1; } } return Buffer.from(out); }
export const stepNow = () => Math.floor(Date.now() / 30_000);
export function codeAt(key, step) { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(step)); const h = createHmac('sha1', unbase32(key)).update(b).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0'); }
// The step that the code belongs to, or 0. One step early or late is fine, because phone clocks differ a little.
export function match(key, code) { const now = stepNow(); let hit = 0; for (const s of [now, now - 1, now + 1]) if (timingSafeEqual(Buffer.from(codeAt(key, s)), Buffer.from(code))) hit ||= s; return hit; }

export const newKey = () => base32(randomBytes(20));
export function lock(text) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', master(), iv), d = Buffer.concat([c.update(text, 'utf8'), c.final()]); return [iv, c.getAuthTag(), d].map(x => x.toString('base64')).join('.'); }
export function unlock(s) { const [iv, tag, d] = s.split('.').map(x => Buffer.from(x, 'base64')), c = createDecipheriv('aes-256-gcm', master(), iv); c.setAuthTag(tag); return Buffer.concat([c.update(d), c.final()]).toString('utf8'); }

export async function card(key, email) { // what the set-up screen shows
  const uri = `otpauth://totp/JaskAi:${encodeURIComponent(email)}?secret=${key}&issuer=JaskAi&algorithm=SHA1&digits=6&period=30`;
  return { key, uri, qr: await QR.toDataURL(uri, { margin: 2, width: 420, errorCorrectionLevel: 'M' }) };
}
export const backupCodes = () => Array.from({ length: 8 }, () => base32(randomBytes(7)).slice(0, 10).replace(/(.{5})/, '$1-'));
export const backupHash = c => createHash('sha256').update(c.toUpperCase().replace(/[^A-Z2-7]/g, '')).digest('hex');
