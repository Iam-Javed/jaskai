// When the first free services are used up, the next ones answer. Private chats never go to them.
import test from 'node:test';
import assert from 'node:assert/strict';
for (const k of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'MONGODB_URI', 'VERCEL', 'MISTRAL_API_KEY']) delete process.env[k];
Object.assign(process.env, { GEMINI_API_KEY: 'g', GROQ_API_KEY: 'k', AI_GATEWAY_API_KEY: 'v', OPENROUTER_API_KEY: 'o', APP_PASSCODE: 'x' });
const C = await import('../lib/core.mjs');
test('spares take over, and not for private chats', async () => {
  const real = globalThis.fetch, hosts = []; globalThis.fetch = async (u, o) => { u = new URL(String(u)); hosts.push(u.host); if (/openrouter/.test(u.host)) return new Response('data: {"choices":[{"delta":{"content":"A full and clear answer for you."}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n'); return new Response('{}', { status: 429 }); };
  const ask = async more => { hosts.length = 0; const r = await C.ask(new Request('http://x/', { method: 'POST', headers: { 'x-passcode': 'x' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'What is a pod in Kubernetes?' }], ...more }) })); return r.text(); };
  try { const t = await ask(); assert.match(t, /A full and clear answer/); assert.match(t, /"by":"Jask Swift/); assert.ok(hosts.includes('ai-gateway.vercel.sh') && hosts.includes('openrouter.ai')); await ask({ private: true }); assert.ok(hosts.every(h => /groq/.test(h)), hosts.join()); } finally { globalThis.fetch = real; }
});
