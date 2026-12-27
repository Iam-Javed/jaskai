// The singing engine, with a simple made-up talking voice: syllables are found, and come out on the right notes and beats.
import test from 'node:test';
import assert from 'node:assert/strict';
const S = await import('../public/sing-dsp.js');
// Talks n syllables: a buzz with a falling, wandering pitch through three resonances, with short pauses.
function talk(n, hz = 210) { const out = []; let ph = 0; const res = [[700, 90], [1200, 110], [2600, 170]].map(([f, b]) => { const r = Math.exp(-Math.PI * b / S.SR); return { a: 2 * r * Math.cos(2 * Math.PI * f / S.SR), b: -r * r, y: 0, z: 0 }; }); for (let i = 0; i < n; i++) for (let j = 0; j < S.SR * .24; j++) { const t = j / S.SR, on = t < .17; ph += hz * (1 - i * .02 + .08 * Math.sin(t * 20)) / S.SR; let v = 0; if (ph >= 1) { ph -= 1; v = on ? 1 : 0; } for (const q of res) { const y = v + q.a * q.y + q.b * q.z; q.z = q.y; q.y = y; v = y * .12; } out.push(v * 2); } return Float32Array.from(out); }
test('a spoken line becomes a sung line: right notes, right beats', () => {
  for (const [male, hz] of [[false, 210], [true, 115]]) { const song = S.compose('romantic', male, 0), r = S.sing(talk(8, hz), song, S.scale(song)); assert.equal(r.syllables, 8); const f = S.pitch(r.pcm), up = S.semis(song.up);
    r.start.forEach((s, i) => { const at = Math.round((r.pre + s + .2) * 200), cents = 1200 * Math.log2(f[at] / (song.sa * 2 ** (up[i] / 12))); assert.ok(Math.abs(cents) < 35, `note ${i}: ${cents.toFixed(0)} cents off`); }); assert.ok(r.pcm.every(v => Math.abs(v) <= 1)); }
});
test('every raga has four full lines, every number of syllables fits, and silence sings nothing', () => {
  for (const m of ['happy', 'romantic', 'sad', 'calm', 'energetic', 'devotional', 'unknown']) for (const p of [0, .4, .9]) { const s = S.compose(m, false, p); for (const k of 'ABCD') { const n = S.semis(s[k]); assert.equal(n.length, 16, s.name + k); assert.ok(n.every(Number.isFinite)); } assert.equal(S.semis(s.up).length, 8); assert.equal(s.sargam.split(' ').length, 8); assert.ok(S.band(s).every(v => Math.abs(v) < .9)); }
  for (let n = 1; n <= 30; n++) { const size = n <= 5 ? 8 : n <= 18 ? 16 : 32, d = S.rhythm(n, size); assert.equal(d.length, n); assert.ok(Math.abs(d.reduce((a, b) => a + b) - (size - 2)) < 1e-6, n + ''); assert.ok(d.every(v => v > 0)); }
  assert.equal(S.sing(new Float32Array(24000), S.compose('sad', false, 0), { tune: S.semis('S - - - - - - - - - - - - - - -') }), null);
});
