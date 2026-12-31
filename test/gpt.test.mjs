import test from 'node:test';
import assert from 'node:assert/strict';
for (const k of ['ANTHROPIC_API_KEY', 'MONGODB_URI', 'OPENAI_MODEL', 'VERCEL', 'TRANSCRIBE_API_KEY']) delete process.env[k];
Object.assign(process.env, { ALLOW_PAID_AI: 'yes', OPENAI_API_KEY: 'test', GROQ_API_KEY: 'test', APP_PASSCODE: 'x' });
const core = await import('../lib/core.mjs'), { can } = await import('../lib/auth.mjs');
const req = b => new Request('http://x/', { method: 'POST', headers: { 'x-passcode': 'x' }, body: JSON.stringify(b) });
test('GPT Instant answers with the current model, hearing stays free', async () => {
  const real = globalThis.fetch, sent = [];
  globalThis.fetch = async (u, o) => { sent.push([String(u), o.body]); return String(u).includes('/audio/') ? new Response('{"text":"hi there"}') : new Response('data: {"type":"response.output_text.delta","delta":"**Yes.** Done."}\n\ndata: {"type":"response.completed","response":{"output":[]}}\n\n'); };
  try {
    const c = await (await core.config(new Request('http://x/', { headers: { 'x-passcode': 'x' } }))).json(); assert.deepEqual(c.providers.map(p => p.label), ['Jask Max 4', 'Jask Swift 4']); assert.doesNotMatch(JSON.stringify(c.models), /gpt|groq/i);
    assert.match(await (await core.ask(req({ provider: 'openai', messages: [{ role: 'user', content: 'What is a token?' }] }))).text(), /Yes/);
    const b = JSON.parse(sent[0][1]); assert.match(sent[0][0], /api\.openai\.com\/v1\/responses/); assert.equal(b.model, 'chat-latest'); assert.equal(b.store, false);
    await core.transcribe(new Request('http://x/', { method: 'POST', headers: { 'x-passcode': 'x', 'x-use': 'ask' }, body: 'x' })); assert.match(sent.at(-1)[0], /groq/);
  } finally { globalThis.fetch = real; }
});
test('GPT needs its own privilege, admins too', () => {
  for (const [u, want] of [[{ role: 'super' }, true], [{ role: 'admin', perms: [] }, false], [{ role: 'admin', perms: ['gpt'] }, true], [{ role: 'user', perms: ['ask'] }, false], [{ role: 'user', perms: ['gpt'] }, true]]) assert.equal(can(u, 'gpt'), want);
  assert.equal(can({ role: 'admin', perms: [] }, 'web'), true);
});
