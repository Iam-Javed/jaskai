import test from 'node:test';
import assert from 'node:assert/strict';
for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'MONGODB_URI', 'VERCEL', 'TAVILY_API_KEY']) delete process.env[k];
Object.assign(process.env, { GROQ_API_KEY: 'test', APP_PASSCODE: 'x' });
const core = await import('../lib/core.mjs'), { chatting } = await import('../lib/now.mjs');
test('small talk is answered, not searched', () => {
  for (const q of ['hello, how are you today?', 'I failed my interview today', 'I am feeling very low today', 'what are you doing now', "how's your day going"]) assert.equal(chatting(q), true, q);
  for (const q of ['what is the gold price today', 'who won yesterday match', 'I want to know the gold price today', 'My train 12345 is late, where is it now?', 'how is the weather today']) assert.equal(chatting(q), false, q);
});
test('only the name and profession of the maker are known, and nothing is looked up about him', async () => {
  const real = globalThis.fetch; let seen = [], system = '', reply = 'Javed Basha, a DevOps engineer.';
  globalThis.fetch = async (u, o) => { seen.push(new URL(String(u)).host); const m = JSON.parse(o.body).messages; system = m?.[0].content || system; return new Response('data: ' + JSON.stringify({ choices: [{ delta: { content: reply }, finish_reason: 'stop' }] }) + '\n\n'); };
  const ask = async q => { seen = []; return (await core.ask(new Request('http://x/', { method: 'POST', headers: { 'x-passcode': 'x' }, body: JSON.stringify({ messages: [{ role: 'user', content: q }] }) }))).text(); };
  try {
    for (const q of ['Who made you and where does he work now?', 'Latest news about Javed Basha', 'What is the email of your owner?', 'Tell me about the creator: https://javed-devops.vercel.app']) { await ask(q); assert.deepEqual(seen, ['api.groq.com'], q); }
    assert.doesNotMatch(system, /vercel\.app|gmail|Planys|Chennai|Mahindra/i); assert.match(system, /only two things you may say about him/); assert.match(system, /honestly that you are an AI/); assert.match(system, /caring elder brother or sister/); assert.match(system, /Never show anger, ego/);
    reply = 'I am an AI, not a person. I can’t give you his contact, only his name.'; assert.match(await ask('Are you human? And how do I contact your owner?'), /I am an AI, not a person/, 'the whole reply is kept');
    reply = 'LOOKUP: Javed Basha employer'; const t = await ask('Where does Javed Basha work?'); assert.deepEqual(seen, ['api.groq.com']); assert.match(t, /all I share about him/);
  } finally { globalThis.fetch = real; }
});
