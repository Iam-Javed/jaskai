import test from 'node:test';
import assert from 'node:assert/strict';
for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'MONGODB_URI', 'GEMINI_MODELS', 'VERCEL']) delete process.env[k];
Object.assign(process.env, { GEMINI_API_KEY: 'test', GROQ_API_KEY: 'test', APP_PASSCODE: 'x' });
const core = await import('../lib/core.mjs');
const req = b => new Request('http://x/', { method: 'POST', headers: { 'x-passcode': 'x' }, body: JSON.stringify(b) });
test('Gemini answers first, moves on at its limit, and never gets meeting data', async () => {
  const real = globalThis.fetch, used = []; let full = [];
  globalThis.fetch = async (u, o) => { const b = JSON.parse(o.body); used.push(b.model); return full.includes(b.model) ? new Response('{}', { status: b.model === 'gemini-3.8-flash' ? 503 : 429 }) : new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: '{"score":8} Hello.' }, finish_reason: 'stop' }] })}\n\n`); };
  const ask = async () => { used.length = 0; const t = await (await core.ask(req({ provider: 'gemini', web: true, messages: [{ role: 'user', content: 'What is a token?' }] }))).text(); assert.match(t, /Hello/); return t; };
  try {
    await ask(); assert.deepEqual(used, ['gemini-4-hydrogen']);
    used.length = 0; await core.coach(req({ provider: 'gemini', kind: 'meeting', data: { x: 1 } })); assert.deepEqual(used, ['openai/gpt-oss-120b']);
    full = ['gemini-4-hydrogen', 'gemini-3.8-flash']; await ask(); assert.deepEqual(used, [...full, 'gemini-3.5-flash-lite']);
    await ask(); assert.deepEqual(used, ['gemini-3.5-flash-lite'], 'used-up models rest');
    full.push('gemini-3.5-flash-lite'); assert.match(await ask(), /Groq is answering/); assert.equal(used.at(-1), 'openai/gpt-oss-120b');
    await ask(); assert.deepEqual(used, ['openai/gpt-oss-120b']);
  } finally { globalThis.fetch = real; }
});
