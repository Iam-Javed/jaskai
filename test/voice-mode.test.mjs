// Voice mode on the server: the pass for Google's Live API, the tools, and hearing with a fallback.
import test from 'node:test';
import assert from 'node:assert/strict';
const skip = !process.env.TEST_MONGODB_URI && 'set TEST_MONGODB_URI';
for (const k of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'TAVILY_API_KEY', 'MONGODB_URI', 'VERCEL']) delete process.env[k];
Object.assign(process.env, { GROQ_API_KEY: 'k', GEMINI_API_KEY: 'very-secret-key', SUPER_ADMIN_EMAIL: 'owner@example.com', APP_PASSCODE: 'setup-1', ...(!skip && { MONGODB_URI: process.env.TEST_MONGODB_URI, MONGODB_DB: 'jaskai_voice_' + Date.now() }) });
const A = await import('../lib/auth.mjs'), C = await import('../lib/core.mjs'), D = await import('../lib/db.mjs'), real = globalThis.fetch; let made = [], heard = [], down = false, says = 'నాకు Jenkins pipeline fail అయింది';
globalThis.fetch = async (u, o = {}) => { u = new URL(String(u)); const J = (x, s = 200) => new Response(JSON.stringify(x), { status: s });
  if (u.pathname.endsWith('/auth_tokens')) { if (down) return J({}, 429); assert.equal(o.headers['x-goog-api-key'], 'very-secret-key'); made.push(JSON.parse(o.body)); return J({ name: 'auth_tokens/abc123' }); }
  if (u.host.startsWith('generativelanguage')) { heard.push('gemini'); if (down) return J({}, 429); const b = JSON.parse(o.body); assert.equal(b.messages[1].content[0].input_audio.format, 'wav'); return J({ choices: [{ message: { content: says } }] }); }
  if (u.host.includes('groq')) { heard.push('groq'); return J({ text: 'from whisper', language: 'english', segments: [{ text: 'from whisper', avg_logprob: -.2, no_speech_prob: 0 }] }); }
  if (u.host.includes('wikipedia')) return J({ query: { pages: { 1: { title: 'X', extract: 'Some fact.', index: 1, fullurl: 'https://en.wikipedia.org/wiki/X' } } } }); return real(u, o); };
test('voice mode', { skip }, async t => {
  t.after(async () => { await (await D.db()).dropDatabase().catch(() => {}); await D.closeDb(); globalThis.fetch = real; }); let n = 0;
  const go = async (fn, body, cookie = '', more = {}) => { const r = await fn(new Request('https://app.test/api/x', { method: 'POST', headers: { host: 'app.test', cookie, 'x-real-ip': '7.7.7.' + ++n, ...more }, body: body instanceof Uint8Array ? body : JSON.stringify(body) })), txt = await r.text(); let j; try { j = JSON.parse(txt); } catch {} return { status: r.status, j, txt, set: r.headers.getSetCookie() }; };
  const boss = (await go(A.auth, { do: 'signup', email: 'owner@example.com', name: 'Owner Name', password: 'long enough pw', code: 'setup-1' })).set.find(x => x.startsWith('jaskai=')).split(';')[0], asha = (await go(A.auth, { do: 'signup', email: 'asha@example.com', name: 'Asha', password: 'long enough pw' })).set.find(x => x.startsWith('jaskai=')).split(';')[0];
  await t.test('the pass is short, single use, locked, and holds no key', async () => {
    const r = await go(C.voice, { do: 'start', messages: [{ role: 'user', content: 'My dog is Rex' }] }, boss); assert.equal(r.status, 200, r.txt); assert.doesNotMatch(r.txt, /very-secret/); assert.match(r.j.url, /^wss:\/\/generativelanguage\.googleapis\.com\/ws\/.+BidiGenerateContentConstrained\?access_token=auth_tokens%2Fabc123$/);
    const b = made.at(-1), s = b.bidiGenerateContentSetup; assert.equal(b.uses, 1); assert.ok(!('fieldMask' in b), 'without a mask everything is locked'); assert.ok(Date.parse(b.expireTime) - Date.now() < 21 * 60_000); assert.match(s.systemInstruction.parts[0].text, /Rex/); assert.match(s.systemInstruction.parts[0].text, /Telugu/); assert.deepEqual(s.generationConfig.responseModalities, ['AUDIO']); assert.ok(!('enableAffectiveDialog' in s.generationConfig), 'the model refuses it'); assert.ok(s.tools[0].functionDeclarations.some(f => f.name === 'private_question'));
  });
  await t.test('locked without Ask, counted for guests', async () => { assert.equal((await go(C.voice, { do: 'start' }, asha)).status, 403); const g = (await C.config(new Request('https://app.test/api/config', { headers: { host: 'app.test' } }))).headers.getSetCookie()[0].split(';')[0]; for (const w of [200, 200, 403]) assert.equal((await go(C.voice, { do: 'start' }, g)).status, w); const s = made.at(-1); assert.ok(Date.parse(s.expireTime) - Date.now() < 160_000); assert.ok(!s.bidiGenerateContentSetup.tools[0].functionDeclarations.some(f => f.name === 'private_question')); });
  await t.test('a failed start costs nothing', async () => { down = true; const r = await go(C.voice, { do: 'start' }, boss); assert.equal(r.status, 501); down = false; });
  await t.test('tools answer, and never about the maker', async () => { assert.match((await go(C.voice, { do: 'tool', name: 'look_up', args: { query: 'some fact' } }, boss)).j.text, /fact/); assert.match((await go(C.voice, { do: 'tool', name: 'look_up', args: { query: 'Javed Basha phone' } }, boss)).j.text, /Not allowed/); assert.equal((await go(C.voice, { do: 'tool', name: 'rm' }, boss)).status, 400); });
  await t.test('questions are heard by Gemini, everything private by Whisper', async () => {
    const a = new Uint8Array(20_000), hear = async more => { heard = []; const r = await go(C.transcribe, a, boss, { 'x-audio-ext': 'wav', 'x-use': 'ask', 'x-lang': 'en', ...more }); return r.j.text; };
    assert.equal(await hear({}), says); assert.deepEqual(heard, ['gemini']); for (const more of [{ 'x-private': '1' }, { 'x-use': 'meeting' }, { 'x-use': 'practice' }, { 'x-use': 'upload' }]) { assert.equal(await hear(more), 'from whisper'); assert.ok(!heard.includes('gemini')); }
    says = 'NO_SPEECH'; assert.equal(await hear({}), ''); down = true; assert.equal(await hear({}), 'from whisper'); down = false;
  });
});
