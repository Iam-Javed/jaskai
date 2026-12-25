import test from 'node:test';
import assert from 'node:assert/strict';
for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'MONGODB_URI', 'GEMINI_MODELS', 'VERCEL']) delete process.env[k];
Object.assign(process.env, { GEMINI_API_KEY: 'test', GROQ_API_KEY: 'test', GEMINI_WAIT_SHORT: '1500', GEMINI_WAIT_FULL: '1500', APP_PASSCODE: 'x' });
const core = await import('../lib/core.mjs');
const req = b => new Request('http://x/', { method: 'POST', headers: { 'x-passcode': 'x' }, body: JSON.stringify(b) });
test('Gemini answers first, moves on at its limit, and never gets meeting data', async () => {
  const real = globalThis.fetch, used = []; let full = [], told = '';
  globalThis.fetch = async (u, o) => { const b = JSON.parse(o.body); used.push(b.model); told = b.messages[0].content; return full.includes(b.model) ? new Response('{}', { status: b.model === 'gemini-3.8-flash' ? 503 : 429 }) : new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: '{"score":8} Hello.' }, finish_reason: 'stop' }] })}\n\n`); };
  const ask = async (full = true) => { used.length = 0; const t = await (await core.ask(req({ provider: 'gemini', full, web: true, messages: [{ role: 'user', content: 'What is a token?' }] }))).text(); assert.match(t, /Hello/); return t; };
  try {
    await ask(false); assert.deepEqual(used, ['gemini-3.5-flash-lite'], 'short answers use the quickest model');
    await ask(); assert.deepEqual(used, ['gemini-4-hydrogen']);
    assert.match(told, /no AI model of its own[\s\S]*Google Gemini, or open models hosted by Groq/);
    used.length = 0; await core.coach(req({ provider: 'gemini', kind: 'meeting', data: { x: 1 } })); assert.deepEqual(used, ['openai/gpt-oss-120b']);
    full = ['gemini-4-hydrogen', 'gemini-3.8-flash']; await ask(); assert.deepEqual(used, [...full, 'gemini-3.5-flash-lite']);
    await ask(); assert.deepEqual(used, ['gemini-3.5-flash-lite'], 'used-up models rest');
    full.push('gemini-3.5-flash-lite'); assert.match(await ask(), /Groq is answering/); assert.equal(used.at(-1), 'openai/gpt-oss-120b');
    await ask(); assert.deepEqual(used, ['openai/gpt-oss-120b']);
  } finally { globalThis.fetch = real; }
});
test('a Gemini that hangs is replaced by Groq in time', async () => {
  const { spawnSync } = await import('node:child_process'); // a fresh process, so no model is resting yet
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `
    Object.assign(process.env, { GEMINI_API_KEY: 't', GROQ_API_KEY: 't', APP_PASSCODE: 'x', GEMINI_WAIT_SHORT: '900' });
    const core = await import('${new URL('../lib/core.mjs', import.meta.url)}'); const ok = 'data: ' + JSON.stringify({ choices: [{ delta: { content: 'From Groq.' }, finish_reason: 'stop' }] }) + '\\n\\n';
    globalThis.fetch = async (u, o) => String(u).includes('groq') ? new Response(ok) : new Response(new ReadableStream({ start(c) { o.signal.addEventListener('abort', () => c.error(new Error('aborted'))); } }));
    const t = Date.now(), r = await core.ask(new Request('http://x/', { method: 'POST', headers: { 'x-passcode': 'x' }, body: JSON.stringify({ provider: 'gemini', messages: [{ role: 'user', content: 'What is a pod?' }] }) }));
    const x = await r.text(); process.stdout.write('\\nRESULT ' + x.includes('From Groq.') + ' ' + (Date.now() - t < 2500)); process.exit();`], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.match(r.stdout, /RESULT true true/, r.stderr);
});
