import test from 'node:test';
import assert from 'node:assert/strict';
for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'MONGODB_URI', 'VERCEL', 'TRANSCRIBE_API_KEY']) delete process.env[k];
Object.assign(process.env, { GROQ_API_KEY: 'test', APP_PASSCODE: 'x' });
const core = await import('../lib/core.mjs');
test('Ask hears any subject, and tries again without a language when unclear', async () => {
  const real = globalThis.fetch; let sent = [], replies = [];
  globalThis.fetch = async (u, o) => { sent.push({ prompt: o.body.get('prompt'), lang: o.body.get('language') }); const [text, p] = replies.shift(); return new Response(JSON.stringify({ language: 'x', segments: [{ text, avg_logprob: p, no_speech_prob: 0 }] })); };
  const hear = async (use, h = {}, ...r) => { sent = []; replies = r; return (await core.transcribe(new Request('http://x/', { method: 'POST', headers: { 'x-passcode': 'x', 'x-use': use, 'x-lang': 'en', ...h }, body: new Uint8Array(64000) }))).json(); };
  try {
    assert.deepEqual(await hear('ask', {}, ['how to cook rice', -.2]), { text: 'how to cook rice', sure: true }); assert.deepEqual(sent, [{ prompt: null, lang: 'en' }]);
    await hear('ask', { 'x-terms': 'Planys' }, ['x y', -.2]); assert.equal(sent[0].prompt, 'Terms: Planys.');
    assert.deepEqual(await hear('ask', {}, ['wrong words', -.9], ['correct words', -.3]), { text: 'correct words', sure: true }); assert.deepEqual(sent.map(x => x.lang), ['en', null]);
    assert.deepEqual(await hear('ask', {}, ['maybe this', -.9], ['or that', -.95]), { text: 'maybe this', sure: false });
    await hear('meeting', {}, ['status update', -.9]); assert.equal(sent.length, 1); assert.match(sent[0].prompt, /Kubernetes/);
  } finally { globalThis.fetch = real; }
});
