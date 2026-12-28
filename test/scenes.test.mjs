import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
test('every scene of a voice call has its clip, its mouths and a still, and the call says that it is AI', () => { const l = JSON.parse(readFileSync('public/faces/scenes.json')); for (const who of ['male', 'female']) for (const s of l[who]) for (const k of ['clip', 'still', 'mouth', 'data']) assert.ok(existsSync('public/faces/' + s[k]), `${who} ${k}`); assert.match(readFileSync('public/avatar.js', 'utf8'), /tag\.textContent = 'AI'/); });
test('the lips follow the sound: shut in silence, open on a loud vowel, teeth together on "s", round on "oo"', async () => {
  const { shape } = await import('../public/lips.js'), hz = 48000 / 1024, wave = a => Float32Array.from({ length: 1024 }, (_, i) => a * Math.sin(i / 9)), spec = (low, mid, high) => Float32Array.from({ length: 512 }, (_, i) => { const h = i * hz; return h < 180 ? -90 : h < 800 ? low : h < 2700 ? mid : h < 3600 ? -70 : high; }), m = {};
  assert.equal(shape(wave(0), spec(-90, -90, -90), hz, m, .016).open, 0); const a = shape(wave(.5), spec(-30, -30, -60), hz, m, .016), s = shape(wave(.3), spec(-60, -58, -36), hz, m, .016), oo = shape(wave(.5), spec(-28, -55, -80), hz, m, .016), soft = shape(wave(.03), spec(-55, -58, -80), hz, m, .016);
  assert.ok(a.open > .8 && !a.round, JSON.stringify(a)); assert.ok(s.open <= .26, JSON.stringify(s)); assert.ok(oo.round > .8 && oo.open < a.open, JSON.stringify(oo)); assert.ok(soft.open < .15, JSON.stringify(soft));
});
