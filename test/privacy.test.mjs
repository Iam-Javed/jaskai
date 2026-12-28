import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { redact, redactAll, soundOnly } from '../public/privacy.js';
test('secrets are taken out, ordinary talk stays', () => {
  const k = 'AKIA' + 'ABCDEFGHIJKLMNOP', g = 'ghp_' + 'a1B2'.repeat(9);
  for (const [t, gone] of [[`the key is ${k} ok`, k], [`use ${g}`, g], ['the password is Tiger@123 now', 'Tiger@123'], ['api key: abcd1234', 'abcd1234'], ['mongodb://app:s3cret@db.example/x', 's3cret'], ['mail asha@example.com', 'asha@'], ['card 4111 1111 1111 1111', '4111 1111']]) { const r = redact(t); assert.ok(!r.includes(gone), r); assert.match(r, /hidden\]/); }
  for (const t of ['the password is wrong again', 'ticket 1234567890123456 is open', 'deploy at 10:30 on 28 12 2026', 'PIN is not needed', 'call me at 5']) assert.equal(redact(t), t);
  assert.deepEqual(redactAll({ a: ['otp is 445566'], n: 3, z: null }), { a: ['otp is [secret hidden]'], n: 3, z: null });
});
test('only the sound of a shared tab goes on', () => {
  const T = kind => ({ kind, enabled: true, stopped: false, stop() { this.stopped = true; } }), v = T('video'), a = T('audio'); globalThis.MediaStream = class { constructor(t) { this.t = t; } };
  const r = soundOnly({ getVideoTracks: () => [v], getAudioTracks: () => [a], getTracks: () => [v, a] }); assert.equal(v.enabled, false); assert.deepEqual(r.sound.t, [a]); r.end(); assert.ok(v.stopped && a.stopped); delete globalThis.MediaStream;
});
test('no code reads the picture of a shared screen, and the app has its own process group', () => {
  for (const f of ['modes', 'hear', 'app', 'voice']) assert.doesNotMatch(readFileSync(`public/${f}.js`, 'utf8'), /ImageCapture|captureStream|MediaStreamTrackProcessor|createElement\('video'\)/); const h = JSON.parse(readFileSync('vercel.json')).headers.at(-1).headers; assert.equal(h.find(x => x.key === 'Cross-Origin-Opener-Policy').value, 'same-origin');
});
