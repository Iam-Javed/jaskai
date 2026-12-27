// Deep thinking, code questions, the larger context window and meeting notes, with pretend AI services.
import test from 'node:test';
import assert from 'node:assert/strict';
for (const k of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'TAVILY_API_KEY', 'MONGODB_URI', 'VERCEL']) delete process.env[k];
Object.assign(process.env, { GROQ_API_KEY: 'k', GEMINI_API_KEY: 'g', APP_PASSCODE: 'p' });
const C = await import('../lib/core.mjs'); let ai = [], answer = () => 'Fine.', geminiDown = false;
globalThis.fetch = async (u, o) => { u = new URL(String(u)); const b = JSON.parse(o.body), who = u.host.includes('groq') ? 'groq' : 'gemini'; if (who === 'gemini' && geminiDown) return new Response('{}', { status: 429 }); ai.push({ who, model: b.model, effort: b.reasoning_effort, sys: b.messages[0].content, size: JSON.stringify(b.messages).length, n: b.messages.length }); return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: answer(who, b) }, finish_reason: 'stop' }] }) + '\n\n'); };
const post = (fn, body) => fn(new Request('http://x/api/a', { method: 'POST', headers: { 'x-passcode': 'p' }, body: JSON.stringify(body) })), ask = async (q, more = {}, before = []) => { ai = []; const r = await post(C.ask, { provider: 'gemini', messages: [...before, { role: 'user', content: q }], ...more }), t = await r.text(); return t.trim().split('\n').map(x => JSON.parse(x)).map(x => x.text || '').join(''); };
test('deep thinking: two solutions, then one checked answer, and drafts are never shown', async () => {
  answer = (who, b) => b.messages[0].content.includes('ONLY FOR YOURSELF') ? `${who} draft` : 'Final 🙂'; assert.equal(await ask('Prove that the square root of two is irrational', { deep: true }), 'Final 🙂');
  assert.deepEqual(ai.slice(0, 2).map(x => x.who).sort(), ['gemini', 'groq']); assert.equal(ai.find(x => x.who === 'gemini').effort, 'high'); assert.match(ai[2].sys, /gemini draft/); assert.match(ai[2].sys, /groq draft/); assert.equal(ai.length, 3);
  answer = (who, b) => b.messages[0].content.includes('ONLY FOR YOURSELF') ? 'draft' : 'Private'; await ask('and then?', { deep: true, private: true }); assert.ok(ai.every(x => x.who === 'groq'), 'a private chat stays off Gemini'); answer = () => 'Fine.';
});
test('code goes to the best model with more thinking, small talk does not', async () => { await ask('Write a python function that merges two sorted lists'); assert.match(ai[0].model, /gemini-4/); assert.match(ai[0].sys, /senior engineer/); await ask('What is DNS?'); assert.match(ai[0].model, /lite/); assert.doesNotMatch(ai[0].sys, /senior engineer/); });
test('a very long chat is read whole by Gemini, and cut to fit when Groq takes over', async () => {
  const before = []; for (let i = 0; i < 60; i++) before.push({ role: 'user', content: `Point ${i} ` + 'about our system '.repeat(100) }, { role: 'assistant', content: 'Noted. '.repeat(150) }); await ask('Sum it up', {}, before); assert.equal(ai[0].n, 122); assert.ok(ai[0].size > 150_000);
  geminiDown = true; assert.equal(await ask('Sum it up', {}, before), 'Fine.'); assert.equal(ai.at(-1).who, 'groq'); assert.ok(ai.at(-1).size < 24_000, String(ai.at(-1).size)); geminiDown = false;
});
test('meeting notes come from Groq only', async () => { ai = []; answer = () => '{"title":"Release call","summary":["x"],"decisions":[],"actions":[{"who":"Asha","what":"Fix the agent","when":"Monday"}],"questions":[],"risks":[]}'; const r = await post(C.coach, { kind: 'minutes', provider: 'gemini', data: { lines: 'Asha will fix the agent by Monday' } }); assert.equal((await r.json()).actions[0].who, 'Asha'); assert.ok(ai.every(x => x.who === 'groq')); });
test('feelings and standing instructions are part of every answer, and Groq still gets a size it can read', async () => { answer = () => 'Oh no 😔'; await ask('I failed my interview today and I feel useless'); assert.match(ai[0].sys, /answer the feeling first/); assert.match(ai[0].sys, /holds until they change it/); assert.match(ai[0].sys, /light roast/); await ask('I feel low', { private: true }, Array(40).fill(0).map((_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'a long message about work '.repeat(30) }))); assert.equal(ai[0].who, 'groq'); assert.ok(ai[0].size < 25_000, String(ai[0].size)); });
test('mimicry and songs get their rules only when they are asked for', async () => { answer = () => 'Ha!';
  for (const q of ['mimic me', 'roast me', 'do some mimicry', 'talk like me', 'how do I talk?', 'nalaaga maatladu', 'meri nakal karo', 'నాలాగ మాట్లాడు']) { await ask(q); assert.match(ai[0].sys, /ASK FOR MIMICRY/, q); assert.match(ai[0].sys, /never a stammer/); }
  await ask('more', {}, [{ role: 'user', content: 'mimic me' }, { role: 'assistant', content: 'Ha!' }]); assert.match(ai[0].sys, /ASK FOR MIMICRY/);
  await ask('sing a song'); assert.match(ai[0].sys, /ASK YOU TO SING OR PLAY/); await ask('What is DNS?'); assert.doesNotMatch(ai[0].sys, /MIMICRY|TO SING|fluent meme/);
  for (const q of ['my code broke prod on friday 😂', 'lol same', 'send a meme', 'hahaha bro']) { await ask(q); assert.match(ai[0].sys, /fluent meme/, q); assert.match(ai[0].sys, /```meme/); }
});
