// AI on the person's own device: what is offered to whom, what fits, and what the sealed frame may reach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODELS, verdict, fit, size } from '../public/models.js';
const text = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), [light, better] = MODELS, pc = { wasm: true, gpu: true, buffer: 2e9, mem: 8, phone: false, free: 50e9 };
test('a model is offered only where it can work', () => {
  assert.equal(verdict(light, pc).tone, 'good'); assert.equal(verdict(better, pc).tone, 'good'); assert.equal(verdict(light, { ...pc, gpu: false }).tone, 'slow'); assert.equal(verdict(better, { ...pc, gpu: false }).ok, false);
  assert.equal(verdict(light, { ...pc, mem: 2 }).ok, false); assert.equal(verdict(better, { ...pc, mem: 4 }).ok, false); assert.match(verdict(light, { ...pc, free: 1e8 }).text, /storage/); assert.equal(verdict(light, { ...pc, wasm: false }).ok, false); assert.equal(verdict(better, { ...pc, phone: true, mem: null }).tone, 'slow');
  for (const m of MODELS) { assert.match(m.url, /^https:\/\/huggingface\.co\/[\w./-]+\/resolve\/[0-9a-f]{40}\/[\w.-]+\.gguf$/, 'an exact version'); assert.ok(m.size > 1e8 && m.ram && m.mem); }
});
test('a long chat is cut to what the model can read, and the question stays', () => {
  const chat = []; for (let i = 0; i < 40; i++) chat.push({ role: 'user', content: `Question ${i} ` + 'word '.repeat(60) }, { role: 'assistant', content: 'answer '.repeat(80) }); chat.push({ role: 'user', content: 'The last one?' });
  const got = fit(chat, 1200); assert.equal(got.at(-1).content, 'The last one?'); assert.equal(got[0].role, 'user'); assert.ok(got.reduce((n, m) => n + size(m.content), 0) <= 1200); assert.equal(got.length % 2, 1); const big = fit([{ role: 'user', content: 'తెలుగు '.repeat(3000) }], 900); assert.equal(big.length, 1); assert.ok(size(big[0].content) <= 920);
});
test('the frame of the model reaches the download site and nothing else, and the app itself cannot reach that site', () => {
  const h = JSON.parse(text('vercel.json')).headers, csp = s => h.find(x => x.source === s).headers.find(x => x.key === 'Content-Security-Policy').value, frame = csp('/local.html'), app = csp('/((?!run\\.html|local\\.html|trains\\.html).*)');
  assert.match(frame, /default-src 'none'/); assert.deepEqual(/connect-src ([^;]+)/.exec(frame)[1].split(' ').sort(), ['blob:', 'https://*.hf.co', 'https://*.huggingface.co', 'https://huggingface.co']); assert.match(frame, /frame-ancestors 'self'/); assert.doesNotMatch(app, /hugging|hf\.co/); assert.doesNotMatch(frame + app, /'unsafe-eval'/);
});
test('a paid AI key alone does nothing', async () => {
  for (const k of ['ALLOW_PAID_AI', 'MONGODB_URI', 'VERCEL', 'GROQ_API_KEY']) delete process.env[k]; Object.assign(process.env, { OPENAI_API_KEY: 'sk-x', ANTHROPIC_API_KEY: 'x', GEMINI_API_KEY: 'g', APP_PASSCODE: 'p' }); const C = await import('../lib/core.mjs?paid');
  const c = await (await C.config(new Request('https://a.test/api/config', { headers: { 'x-passcode': 'p' } }))).json(); assert.deepEqual(c.providers.map(p => p.id), ['gemini']);
});
