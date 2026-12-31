// JaskAi's own engine: the real gateway runs here, with a stand-in for Ollama behind it.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { gateway, choose, ROLES } from '../engine/jask-engine.mjs';
import { parts } from '../public/paint.js';
const KEY = 'jeng_' + 'k'.repeat(43), wait = ms => new Promise(f => setTimeout(f, ms));
let up = true, hold = null, got = [], gone = 0;
const ollama = http.createServer(async (q, s) => {
  if (q.url === '/api/tags') { if (!up) return s.destroy(); return s.end(JSON.stringify({ models: ROLES.map(r => ({ name: `jask-${r}:latest` })) })); }
  let t = ''; for await (const c of q) t += c; const b = JSON.parse(t); got.push(b); s.on('close', () => { if (!s.writableEnded) gone++; }); if (hold) await hold;
  if (!b.stream) return s.end(JSON.stringify({ choices: [{ message: { content: '', tool_calls: [{ function: { name: 'finish', arguments: '{"answer":"done"}' } }] } }], usage: { prompt_tokens: 9 } }));
  for (const w of ['Hello', ' from', ' home']) s.write(`data: ${JSON.stringify({ choices: [{ delta: { content: w } }] })}\n\n`); s.end('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
});
ollama.listen(0, '127.0.0.1'); await once(ollama, 'listening'); process.env.OLLAMA_URL = 'http://127.0.0.1:' + ollama.address().port;
const roles = Object.fromEntries(ROLES.map(r => [r, { run: 'jask-' + r, from: 'qwen3.5:4b' }])), gw = gateway({ key: KEY, roles, waiting: 1, beat: 40, log() {} }); gw.listen(0, '127.0.0.1'); await once(gw, 'listening'); const at = 'http://127.0.0.1:' + gw.address().port;
const skip = !process.env.TEST_MONGODB_URI && 'set TEST_MONGODB_URI';
for (const k of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'TAVILY_API_KEY', 'TRANSCRIBE_BASE_URL', 'MONGODB_URI', 'VERCEL']) delete process.env[k];
Object.assign(process.env, { JASK_ENGINE_URL: at, JASK_ENGINE_KEY: KEY, GEMINI_API_KEY: 'g-secret', GROQ_API_KEY: 'k-secret', SUPER_ADMIN_EMAIL: 'owner@example.com', APP_PASSCODE: 'setup-1', ...(!skip && { MONGODB_URI: process.env.TEST_MONGODB_URI, MONGODB_DB: 'jaskai_engine_test' }) });
const A = await import('../lib/auth.mjs'), C = await import('../lib/core.mjs'), D = await import('../lib/db.mjs'), G = await import('../lib/engine.mjs'), real = globalThis.fetch;
test.after(() => { gw.close(); gw.closeAllConnections(); ollama.close(); ollama.closeAllConnections(); });
const call = (body, key = KEY, signal) => real(at + '/v1/chat/completions', { method: 'POST', signal, headers: { authorization: 'Bearer ' + key }, body: JSON.stringify(body) }), hi = { model: 'jask-core', stream: true, messages: [{ role: 'user', content: 'Hi' }] };

