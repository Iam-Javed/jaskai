// Two services race for the first word.
import test from 'node:test';
import assert from 'node:assert/strict';
for (const k of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'TAVILY_API_KEY', 'MONGODB_URI', 'VERCEL']) delete process.env[k];
Object.assign(process.env, { GROQ_API_KEY: 'k', GEMINI_API_KEY: 'g', APP_PASSCODE: 'p' });
const C = await import('../lib/core.mjs'); let ai = [], slow = 0, stopped = 0;
globalThis.fetch = async (u, o) => { const who = String(u).includes('groq') ? 'groq' : 'gemini'; ai.push({ who }); if (who === 'gemini' && slow) await new Promise((f, no) => { const t = setTimeout(f, slow); o.signal?.addEventListener('abort', () => { clearTimeout(t); stopped++; no(new Error('aborted')); }); }); return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: who === 'groq' ? 'From Groq' : 'From Gemini' }, finish_reason: 'stop' }] }) + '\n\n'); };
const ask = async q => { ai = []; const r = await C.ask(new Request('http://x/api/a', { method: 'POST', headers: { 'x-passcode': 'p' }, body: JSON.stringify({ provider: 'gemini', messages: [{ role: 'user', content: q }] }) })); return (await r.text()).trim().split('\n').map(x => JSON.parse(x).text || '').join(''); };
test('a slow Gemini is overtaken by Groq, a quick one is not disturbed', async () => {
  slow = 3000; stopped = 0; const t = Date.now(); assert.equal(await ask('What is DNS?'), 'From Groq'); assert.ok(Date.now() - t < 1500, String(Date.now() - t)); assert.ok(stopped > 0, 'the slow one is stopped');
  slow = 1000; assert.equal(await ask('DNS అంటే ఏమిటి?'), 'From Gemini'); slow = 0; assert.equal(await ask('What is DNS?'), 'From Gemini'); assert.ok(ai.every(x => x.who === 'gemini'));
});
test('only English is raced', () => { for (const q of ['What is DNS?', 'my code worked on the first try today', 'Explain kubernetes to me']) assert.ok(C.inEnglish(q), q); for (const q of ['amma ki health baledu ra, chala bhayam ga undi', 'DNS అంటే ఏమిటి?', 'mujhe bahut dar lag raha hai yaar', 'Habari yako rafiki yangu', '你好吗', 'estoy muy triste hoy amigo']) assert.ok(!C.inEnglish(q), q); });
