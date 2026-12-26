// Needs a throwaway MongoDB: TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
const skip = !process.env.TEST_MONGODB_URI && 'set TEST_MONGODB_URI';
const boss = 'owner@example.com', CODE = 'setup-code-123';
let hits = 0, who; // what the pretend Google says
const srv = http.createServer(async (q, r) => {
  let b = ''; for await (const c of q) b += c;
  if (q.url === '/token') { const p = new URLSearchParams(b); assert.ok(p.get('code_verifier')); return r.end(JSON.stringify({ id_token: 'h.' + Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'gid', exp: Date.now() / 1000 + 60, ...who })).toString('base64url') + '.s' })); }
  if (q.url.includes('transcriptions')) return hits++, r.end(JSON.stringify({ text: 'hello there friend' }));
  hits++; const t = b.includes('You prepare picture requests') ? (b.includes('forbidden') ? '{"kind":"no","why":"Not that one."}' : '{"kind":"picture","prompt":"a cat","alt":"A cat"}') : b.includes('JSON object') ? '{"score":8,"points":[]}' : b.includes('JSON array') ? '["A?"]' : 'Answer text';
  r.end(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n`);
});
if (!skip) {
  await new Promise(f => srv.listen(0, f)); const at = `http://127.0.0.1:${srv.address().port}`;
  for (const k of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY']) delete process.env[k];
  Object.assign(process.env, { MONGODB_URI: process.env.TEST_MONGODB_URI, MONGODB_DB: 'jaskai_test_' + Date.now(), SUPER_ADMIN_EMAIL: boss, APP_PASSCODE: CODE, GROQ_API_KEY: 'k', GROQ_BASE_URL: at, GOOGLE_CLIENT_ID: 'gid', GOOGLE_CLIENT_SECRET: 's', GOOGLE_TOKEN_URL: at + '/token', APP_URL: 'http://app.test' });
}
const A = skip ? {} : await import('../lib/auth.mjs'), C = skip ? {} : await import('../lib/core.mjs'), D = skip ? {} : await import('../lib/db.mjs');
let n = 0;
const call = async (fn, body, { cookie = '', headers = {}, ip = '9.9.9.' + ++n, raw } = {}) => { const r = await fn(new Request('http://app.test/api/x', { method: 'POST', headers: { host: 'app.test', cookie, 'x-real-ip': ip, ...headers }, body: raw || JSON.stringify(body) })); const t = await r.text(); let j; try { j = JSON.parse(t.split('\n')[0]); } catch {} return { status: r.status, j, t, cookie: r.headers.getSetCookie()[0]?.split(';')[0], set: r.headers.getSetCookie() }; };
const auth = (b, o) => call(A.auth, b, o), adm = (b, cookie) => call(A.admin, b, { cookie });
const ask = (cookie, o) => call(C.ask, { messages: [{ role: 'user', content: 'What is DNS?' }] }, { cookie, ...o });
const jar = r => r.set.map(x => x.split(';')[0]).filter(x => !x.endsWith('=')).join('; ');
// Signs in on a new device: another device of the same person taps the number.
const second = async (r, email) => {
  if (r.status !== 200 || !r.j.step) return r; const t = jar(r); await (await D.col('sessions')).updateOne({ stage: 'wait', uid: (await (await D.col('users')).findOne({ email }))._id }, { $set: { ok: true } });
  const v = await auth({ do: 'wait' }, { cookie: t }); return { ...v, cookie: v.set.find(x => x.startsWith('jaskai='))?.split(';')[0], set: v.set.filter(x => x.startsWith('jaskai=')) };
};
const first = (email, o = {}, c) => auth({ do: 'signup', email, name: 'Test', password: 'long enough pw', ...o }, c);
const signup = async (email, o = {}) => { const v = await first(email, o); return { ...v, set: v.set.filter(x => x.startsWith('jaskai=')) }; };
const login = async (email, password, o) => second(await auth({ do: 'login', email, password }, o), email);
const me = cookie => C.config(new Request('http://app.test/api/config', { headers: { cookie } })).then(r => r.json());
const google = async (claims, cookie0 = '') => {
  const s = await A.google(new Request('http://app.test/api/google', { headers: { host: 'app.test', cookie: cookie0 } })), u = new URL(s.headers.get('location')); who = { nonce: u.searchParams.get('nonce'), email_verified: true, ...claims };
  const c = s.headers.getSetCookie()[0].split(';')[0], r = await A.google(new Request(`http://app.test/api/google?code=x&state=${u.searchParams.get('state')}`, { headers: { host: 'app.test', cookie: c, 'x-real-ip': '8.8.8.' + ++n } }));
  let to = r.headers.get('location'), cookie = r.headers.getSetCookie().find(x => x.startsWith('jaskai='))?.split(';')[0];
  if (/signin=wait/.test(to)) { const v = await second({ status: 200, j: { step: 1 }, set: r.headers.getSetCookie() }, claims.email.toLowerCase()); cookie = v.cookie; if (v.status === 200) to = to.replace('wait', 'ok'); }
  return { to, cookie, start: u };
};
const S = {};
test('accounts', { skip }, async t => {
  t.after(async () => { await (await D.db()).dropDatabase().catch(() => {}); await D.closeDb(); srv.close(); });
  await t.test('nobody can claim the owner email without the setup code', async () => {
    let r = await signup(boss); assert.equal(r.status, 403); assert.equal(r.j.code, true);
    assert.equal((await signup(boss, { code: 'wrong' })).status, 403); assert.equal((await signup(' OWNER@example.com ')).status, 403);
    r = await signup(boss, { code: CODE }); assert.equal(r.status, 200); assert.equal(r.j.user.role, 'super'); S.boss = r.cookie;
    assert.match(r.set[0], /HttpOnly; SameSite=Lax/);
  });
  await t.test('a new account is signed in but can use nothing', async () => {
    const r = await signup('asha@example.com', { role: 'super', perms: ['ask'] }); S.asha = r.cookie; S.id = r.j.user.id; assert.equal(r.j.user.role, 'user'); assert.deepEqual(r.j.user.perms, []);
    assert.equal((await ask(S.asha)).status, 403); assert.equal((await call(C.coach, { kind: 'line', data: {} }, { cookie: S.asha })).status, 403); assert.equal((await call(C.extract, { text: 'x' }, { cookie: S.asha })).status, 403); assert.equal((await call(C.transcribe, 0, { cookie: S.asha, raw: 'x' })).status, 403);
    assert.equal((await ask('jaskai=made-up')).status, 401); assert.equal((await signup('asha@example.com')).status, 409);
  });
  await t.test('pictures need the privilege, stop at 3 a day, and failed ones do not count', async () => {
    const real = globalThis.fetch, png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(3000)]); let ok = true, made = 0;
    globalThis.fetch = (u, o) => String(u).includes('pollinations') ? (made++, Promise.resolve(ok ? new Response(png) : new Response('no', { status: 400 }))) : real(u, o);
    const draw = (q, cookie) => call(C.ask, { messages: [{ role: 'user', content: q }] }, { cookie }), used = async () => { await new Promise(f => setTimeout(f, 150)); return (await adm({ do: 'users' }, S.boss)).j.users.find(x => x.id === S.id).used.image; };
    try {
      await adm({ do: 'save', id: S.id, perms: ['ask'], limits: null }, S.boss); let r = await draw('Draw a cat', S.asha); assert.match(r.t, /not switched on/); assert.equal(made, 0);
      await adm({ do: 'save', id: S.id, perms: ['ask', 'image'], limits: { ai: 40, voice: 5 } }, S.boss); // limits saved before pictures existed get the default
      r = await draw('Draw a forbidden thing', S.asha); assert.match(r.t, /Not that one/); assert.equal(made, 0); assert.equal(await used(), 0);
      ok = false; r = await draw('Draw a cat', S.asha); assert.match(r.t, /did not answer.*does not count/); globalThis.fetch = (u, o) => String(u).includes('pollinations') ? Promise.resolve(new Response('no', { status: 402 })) : real(u, o); r = await draw('Draw a cat', S.asha); assert.match(r.t, /Cloudflare key/); globalThis.fetch = (u, o) => String(u).includes('pollinations') ? (made++, Promise.resolve(ok ? new Response(png) : new Response('no', { status: 400 }))) : real(u, o); assert.equal(await used(), 0); ok = true;
      for (let i = 0; i < 3; i++) { r = await draw('Draw a cat', S.asha); assert.match(r.t, /"image":\{"type":"image\/png"/); }
      r = await draw('Draw a cat', S.asha); assert.match(r.t, /used your 3 pictures for today/); assert.equal(await used(), 3); assert.equal(made, 4);
      assert.match((await ask(S.asha)).t, /Answer text/, 'other questions still work');
      await adm({ do: 'save', id: S.id, limits: { ai: 40, voice: 5, image: 4 } }, S.boss); assert.match((await draw('Draw a cat', S.asha)).t, /"image"/);
      for (let i = 0; i < 5; i++) assert.match((await draw('Draw a cat', S.boss)).t, /"image"/, 'no limit for the super admin');
    } finally { globalThis.fetch = real; await (await D.db()).collection('counters').deleteMany({ uid: S.id }); await adm({ do: 'save', id: S.id, perms: [], limits: null }, S.boss); }
  });
  await t.test('users cannot see or change users', async () => { for (const b of [{ do: 'users' }, { do: 'overview' }, { do: 'logs' }, { do: 'save', id: S.id, perms: ['ask'] }]) { assert.equal((await adm(b, S.asha)).status, 404); assert.equal((await adm(b, '')).status, 401); } });
  await t.test('each privilege opens only its own part', async () => {
    assert.equal((await adm({ do: 'save', id: S.id, perms: ['ask'], limits: { ai: 2, voice: 1 } }, S.boss)).status, 200);
    const v = use => call(C.transcribe, 0, { cookie: S.asha, raw: 'x', headers: { 'x-use': use } });
    assert.equal((await ask(S.asha)).status, 200); assert.equal((await v('meeting')).status, 403); assert.equal((await v('upload')).status, 403); assert.equal((await v('ask')).status, 200);
    assert.equal((await call(C.coach, { kind: 'score', data: {} }, { cookie: S.asha })).status, 403); assert.equal((await call(C.coach, { kind: 'meeting', data: {} }, { cookie: S.asha })).status, 403);
    assert.deepEqual((await me(S.asha)).user.perms, ['ask']);
  });
  await t.test('daily limits stop users but not the super admin', async () => {
    const r = []; for (let i = 0; i < 3; i++) r.push((await ask(S.asha)).status); assert.deepEqual(r, [200, 429, 429]);
    assert.equal((await call(C.transcribe, 0, { cookie: S.asha, raw: 'x', headers: { 'x-use': 'ask' } })).status, 429);
    for (let i = 0; i < 5; i++) assert.equal((await ask(S.boss)).status, 200); assert.equal((await me(S.boss)).user.limits, null);
  });
  await t.test('admins cannot see or change other people, or read logs', async () => {
    const r = await signup('admin@example.com'); S.adm = r.cookie; S.admId = r.j.user.id; await adm({ do: 'save', id: S.admId, role: 'admin' }, S.boss);
    for (const k of ['users', 'overview']) { const no = await adm({ do: k }, S.adm); assert.equal(no.status, 404, k); assert.doesNotMatch(no.t, /@example/); }
    const l = await adm({ do: 'users' }, S.boss); assert.equal(l.status, 200); assert.equal(l.j.users.length, 3); assert.doesNotMatch(l.t, /"pass"|prefs/); assert.doesNotMatch(JSON.stringify(await me(S.adm)), /asha|owner/, 'config holds only your own account');
    for (const b of [{ do: 'save', id: S.admId, role: 'admin' }, { do: 'save', id: S.id, perms: ['ask', 'web'] }, { do: 'remove', id: S.id }, { do: 'signout', id: S.id }, { do: 'defaults', limits: { ai: 9, voice: 9 } }, { do: 'logs' }]) assert.equal((await adm(b, S.adm)).status, 404, b.do);
    assert.equal((await ask(S.adm)).status, 200); await adm({ do: 'save', id: S.admId, limits: { ai: 1, voice: 0 } }, S.boss); assert.equal((await ask(S.adm)).status, 429);
  });
  await t.test('bad admin input is refused and the owner is protected', async () => {
    const own = (await adm({ do: 'users' }, S.boss)).j.users.find(u => u.role === 'super').id;
    for (const b of [{ do: 'save', id: own, blocked: true }, { do: 'remove', id: own }]) assert.equal((await adm(b, S.boss)).status, 403);
    for (const b of [{ do: 'save', id: S.id, role: 'super' }, { do: 'save', id: S.id, perms: ['all'] }, { do: 'save', id: S.id, limits: { ai: -1, voice: 1 } }, { do: 'constructor' }]) assert.equal((await adm(b, S.boss)).status, 400);
    assert.equal((await adm({ do: 'save', id: { $ne: null }, perms: [] }, S.boss)).status, 404);
    assert.equal((await auth({ do: 'login', email: { $ne: null }, password: 'x' })).status, 400); assert.equal((await auth({ do: 'login', email: boss, password: { $ne: null } })).status, 400);
    assert.equal((await ask(S.boss, { headers: { origin: 'https://evil.example' } })).status, 403);
  });
  await t.test('the AI switch stops everyone except the super admin, and turns back on', async () => {
    await adm({ do: 'save', id: S.id, perms: A.PERMS, limits: { ai: 50, voice: 50 } }, S.boss); await adm({ do: 'save', id: S.admId, limits: { ai: 50, voice: 50 } }, S.boss);
    for (const c of [S.asha, S.adm]) assert.notEqual((await adm({ do: 'ai', on: false }, c)).status, 200); assert.equal((await adm({ do: 'overview' }, S.adm)).status, 404); assert.equal((await adm({ do: 'ai', on: 'no' }, S.boss)).status, 400);
    const all = cookie => Promise.all([ask(cookie), call(C.coach, { kind: 'line', data: {} }, { cookie }), call(C.extract, { text: 'x' }, { cookie }), call(C.transcribe, 0, { cookie, raw: 'x', headers: { 'x-use': 'ask' } })]);
    const visit = fn => call(fn, { messages: [{ role: 'user', content: 'Who is he?' }] }, { headers: { origin: 'https://javed-devops.vercel.app' } });
    const before = (await me(S.asha)).user.usage; hits = 0; assert.equal((await adm({ do: 'ai', on: false }, S.boss)).j.ai, false);
    for (const c of [S.asha, S.adm]) for (const r of await all(c)) { assert.equal(r.status, 503); assert.equal(r.j.paused, true); }
    for (const f of [C.profileAsk, C.profileHear]) assert.equal((await visit(f)).status, 503);
    assert.equal(hits, 0, 'no provider call while off'); assert.deepEqual((await me(S.asha)).user.usage, before); assert.equal((await me(S.asha)).user.paused, true);
    assert.equal((await ask(S.boss)).status, 200); assert.equal((await me(S.boss)).user.paused, false); assert.equal((await adm({ do: 'overview' }, S.boss)).j.ai, false);
    await adm({ do: 'defaults', limits: { ai: 30, voice: 30 } }, S.boss); assert.equal((await ask(S.asha)).status, 503, 'changing limits keeps it off');
    await adm({ do: 'ai', on: true }, S.boss); assert.equal((await ask(S.asha)).status, 200); assert.equal((await me(S.asha)).user.paused, false);
  });
  await t.test('sign in, block, and too many tries', async () => {
    const l = (p, ip) => login('asha@example.com', p, { ip });
    assert.equal((await l('long enough pw', '7.7.7.1')).status, 200); assert.equal((await l('nope nope nope', '7.7.7.2')).status, 401); assert.equal((await auth({ do: 'login', email: 'nobody@example.com', password: 'x' })).j.error, (await l('bad', '7.7.7.3')).j.error);
    await adm({ do: 'save', id: S.id, blocked: true }, S.boss); assert.equal((await ask(S.asha)).status, 401); assert.equal((await l('long enough pw', '7.7.7.4')).status, 403); await adm({ do: 'save', id: S.id, blocked: false }, S.boss);
    let last; for (let i = 0; i < 9; i++) last = await l('guess', '6.6.6.6'); assert.equal(last.status, 429);
  });
  await t.test('Google: new user, checks, and taking back an email someone else registered', async () => {
    let g = await google({ sub: '1', email: 'New@Example.com', name: 'New <b>' }); assert.match(g.to, /signin=ok/); assert.equal(g.start.searchParams.get('redirect_uri'), 'http://app.test/api/google'); assert.equal((await me(g.cookie)).user.email, 'new@example.com'); assert.deepEqual((await me(g.cookie)).user.perms, []);
    for (const bad of [{ nonce: 'x' }, { aud: 'other' }, { iss: 'https://evil' }, { exp: 1 }]) assert.match((await google({ sub: '2', email: 'x@example.com', ...bad })).to, /failed/); assert.match((await google({ sub: '2', email: 'x@example.com', email_verified: false })).to, /unverified/);
    const r = await A.google(new Request('http://app.test/api/google?code=x&state=forged', { headers: { host: 'app.test' } })); assert.match(r.headers.get('location'), /expired/);
    const again = await A.google(new Request('http://app.test/api/google?code=used&state=old', { headers: { host: 'app.test', cookie: g.cookie } })); assert.equal(again.headers.get('location'), 'http://app.test/', 'an old link opened again keeps you signed in'); assert.ok(!again.headers.getSetCookie().some(c => /^jaskai=/.test(c)), 'and signs nobody in');
    const thief = await signup('victim@example.com'); g = await google({ sub: '3', email: 'victim@example.com' }); assert.match(g.to, /ok/); assert.equal((await me(thief.cookie)).user.guest, true); assert.equal((await auth({ do: 'login', email: 'victim@example.com', password: 'long enough pw' })).status, 401);
    g = await google({ sub: '4', email: boss }); const m = (await me(g.cookie)).user; assert.equal(m.role, 'super'); assert.equal(m.hasPass, true); assert.equal((await me(S.boss)).user.role, 'super');
  });
  await t.test('guests get two of each, then must sign in', async () => {
    const c0 = await C.config(new Request('http://app.test/api/config', { headers: { host: 'app.test', 'x-real-ip': '5.5.5.5' } })), g = c0.headers.getSetCookie()[0].split(';')[0], u = (await c0.json()).user; assert.deepEqual(u.left, { text: 2, voice: 2, practice: 2 }); assert.deepEqual(u.perms, ['ask', 'practice']);
    const go = (fn, b, o = {}) => call(fn, b, { cookie: g, ip: '5.5.5.5', ...o }), q = (spoken, o) => go(C.ask, { spoken, messages: [{ role: 'user', content: 'What is DNS?' }] }, o), hear = use => go(C.transcribe, 0, { raw: 'x', headers: { 'x-use': use } });
    for (const s of [false, true]) { if (s) assert.equal((await hear('ask')).status, 200); assert.deepEqual([(await q(s)).status, (await q(s)).status], [200, 200]); const no = await q(s); assert.equal(no.status, 403); assert.equal(no.j.signin, true); assert.match(no.j.error, /Sign in/); }
    assert.equal((await hear('ask')).j.signin, true, 'no more listening either'); assert.equal((await hear('practice')).status, 200);
    for (const k of ['line', 'score']) assert.deepEqual([(await go(C.coach, { kind: k, data: {} })).status, (await go(C.coach, { kind: k, data: {} })).status, (await go(C.coach, { kind: k, data: {} })).status], [200, 200, 403], k);
    for (const r of [await go(C.coach, { kind: 'meeting', data: {} }), await go(C.extract, { text: 'x' }), await hear('meeting'), await hear('upload')]) { assert.equal(r.status, 403); assert.equal(r.j.signin, true); }
    assert.equal((await adm({ do: 'users' }, g)).status, 401); assert.equal((await auth({ do: 'prefs', prefs: {} }, { cookie: g })).status, 401);
    const left = (await me(g)).user.left; assert.deepEqual(left, { text: 0, voice: 0, practice: 0 });
    // New or made-up cookies do not give endless tries: everyone on one address shares 12 a day.
    let ok = 0; for (let i = 0; i < 12; i++) { const c = (await C.config(new Request('http://app.test/api/config', { headers: { host: 'app.test' } }))).headers.getSetCookie()[0].split(';')[0]; if ((await q(false, { cookie: c })).status === 200) ok++; } assert.equal(ok, 6);
    let f = 0; for (let i = 0; i < 5; i++) if ((await q(false, { cookie: 'jaskai_guest=fake' + i + '.x', ip: '5.5.5.6' })).status === 200) f++; assert.equal(f, 2, 'forged cookies count together');
    await adm({ do: 'ai', on: false }, S.boss); assert.equal((await q(false, { cookie: '', ip: '5.5.5.7' })).status, 503); await adm({ do: 'ai', on: true }, S.boss);
  });
  await t.test('a new device needs a yes from one that is signed in', async () => {
    const mail = 'two@example.com', a = await first(mail), one = a.set.find(x => x.startsWith('jaskai=')).split(';')[0], dev = a.set.find(x => x.startsWith('jaskai_device=')).split(';')[0]; assert.equal(a.j.step, undefined, 'the first device has nobody to ask');
    const UA = 'Mozilla/5.0 (Windows NT 10.0) Chrome/150.0', inn = (cookie = '') => auth({ do: 'login', email: mail, password: 'long enough pw' }, { cookie, headers: { 'user-agent': UA, 'x-vercel-ip-city': 'Chennai' } }), wait = c => auth({ do: 'wait' }, { cookie: c }), asked = async (c = one) => (await auth({ do: 'asked' }, { cookie: c })).j.ask, say = (id, pick, c = one) => auth({ do: 'answer', id, pick }, { cookie: c });
    assert.equal((await inn(dev)).j.step, undefined, 'a remembered device is not asked about'); assert.equal(await asked(), null);
    let l = await inn(), t = jar(l), w = (await wait(t)).j, q = await asked(); assert.equal(l.j.step, 'wait'); assert.ok(!l.set.some(x => x.startsWith('jaskai='))); assert.equal(l.j.user, undefined); assert.equal((await ask('jaskai=' + t.split('=')[1])).status, 401, 'the ticket opens nothing');
    assert.equal(q.choices.length, 3); assert.ok(q.choices.includes(w.number)); assert.equal(q.on, 'Chrome on Windows'); assert.equal(q.place, 'Chennai'); assert.equal(JSON.stringify(q).includes('number'), false, 'the right number is not given away');
    assert.equal((await say(q.id, w.number, S.boss)).status, 404, 'only the same person can answer'); assert.equal((await auth({ do: 'answer', id: q.id, pick: w.number }, { cookie: t })).status, 401, 'the new device cannot approve itself'); assert.equal((await wait(t)).j.user, undefined);
    assert.equal((await say(q.id, w.number)).j.yes, true); const v = await wait(t); assert.equal(v.j.user.email, mail); assert.ok(v.set.some(x => x.startsWith('jaskai_device='))); assert.equal((await wait(t)).status, 401, 'a ticket works once');
    for (const pick of [false, 'wrong']) { l = await inn(); t = jar(l); w = (await wait(t)).j; q = await asked(); assert.equal((await say(q.id, pick || q.choices.find(x => x !== w.number))).j.yes, false); assert.equal((await say(q.id, w.number)).status, 404, 'one answer only'); assert.equal((await wait(t)).status, 403); }
    l = await inn(); assert.equal((await auth({ do: 'instead' }, { cookie: jar(l) })).status, 403, 'a password alone cannot skip it');
    const g = await A.google(new Request('http://app.test/api/google', { headers: { host: 'app.test' } })), st = new URL(g.headers.get('location')).searchParams; who = { sub: '77', email: mail, email_verified: true, nonce: st.get('nonce') }; await (await D.col('users')).updateOne({ email: mail }, { $set: { verified: true } });
    const back = await A.google(new Request('http://app.test/api/google?code=x&state=' + st.get('state'), { headers: { host: 'app.test', cookie: g.headers.getSetCookie()[0].split(';')[0] } })); assert.match(back.headers.get('location'), /signin=wait/); const gt = back.headers.getSetCookie().find(x => x.startsWith('jaskai_wait=')).split(';')[0];
    assert.equal((await auth({ do: 'instead' }, { cookie: gt })).j.user.email, mail); assert.equal((await me(one)).user.guest, true, 'the other devices are signed out');
    let last; for (let i = 0; i < 9; i++) last = await inn(); assert.equal(last.status, 429, 'nobody can be flooded with questions');
    await adm({ do: 'remove', id: a.j.user.id }, S.boss);
  });
  await t.test('password, settings, sign out and delete', async () => {
    const p = (b, c) => auth({ do: 'password', ...b }, { cookie: c }); assert.equal((await p({ next: 'another long pw' }, S.asha)).status, 401);
    S.asha = (await login('asha@example.com', 'long enough pw')).cookie; const other = (await login('asha@example.com', 'long enough pw')).cookie;
    assert.equal((await p({ current: 'wrong', next: 'another long pw' }, S.asha)).status, 403); assert.equal((await p({ current: 'long enough pw', next: 'short' }, S.asha)).status, 400); assert.equal((await p({ current: 'long enough pw', next: 'another long pw' }, S.asha)).status, 200); assert.equal((await me(other)).user.guest, true);
    await auth({ do: 'prefs', prefs: { notes: 'Today: x', code: 'secret', auto: false } }, { cookie: S.asha }); const u = (await (await D.col('users')).findOne({ _id: S.id })); assert.deepEqual(u.prefs, { notes: 'Today: x', auto: false }); assert.doesNotMatch(JSON.stringify(u), /another long pw/);
    assert.equal((await auth({ do: 'remove' }, { cookie: S.boss })).status, 403); assert.equal((await auth({ do: 'logout' }, { cookie: S.adm })).status, 200); assert.equal((await me(S.adm)).user.guest, true);
  });
  await t.test('logs hold questions and answers, never passwords or captions', async () => {
    await call(C.coach, { kind: 'meeting', data: { newLines: ['client secret words'] } }, { cookie: S.boss }); await new Promise(f => setTimeout(f, 300));
    const r = await adm({ do: 'logs' }, S.boss), raw = await (await D.col('logs')).find({}).toArray(), all = JSON.stringify(raw.map(D.readLog)); assert.doesNotMatch(JSON.stringify(raw.filter(x => x.kind !== 'visitor')), /What is DNS\?/, 'questions are encrypted in the database'); assert.equal(r.status, 200); assert.ok(r.j.logs.length > 15); assert.ok(r.j.logs.every((x, i, a) => !i || a[i - 1].at >= x.at));
    assert.match(all, /What is DNS\?/); assert.match(all, /Answer text/); assert.match(all, /"meeting"/); assert.doesNotMatch(all, /client secret words|long enough pw|setup-code/);
    await adm({ do: 'remove', id: S.id }, S.boss); assert.equal((await me(S.asha)).user.guest, true); assert.equal(await (await D.col('logs')).countDocuments({ uid: S.id }), 0);
    assert.equal((await adm({ do: 'overview' }, S.boss)).j.users, 4);
  });
});
