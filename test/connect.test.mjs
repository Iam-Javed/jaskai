// Connected apps with pretend Jira, Bitbucket and Google. The parts with accounts need TEST_MONGODB_URI.
import test from 'node:test';
import assert from 'node:assert/strict';
const skip = !process.env.TEST_MONGODB_URI && 'set TEST_MONGODB_URI';
for (const k of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'TAVILY_API_KEY', 'MONGODB_URI', 'VERCEL']) delete process.env[k];
Object.assign(process.env, { GROQ_API_KEY: 'k', GEMINI_API_KEY: 'g', SUPER_ADMIN_EMAIL: 'owner@example.com', APP_PASSCODE: 'setup-1', GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 's', ...(!skip && { MONGODB_URI: process.env.TEST_MONGODB_URI, MONGODB_DB: 'jaskai_connect_' + Date.now() }) });
const A = await import('../lib/auth.mjs'), C = await import('../lib/core.mjs'), D = await import('../lib/db.mjs'), X = await import('../lib/connect.mjs');
const J = (o, status = 200) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status });
const TOKEN = 'ATATT-very-secret-token', cloud = '11111111-2222-3333-4444-555555555555'; let hosts = [], sent = [], plan = {}, reply = 'All good. 🙂', deny = false, nonce = '', scope = X.CAL_SCOPE;
const issue = { key: 'PAD-12', fields: { summary: 'Fix staging pipeline', status: { name: 'In Progress' }, priority: { name: 'High' }, assignee: { displayName: 'Asha' }, updated: '2026-12-20T10:00:00', description: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Agent is offline' }] }] }, comment: { comments: [{ created: '2026-12-21T10:00:00', author: { displayName: 'Ravi' }, body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Restarted it' }] }] } }] } } };
const real = globalThis.fetch;
globalThis.fetch = async (u, o = {}) => {
  u = new URL(String(u)); hosts.push(u.host); const auth = o.headers?.authorization || '', good = auth === 'Basic ' + Buffer.from('me@corp.com:' + TOKEN).toString('base64') && !deny;
  if (u.host === 'corp.atlassian.net') return J({ cloudId: cloud });
  if (u.host === 'api.atlassian.com') { if (!good) return J({}, 401); if (u.pathname.endsWith('/myself')) return J({ displayName: 'Me' }); if (u.pathname.endsWith('/search/jql')) { sent.push(JSON.parse(o.body).jql); return J({ issues: [issue], isLast: true }); } return u.pathname.endsWith('PAD-12') ? J(issue) : J({}, 404); }
  if (u.host === 'api.bitbucket.org') { if (!good) return J({}, 401); const p = u.pathname.replace('/2.0/repositories/corp', '');
    if (p === '') return J({ size: 2, values: [{ slug: 'padx-builder-api', name: 'PadX Builder API', mainbranch: { name: 'main' } }, { slug: 'web', name: 'Web' }] });
    if (p.endsWith('/pullrequests/7')) return J({ title: 'Add cache', state: 'OPEN', author: { display_name: 'Asha' }, source: { branch: { name: 'f/cache' } }, destination: { branch: { name: 'main' } }, participants: [] });
    if (p.endsWith('/7/diff')) return J('diff --git a/app.js b/app.js\n+const a = 1;\n+const password = "hunter2hunter2";\ndiff --git a/.env b/.env\n+DB=TOPSECRET\n'); if (p.endsWith('/7/comments')) return J({ values: [] });
    if (p.includes('/refs/branches/')) return J({ target: { hash: 'abc123' } }); if (p.endsWith('/src/abc123/')) return J({ values: [{ path: 'Jenkinsfile', type: 'commit_file', size: 50 }, { path: '.env', type: 'commit_file', size: 9 }, { path: 'src/db.js', type: 'commit_file', size: 9 }] }); if (p.endsWith('/Jenkinsfile')) return J('pipeline { agent any }'); return J({}, 404); }
  if (u.host === 'oauth2.googleapis.com') { const p = new URLSearchParams(o.body); if (p.get('grant_type') === 'refresh_token') return J({ access_token: 'at' }); return J({ refresh_token: 'rt-secret', scope: 'openid ' + scope, id_token: 'h.' + Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'gid', exp: Date.now() / 1000 + 60, sub: '1', nonce, email: 'me@gmail.com', email_verified: true })).toString('base64url') + '.s' }); }
  if (u.host === 'www.googleapis.com') { assert.equal(auth, 'Bearer at'); return J({ items: [{ summary: 'Sprint review', start: { dateTime: '2026-12-28T10:00:00+05:30' }, end: { dateTime: '2026-12-28T11:00:00+05:30' } }] }); }
  if (/groq|generativelanguage/.test(u.host)) { const b = JSON.parse(o.body), sys = b.messages[0].content; sent.push({ host: u.host, all: JSON.stringify(b.messages) }); const t = sys.startsWith('You decide what to read') ? JSON.stringify(plan) : reply; return J('data: ' + JSON.stringify({ choices: [{ delta: { content: t }, finish_reason: 'stop' }] }) + '\n\n'); }
  return real(u, o);
};
test('questions are matched to the right app, and ordinary ones are left alone', () => {
  const on = q => Object.entries(X.about(q)).filter(x => x[1]).map(x => x[0]).join();
  for (const [q, w] of [['what are my open tickets', 'jira'], ['status of PAD-12', 'jira'], ['any open pull requests in our api repo?', 'bitbucket'], ['what is on my calendar tomorrow', 'calendar'], ['am I free on Monday', 'calendar'], ['send amma a whatsapp message that I will be late', 'whatsapp'], ['what is DNS', ''], ['explain UTF-8 and SHA-256', ''], ['I passed AZ-900', ''], ['how do pods work', '']]) assert.equal(on(q), w, q);
  const have = { jira: {}, bitbucket: { ws: 'corp' } };
  assert.deepEqual(X.direct('review https://bitbucket.org/corp/web/pull-requests/7/diff', have), [{ app: 'bitbucket', repo: 'web', do: 'pr', id: 7 }]); assert.deepEqual(X.direct('see https://bitbucket.org/other/web/pull-requests/7', have), []); assert.equal(X.direct('status of PAD-12?', have)[0].key, 'PAD-12');
});
test('WhatsApp and calendar only prepare: the person presses send or save', async () => {
  const r = await X.run('u', {}, X.readPlan('{"actions":[{"app":"whatsapp","phone":"98765 43210","to":"Amma","text":"I will reach by 8 & call you"},{"app":"event","title":"Demo","start":"2026-12-28T15:00"},{"app":"jira","key":"X-1"}]}', {}), 8000);
  assert.equal(r.offers.length, 2); assert.equal(r.offers[0].button.url, 'https://wa.me/919876543210?text=I%20will%20reach%20by%208%20%26%20call%20you'); const u = new URL(r.offers[1].button.url); assert.equal(u.host, 'calendar.google.com'); assert.equal(u.searchParams.get('dates'), '20261228T150000/20261228T160000'); assert.equal(r.text, '');
});
test('connectors with accounts', { skip }, async t => {
  t.after(async () => { await (await D.db()).dropDatabase().catch(() => {}); await D.closeDb(); globalThis.fetch = real; });
  let n = 0; const call = async (fn, body, cookie = '') => { const r = await fn(new Request('http://app.test/api/x', { method: 'POST', headers: { host: 'app.test', cookie, 'x-real-ip': '9.9.9.' + ++n }, body: JSON.stringify(body) })), txt = await r.text(); let j; try { j = JSON.parse(txt); } catch {} return { status: r.status, j, txt, set: r.headers.getSetCookie() }; };
  const join = async (email, name, code) => (await call(A.auth, { do: 'signup', email, name, password: 'long enough pw', code })).set.find(x => x.startsWith('jaskai=')).split(';')[0];
  const boss = await join('owner@example.com', 'Owner', 'setup-1'), asha = await join('asha@example.com', 'Asha'), con = (b, c = boss) => call(A.apps, b, c), ask = async (q, c = boss, more = {}) => { hosts = []; sent = []; const r = await call(C.ask, { provider: 'gemini', messages: [{ role: 'user', content: q }], ...more }, c); return { ...r, lines: r.txt.trim().split('\n').map(x => { try { return JSON.parse(x); } catch { return {}; } }) }; };
  const jiraKey = { do: 'link', app: 'jira', site: 'https://corp.atlassian.net/jira', email: 'me@corp.com', token: TOKEN };
  await t.test('a new account needs the privilege, a guest an account', async () => { assert.equal((await con({ do: 'list' }, asha)).status, 403); assert.equal((await con({ do: 'list' }, '')).status, 401); assert.equal((await con({ do: 'list' })).status, 200); });
  await t.test('only real sites are called, and a wrong key is not saved', async () => {
    for (const site of ['evil.com', 'corp.atlassian.net.evil.com', 'localhost', '169.254.169.254', 'a@corp.atlassian.net:80']) { hosts = []; assert.equal((await con({ ...jiraKey, site })).status, 400, site); assert.deepEqual(hosts, []); }
    assert.equal((await con({ ...jiraKey, token: 'wrong' })).status, 400); assert.deepEqual((await con({ do: 'list' })).j.apps, []);
  });
  await t.test('a good key is saved encrypted and never comes back', async () => {
    const r = await con(jiraKey); assert.equal(r.status, 200, r.txt); assert.doesNotMatch(r.txt, /ATATT/); assert.match(r.j.apps[0].label, /Me · corp/); assert.equal((await con({ do: 'link', app: 'bitbucket', site: 'https://bitbucket.org/corp/web', email: 'me@corp.com', token: TOKEN })).status, 200);
    const raw = JSON.stringify(await (await D.col('connections')).find().toArray()); assert.doesNotMatch(raw, /ATATT|me@corp/);
    const c = await D.col('connections'), mine = await c.findOne({ kind: 'jira' }); await c.insertOne({ ...mine, _id: 'thief:jira', uid: 'thief' }); assert.deepEqual(await X.open('thief'), {}, 'a copied row does not open for someone else');
  });
  await t.test('Jira answers skip Gemini and are not written to the log', async () => {
    const r = await ask('what is the status of PAD-12?'); assert.ok(hosts.includes('api.atlassian.com')); assert.ok(!hosts.some(h => /generativelanguage|tavily/.test(h)), hosts.join()); assert.match(sent.at(-1).all, /Agent is offline/); assert.match(sent.at(-1).all, /Restarted it/); assert.ok(r.lines.some(l => l.private)); assert.match(r.txt, /corp\.atlassian\.net\/browse\/PAD-12/);
    await new Promise(f => setTimeout(f, 200)); const l = JSON.stringify((await (await D.col('logs')).find({ kind: 'ask' }).toArray()).map(D.readLog)); assert.doesNotMatch(l, /PAD-12|All good/); assert.match(l, /not saved/);
    await ask('and who is it assigned to?', boss, { private: true }); assert.ok(!hosts.some(h => /generativelanguage/.test(h)), 'the rest of that chat stays private too');
    await ask('What is DNS?'); assert.ok(hosts.some(h => /generativelanguage/.test(h)), 'ordinary questions are as before');
  });
  await t.test('a search is planned, and a pull request is read without its secrets', async () => {
    plan = { actions: [{ app: 'jira', jql: 'assignee = currentUser() ORDER BY updated DESC' }] }; await ask('show my open tickets'); assert.ok(sent.includes(plan.actions[0].jql));
    await ask('review https://bitbucket.org/corp/web/pull-requests/7'); const s = sent.at(-1).all; assert.match(s, /const a = 1/); assert.doesNotMatch(s, /TOPSECRET|hunter2/);
    plan = { actions: [{ app: 'bitbucket', do: 'code', repo: 'padx builder', words: 'jenkinsfile' }] }; await ask('check the Jenkinsfile in our padx builder repo'); assert.match(sent.at(-1).all, /agent any/);
  });
  await t.test('another person never sees these apps', async () => {
    const id = (await call(A.admin, { do: 'users' }, boss)).j.users.find(u => u.email === 'asha@example.com').id; assert.equal((await call(A.admin, { do: 'save', id, perms: ['ask', 'connect'] }, boss)).status, 200);
    const r = await ask('what is the status of PAD-12 in jira?', asha); assert.ok(!hosts.includes('api.atlassian.com')); assert.match(sent.at(-1).all, /Jira is not connected/); assert.equal(r.status, 200);
  });
  await t.test('Google Calendar is added with its own consent, read-only', async () => {
    const go = async (path, c) => { const r = await A.google(new Request('http://app.test/api/google' + path, { headers: { host: 'app.test', cookie: c } })); return { to: r.headers.get('location'), set: r.headers.getSetCookie() }; };
    assert.match((await go('?add=calendar', '')).to, /connect=no/);
    const add = async (c2 = boss) => { const s = await go('?add=calendar', boss), u = new URL(s.to); nonce = u.searchParams.get('nonce'); assert.equal(u.searchParams.get('scope'), 'openid email ' + X.CAL_SCOPE); assert.equal(u.searchParams.get('access_type'), 'offline'); return go('?code=x&state=' + u.searchParams.get('state'), c2 + '; ' + s.set[0].split(';')[0]); };
    assert.match((await add(asha)).to, /connect=no/, 'it cannot land in another account'); scope = 'email'; assert.match((await add()).to, /connect=scope/); scope = X.CAL_SCOPE; const r = await add(); assert.match(r.to, /connect=calendar/); assert.ok(!r.set.some(x => /^jaskai=/.test(x)));
    plan = { actions: [{ app: 'calendar', from: '2026-12-28', to: '2026-12-28' }] }; await ask('what is on my calendar on Monday?'); assert.match(sent.at(-1).all, /Sprint review/);
  });
  await t.test('WhatsApp gives a button, and an exported chat stays off Gemini', async () => {
    plan = { actions: [{ app: 'whatsapp', to: 'Amma', text: 'I will reach by 8' }] }; const r = await ask('whatsapp amma that I will reach by 8'); assert.equal(r.lines.find(l => l.buttons).buttons[0].url, 'https://wa.me/?text=I%20will%20reach%20by%208'); assert.match(r.txt, /press send/);
    await ask('what is it about?', boss, { chat: '26/12/26, 6:49 pm - Amma: buy milk' }); assert.match(sent.at(-1).all, /buy milk/); assert.ok(!hosts.some(h => /generativelanguage/.test(h)));
  });
  await t.test('an ended key is noticed, and removing works', async () => {
    deny = true; await ask('status of PAD-12'); assert.match(sent.at(-1).all, /connect it again/); assert.equal((await con({ do: 'list' })).j.apps.find(a => a.kind === 'jira').broken, true); deny = false;
    for (const app of ['jira', 'bitbucket', 'calendar']) assert.equal((await con({ do: 'drop', app })).status, 200); assert.deepEqual((await con({ do: 'list' })).j.apps, []);
  });
});
