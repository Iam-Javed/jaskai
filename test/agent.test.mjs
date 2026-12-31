// The agent loop, documents (RAG), the context window and the one-click login, with pretend AI and Atlassian services.
import test from 'node:test';
import assert from 'node:assert/strict';
const skip = !process.env.TEST_MONGODB_URI && 'set TEST_MONGODB_URI';
for (const k of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'TAVILY_API_KEY', 'MONGODB_URI', 'VERCEL']) delete process.env[k];
Object.assign(process.env, { GROQ_API_KEY: 'k', GEMINI_API_KEY: 'g', AGENT_RUNS: '4', SUPER_ADMIN_EMAIL: 'owner@example.com', APP_PASSCODE: 'setup-1', ATLASSIAN_CLIENT_ID: 'aid', ATLASSIAN_CLIENT_SECRET: 'as', BITBUCKET_CLIENT_ID: 'bid', BITBUCKET_CLIENT_SECRET: 'bs', ...(!skip && { MONGODB_URI: process.env.TEST_MONGODB_URI, MONGODB_DB: 'jaskai_agent_' + Date.now() }) });
const A = await import('../lib/auth.mjs'), C = await import('../lib/core.mjs'), D = await import('../lib/db.mjs'), X = await import('../lib/connect.mjs'), G = await import('../lib/agent.mjs'), K = await import('../lib/know.mjs'), M = await import('../lib/embed.mjs');
const J = (o, status = 200) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status }), real = globalThis.fetch;
let ai = [], script = [], refreshed = 0, short = false, jiraAuth = [], bbLogin = true;
const call = (name, args) => ({ id: 'c', type: 'function', function: { name, arguments: JSON.stringify(args) } });
globalThis.fetch = async (u, o = {}) => {
  u = new URL(String(u)); const auth = o.headers?.authorization;
  if (/groq|generativelanguage/.test(u.host)) { const b = JSON.parse(o.body); ai.push({ host: u.host, tools: (b.tools || []).map(t => t.function.name), all: JSON.stringify(b.messages), n: b.messages.length }); if (b.stream) return J('data: ' + JSON.stringify({ choices: [{ delta: { content: 'Fine.' }, finish_reason: 'stop' }] }) + '\n\n'); const s = script.shift() || 'Done.'; if (s === 429) return J({}, 429); return J({ choices: [{ message: typeof s === 'string' ? { content: s } : { content: null, tool_calls: [].concat(s) } }], usage: { prompt_tokens: 900 } }); }
  if (u.host === 'auth.atlassian.com') { const b = JSON.parse(o.body); if (b.grant_type === 'refresh_token') { refreshed++; assert.equal(b.refresh_token, 'r' + (refreshed - 1)); } return J({ access_token: 'jira-access-' + refreshed, refresh_token: 'r' + refreshed, expires_in: short ? 60 : 3600 }); }
  if (u.host === 'bitbucket.org') { assert.equal(auth, 'Basic ' + Buffer.from('bid:bs').toString('base64')); return bbLogin ? J({ access_token: 'bb-access', refresh_token: 'br', expires_in: 7200 }) : J({ error: 'access_denied' }, 400); }
  if (u.host === 'api.atlassian.com') { jiraAuth.push(auth); if (u.pathname.endsWith('accessible-resources')) return J([{ id: 'c1', url: 'https://corp.atlassian.net', scopes: ['read:jira-work'] }, { id: 'c2', url: 'https://home.atlassian.net', scopes: ['read:jira-work'] }]); return J({ issues: [{ key: 'PAD-1', fields: { summary: u.pathname.includes('/c2/') ? 'Home task' : 'Secret project work' } }], isLast: true }); }
  if (u.host === 'api.bitbucket.org') { assert.equal(auth, 'Bearer bb-access'); if (u.pathname.endsWith('/user/workspaces')) return J({ values: [{ workspace: { slug: 'tiny' } }, { workspace: { slug: 'corp' } }] }); return J({ size: u.pathname.endsWith('/corp') ? 9 : 1, values: [{ slug: 'web', name: 'Web' }] }); }
  if (/wikipedia/.test(u.host)) return J({ query: { pages: {} } });
  return real(u, o);
};
test('the calculator only calculates', () => {
  for (const [q, a] of [['45000*0.12/12', 450], ['(2+3)^2', 25], ['-2^2', -4], ['18% * 1200', 216], ['sqrt(81)+1', 10], ['0.1+0.2', 0.3], ['1,20,000/12', 10000]]) assert.equal(G.calc(q), a, q);
  for (const q of ['1/0', 'process.exit()', '2*(3', 'constructor(1)', '', 'a=1']) assert.throws(() => G.calc(q), undefined, q);
});
test('meaning is found without the same words', async () => {
  const S = ['Employees get 18 days of paid leave each year.', 'The build failed because the Jenkins agent was offline.', 'Use two cups of water for one cup of rice.'], v = await M.embed(S), best = async q => { const [e] = await M.embed([q]), s = v.map(x => M.near(e, x)); return s.indexOf(Math.max(...s)); };
  assert.equal(await best('how many holidays do I have'), 0); assert.equal(await best('why did the pipeline break'), 1); assert.equal(await best('recipe for boiling grains'), 2);
  const w = K.byWords('jenkins offline', S); assert.ok(w[1] > 0 && !w[0]);
});
test('files become text, and strange ones are refused', async () => {
  const p = K.pieces('One sentence here is fine. '.repeat(200)); assert.ok(p.length > 5 && p.every(x => x.length <= 340)); await assert.rejects(K.read('a.exe', new Uint8Array(9)), /PDF, Word/); await assert.rejects(K.read('a.pdf', new TextEncoder().encode('not a pdf')), /could not be read/); await assert.rejects(K.read('a.docx', new TextEncoder().encode('not a zip at all, really not one')), /could not be read/); assert.equal(await K.read('a.html', new TextEncoder().encode('<script>x()</script><p>Hello</p>')), 'Hello');
});
test('a long chat fits the window and still remembers what matters', () => {
  const m = [{ role: 'user', content: 'My server is called kaveri-07 and runs Postgres' }, { role: 'assistant', content: 'Noted, kaveri-07.' }]; for (let i = 0; i < 30; i++) m.push({ role: 'user', content: `Tell me about clouds number ${i} ` + 'x '.repeat(200) }, { role: 'assistant', content: 'Clouds are nice. '.repeat(40) }); m.push({ role: 'user', content: 'Which server runs Postgres?' });
  const r = C.remember(m, 3000); assert.ok(r.messages.reduce((n, x) => n + G.tokens(x.content), 0) < 3100); assert.equal(r.messages[0].role, 'user'); assert.match(r.note, /kaveri-07/); assert.deepEqual(C.remember(m.slice(0, 3), 3000), { messages: m.slice(0, 3), note: '' });
  assert.ok(G.notes(Array(8).fill({ name: 'web_search', args: {}, result: 'y'.repeat(9000) }), 9000).length < 14_000);
});
test('with accounts', { skip }, async t => {
  t.after(async () => { await (await D.db()).dropDatabase().catch(() => {}); await D.closeDb(); globalThis.fetch = real; });
  let n = 0; const head = (cookie, more) => ({ host: 'app.test', 'x-forwarded-proto': 'https', cookie, 'x-real-ip': '8.8.8.' + ++n, ...more }), send = async (fn, body, cookie = '') => { const r = await fn(new Request('https://app.test/api/x', { method: 'POST', headers: head(cookie), body: JSON.stringify(body) })), txt = await r.text(); let j; try { j = JSON.parse(txt); } catch {} return { status: r.status, j, txt, set: r.headers.getSetCookie() }; };
  const join = async (email, name, code) => (await send(A.auth, { do: 'signup', email, name, password: 'long enough pw', code })).set.find(x => x.startsWith('jaskai=')).split(';')[0], boss = await join('owner@example.com', 'Owner', 'setup-1'), asha = await join('asha@example.com', 'Asha');
  const ask = async (q, more = {}, c = boss) => { ai = []; const r = await send(C.ask, { provider: 'gemini', messages: [{ role: 'user', content: q }], ...more }, c); return { ...r, l: r.txt.trim().split('\n').map(x => { try { return JSON.parse(x); } catch { return {}; } }), text: '' }; }, answer = r => r.l.map(x => x.text || '').join('');
  const upload = async (name, body, c = boss) => { const r = await A.documents(new Request('https://app.test/api/connect', { method: 'PUT', headers: head(c, { 'x-name': encodeURIComponent(name) }), body })); return { status: r.status, j: await r.json() }; };
  await t.test('it plans, uses tools and finishes', async () => {
    script = [[call('make_plan', { steps: ['Work it out', 'Answer'] }), call('calculate', { expression: '45000*12' })], 'You earn **5,40,000** a year.']; const r = await ask('What is 45000 a month in a year?', { agent: true }); assert.equal(r.status, 200, r.txt); assert.match(answer(r), /5,40,000/);
    assert.ok(r.l.some(x => x.trace?.plan?.length === 2)); assert.deepEqual(r.l.filter(x => x.trace?.id).map(x => x.trace.state), ['run', 'ok']); assert.match(ai[1].all, /540000/); assert.ok(r.l.some(x => x.trace?.end?.steps === 1));
  });
  await t.test('it always stops', async () => { script = Array(30).fill(0).map((_, i) => call('calculate', { expression: `${i}+1` })); const r = await ask('Loop forever', { agent: true }); assert.ok(ai.length <= 7); assert.deepEqual(ai.at(-1).tools, []); assert.ok(answer(r)); script = []; });
  await t.test('locked without the privilege, and for guests', async () => { assert.equal((await ask('x', { agent: true }, asha)).status, 403); assert.equal((await ask('x', { agent: true }, '')).status, 403); assert.equal((await upload('a.txt', 'hello there everyone', asha)).status, 403); });
  let id; await t.test('a document is stored encrypted and found by meaning, never through Gemini', async () => {
    const r = await upload('Leave policy.txt', `Employees get 18 days of paid leave each year.\n\n${'The canteen opens at nine and closes at six. '.repeat(30)}\n\nThe bonus code word is mangosteen.`); assert.equal(r.status, 200); id = r.j.id; const p = await send(A.apps, { do: 'index', id }, boss); assert.equal(p.j.progress.done, p.j.progress.n);
    const raw = JSON.stringify([await (await D.col('docs')).find().toArray(), await (await D.col('chunks')).find().toArray()]); assert.doesNotMatch(raw, /mangosteen|Leave policy|canteen/);
    const a = await ask('How many holidays do employees get each year?'); assert.ok(a.l.some(x => x.docs?.[0] === 'Leave policy.txt')); assert.match(ai.at(-1).all, /18 days/); assert.ok(ai.every(x => /groq/.test(x.host))); await new Promise(f => setTimeout(f, 200)); assert.doesNotMatch(JSON.stringify((await (await D.col('logs')).find({ kind: 'ask' }).toArray()).map(D.readLog)), /holidays do employees/);
    await ask('What is DNS?'); assert.doesNotMatch(ai.at(-1).all, /canteen/); assert.ok(ai.some(x => /generative/.test(x.host)));
  });
  await t.test('after private data the agent leaves Gemini and the web', async () => {
    script = [call('search_documents', { query: 'paid leave' }), 'You have 18 days.']; await ask('Check my leave and tell me', { agent: true }); assert.match(ai[0].host, /generative/); assert.ok(ai[0].tools.includes('web_search')); assert.match(ai[1].host, /groq/); assert.ok(!ai[1].tools.some(x => /web_search|read_link|weather/.test(x))); assert.match(ai[1].all, /18 days/);
  });
  await t.test('people can download what is held about them, and only that', async () => { const r = await send(A.auth, { do: 'export' }, boss); assert.equal(r.status, 200, r.txt); assert.equal(r.j.account.email, 'owner@example.com'); assert.equal(r.j.documents[0].name, 'Leave policy.txt'); assert.ok(r.j.activity.some(x => /45000/.test(x.q || ''))); assert.doesNotMatch(r.txt, /"pass"|asha@/); assert.equal((await send(A.auth, { do: 'export' }, '')).status, 401); });
  await t.test('nobody else can see or remove it', async () => { const u = await (await D.col('users')).findOne({ email: 'asha@example.com' }); assert.equal((await send(A.admin, { do: 'save', id: u._id, perms: ['ask', 'agent', 'connect'], limits: null }, boss)).status, 200); await K.drop(u._id, id); assert.equal((await send(A.apps, { do: 'docs' }, boss)).j.docs.length, 1); const found = await send(A.apps, { do: 'passages', q: 'what do my documents say' }, boss); assert.equal(found.status, 200); assert.ok(found.j.text.length > 10 && found.j.docs.length === 1); assert.equal((await send(A.apps, { do: 'passages', q: 'what do my documents say' }, asha)).j.text, '', 'only the own documents'); await assert.rejects(K.index(u._id, id), /gone/); assert.equal((await K.find(u._id, 'leave')).text, ''); });
  const visit = async (path, cookie) => { const r = await A.atlassian(new Request('https://app.test/api/atlassian' + path, { headers: head(cookie) })); return { to: r.headers.get('location'), jar: r.headers.getSetCookie().find(x => x.startsWith('jaskai_a='))?.split(';')[0] }; };
  await t.test('one click connects Jira and then Bitbucket', async () => {
    assert.match((await visit('', '')).to, /connect=no$/); const a = await visit('', boss), u = new URL(a.to); assert.equal(u.host, 'auth.atlassian.com'); assert.match(u.searchParams.get('scope'), /^read:jira-work read:jira-user offline_access$/);
    assert.match((await visit('?code=x&state=forged', boss + '; ' + a.jar)).to, /connect=again$/); assert.match((await visit('?code=x&state=' + u.searchParams.get('state'), asha + '; ' + a.jar)).to, /connect=again$/, 'someone else’s login'); assert.deepEqual((await send(A.apps, { do: 'list' }, boss)).j.apps, []);
    const b = await visit('?code=x&state=' + u.searchParams.get('state'), boss + '; ' + a.jar), v = new URL(b.to); assert.equal(v.host, 'bitbucket.org'); const c = await visit('?code=y&state=' + v.searchParams.get('state'), boss + '; ' + b.jar); assert.match(c.to, /connect=atlassian$/);
    const l = (await send(A.apps, { do: 'list' }, boss)); assert.deepEqual(l.j.apps.map(x => x.label).sort(), ['corp', 'corp.atlassian.net']); assert.doesNotMatch(l.txt, /jira-access|bb-access|"r0"/); assert.doesNotMatch(JSON.stringify(await (await D.col('connections')).find().toArray()), /jira-access|bb-access/);
  });
  await t.test('a short key is renewed and the new one is saved', async () => {
    const u = await (await D.col('users')).findOne({ email: 'owner@example.com' }), s = (await X.open(u._id)).jira; assert.ok(!('uid' in JSON.parse(JSON.stringify({ ...s, uid: undefined })))); await X.put(u._id, 'jira', { ...s, until: 0 }, 'corp.atlassian.net', ['corp.atlassian.net', 'home.atlassian.net']);
    const have = await X.open(u._id); jiraAuth = []; const r = await X.run(u._id, have, [{ app: 'jira' }, { app: 'jira', jql: 'project = A ORDER BY updated DESC' }], 8000); assert.match(r.text, /Secret project work/); assert.equal(refreshed, 1, 'two reads, one renewal'); assert.ok(jiraAuth.every(x => x === 'Bearer jira-access-1')); assert.equal((await X.open(u._id)).jira.refresh, 'r1');
    await send(A.apps, { do: 'choose', app: 'jira', name: 'home.atlassian.net' }, boss); assert.match((await X.run(u._id, await X.open(u._id), [{ app: 'jira' }], 8000)).text, /Home task/); assert.equal((await send(A.apps, { do: 'choose', app: 'jira', name: 'evil.com' }, boss)).status, 400);
  });
  await t.test('Jira still connects when Bitbucket is refused', async () => { bbLogin = false; const a = await visit('', boss), b = await visit('?code=x&state=' + new URL(a.to).searchParams.get('state'), boss + '; ' + a.jar), c = await visit('?code=y&state=' + new URL(b.to).searchParams.get('state'), boss + '; ' + b.jar); assert.match(c.to, /connect=jira$/); });
  await t.test('WhatsApp: a number and people open the right chat', async () => {
    const w = b => send(A.apps, { do: 'whatsapp', ...b }, boss); assert.equal((await w({ phone: '12345' })).status, 400); assert.equal((await w({ phone: '098765 43210' })).status, 200); assert.equal((await w({ people: [{ name: 'Amma', phone: '91234 56789' }] })).status, 200); assert.equal((await w({ people: [{ name: 'X', phone: '1' }] })).status, 400);
    script = [call('prepare_whatsapp', { to: 'amma', text: 'I will reach by 8' }), 'Ready.']; const r = await ask('WhatsApp Amma that I will reach by 8', { agent: true }), b = r.l.find(x => x.buttons).buttons[0]; assert.match(b.url, /^https:\/\/wa\.me\/919123456789\?text=/);
    const u = await (await D.col('users')).findOne({ email: 'owner@example.com' }), have = await X.open(u._id); assert.match((await X.run(u._id, have, [{ app: 'whatsapp', to: 'me', text: 'hi' }], 900)).offers[0].button.url, /919876543210/); assert.match((await X.run(u._id, have, [{ app: 'whatsapp', to: 'Stranger', text: 'hi' }], 900)).offers[0].button.url, /wa\.me\/\?text/);
  });
  await t.test('a daily number of runs for everyone but the owner', async () => { const last = []; for (let i = 0; i < 5; i++) { script = ['Ok.']; const r = await ask('Do it', { agent: true }, asha); last.push(answer(r) || r.txt); } assert.match(last[3], /Ok/); assert.match(last[4], /used your 4 agent runs/); });
});
