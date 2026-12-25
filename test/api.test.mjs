import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
// A stand-in for the Claude API, so tests cost nothing.
let reply = '**Yes.** Done.', status = 200;
const srv = http.createServer((q, r) => { q.resume(); r.writeHead(status); if (status !== 200) return r.end('{}');
  for (const e of [{ type: 'content_block_delta', delta: { type: 'text_delta', text: reply } }, { type: 'message_stop' }]) r.write(`data: ${JSON.stringify(e)}\n\n`); r.end(); });
await new Promise(f => srv.listen(0, f)); test.after(() => srv.close());
Object.assign(process.env, { ANTHROPIC_API_KEY: 'test', ANTHROPIC_BASE_URL: `http://127.0.0.1:${srv.address().port}`, APP_PASSCODE: 'open sesame' }); delete process.env.OPENAI_API_KEY;
const core = await import('../lib/core.mjs');
const req = (b, code = 'open sesame') => new Request('http://x/', { method: 'POST', headers: { 'x-passcode': encodeURIComponent(code) }, body: JSON.stringify(b) });
const q = { messages: [{ role: 'user', content: 'hi?' }] };
test('rejects a missing or wrong passcode', async () => { for (const c of ['', 'nope']) assert.equal((await core.ask(req(q, c))).status, 401); });
test('streams an answer and marks it complete', async () => { const l = (await (await core.ask(req(q))).text()).trim().split('\n').map(JSON.parse); assert.equal(l[0].text, reply); assert.deepEqual(l.at(-1), { done: true }); });
test('reports a rejected API key', async () => { status = 401; const r = await core.ask(req(q)); status = 200; assert.equal(r.status, 502); assert.match((await r.json()).error, /key was rejected/); });
test('extracts questions', async () => { reply = 'Here: ["A?","B?"]'; assert.deepEqual(await (await core.extract(req({ text: 'a b' }))).json(), { questions: ['A?', 'B?'] }); });
test('coach returns the JSON object and rejects unknown kinds', async () => { reply = '```json\n{"score":8}\n```'; assert.deepEqual(await (await core.coach(req({ kind: 'score', data: { reply: 'x' } }))).json(), { score: 8 }); for (const kind of ['nope', 'constructor']) assert.equal((await core.coach(req({ kind, data: {} }))).status, 400); });
test('refuses to run open on Vercel without a passcode', async () => { delete process.env.APP_PASSCODE; process.env.VERCEL = '1'; assert.equal((await core.ask(req(q))).status, 503); });
