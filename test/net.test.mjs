// Slow and broken networks.
import test from 'node:test';
import assert from 'node:assert/strict';
const N = await import('../public/net.js'), { unpack, readJson } = await import('../lib/http.mjs');
test('small speech sounds the same after unpacking, in a quarter of the size', () => {
  const x = Float32Array.from({ length: 16000 }, (_, i) => .3 * Math.sin(i * .08) * Math.sin(i * .0007) + .1 * Math.sin(i * .31)), p = N.pack(x); assert.ok(p.length < 8010); const w = new DataView(unpack(p)); assert.equal(w.byteLength, 44 + 32000); let s = 0, e = 0; for (let i = 0; i < x.length; i++) { const y = w.getInt16(44 + i * 2, true) / 32767; s += x[i] ** 2; e += (x[i] - y) ** 2; } assert.ok(10 * Math.log10(s / e) > 20, String(10 * Math.log10(s / e))); assert.throws(() => unpack(new Uint8Array(3)));
});
test('zipped questions arrive whole, and a zip bomb does not', async () => {
  const o = { a: 'hello '.repeat(2000) }, z = await N.squeeze(JSON.stringify(o)); assert.ok(z.body.byteLength < 500); const go = (body, headers) => readJson(new Request('http://x/', { method: 'POST', body, headers })); assert.deepEqual(await go(z.body, z.headers), o); assert.deepEqual(await go('{"b":1}', {}), { b: 1 });
  const bomb = await N.squeeze('"' + 'a'.repeat(5_000_000) + '"'); await assert.rejects(go(bomb.body, bomb.headers), /too long/); await assert.rejects(go('nonsense', { 'x-gz': '1' }));
});
test('sums, time and date work without a network, and nothing else is guessed', () => {
  for (const [q, a] of [['12*(3+4)', '84'], ['what is 15% of 2400?', '360'], ['calculate 100 divided by 8', '12.5'], ['2^10', '1,024'], ['7 x 6 = ?', '42'], ['1,00,000 + 5', '1,00,005']]) assert.equal(N.solve(q), `**${a}**`, q); assert.match(N.solve('what is the time'), /\*\*/); assert.match(N.solve("what is today's date"), /Today is/); for (const q of ['what is DNS', '10/0', 'time in London', 'call 9876543210', '2026-12-27', 'time complexity of quicksort']) assert.equal(N.solve(q), '', q);
});
test('finds an earlier answer to nearly the same question only', () => { const L = [{ q: 'What is a Kubernetes ingress?', a: 'x', st: 'ok' }, { q: 'Explain DNS records', a: 'y', st: 'ok' }]; assert.equal(N.remembered('explain kubernetes ingress', L).a, 'x'); assert.equal(N.remembered('kubernetes secrets rotation', L), null); });
test('waits for the network and tries again, but not for other errors', async () => {
  let n = 0, held = 0; const old = globalThis.fetch; globalThis.fetch = async () => new Response(''); const r = N.steady(async () => { if (n++ === 0) { N.mark(true); throw N.lostError(); } return 'ok'; }, { onHold: () => { held++; setTimeout(() => N.mark(false), 30); } }); assert.equal(await r, 'ok'); assert.equal(held, 1); await assert.rejects(N.steady(async () => { throw Error('limit'); }), /limit/); const ac = new AbortController(); N.mark(true); const p = N.back(ac.signal); ac.abort(Error('stop')); await assert.rejects(p, /stop/); N.mark(false); globalThis.fetch = old;
});
test('the server hears small speech as an ordinary recording', async () => {
  for (const k of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'MONGODB_URI', 'VERCEL']) delete process.env[k]; Object.assign(process.env, { GROQ_API_KEY: 'k', APP_PASSCODE: 'p' }); const C = await import('../lib/core.mjs'), old = globalThis.fetch; let got; globalThis.fetch = async (u, o) => { got = o.body.get('file'); return Response.json({ text: 'hello', segments: [{ text: 'hello', avg_logprob: -.1, no_speech_prob: 0 }] }); };
  try { const r = await C.transcribe(new Request('http://x/api/t', { method: 'POST', headers: { 'x-passcode': 'p', 'x-audio-ext': 'adpcm', 'x-use': 'ask' }, body: N.pack(new Float32Array(16000)) })); assert.equal((await r.json()).text, 'hello'); assert.equal(got.name, 'audio.wav'); assert.equal(got.size, 32044); } finally { globalThis.fetch = old; }
});
