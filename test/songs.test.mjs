// Its own songs, and originals to play. And: one person or several.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
delete process.env.MONGODB_URI; const S = await import('../lib/songs.mjs'), { asksSong, asksPlay } = await import('../public/hear.js'), V = await import('../public/voices.js');
test('any song is chosen at once, a wish goes to the AI, a named song stays as it is', async () => {
  let asked = 0; const ai = async () => { asked++; return { title: 'Munbe Vaa', artist: 'Shreya Ghoshal', film: '', language: 'Tamil' }; };
  for (const [q, l] of [['sing a random song in telugu', 'Telugu'], ['oka paata paadu', 'Telugu'], ['ek gaana gao', 'Hindi'], ['oru paattu paadu', 'Tamil'], ['sing an english song', 'English']]) { const s = await S.choose({ q }, ai); assert.equal(s.language, l, q); assert.ok(s.title && s.artist); } assert.equal(asked, 0);
  assert.equal((await S.choose({ q: 'sing a sad song for my mother' }, ai)).title, 'Munbe Vaa'); assert.equal(asked, 1); assert.equal((await S.choose({ q: 'sing tum hi ho' }, async () => { throw Error('busy'); })).title, 'tum hi ho'); assert.equal((await S.choose({ title: 'Perfect', artist: 'Ed Sheeran' }, ai)).title, 'Perfect');
  const seen = []; for (let i = 0; i < 10; i++) { const s = await S.choose({ q: 'sing a tamil song', skip: seen }, ai); assert.ok(!seen.includes(s.title)); seen.push(s.title); }
});
test('only videos that may be shown elsewhere, the official one first, no karaoke', async () => {
  const old = globalThis.fetch, V = { aaaaaaaaaaa: ['Tum Hi Ho Karaoke', 'X'], bbbbbbbbbbb: ['Tum Hi Ho Aashiqui 2 Full Video Song', 'T-Series'], ccccccccccc: null, ddddddddddd: ['Something else', 'T-Series'], eeeeeeeeeee: ['Tum Hi Ho lyrics', 'Fan'] };
  globalThis.fetch = async u => { u = String(u); if (u.includes('tavily')) return Response.json({ results: [...Object.keys(V).map(id => ({ url: 'https://www.youtube.com/watch?v=' + id })), { url: 'https://www.youtube.com/@channel' }] }); const v = V[/v%3D(.{11})/.exec(u)[1]]; return v ? Response.json({ title: v[0], author_name: v[1] }) : new Response('', { status: 401 }); };
  try { const l = await S.find({ title: 'Tum Hi Ho', artist: 'Arijit Singh' }); assert.deepEqual(l.map(x => x.id), ['bbbbbbbbbbb', 'eeeeeeeeeee', 'aaaaaaaaaaa']); } finally { globalThis.fetch = old; }
});
test('play and sing are understood', () => { for (const q of ['play a song', 'play Kesariya song', 'please play some music', 'sing tum hi ho']) assert.ok(asksSong(q), q); for (const q of ['ansible playbook for nginx', 'play store link', 'how to play guitar song']) assert.ok(!asksSong(q), q); });
const talk = (hz, secs = 1.5) => { let ph = 0; return Float32Array.from({ length: 16000 * secs }, (_, i) => { ph += hz * (1 + .08 * Math.sin(i / 1500)) / 16000; const p = ph % 1; return .3 * (Math.exp(-p * 9) - .11) * Math.sin(p * 30 + 1); }); };
test('several people are noticed by their voices, and one person again after a while', () => {
  for (const hz of [110, 160, 220]) assert.ok(Math.abs(V.height(talk(hz)) - hz) < hz * .06, `${hz}: ${V.height(talk(hz))}`); assert.equal(V.height(new Float32Array(16000)), 0);
  const c = V.crowd(); assert.equal(c.said(talk(120), 0), false); assert.equal(c.said(talk(130), 5e3), false); assert.equal(c.said(talk(215), 9e3), true); assert.equal(c.said(talk(122), 12e3), true); let v = true; for (let i = 0; i < 8; i++) v = c.said(talk(120), 2e4 + i * 1e4); assert.equal(v, false);
});
test('play is for originals, sing is for its own songs, games are neither', () => { for (const q of ['play srivalli', 'play a sad song', 'hey jaskai play naatu naatu', 'play some music']) assert.ok(asksPlay(q) && asksSong(q), q); for (const q of ['sing a song', 'oka paata paadu', 'play a game with me', 'play chess', 'play the role of an interviewer', 'play store link']) assert.ok(!asksPlay(q), q); });
test('every listed song is there, and the video player is never hidden or covered', () => { for (const s of JSON.parse(readFileSync('public/songs/list.json'))) { assert.ok(existsSync('public/songs/' + s.file), s.file); assert.ok(s.title && s.language && s.mood); } assert.match(readFileSync('public/app.css', 'utf8'), /\.pBox iframe\{[^}]*min-height:200px/); });
