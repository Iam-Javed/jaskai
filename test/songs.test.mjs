// Songs of its own only. And: one person or several.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
delete process.env.MONGODB_URI; const { asksSong } = await import('../public/hear.js'), V = await import('../public/voices.js');
test('play and sing are understood', () => { for (const q of ['play a song', 'play Kesariya song', 'please play some music', 'sing tum hi ho']) assert.ok(asksSong(q), q); for (const q of ['ansible playbook for nginx', 'play store link', 'how to play guitar song']) assert.ok(!asksSong(q), q); });
const talk = (hz, secs = 1.5) => { let ph = 0; return Float32Array.from({ length: 16000 * secs }, (_, i) => { ph += hz * (1 + .08 * Math.sin(i / 1500)) / 16000; const p = ph % 1; return .3 * (Math.exp(-p * 9) - .11) * Math.sin(p * 30 + 1); }); };
test('several people are noticed by their voices, and one person again after a while', () => {
  for (const hz of [110, 160, 220]) assert.ok(Math.abs(V.height(talk(hz)) - hz) < hz * .06, `${hz}: ${V.height(talk(hz))}`); assert.equal(V.height(new Float32Array(16000)), 0);
  const c = V.crowd(); assert.equal(c.said(talk(120), 0), false); assert.equal(c.said(talk(130), 5e3), false); assert.equal(c.said(talk(215), 9e3), true); assert.equal(c.said(talk(122), 12e3), true); let v = true; for (let i = 0; i < 8; i++) v = c.said(talk(120), 2e4 + i * 1e4); assert.equal(v, false);
});
test('every listed song is there, and nothing is loaded from other sites', () => { for (const s of JSON.parse(readFileSync('public/songs/list.json'))) { assert.ok(existsSync('public/songs/' + s.file), s.file); assert.ok(s.title && s.language && s.mood); } assert.doesNotMatch(readFileSync('vercel.json', 'utf8'), /youtube/i); assert.doesNotMatch(readFileSync('public/player.js', 'utf8'), /https?:/); });