test('the gateway: only with the key, only known models, a line, and stopping', async () => {
  assert.throws(() => gateway({ key: 'short', roles })); for (const k of ['', 'x', KEY + 'x']) assert.equal((await call(hi, k)).status, 401); assert.equal((await real(at + '/health')).status, 401);
  assert.equal((await call({ ...hi, model: 'qwen3.5:122b' })).status, 404); assert.equal((await call({ model: 'jask-core' })).status, 400); assert.equal((await real(at + '/api/tags', { headers: { authorization: 'Bearer ' + KEY } })).status, 404, 'Ollama itself is never reachable');
  got = []; assert.match(await (await call({ ...hi, keep_alive: -1, options: { num_ctx: 1e6 }, max_tokens: 1e6 })).text(), /Hello.*from.*home/s); assert.deepEqual(Object.keys(got[0]).sort(), ['max_tokens', 'messages', 'model', 'reasoning_effort', 'stream']); assert.ok(got[0].max_tokens <= 4096); assert.equal(got[0].reasoning_effort, 'none');
  await (await call({ ...hi, model: 'jask-reason' })).text(); assert.equal(got.at(-1).reasoning_effort, 'high');
  let open; hold = new Promise(f => { open = f; }); const ac = new AbortController(), a = call(hi, KEY, ac.signal).then(r => r.text()).catch(() => 'stopped'); await wait(60); const b = call(hi).then(r => r.text()); await wait(60); assert.equal((await call(hi)).status, 429, 'the line is full');
  let h = await (await real(at + '/health', { headers: { authorization: 'Bearer ' + KEY } })).json(); assert.equal(h.active, 1); assert.equal(h.waiting, 1); gone = 0; ac.abort(); assert.equal(await a, 'stopped'); await wait(60); assert.equal(gone, 1, 'a stopped question stops the model'); hold = null; open(); const t = await b; assert.match(t, /"wait":1/); assert.match(t, /home/);
  h = await (await real(at + '/health', { headers: { authorization: 'Bearer ' + KEY } })).json(); assert.equal(h.ok, true); assert.equal(h.active, 0); assert.equal(h.stopped, 1); assert.equal(h.refused, 1); assert.ok(h.ram.total > 0); assert.equal(h.roles.core, 'qwen3.5:4b');
});
test('the model fits the computer', () => {
  assert.equal(choose(2), null); for (const [ram, vram, want] of [[7.8, 0, '2b'], [15.6, 0, '4b'], [15.6, 4, '4b'], [15.6, 8, '9b'], [31, 0, '9b'], [31, 24, '27b']]) assert.equal(choose(ram, vram).model, 'qwen3.5:' + want);
});
test('code colours never change the code', () => {
  for (const [lang, code] of [['python', 'def f(x):  # note "a"\n    return "<b>" + x\n'], ['js', 'const u = `http://a/${b}` // go\nlet n = 1.5e3; /* x'], ['yaml', "a: 'it' # c"], ['html', '<!-- x --><b class="y">1</b>'], ['bash', 'echo ${#a} "$b"']]) assert.equal(parts(code, lang).map(x => x[1]).join(''), code);
  assert.ok(parts('return 1 // x', 'js').some(x => x[0] === 'k')); assert.ok(!parts('# x', 'js').some(x => x[0] === 'c'));
});
test('the modes of the own engine', { skip }, async t => {
  let out = []; globalThis.fetch = async (u, o = {}) => { const s = String(u); if (s.startsWith(at) || s.startsWith(process.env.OLLAMA_URL)) return real(u, o); const h = new URL(s).host; if (/groq|googleapis|openrouter|mistral|gateway|pollinations|cloudflare/.test(h)) { out.push(h); if (o.signal?.aborted) throw new Error('aborted'); return new Response('data: {"choices":[{"delta":{"content":"Hello from outside"}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n'); } return real(u, o); };
  t.after(async () => { await (await D.db()).dropDatabase().catch(() => {}); await D.closeDb(); globalThis.fetch = real; });
  let n = 0; const send = async (fn, body, cookie = '', head = {}) => { const r = await fn(new Request('https://app.test/api/x', { method: 'POST', headers: { host: 'app.test', 'x-forwarded-proto': 'https', cookie, 'x-real-ip': '6.6.6.' + ++n, ...head }, body: body instanceof Uint8Array ? body : JSON.stringify(body) })), txt = await r.text(); return { status: r.status, txt, j: (() => { try { return JSON.parse(txt); } catch { return null; } })(), set: r.headers.getSetCookie() }; };
  const join = async (email, code) => (await send(A.auth, { do: 'signup', email, name: 'Some One', password: 'long enough pw', code })).set.find(x => x.startsWith('jaskai=')).split(';')[0], boss = await join('owner@example.com', 'setup-1'), asha = await join('asha@example.com');
  const ask = (q, more) => send(C.ask, { messages: [{ role: 'user', content: q }], ...more }, boss), text = r => r.txt.trim().split('\n').map(l => JSON.parse(l)).map(o => o.text || '').join('');
  assert.equal((await send(A.admin, { do: 'engine' }, asha)).status, 404, 'only the super admin'); let r = await send(A.admin, { do: 'engine' }, boss); assert.equal(r.j.mode, 'spare'); assert.equal(r.j.on, true); assert.equal(r.j.state.roles.vision, 'qwen3.5:4b'); assert.doesNotMatch(r.txt, /jeng_/);
  got = []; r = await ask('Explain how a bicycle stays up'); assert.match(text(r), /outside/); assert.equal(got.length, 0, 'spare: the free services answer as before');
  assert.equal((await send(A.admin, { do: 'engine', mode: 'first' }, boss)).status, 200); out = []; r = await ask('Explain how a bicycle stays up'); assert.match(text(r), /Hello from home/); assert.match(r.txt, /"by":"Jask Core"/); assert.ok(got.at(-1).messages[0].content.length < 6000, 'short instructions for a small model'); assert.match(got.at(-1).messages[0].content, /You are Jask Core/);
  assert.equal((await send(A.admin, { do: 'engine', mode: 'only' }, boss)).status, 200); await wait(150); out = []; got = [];
  assert.match(text(await ask('Explain how a bicycle stays up')), /home/); assert.match(text(await ask('Explain how a bicycle stays up', { provider: 'groq' })), /home/); assert.match(text(await ask('Why is the sky blue', { deep: true })), /home/); assert.equal(got.at(-1).model, 'jask-reason'); assert.match(text(await ask('Write a python function that adds two numbers')), /home/); assert.equal(got.at(-1).model, 'jask-code');
  assert.match(text(await ask('What is this', { photos: [{ type: 'image/png', data: 'A'.repeat(400) }] })), /home/); assert.equal(got.at(-1).model, 'jask-vision'); assert.match(got.at(-1).messages.at(-1).content[1].image_url.url, /^data:image\/png/); assert.match(text(await ask('My notes say hello', { private: true })), /home/);
  assert.match(text(await ask('Draw a peacock')), /Pictures are off/); assert.equal((await send(C.voice, { do: 'start' }, boss)).status, 501); assert.equal((await send(C.transcribe, new Uint8Array(9000), boss, { 'x-audio-ext': 'wav', 'x-use': 'ask' })).status, 503);
  await ask('Find out what a bicycle is', { agent: true }); assert.ok(got.some(b => b.tools?.length), 'the agent uses the own engine too'); await wait(100); assert.deepEqual(out, [], 'nothing went to another AI company');
  const cfg = async c => (await (await C.config(new Request('https://app.test/api/config', { headers: { host: 'app.test', cookie: c } }))).json()); let k = await cfg(boss); assert.equal(k.independent, true); assert.equal(k.live, false); assert.equal(k.transcribe, false); assert.equal(k.models[0].name, 'Jask Core');
  up = false; await G.engineHealth(true); r = await ask('Explain how a bicycle stays up'); assert.match(r.txt, /own engine is not running/); assert.deepEqual(out, [], 'no silent way out'); await send(A.admin, { do: 'engine', mode: 'spare' }, boss); r = await send(A.admin, { do: 'engine', mode: 'only' }, boss); assert.equal(r.status, 409); assert.match(r.j.error, /not ready/); r = await ask('Explain how a bicycle stays up'); assert.match(text(r), /outside/); k = await cfg(boss); assert.equal(k.independent, undefined); up = true;
});
